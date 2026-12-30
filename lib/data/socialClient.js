import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { logAccountActivity } from "@/lib/data/profileClient";
import { uploadChatMedia } from "@/lib/data/chatMediaClient";
import {
  encodeFallbackLatestPostPreview,
  hydrateCommunityRow,
} from "@/lib/utils/communityMeta";
import {
  broadcastCommunityFeedUpdate,
  broadcastDirectMessageSignal,
  broadcastUserNotificationPing,
} from "@/lib/data/socialRealtime";

function notifyCommunityActivity(payload) {
  if (typeof window === "undefined") return;
  fetch("/api/communities/notify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })
    .then((res) => (res.ok ? res.json() : null))
    .then((json) => {
      if (Array.isArray(json?.recipientIds) && json.recipientIds.length > 0) {
        broadcastUserNotificationPing(json.recipientIds, { kind: payload?.kind });
      }
    })
    .catch(() => {});
}

export async function fetchLookupProfilesApi(params = {}) {
  if (typeof window === "undefined") return [];
  try {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && String(v).trim() !== "") {
        sp.set(k, String(v));
      }
    }
    const res = await fetch(`/api/people/lookup?${sp.toString()}`, {
      cache: "no-store",
    });
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json?.profiles) ? json.profiles : [];
  } catch {
    return [];
  }
}

/* =========================== FOLLOWS =========================== */
export async function getFollowState(userId, targetUsername) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !targetUsername) return { isFollowing: false, followerCount: 0 };

  const cleanTarget = targetUsername.toLowerCase();
  const { count } = await supabase
    .from("user_follows")
    .select("*", { count: "exact", head: true })
    .ilike("target_username", cleanTarget);

  let isFollowing = false;
  if (userId) {
    const { data } = await supabase
      .from("user_follows")
      .select("id")
      .eq("follower_id", userId)
      .ilike("target_username", cleanTarget)
      .maybeSingle();
    isFollowing = Boolean(data);
  }

  return { isFollowing, followerCount: count || 0 };
}

export async function toggleFollowUser(userId, targetUsername, targetName) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !targetUsername) {
    return { isFollowing: false, error: "Unable to update follow status." };
  }

  const cleanTarget = targetUsername.toLowerCase();
  const { data: existing } = await supabase
    .from("user_follows")
    .select("id")
    .eq("follower_id", userId)
    .ilike("target_username", cleanTarget)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("user_follows")
      .delete()
      .eq("id", existing.id);
    if (error) return { isFollowing: true, error: error.message };
    return { isFollowing: false, error: null };
  }

  const { error } = await supabase.from("user_follows").insert({
    follower_id: userId,
    target_username: cleanTarget,
    target_name: targetName || targetUsername,
  });
  if (error) return { isFollowing: false, error: error.message };

  await logAccountActivity(
    userId,
    "followed_user",
    `Followed ${targetName || `@${cleanTarget}`}`
  );
  return { isFollowing: true, error: null };
}

export async function fetchUserFollowing(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return [];
  const { data, error } = await supabase
    .from("user_follows")
    .select("*")
    .eq("follower_id", userId)
    .order("created_at", { ascending: false });
  if (error || !Array.isArray(data) || data.length === 0) return [];

  const usernames = Array.from(
    new Set(
      data
        .map((row) => String(row.target_username || "").trim().toLowerCase())
        .filter((u) => u && /^[a-z0-9._-]+$/i.test(u))
    )
  );
  if (usernames.length === 0) return data;

  try {
    const orFilter = usernames.map((u) => `username.ilike.${u}`).join(",");
    const { data: profs } = await supabase
      .from("public_profiles")
      .select("username, full_name, avatar_url, is_verified, is_verified_blogger")
      .or(orFilter);

    const byUsername = new Map();
    if (Array.isArray(profs)) {
      for (const p of profs) {
        if (p?.username) byUsername.set(p.username.toLowerCase(), p);
      }
    }

    const missingUsernames = usernames.filter((u) => !byUsername.has(u));
    if (missingUsernames.length > 0) {
      const extra = await fetchLookupProfilesApi({
        mode: "resolve",
        usernames: missingUsernames.join(","),
      });
      for (const p of extra) {
        if (p?.username && !byUsername.has(p.username.toLowerCase())) {
          byUsername.set(p.username.toLowerCase(), p);
        }
      }
    }

    return data.map((row) => {
      const prof = byUsername.get(String(row.target_username || "").toLowerCase());
      if (!prof) return row;
      return {
        ...row,
        target_name: prof.full_name || row.target_name,
        target_avatar_url: prof.avatar_url || null,
        is_verified: Boolean(prof.is_verified || prof.is_verified_blogger),
      };
    });
  } catch {
    return data;
  }
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getPublicConnectionSummary(targetUserId, targetUsername) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !targetUsername) {
    return { followerCount: 0, followingCount: 0 };
  }

  const cleanTarget = targetUsername.toLowerCase();
  const hasUuid = Boolean(targetUserId && UUID_REGEX.test(String(targetUserId)));

  try {
    const [followersRes, followingRes] = await Promise.all([
      supabase
        .from("user_follows")
        .select("*", { count: "exact", head: true })
        .ilike("target_username", cleanTarget),
      hasUuid
        ? supabase
            .from("user_follows")
            .select("*", { count: "exact", head: true })
            .eq("follower_id", targetUserId)
        : Promise.resolve({ count: 0 }),
    ]);

    return {
      followerCount: typeof followersRes?.count === "number" ? followersRes.count : 0,
      followingCount: typeof followingRes?.count === "number" ? followingRes.count : 0,
    };
  } catch {
    return { followerCount: 0, followingCount: 0 };
  }
}

