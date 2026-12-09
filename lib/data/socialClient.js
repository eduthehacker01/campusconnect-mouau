import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { logAccountActivity } from "@/lib/data/profileClient";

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
  return error || !Array.isArray(data) ? [] : data;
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

  const { count } = await supabase
    .from("community_memberships")
    .select("*", { count: "exact", head: true })
    .eq("community_slug", communitySlug);

  let isMember = false;
  if (userId) {
    const { data } = await supabase
      .from("community_memberships")
      .select("id")
      .eq("user_id", userId)
      .eq("community_slug", communitySlug)
      .maybeSingle();
    isMember = Boolean(data);
  }

  return { isMember, extraMembers: count || 0 };
}

export async function toggleCommunityMembership(userId, communitySlug, communityName) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !communitySlug) {
    return { isMember: false, error: "Unable to update membership." };
  }

  const { data: existing } = await supabase
    .from("community_memberships")
    .select("id")
    .eq("user_id", userId)
    .eq("community_slug", communitySlug)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("community_memberships")
      .delete()
      .eq("id", existing.id);
    if (error) return { isMember: true, error: error.message };
    await logAccountActivity(
      userId,
      "left_community",
      `Left community ${communityName || communitySlug}`
    );
    return { isMember: false, error: null };
  }

  const { error } = await supabase.from("community_memberships").insert({
    user_id: userId,
    community_slug: communitySlug,
    community_name: communityName || communitySlug,
  });
  if (error) return { isMember: false, error: error.message };

  await logAccountActivity(
    userId,
    "joined_community",
    `Joined community ${communityName || communitySlug}`
  );
  return { isMember: true, error: null };
}

export async function fetchUserCommunities(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return [];
  const { data, error } = await supabase
    .from("community_memberships")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  return error || !Array.isArray(data) ? [] : data;
}

/* =========================== POSTS, LIKES & COMMENTS =========================== */
export async function fetchCommunityPosts(communitySlug) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !communitySlug) return [];
  const { data, error } = await supabase
    .from("community_posts")
    .select("*")
    .eq("community_slug", communitySlug)
    .order("created_at", { ascending: false })
    .limit(50);
  return error || !Array.isArray(data) ? [] : data;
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

export async function createCommunityPost({
  userId,
  authorName,
  authorUsername,
  authorAvatarUrl,
  communitySlug,
  communityName,
  title,
  content,
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) {
    return { post: null, error: "Please log in to publish a post." };
  }
  const cleanContent = content.trim();
  if (cleanContent.length < 4) {
    return { post: null, error: "Post content must be at least 4 characters." };
  }

  const { data, error } = await supabase
    .from("community_posts")
    .insert({
      community_slug: communitySlug,
      community_name: communityName,
      author_id: userId,
      author_name: authorName || "MOUAU Member",
      author_username: authorUsername || null,
      author_avatar_url: authorAvatarUrl || null,
      title: title?.trim() || null,
      content: cleanContent,
    })
    .select()
    .single();

  if (error) return { post: null, error: error.message };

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

export async function togglePostLike(postId, userId) {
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
    return { liked: false, error: null };
  }

  const { error } = await supabase.from("community_post_likes").insert({
    post_id: postId,
    user_id: userId,
  });
  if (error) return { liked: false, error: error.message };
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
  return error || !Array.isArray(data) ? [] : data;
}

export async function addPostComment({
  postId,
  userId,
  authorName,
  authorUsername,
  content,
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return { comment: null, error: "Please log in to comment." };
  const clean = content.trim();
  if (clean.length < 2) return { comment: null, error: "Comment cannot be empty." };

  const { data, error } = await supabase
    .from("community_post_comments")
    .insert({
      post_id: postId,
      author_id: userId,
      author_name: authorName || "MOUAU Member",
      author_username: authorUsername || null,
      content: clean,
    })
    .select()
    .single();

  if (error) return { comment: null, error: error.message };
  return { comment: data, error: null };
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
    if (pub?.id) resolvedRecipientId = pub.id;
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
    return { handled: true, message: json.message || null, error: null };
  } catch {
    return { handled: false };
  }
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
  reason,
  details = "",
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !reporterId) {
    return { error: "Please log in to submit a report." };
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

    if (error || !Array.isArray(data)) return {};

    const map = {};
    for (const row of data) {
      if (row?.username) {
        map[row.username.toLowerCase()] = {
          avatar_url: row.avatar_url || null,
          full_name: row.full_name || null,
        };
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