/* =========================== COMMUNITIES =========================== */
export async function getCommunityMembershipState(userId, communitySlug) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !communitySlug) return { isMember: false, extraMembers: 0 };
  if (!userId) return { isMember: false, extraMembers: 0 };
  try {
    const timeout = new Promise((resolve) =>
      setTimeout(() => resolve({ data: null, error: new Error("timeout") }), 10000)
    );
    const membershipRequest = supabase
      .from("community_memberships")
      .select("id")
      .eq("user_id", userId)
      .eq("community_slug", communitySlug)
      .maybeSingle();
    const membershipResult = await Promise.race([membershipRequest, timeout]);
    return {
      isMember: Boolean(membershipResult?.data),
      extraMembers: 0,
    };
  } catch {
    return { isMember: false, extraMembers: 0 };
  }
}

export async function toggleCommunityMembership(
  userId,
  communitySlug,
  communityName,
  options = {}
) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !communitySlug) {
    return { isMember: false, memberCount: null, error: "Unable to update membership." };
  }

  const mode = options?.mode || "toggle";
  try {
    const token = await getAccessTokenForCommunityApi();
    if (token) {
      const res = await fetch("/api/communities/membership", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          slug: communitySlug,
          communityName: communityName || communitySlug,
          mode,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        return {
          isMember: Boolean(json.isMember),
          memberCount: typeof json.memberCount === "number" ? json.memberCount : null,
          error: null,
        };
      }
      if (res.status !== 503) {
        return {
          isMember: mode === "leave",
          memberCount: null,
          error: json?.error || "Unable to update membership.",
        };
      }
    }
  } catch {
    // Fall back to direct Supabase client update in local dev without service role key
  }

  const { data: existing } = await supabase
    .from("community_memberships")
    .select("id")
    .eq("user_id", userId)
    .eq("community_slug", communitySlug)
    .maybeSingle();

  const shouldJoin =
    mode === "join" ? true : mode === "leave" ? false : !Boolean(existing);

  if (!shouldJoin && existing) {
    const { error } = await supabase
      .from("community_memberships")
      .delete()
      .eq("id", existing.id);
    if (error) return { isMember: true, memberCount: null, error: error.message };
    await logAccountActivity(
      userId,
      "left_community",
      `Left community ${communityName || communitySlug}`
    );
    return { isMember: false, memberCount: null, error: null };
  }

  if (shouldJoin && !existing) {
    const { error } = await supabase.from("community_memberships").insert({
      user_id: userId,
      community_slug: communitySlug,
      community_name: communityName || communitySlug,
    });
    if (error) return { isMember: false, memberCount: null, error: error.message };

    await logAccountActivity(
      userId,
      "joined_community",
      `Joined community ${communityName || communitySlug}`
    );
    return { isMember: true, memberCount: null, error: null };
  }

  return { isMember: Boolean(existing), memberCount: null, error: null };
}

export async function fetchUserCommunities(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return [];
  const { data, error } = await supabase
    .from("community_memberships")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error || !Array.isArray(data) || data.length === 0) return [];

  const slugs = Array.from(
    new Set(data.map((row) => row.community_slug).filter(Boolean))
  );
  if (slugs.length === 0) return data;

  try {
    const { data: liveRows } = await supabase
      .from("communities")
      .select("*")
      .in("slug", slugs);

    const bySlug = new Map();
    if (Array.isArray(liveRows)) {
      for (const raw of liveRows) {
        const hydrated = hydrateCommunityRow(raw);
        if (hydrated?.slug) bySlug.set(hydrated.slug, hydrated);
      }
    }

    return data.map((membership) => {
      const live = bySlug.get(membership.community_slug);
      if (!live) return membership;
      return {
        ...membership,
        community_name: live.name || membership.community_name,
        avatar_url: live.avatar_url || null,
        image_url: live.image_url || null,
        category: live.category || null,
      };
    });
  } catch {
    return data;
  }
}

/* =========================== POSTS, LIKES & COMMENTS =========================== */
export async function fetchCommunityPosts(communitySlug) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !communitySlug) {
    return { posts: [], error: "Discussions are temporarily unavailable. Please try again." };
  }
  try {
    const timeout = new Promise((resolve) =>
      setTimeout(() => resolve({ data: null, error: new Error("timeout") }), 10000)
    );
    const { data, error } = await Promise.race([
      supabase
        .from("community_posts")
        .select("*")
        .eq("community_slug", communitySlug)
        .order("created_at", { ascending: false })
        .limit(50),
      timeout,
    ]);
    if (error) {
      return {
        posts: [],
        error: error.message === "timeout"
          ? "Discussions took too long to load. Please try again."
          : "We couldn't load discussions right now. Please try again.",
      };
    }
    return { posts: Array.isArray(data) ? data : [], error: null };
  } catch {
    return { posts: [], error: "We couldn't load discussions right now. Please try again." };
  }
}

export async function fetchUserPosts(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return [];
  const { data, error } = await supabase
    .from("community_posts")
    .select("*")
    .eq("author_id", userId)
    .order("created_at", { ascending: false });
  return error || !Array.isArray(data) ? [] : data;
}

export async function createCommunityListing({
  userId,
  adminName,
  name,
  category,
  campusLocation,
  description,
  rules,
  imageFile,
  avatarFile,
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) {
    return { community: null, error: "Please log in to create a community." };
  }
  const cleanName = (name || "").trim();
  const cleanDescription = (description || "").trim();
  const cleanCategory = (category || "").trim() || "General";
  const cleanLocation = (campusLocation || "").trim() || "MOUAU, Umudike";
  const cleanRules = (rules || "").trim() || null;

  if (cleanName.length < 3) {
    return { community: null, error: "Community name must be at least 3 characters." };
  }
  if (cleanDescription.length < 10) {
    return { community: null, error: "Description must be at least 10 characters." };
  }

  const baseSlug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const slug = `${baseSlug || "community"}-${Date.now().toString(36).slice(-5)}`;

  let imageUrl = null;
  if (imageFile) {
    const { url, error: uploadError } = await uploadCommunityImage(
      userId,
      imageFile,
      "cover"
    );
    if (uploadError) {
      return { community: null, error: uploadError };
    }
    imageUrl = url || null;
  }

  let avatarUrl = null;
  if (avatarFile) {
    const { url, error: avatarError } = await uploadCommunityImage(
      userId,
      avatarFile,
      "avatar"
    );
    if (avatarError) {
      return { community: null, error: avatarError };
    }
    avatarUrl = url || null;
  }

  const payload = {
    slug,
    name: cleanName,
    category: cleanCategory,
    campus_location: cleanLocation,
    description: cleanDescription,
    admin_id: userId,
    admin_name: adminName || "MOUAU Member",
    is_sample: false,
    ...(imageUrl ? { image_url: imageUrl } : {}),
    ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
    ...(cleanRules ? { rules: cleanRules } : {}),
  };

  let { data, error } = await supabase
    .from("communities")
    .insert(payload)
    .select()
    .single();

  if (
    error &&
    /image_url|avatar_url|rules|schema cache|42703/i.test(
      `${error.message || ""} ${error.code || ""}`
    )
  ) {
    const {
      avatar_url: _omitAvatar,
      rules: _omitRules,
      ...basePayload
    } = payload;
    const encodedMeta = encodeFallbackLatestPostPreview(null, {
      avatarUrl,
      rules: cleanRules,
    });
    const fallbackPayload = {
      ...basePayload,
      ...(encodedMeta ? { latest_post_preview: encodedMeta } : {}),
    };
    const retry = await supabase
      .from("communities")
      .insert(fallbackPayload)
      .select()
      .single();
    if (retry.error && /image_url/i.test(retry.error.message || "")) {
      const { image_url: _omitImg, ...minimalPayload } = fallbackPayload;
      const retry2 = await supabase
        .from("communities")
        .insert(minimalPayload)
        .select()
        .single();
      data = retry2.data;
      error = retry2.error;
    } else {
      data = retry.data;
      error = retry.error;
    }
  }

  if (error || !data) {
    return { community: null, error: error?.message || "Could not create community." };
  }

  const hydratedCommunity = hydrateCommunityRow(data);

  const joinRes = await toggleCommunityMembership(
    userId,
    hydratedCommunity.slug,
    hydratedCommunity.name,
    { mode: "join" }
  );
  if (typeof joinRes?.memberCount === "number") {
    hydratedCommunity.member_count = joinRes.memberCount;
  } else if (!hydratedCommunity.member_count) {
    hydratedCommunity.member_count = 1;
  }

  await logAccountActivity(
    userId,
    "community_created",
    `Created community ${hydratedCommunity.name}`
  );
  return { community: hydratedCommunity, error: null };
}

export async function createCommunityPost({
  userId,
  authorName,
  authorUsername,
  authorAvatarUrl,
  communitySlug,
  communityName,
  title,
  content,
  mediaUrls = [],
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) {
    return { post: null, error: "Please log in to publish a post." };
  }
  const cleanContent = (content || "").trim();
  const cleanMedia = Array.isArray(mediaUrls) ? mediaUrls.filter(Boolean) : [];
  if (cleanContent.length < 4 && cleanMedia.length === 0) {
    return {
      post: null,
      error: "Add at least 4 characters or attach a photo/video.",
    };
  }

  const payload = {
    community_slug: communitySlug,
    community_name: communityName,
    author_id: userId,
    author_name: authorName || "MOUAU Member",
    author_username: authorUsername || null,
    author_avatar_url: authorAvatarUrl || null,
    title: title?.trim() || null,
    content: cleanContent,
    ...(cleanMedia.length > 0 ? { media_urls: cleanMedia } : {}),
  };

  let { data, error } = await supabase
    .from("community_posts")
    .insert(payload)
    .select()
    .single();

  if (error && /media_urls/i.test(error.message || "")) {
    const { media_urls: _omit, ...fallbackPayload } = payload;
    const retry = await supabase
      .from("community_posts")
      .insert(fallbackPayload)
      .select()
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) return { post: null, error: error.message };

  notifyCommunityActivity({
    kind: "new_post",
    actorUserId: userId,
    postId: data?.id,
    communitySlug,
    communityName,
    postTitle: title?.trim() || "",
    postContent: cleanContent,
  });
  broadcastCommunityFeedUpdate(communitySlug, {
    kind: "new_post",
    postId: data?.id,
  });

  await logAccountActivity(
    userId,
    "post_created",
    `Published a discussion in ${communityName}`
  );
  return { post: data, error: null };
}

export async function deleteCommunityPost(postId, userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !postId || !userId) return { error: "Invalid request." };
  const { error } = await supabase
    .from("community_posts")
    .delete()
    .eq("id", postId)
    .eq("author_id", userId);
  return { error: error?.message || null };
}

export async function fetchUserLikedPostIds(userId, postIds = []) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !postIds.length) return new Set();
  const { data } = await supabase
    .from("community_post_likes")
    .select("post_id")
    .eq("user_id", userId)
    .in("post_id", postIds);
  return new Set((data || []).map((r) => r.post_id));
}

export async function togglePostLike(postId, userId, communitySlug = "") {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !postId || !userId) return { liked: false, error: "Please log in." };

  const { data: existing } = await supabase
    .from("community_post_likes")
    .select("id")
    .eq("post_id", postId)
    .eq("user_id", userId)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("community_post_likes")
      .delete()
      .eq("id", existing.id);
    if (error) return { liked: true, error: error.message };
    if (communitySlug) {
      broadcastCommunityFeedUpdate(communitySlug, { kind: "post_unlike", postId });
    }
    return { liked: false, error: null };
  }

  const { error } = await supabase.from("community_post_likes").insert({
    post_id: postId,
    user_id: userId,
  });
  if (error) return { liked: false, error: error.message };
  notifyCommunityActivity({
    kind: "post_like",
    actorUserId: userId,
    postId,
    communitySlug,
  });
  if (communitySlug) {
    broadcastCommunityFeedUpdate(communitySlug, { kind: "post_like", postId });
  }
  return { liked: true, error: null };
}

export async function fetchPostComments(postId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !postId) return [];
  const { data, error } = await supabase
    .from("community_post_comments")
    .select("*")
    .eq("post_id", postId)
    .order("created_at", { ascending: true });
  if (error || !Array.isArray(data)) return [];
  if (data.length === 0) return [];

  const commentIds = data.map((c) => c.id).filter(Boolean);
  const { data: likeRows } = await supabase
    .from("community_comment_likes")
    .select("comment_id")
    .in("comment_id", commentIds);

  if (Array.isArray(likeRows)) {
    const counts = new Map();
    for (const row of likeRows) {
      counts.set(row.comment_id, (counts.get(row.comment_id) || 0) + 1);
    }
    return data.map((c) => ({
      ...c,
      likes_count: counts.has(c.id) ? counts.get(c.id) : c.likes_count || 0,
    }));
  }

  return data;
}

export async function addPostComment({
  postId,
  userId,
  authorName,
  authorUsername,
  content,
  imageUrl = null,
  parentCommentId = null,
  communitySlug = "",
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return { comment: null, error: "Please log in to comment." };
  const clean = (content || "").trim();
  if (clean.length < 1 && !imageUrl) {
    return { comment: null, error: "Write a comment or attach a picture." };
  }

  const payload = {
    post_id: postId,
    author_id: userId,
    author_name: authorName || "MOUAU Member",
    author_username: authorUsername || null,
    content: clean,
    ...(imageUrl ? { image_url: imageUrl } : {}),
    ...(parentCommentId ? { parent_comment_id: parentCommentId } : {}),
  };

  let { data, error } = await supabase
    .from("community_post_comments")
    .insert(payload)
    .select()
    .single();

  if (error && /(image_url|parent_comment_id)/i.test(error.message || "")) {
    const { image_url: _omitImg, parent_comment_id: _omitParent, ...fallbackPayload } = payload;
    const retry = await supabase
      .from("community_post_comments")
      .insert(fallbackPayload)
      .select()
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) return { comment: null, error: error.message };
  notifyCommunityActivity({
    kind: "post_comment",
    actorUserId: userId,
    postId,
    parentCommentId,
    postContent: clean,
    communitySlug,
  });
  if (communitySlug) {
    broadcastCommunityFeedUpdate(communitySlug, {
      kind: "post_comment",
      postId,
      commentId: data?.id,
    });
  }
  return { comment: data, error: null };
}

export async function fetchUserLikedCommentIds(userId, commentIds = []) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !commentIds.length) return new Set();
  const { data, error } = await supabase
    .from("community_comment_likes")
    .select("comment_id")
    .eq("user_id", userId)
    .in("comment_id", commentIds);
  if (error) return new Set();
  return new Set((data || []).map((r) => r.comment_id));
}

export async function toggleCommentLike(commentId, userId, communitySlug = "") {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !commentId || !userId) {
    return { liked: false, error: "Please log in." };
  }

  const { data: existing, error: fetchErr } = await supabase
    .from("community_comment_likes")
    .select("id")
    .eq("comment_id", commentId)
    .eq("user_id", userId)
    .maybeSingle();

  if (fetchErr) return { liked: false, error: fetchErr.message };

  if (existing) {
    const { error } = await supabase
      .from("community_comment_likes")
      .delete()
      .eq("id", existing.id);
    if (error) return { liked: true, error: error.message };
    if (communitySlug) {
      broadcastCommunityFeedUpdate(communitySlug, { kind: "comment_unlike", commentId });
    }
    return { liked: false, error: null };
  }

  const { error } = await supabase.from("community_comment_likes").insert({
    comment_id: commentId,
    user_id: userId,
  });
  if (error) return { liked: false, error: error.message };

  notifyCommunityActivity({
    kind: "comment_like",
    actorUserId: userId,
    commentId,
    communitySlug,
  });
  if (communitySlug) {
    broadcastCommunityFeedUpdate(communitySlug, { kind: "comment_like", commentId });
  }
  return { liked: true, error: null };
}

/* =========================== DIRECT MESSAGES =========================== */
export async function fetchDirectMessages(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return [];
  const { data, error } = await supabase
    .from("direct_messages")
    .select("*")
    .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`)
    .order("created_at", { ascending: false })
    .limit(100);
  return error || !Array.isArray(data) ? [] : data;
}

export async function sendDirectMessage({
  senderId,
  senderName,
  senderUsername,
  recipientId = null,
  recipientUsername,
  recipientName,
  body,
  attachment = null,
  replyTo = null, // { id, sender, body }
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !senderId) {
    return { message: null, error: "Please log in to send messages." };
  }
  const cleanBody = (body || "").trim();
  if (!cleanBody && !attachment?.url) {
    return { message: null, error: "Message cannot be empty." };
  }

  let resolvedRecipientId = recipientId;
  if (!resolvedRecipientId && recipientUsername) {
    const { data: pub } = await supabase
      .from("public_profiles")
      .select("id")
      .ilike("username", recipientUsername)
      .maybeSingle();
    if (pub?.id) {
      resolvedRecipientId = pub.id;
    } else {
      const extra = await fetchLookupProfilesApi({
        mode: "resolve",
        username: recipientUsername,
      });
      if (extra[0]?.id) resolvedRecipientId = extra[0].id;
    }
  }

  const row = {
    sender_id: senderId,
    sender_name: senderName || "MOUAU Member",
    sender_username: senderUsername || null,
    recipient_id: resolvedRecipientId,
    recipient_username: recipientUsername.toLowerCase(),
    recipient_name: recipientName || recipientUsername,
    body: cleanBody,
  };

  // Attachment columns are only sent when used, so plain text chat keeps
  // working even before migration 015 has been applied.
  if (attachment?.url) {
    row.attachment_url = attachment.url;
    row.attachment_type = attachment.type;
    row.attachment_name = attachment.name || null;
    row.attachment_duration = attachment.duration ?? null;
    if (attachment.viewOnce) {
      row.is_view_once = true;
      row.view_once_opened = false;
    }
  }

  if (replyTo?.id) {
    row.reply_to_id = replyTo.id;
    row.reply_to_sender = String(replyTo.sender || "Member").slice(0, 80);
    row.reply_to_body = String(replyTo.body || "").slice(0, 180);
  }

  let { data, error } = await supabase
    .from("direct_messages")
    .insert(row)
    .select()
    .single();

  // Graceful fallback if migration 021 hasn't added 'video' to attachment_type check yet
  if (
    error &&
    row.attachment_type === "video" &&
    /attachment_type|check constraint/i.test(error.message || "")
  ) {
    const videoFallbackRow = {
      ...row,
      attachment_type: "file",
      attachment_name: row.attachment_name || "video.mp4",
    };
    const retryVideo = await supabase
      .from("direct_messages")
      .insert(videoFallbackRow)
      .select()
      .single();
    data = retryVideo.data
      ? { ...retryVideo.data, attachment_type: "video" }
      : null;
    error = retryVideo.error;
  }

  // Graceful fallback if migration 019 reply_to_* columns haven't been applied yet
  if (error && replyTo?.id && /reply_to_/i.test(error.message || "")) {
    const fallbackRow = { ...row };
    delete fallbackRow.reply_to_id;
    delete fallbackRow.reply_to_sender;
    delete fallbackRow.reply_to_body;
    const retry = await supabase
      .from("direct_messages")
      .insert(fallbackRow)
      .select()
      .single();
    data = retry.data
      ? {
          ...retry.data,
          reply_to_id: replyTo.id,
          reply_to_sender: replyTo.sender,
          reply_to_body: replyTo.body,
        }
      : null;
    error = retry.error;
  }

  if (error) return { message: null, error: error.message };
  broadcastDirectMessageSignal(
    recipientUsername,
    data?.recipient_id || resolvedRecipientId,
    data
  );
  return { message: data, error: null };
}

async function callMessageManageApi(payload) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { handled: false };
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) return { handled: false };
    const res = await fetch("/api/messages/manage", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (res.status === 503) {
      // Server service key not configured locally — fall back to direct client update
      return { handled: false };
    }
    if (!res.ok) {
      return { handled: true, message: null, error: json.error || "Action failed." };
    }
    return {
      handled: true,
      message: json.message || null,
      reactions: json.reactions || null,
      needsMigration: Boolean(json.needsMigration),
      error: null,
    };
  } catch {
    return { handled: false };
  }
}

export async function reactToMessage({
  messageId,
  userId,
  emoji,
  currentReactions = {},
  table = "direct_messages",
}) {
  if (!messageId || !userId) {
    return { reactions: null, error: "Invalid reaction request." };
  }

  const apiRes = await callMessageManageApi({
    action: "react",
    messageId,
    emoji,
    table,
  });

  if (apiRes.handled) {
    return {
      reactions: apiRes.reactions || apiRes.message?.reactions || null,
      needsMigration: apiRes.needsMigration,
      error: apiRes.error,
    };
  }

  // Fallback when server service key isn't present locally
  const cleanEmoji = typeof emoji === "string" ? emoji.trim().slice(0, 16) : "";
  const next =
    currentReactions && typeof currentReactions === "object" && !Array.isArray(currentReactions)
      ? { ...currentReactions }
      : {};
  if (!cleanEmoji || next[userId] === cleanEmoji) {
    delete next[userId];
  } else {
    next[userId] = cleanEmoji;
  }

  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { reactions: next, needsMigration: true, error: null };

  const { data, error } = await supabase
    .from(table)
    .update({ reactions: next })
    .eq("id", messageId)
    .select("reactions")
    .maybeSingle();

  if (error) {
    return { reactions: next, needsMigration: true, error: null };
  }
  return { reactions: data?.reactions || next, needsMigration: false, error: null };
}

export async function editDirectMessage(messageId, userId, newBody) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !messageId || !userId) {
    return { message: null, error: "Invalid edit request." };
  }
  const cleanBody = String(newBody || "").trim();
  if (!cleanBody) return { message: null, error: "Message cannot be empty." };

  const apiRes = await callMessageManageApi({
    action: "edit",
    messageId,
    newBody: cleanBody,
  });
  if (apiRes.handled) {
    return { message: apiRes.message, error: apiRes.error };
  }

  const editedAt = new Date().toISOString();
  let { data, error } = await supabase
    .from("direct_messages")
    .update({ body: cleanBody, edited_at: editedAt })
    .eq("id", messageId)
    .eq("sender_id", userId)
    .select()
    .maybeSingle();

  if (error && /edited_at/i.test(error.message || "")) {
    const retry = await supabase
      .from("direct_messages")
      .update({ body: cleanBody })
      .eq("id", messageId)
      .eq("sender_id", userId)
      .select()
      .maybeSingle();
    data = retry.data ? { ...retry.data, edited_at: editedAt } : null;
    error = retry.error;
  }

  if (error) return { message: null, error: error.message };
  if (!data) {
    return {
      message: null,
      error: "Could not edit message. Please ensure migration 019 is applied.",
    };
  }
  return { message: data, error: null };
}

export async function deleteMessageForEveryone(messageId, userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !messageId || !userId) {
    return { message: null, error: "Invalid delete request." };
  }

  const apiRes = await callMessageManageApi({
    action: "delete_everyone",
    messageId,
  });
  if (apiRes.handled) {
    return { message: apiRes.message, error: apiRes.error };
  }

  const deletedText = "🚫 This message was deleted";
  let { data, error } = await supabase
    .from("direct_messages")
    .update({
      body: deletedText,
      is_deleted: true,
      attachment_url: null,
      attachment_type: null,
      attachment_name: null,
    })
    .eq("id", messageId)
    .eq("sender_id", userId)
    .select()
    .maybeSingle();

  if (error && /is_deleted|attachment_/i.test(error.message || "")) {
    const retry = await supabase
      .from("direct_messages")
      .update({ body: deletedText })
      .eq("id", messageId)
      .eq("sender_id", userId)
      .select()
      .maybeSingle();
    data = retry.data ? { ...retry.data, is_deleted: true } : null;
    error = retry.error;
  }

  if (error) return { message: null, error: error.message };
  if (!data) {
    return {
      message: null,
      error: "Could not delete for everyone. Please ensure migration 019 is applied.",
    };
  }
  return { message: data, error: null };
}

export async function deleteMessageForMe(messageId, userId, isSender) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !messageId || !userId) return { error: null };

  const col = isSender ? "deleted_for_sender" : "deleted_for_recipient";
  const ownerCol = isSender ? "sender_id" : "recipient_id";

  try {
    const { error } = await supabase
      .from("direct_messages")
      .update({ [col]: true })
      .eq("id", messageId)
      .eq(ownerCol, userId);
    // Non-blocking if migration 019 hasn't been applied yet (client also hides per-user locally)
    if (error && /deleted_for_/i.test(error.message || "")) {
      return { error: null };
    }
    return { error: error?.message || null };
  } catch {
    return { error: null };
  }
}

/* =========================== BLOCK & REPORT IN CHAT =========================== */
export async function fetchBlockedChatUsernames(userId) {
  if (typeof window === "undefined" || !userId) return [];
  let localList = [];
  try {
    const raw = window.localStorage.getItem(`mouau_blocked_users_${userId}`);
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) localList = parsed;
  } catch {}

  const supabase = getSupabaseBrowserClient();
  if (!supabase) return localList;
  try {
    const { data, error } = await supabase
      .from("user_blocks")
      .select("blocked_username")
      .eq("blocker_id", userId);
    if (error || !Array.isArray(data)) return localList;
    const merged = Array.from(
      new Set([
        ...localList,
        ...data.map((r) => String(r.blocked_username || "").toLowerCase()).filter(Boolean),
      ])
    );
    return merged;
  } catch {
    return localList;
  }
}

export async function blockChatUser(userId, blockedUsername, blockedId = null) {
  const clean = String(blockedUsername || "").trim().toLowerCase();
  if (!userId || !clean) return { error: "Invalid user." };

  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(`mouau_blocked_users_${userId}`);
      const prev = raw ? JSON.parse(raw) : [];
      const next = Array.from(new Set([...(Array.isArray(prev) ? prev : []), clean]));
      window.localStorage.setItem(`mouau_blocked_users_${userId}`, JSON.stringify(next));
    } catch {}
  }

  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { error: null };
  try {
    const { error } = await supabase.from("user_blocks").upsert(
      {
        blocker_id: userId,
        blocked_id: blockedId || null,
        blocked_username: clean,
      },
      { onConflict: "blocker_id,blocked_username" }
    );
    if (error && /user_blocks|does not exist/i.test(error.message || "")) {
      return { error: null };
    }
    return { error: error?.message || null };
  } catch {
    return { error: null };
  }
}

export async function unblockChatUser(userId, blockedUsername) {
  const clean = String(blockedUsername || "").trim().toLowerCase();
  if (!userId || !clean) return { error: "Invalid user." };

  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(`mouau_blocked_users_${userId}`);
      const prev = raw ? JSON.parse(raw) : [];
      const next = (Array.isArray(prev) ? prev : []).filter((u) => u !== clean);
      window.localStorage.setItem(`mouau_blocked_users_${userId}`, JSON.stringify(next));
    } catch {}
  }

  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { error: null };
  try {
    const { error } = await supabase
      .from("user_blocks")
      .delete()
      .eq("blocker_id", userId)
      .eq("blocked_username", clean);
    if (error && /user_blocks|does not exist/i.test(error.message || "")) {
      return { error: null };
    }
    return { error: error?.message || null };
  } catch {
    return { error: null };
  }
}

export async function reportChatUser({
  reporterId,
  targetUsername,
  targetName,
  reportedUserId = null,
  reason,
  details = "",
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !reporterId) {
    return { error: "Please log in to submit a report." };
  }
  const { data: sessData } = await supabase.auth.getSession();
  const token = sessData?.session?.access_token;
  if (token) {
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          targetType: "user",
          targetId: String(reportedUserId || targetUsername || targetName || "member"),
          targetTitle: targetName || `@${targetUsername}`,
          reportedUserId,
          reason: String(reason || "Other").slice(0, 120),
          details: String(details || "").trim().slice(0, 500),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) return { error: null };
      if (res.status === 409) return { error: json.error || "Already reported." };
    } catch {}
  }

  let { error } = await supabase.from("reports").insert({
    reporter_id: reporterId,
    target_type: "user",
    target_id: String(targetUsername || targetName || "member"),
    target_title: targetName || `@${targetUsername}`,
    reason: String(reason || "").slice(0, 120),
    details: String(details || "").trim().slice(0, 500) || null,
  });
  if (error && /target_title/i.test(error.message || "")) {
    const retry = await supabase.from("reports").insert({
      reporter_id: reporterId,
      target_type: "user",
      target_id: String(targetUsername || targetName || "member"),
      reason: String(reason || "").slice(0, 120),
      details: String(details || "").trim().slice(0, 500) || null,
    });
    error = retry.error;
  }
  if (error) return { error: error.message };
  return { error: null };
}

export async function markMessageRead(messageId, userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !messageId || !userId) return;
  await supabase
    .from("direct_messages")
    .update({ is_read: true })
    .eq("id", messageId)
    .eq("recipient_id", userId);
}

export async function markViewOnceOpened(messageId, userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !messageId || !userId) return;
  await supabase
    .from("direct_messages")
    .update({ view_once_opened: true, is_read: true })
    .eq("id", messageId)
    .eq("recipient_id", userId);
}

/**
 * Batch-lookup public profile avatars by username so chat list, chat header,
 * and call overlays display real uploaded profile pictures.
 */
export async function fetchPublicAvatarsByUsernames(usernames = []) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return {};

  const cleanList = Array.from(
    new Set(
      usernames
        .map((u) => String(u || "").trim().toLowerCase())
        .filter((u) => u && /^[a-z0-9._-]+$/i.test(u))
    )
  );
  if (cleanList.length === 0) return {};

  try {
    const orFilter = cleanList.map((u) => `username.ilike.${u}`).join(",");
    const { data, error } = await supabase
      .from("public_profiles")
      .select("username, avatar_url, full_name")
      .or(orFilter);

    const map = {};
    if (Array.isArray(data)) {
      for (const row of data) {
        if (row?.username) {
          map[row.username.toLowerCase()] = {
            avatar_url: row.avatar_url || null,
            full_name: row.full_name || null,
          };
        }
      }
    }
    const missing = cleanList.filter((u) => !map[u]);
    if (missing.length > 0) {
      const extra = await fetchLookupProfilesApi({
        mode: "resolve",
        usernames: missing.join(","),
      });
      for (const row of extra) {
        if (row?.username && !map[row.username.toLowerCase()]) {
          map[row.username.toLowerCase()] = {
            avatar_url: row.avatar_url || null,
            full_name: row.full_name || null,
          };
        }
      }
    }
    return map;
  } catch {
    return {};
  }
}

export async function searchPublicProfiles(query, limit = 8) {
  const supabase = getSupabaseBrowserClient();
  const clean = String(query || "").trim().replace(/^@+/, "");
  if (!supabase || clean.length < 2) return [];
  try {
    const apiResults = await fetchLookupProfilesApi({
      mode: "search",
      q: clean,
      limit,
    });
    if (apiResults.length > 0) return apiResults;

    const safe = clean.replace(/[%_,]/g, "");
    if (safe.length < 2) return [];
    const pattern = `%${safe}%`;
    const { data } = await supabase
      .from("public_profiles")
      .select("id, full_name, username, avatar_url, department, kyc_status")
      .or(`username.ilike.${pattern},full_name.ilike.${pattern}`)
      .limit(limit);
    if (Array.isArray(data) && data.length > 0) return data;

    // Fallback broader prefix match for slight spelling mistakes (e.g. eduodubai -> eduofdubai)
    if (safe.length >= 3) {
      const prefix = `${safe.slice(0, 3)}%`;
      const { data: broader } = await supabase
        .from("public_profiles")
        .select("id, full_name, username, avatar_url, department, kyc_status")
        .or(`username.ilike.${prefix},full_name.ilike.${prefix}`)
        .limit(limit);
      return Array.isArray(broader) ? broader : [];
    }
    return [];
  } catch {
    return [];
  }
}

/* =========================== COMMUNITY SETTINGS & EDITING =========================== */
export const COMMUNITY_IMAGE_RULES = {
  allowedTypes: ["image/jpeg", "image/jpg", "image/png", "image/webp"],
  avatarMaxBytes: 3 * 1024 * 1024, // 3 MB
  coverMaxBytes: 5 * 1024 * 1024, // 5 MB
};

export function validateCommunityImageFile(file, kind = "cover") {
  if (!file) return { ok: false, error: "Please select an image file." };
  const mime = String(file.type || "").toLowerCase();
  const isImageExt = /\.(jpe?g|png|webp)$/i.test(file.name || "");
  if (!COMMUNITY_IMAGE_RULES.allowedTypes.includes(mime) && !isImageExt) {
    return {
      ok: false,
      error: "Only JPG, PNG, or WebP images are allowed.",
    };
  }
  const maxBytes =
    kind === "avatar"
      ? COMMUNITY_IMAGE_RULES.avatarMaxBytes
      : COMMUNITY_IMAGE_RULES.coverMaxBytes;
  const maxMbLabel = kind === "avatar" ? "3MB" : "5MB";
  if (file.size > maxBytes) {
    return {
      ok: false,
      error: `Image is too large. Maximum size is ${maxMbLabel}.`,
    };
  }
  return { ok: true, error: null };
}

export async function uploadCommunityImage(userId, file, kind = "cover") {
  const check = validateCommunityImageFile(file, kind);
  if (!check.ok) {
    return { url: null, error: check.error };
  }
  return uploadChatMedia(userId, file, {
    name:
      file.name ||
      (kind === "avatar" ? "community-avatar.jpg" : "community-cover.jpg"),
    fallbackExt: "jpg",
  });
}

async function getAccessTokenForCommunityApi() {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token || null;
}

export async function fetchCommunityManagementState(slug) {
  if (!slug) return { permissions: null, members: [], supportsExtendedFields: true };
  try {
    const token = await getAccessTokenForCommunityApi();
    if (!token) {
      return { permissions: null, members: [], supportsExtendedFields: true };
    }
    const res = await fetch(
      `/api/communities/manage?slug=${encodeURIComponent(slug)}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        permissions: null,
        members: [],
        supportsExtendedFields: true,
        error: data?.error || "Unable to verify community permissions.",
      };
    }
    return data;
  } catch {
    return { permissions: null, members: [], supportsExtendedFields: true };
  }
}

export async function updateCommunityIdentity({
  slug,
  name,
  category,
  description,
  rules,
  avatarUrl,
  coverUrl,
}) {
  try {
    const token = await getAccessTokenForCommunityApi();
    if (!token) {
      return { community: null, error: "Please log in again to save changes." };
    }
    const res = await fetch("/api/communities/manage", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        action: "update_identity",
        slug,
        name,
        category,
        description,
        rules,
        avatarUrl,
        coverUrl,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        community: null,
        error: data?.error || "Could not update community details.",
      };
    }
    return {
      community: data.community || null,
      schemaWarning: data.schemaWarning || null,
      error: null,
    };
  } catch {
    return { community: null, error: "Network error while saving changes." };
  }
}

async function postCommunityManageAction(payload, fallbackError) {
  try {
    const token = await getAccessTokenForCommunityApi();
    if (!token) {
      return { ok: false, error: "Please log in again to continue." };
    }
    const res = await fetch("/api/communities/manage", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: data?.error || fallbackError,
      };
    }
    return { ok: true, data, error: null };
  } catch {
    return { ok: false, error: "Network error while updating community." };
  }
}

export async function toggleCommunityPostPin({ slug, postId, pin }) {
  const res = await postCommunityManageAction(
    { action: "toggle_pin_post", slug, postId, pin },
    "Could not update pin status."
  );
  if (!res.ok) return { ok: false, error: res.error };
  broadcastCommunityFeedUpdate(slug, { kind: "pin_toggle", postId });
  return {
    ok: true,
    isPinned: Boolean(res.data?.isPinned),
    pinnedAt: res.data?.pinnedAt || null,
    pinnedPostIds: Array.isArray(res.data?.pinnedPostIds)
      ? res.data.pinnedPostIds
      : undefined,
    community: res.data?.community || null,
    error: null,
  };
}

export async function deleteCommunityPostViaApi({ slug, postId }) {
  const res = await postCommunityManageAction(
    { action: "delete_post", slug, postId },
    "Could not delete post."
  );
  if (!res.ok) {
    return { ok: false, status: res.status, error: res.error };
  }
  broadcastCommunityFeedUpdate(slug, { kind: "post_delete", postId });
  return {
    ok: true,
    community: res.data?.community || null,
    error: null,
  };
}

export async function setCommunityAdminEditPermission({
  slug,
  targetUserId,
  targetUsername,
  authorized,
}) {
  const res = await postCommunityManageAction(
    {
      action: "set_admin_edit_permission",
      slug,
      targetUserId,
      targetUsername,
      authorized,
    },
    "Could not update admin edit permission."
  );
  if (!res.ok) {
    return { ok: false, error: res.error };
  }
  return {
    ok: true,
    authorizedAdminIds: res.data?.authorizedAdminIds || [],
    error: null,
  };
}
