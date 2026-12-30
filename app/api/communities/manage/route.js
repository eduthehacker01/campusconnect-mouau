import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { requireAuthenticatedUser } from "@/lib/server/adminAuth";
import { getServiceClient } from "@/lib/server/datingPayments";

function createUserTokenClient(token) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon || !token) return null;
  return createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}
import {
  encodeFallbackLatestPostPreview,
  extractCommunityMeta,
  hydrateCommunityRow,
  reconcileCommunityMemberIds,
} from "@/lib/utils/communityMeta";

export const dynamic = "force-dynamic";

const MIN_NAME_LENGTH = 3;
const MAX_NAME_LENGTH = 100;
const MIN_CATEGORY_LENGTH = 2;
const MAX_CATEGORY_LENGTH = 60;
const MIN_DESC_LENGTH = 10;
const MAX_DESC_LENGTH = 1200;
const MAX_RULES_LENGTH = 1500;

function isValidSupabaseImageUrl(value) {
  if (value === null || value === "") return true;
  if (typeof value !== "string" || value.length > 600) return false;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const expectedBase = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (expectedBase) {
      const baseOrigin = new URL(expectedBase).origin;
      if (parsed.origin !== baseOrigin) return false;
    }
    return parsed.pathname.includes("/storage/v1/object/public/");
  } catch {
    return false;
  }
}

async function ensureActiveUser(service, userId) {
  const { data: profile, error } = await service
    .from("profiles")
    .select("id, full_name, username, account_status, suspended_until")
    .eq("id", userId)
    .maybeSingle();

  if (error || !profile) {
    return { profile: null, error: null };
  }

  const status = String(profile.account_status || "active").toLowerCase();
  if (status === "banned" || status === "deleted") {
    return {
      profile,
      error: "Your account is restricted from managing communities.",
      status: 403,
    };
  }
  if (status === "suspended") {
    const untilMs = profile.suspended_until
      ? new Date(profile.suspended_until).getTime()
      : 0;
    if (!Number.isFinite(untilMs) || untilMs > Date.now()) {
      return {
        profile,
        error: "Suspended accounts cannot edit community settings.",
        status: 403,
      };
    }
  }
  return { profile, error: null };
}

function getPermissionContext(community, callerId, membershipRole = null) {
  const isOwner = Boolean(callerId && community?.admin_id === callerId);
  const authIds = Array.isArray(community?.authorized_admin_ids)
    ? community.authorized_admin_ids.map((id) => String(id))
    : [];
  const isAuthorizedAdmin = Boolean(
    callerId && !isOwner && authIds.includes(String(callerId))
  );
  // Moderators and ordinary members cannot change community identity unless explicitly authorised by owner
  const canEdit = Boolean(isOwner || isAuthorizedAdmin);
  const canManageAdmins = isOwner;

  let roleLabel = membershipRole || "visitor";
  if (isOwner) roleLabel = "owner";
  else if (isAuthorizedAdmin) roleLabel = "authorized_admin";

  return {
    isOwner,
    isAuthorizedAdmin,
    canEdit,
    canManageAdmins,
    roleLabel,
    authIds,
  };
}

export async function GET(request) {
  const service = getServiceClient();
  if (!service) {
    return NextResponse.json(
      { error: "Community management service is not configured." },
      { status: 503 }
    );
  }

  const auth = await requireAuthenticatedUser(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const caller = auth.user;

  const accountCheck = await ensureActiveUser(service, caller.id);
  if (accountCheck.error) {
    return NextResponse.json(
      { error: accountCheck.error },
      { status: accountCheck.status || 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const slug = String(searchParams.get("slug") || "").trim();
  if (!slug) {
    return NextResponse.json({ error: "Community slug is required." }, { status: 400 });
  }

  const { data: community, error: commErr } = await service
    .from("communities")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();

  if (commErr || !community) {
    return NextResponse.json({ error: "Community not found." }, { status: 404 });
  }

  const [callerMemRes, allMemberRowsRes] = await Promise.all([
    service
      .from("community_memberships")
      .select("role")
      .eq("community_slug", slug)
      .eq("user_id", caller.id)
      .maybeSingle(),
    service
      .from("community_memberships")
      .select("user_id, role, created_at")
      .eq("community_slug", slug)
      .order("created_at", { ascending: true })
      .limit(5000),
  ]);

  let callerMembership = callerMemRes?.data || null;
  if (callerMemRes?.error && /permission denied|42501/i.test(callerMemRes.error.message || "")) {
    const userClient = createUserTokenClient(auth.token);
    if (userClient) {
      const retryCaller = await userClient
        .from("community_memberships")
        .select("role")
        .eq("community_slug", slug)
        .eq("user_id", caller.id)
        .maybeSingle();
      callerMembership = retryCaller?.data || null;
    }
  }

  const serverMemberRows =
    !allMemberRowsRes?.error && Array.isArray(allMemberRowsRes?.data)
      ? allMemberRowsRes.data
      : null;

  const reconciled = reconcileCommunityMemberIds(community, {
    membershipRows: serverMemberRows,
    callerId: caller.id,
    callerIsMember: Boolean(callerMembership),
  });
  const liveMemberCount = reconciled.memberCount;

  if (reconciled.changed || liveMemberCount !== Number(community.member_count || 0)) {
    const { isMeta, meta } = extractCommunityMeta(community.latest_post_preview);
    const nextPreview = encodeFallbackLatestPostPreview(
      community.latest_post_preview,
      {
        avatarUrl: isMeta ? meta?.avatar_url || null : null,
        rules: isMeta ? meta?.rules || null : null,
        memberIds: reconciled.memberIds,
      }
    );
    service
      .from("communities")
      .update({
        member_count: liveMemberCount,
        latest_post_preview: nextPreview,
      })
      .eq("id", community.id)
      .then(
        () => {},
        () => {}
      );
  }

  const ctx = getPermissionContext(
    community,
    caller.id,
    callerMembership?.role || null
  );

  let members = [];
  if (ctx.isOwner) {
    const memRows = serverMemberRows || [];

    const memberIds = Array.from(
      new Set([
        ...reconciled.memberIds,
        ...ctx.authIds,
      ].filter(Boolean))
    );

    const profileMap = new Map();
    if (memberIds.length > 0) {
      const { data: profs } = await service
        .from("public_profiles")
        .select("id, full_name, username, avatar_url")
        .in("id", memberIds);
      if (Array.isArray(profs)) {
        for (const p of profs) {
          if (p?.id) profileMap.set(String(p.id), p);
        }
      }
    }

    const memById = new Map(
      (memRows || []).map((m) => [String(m.user_id), m])
    );

    members = memberIds
      .filter((id) => String(id) !== String(community.admin_id))
      .map((id) => {
        const sid = String(id);
        const prof = profileMap.get(sid);
        const mem = memById.get(sid);
        return {
          userId: sid,
          fullName: prof?.full_name || "MOUAU Member",
          username: prof?.username || null,
          avatarUrl: prof?.avatar_url || null,
          role: mem?.role || "member",
          isAuthorizedAdmin: ctx.authIds.includes(sid),
        };
      });
  }

  return NextResponse.json({
    permissions: {
      isOwner: ctx.isOwner,
      isAuthorizedAdmin: ctx.isAuthorizedAdmin,
      canEdit: ctx.canEdit,
      canManageAdmins: ctx.canManageAdmins,
      roleLabel: ctx.roleLabel,
    },
    members,
    memberCount: liveMemberCount,
    supportsExtendedFields: Object.prototype.hasOwnProperty.call(
      community,
      "authorized_admin_ids"
    ),
  });
}

export async function POST(request) {
  const service = getServiceClient();
  if (!service) {
    return NextResponse.json(
      { error: "Community management service is not configured." },
      { status: 503 }
    );
  }

  const auth = await requireAuthenticatedUser(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const caller = auth.user;

  const accountCheck = await ensureActiveUser(service, caller.id);
  if (accountCheck.error) {
    return NextResponse.json(
      { error: accountCheck.error },
      { status: accountCheck.status || 403 }
    );
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const action = String(body.action || "").trim();
  const slug = String(body.slug || "").trim();
  if (!slug) {
    return NextResponse.json({ error: "Community slug is required." }, { status: 400 });
  }

  const { data: existing, error: fetchErr } = await service
    .from("communities")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();

  if (fetchErr || !existing) {
    return NextResponse.json({ error: "Community not found." }, { status: 404 });
  }

  const ctx = getPermissionContext(existing, caller.id);

  if (action === "update_identity") {
    if (!ctx.canEdit) {
      return NextResponse.json(
        {
          error:
            "Only the community owner or an owner-authorised community admin can edit this community.",
        },
        { status: 403 }
      );
    }

    const hydratedExisting = hydrateCommunityRow(existing);
    const cleanName = String(body.name ?? hydratedExisting.name ?? "").trim();
    const cleanCategory = String(
      body.category ?? hydratedExisting.category ?? ""
    ).trim();
    const cleanDescription = String(
      body.description ?? hydratedExisting.description ?? ""
    ).trim();
    const cleanRulesRaw =
      body.rules === undefined
        ? hydratedExisting.rules || ""
        : String(body.rules || "");
    const cleanRules = cleanRulesRaw.trim() ? cleanRulesRaw.trim() : null;
    const nextCoverUrl =
      body.coverUrl === undefined
        ? hydratedExisting.image_url || null
        : body.coverUrl
        ? String(body.coverUrl).trim()
        : null;
    const nextAvatarUrl =
      body.avatarUrl === undefined
        ? hydratedExisting.avatar_url || null
        : body.avatarUrl
        ? String(body.avatarUrl).trim()
        : null;

    if (cleanName.length < MIN_NAME_LENGTH || cleanName.length > MAX_NAME_LENGTH) {
      return NextResponse.json(
        {
          error: `Community name must be between ${MIN_NAME_LENGTH} and ${MAX_NAME_LENGTH} characters.`,
        },
        { status: 400 }
      );
    }
    if (
      cleanCategory.length < MIN_CATEGORY_LENGTH ||
      cleanCategory.length > MAX_CATEGORY_LENGTH
    ) {
      return NextResponse.json(
        {
          error: `Community category must be between ${MIN_CATEGORY_LENGTH} and ${MAX_CATEGORY_LENGTH} characters.`,
        },
        { status: 400 }
      );
    }
    if (
      cleanDescription.length < MIN_DESC_LENGTH ||
      cleanDescription.length > MAX_DESC_LENGTH
    ) {
      return NextResponse.json(
        {
          error: `Community description must be between ${MIN_DESC_LENGTH} and ${MAX_DESC_LENGTH} characters.`,
        },
        { status: 400 }
      );
    }
    if (cleanRules && cleanRules.length > MAX_RULES_LENGTH) {
      return NextResponse.json(
        {
          error: `Community rules must be ${MAX_RULES_LENGTH} characters or fewer.`,
        },
        { status: 400 }
      );
    }
    if (!isValidSupabaseImageUrl(nextCoverUrl)) {
      return NextResponse.json(
        { error: "Invalid community cover photo URL." },
        { status: 400 }
      );
    }
    if (!isValidSupabaseImageUrl(nextAvatarUrl)) {
      return NextResponse.json(
        { error: "Invalid community profile picture URL." },
        { status: 400 }
      );
    }

    const updatePayload = {
      name: cleanName,
      category: cleanCategory,
      description: cleanDescription,
      rules: cleanRules,
      image_url: nextCoverUrl,
      avatar_url: nextAvatarUrl,
      // Restore plain pinned topic text when native columns exist (preserving any fallback pinned post IDs or member IDs)
      latest_post_preview: encodeFallbackLatestPostPreview(
        existing.latest_post_preview,
        {
          avatarUrl: null,
          rules: null,
          pinnedPostIds: hydratedExisting.pinned_post_ids,
        }
      ),
    };

    let { data: updated, error: updateErr } = await service
      .from("communities")
      .update(updatePayload)
      .eq("id", existing.id)
      .select("*")
      .single();

    if (
      updateErr &&
      /avatar_url|rules|schema cache|42703/i.test(
        `${updateErr.message || ""} ${updateErr.code || ""}`
      )
    ) {
      // Seamless fallback when migration 068 columns are not yet applied in Postgres:
      // save name, category, description, cover photo natively and encode avatar_url + rules
      // transparently inside latest_post_preview (hydrated cleanly on read).
      const fallbackPayload = {
        name: cleanName,
        category: cleanCategory,
        description: cleanDescription,
        image_url: nextCoverUrl,
        latest_post_preview: encodeFallbackLatestPostPreview(
          existing.latest_post_preview,
          { avatarUrl: nextAvatarUrl, rules: cleanRules }
        ),
      };
      const retry = await service
        .from("communities")
        .update(fallbackPayload)
        .eq("id", existing.id)
        .select("*")
        .single();
      updated = retry.data;
      updateErr = retry.error;
    }

    if (updateErr || !updated) {
      return NextResponse.json(
        { error: updateErr?.message || "Could not update community details." },
        { status: 500 }
      );
    }

    const hydratedUpdated = hydrateCommunityRow(updated);

    // Preserve all existing memberships and posts; keep display names in sync without changing IDs or slugs
    if (cleanName !== existing.name) {
      await service
        .from("community_memberships")
        .update({ community_name: cleanName })
        .eq("community_slug", existing.slug);
    }

    try {
      await service.from("account_activities").insert({
        user_id: caller.id,
        event_type: "community_edited",
        description: `Updated community ${hydratedUpdated.name}`,
        metadata: {
          community_id: hydratedUpdated.id,
          community_slug: hydratedUpdated.slug,
          edited_by_role: ctx.isOwner ? "owner" : "authorized_admin",
        },
      });
    } catch {}

    revalidatePath("/communities");
    revalidatePath(`/communities/${existing.slug}`);
    revalidatePath("/dashboard/communities");

    return NextResponse.json({ community: hydratedUpdated });
  }

  if (action === "set_admin_edit_permission") {
    if (!ctx.canManageAdmins) {
      return NextResponse.json(
        { error: "Only the community owner can manage admin edit permissions." },
        { status: 403 }
      );
    }

    if (
      !Object.prototype.hasOwnProperty.call(existing, "authorized_admin_ids")
    ) {
      return NextResponse.json(
        {
          error:
            "Please apply supabase/migrations/068_community_edit_and_permissions.sql first to manage owner-authorised community admins.",
        },
        { status: 400 }
      );
    }

    const authorize = Boolean(body.authorized);
    let targetUserId = body.targetUserId ? String(body.targetUserId).trim() : "";
    const targetUsername = body.targetUsername
      ? String(body.targetUsername).trim().replace(/^@+/, "")
      : "";

    if (!targetUserId && targetUsername) {
      const { data: prof } = await service
        .from("public_profiles")
        .select("id")
        .ilike("username", targetUsername)
        .maybeSingle();
      if (prof?.id) targetUserId = String(prof.id);
    }

    if (!targetUserId) {
      return NextResponse.json(
        { error: "Member could not be found. Check their @username and try again." },
        { status: 404 }
      );
    }

    if (targetUserId === String(existing.admin_id)) {
      return NextResponse.json(
        { error: "The community owner already has full editing permission." },
        { status: 400 }
      );
    }

    if (authorize) {
      const { data: mem } = await service
        .from("community_memberships")
        .select("id")
        .eq("community_slug", existing.slug)
        .eq("user_id", targetUserId)
        .maybeSingle();
      if (!mem) {
        return NextResponse.json(
          {
            error:
              "This user must join the community first before you can authorise them as a community admin.",
          },
          { status: 400 }
        );
      }
    }

    const currentSet = new Set(ctx.authIds);
    if (authorize) currentSet.add(targetUserId);
    else currentSet.delete(targetUserId);
    const nextAuthIds = Array.from(currentSet);

    const { error: updErr } = await service
      .from("communities")
      .update({ authorized_admin_ids: nextAuthIds })
      .eq("id", existing.id);

    if (updErr) {
      return NextResponse.json(
        { error: updErr.message || "Could not update admin edit permission." },
        { status: 500 }
      );
    }

    await service
      .from("community_memberships")
      .update({ role: authorize ? "admin" : "member" })
      .eq("community_slug", existing.slug)
      .eq("user_id", targetUserId);

    try {
      await service.from("account_activities").insert({
        user_id: caller.id,
        event_type: authorize
          ? "community_admin_authorized"
          : "community_admin_revoked",
        description: `${
          authorize ? "Authorised" : "Revoked"
        } community edit permission in ${existing.name}`,
        metadata: {
          community_id: existing.id,
          community_slug: existing.slug,
          target_user_id: targetUserId,
        },
      });
    } catch {}

    revalidatePath(`/communities/${existing.slug}`);

    return NextResponse.json({
      ok: true,
      authorizedAdminIds: nextAuthIds,
    });
  }

  if (action === "toggle_pin_post") {
    if (!ctx.canEdit) {
      return NextResponse.json(
        {
          error:
            "Only the community owner or an owner-authorised community admin can pin or unpin posts.",
        },
        { status: 403 }
      );
    }

    const postId = String(body.postId || "").trim();
    if (!postId) {
      return NextResponse.json(
        { error: "Post ID is required." },
        { status: 400 }
      );
    }

    const { data: targetPost, error: postErr } = await service
      .from("community_posts")
      .select("*")
      .eq("id", postId)
      .eq("community_slug", existing.slug)
      .maybeSingle();

    if (postErr || !targetPost) {
      return NextResponse.json(
        { error: "Discussion post not found in this community." },
        { status: 404 }
      );
    }

    const hydratedExisting = hydrateCommunityRow(existing);
    const currentFallbackPins = Array.isArray(hydratedExisting.pinned_post_ids)
      ? hydratedExisting.pinned_post_ids
      : [];
    const currentlyPinned =
      Boolean(targetPost.is_pinned) || currentFallbackPins.includes(postId);
    const nextPinned =
      typeof body.pin === "boolean" ? body.pin : !currentlyPinned;
    const pinnedAt = nextPinned ? new Date().toISOString() : null;

    let savedNative = false;
    const { error: nativePinErr } = await service
      .from("community_posts")
      .update({
        is_pinned: nextPinned,
        pinned_at: pinnedAt,
        pinned_by: nextPinned ? caller.id : null,
      })
      .eq("id", postId)
      .eq("community_slug", existing.slug);

    if (!nativePinErr) {
      savedNative = true;
    } else if (
      !/is_pinned|pinned_at|pinned_by|schema cache|42703/i.test(
        `${nativePinErr.message || ""} ${nativePinErr.code || ""}`
      )
    ) {
      return NextResponse.json(
        { error: nativePinErr.message || "Could not update pin status." },
        { status: 500 }
      );
    }

    const nextFallbackPins = nextPinned
      ? [postId, ...currentFallbackPins.filter((id) => id !== postId)].slice(0, 5)
      : currentFallbackPins.filter((id) => id !== postId);

    const { isMeta, meta } = extractCommunityMeta(existing.latest_post_preview);
    const nextPreview = encodeFallbackLatestPostPreview(
      existing.latest_post_preview,
      {
        avatarUrl: isMeta ? meta?.avatar_url || null : null,
        rules: isMeta ? meta?.rules || null : null,
        pinnedPostIds: nextFallbackPins,
      }
    );

    const { data: updatedCommunity } = await service
      .from("communities")
      .update({ latest_post_preview: nextPreview })
      .eq("id", existing.id)
      .select("*")
      .maybeSingle();

    try {
      await service.from("account_activities").insert({
        user_id: caller.id,
        event_type: nextPinned
          ? "community_post_pinned"
          : "community_post_unpinned",
        description: `${nextPinned ? "Pinned" : "Unpinned"} a post in ${existing.name}`,
        metadata: {
          community_id: existing.id,
          community_slug: existing.slug,
          post_id: postId,
          by_role: ctx.isOwner ? "owner" : "authorized_admin",
        },
      });
    } catch {}

    revalidatePath(`/communities/${existing.slug}`);

    return NextResponse.json({
      ok: true,
      postId,
      isPinned: nextPinned,
      pinnedAt,
      savedNative,
      pinnedPostIds: nextFallbackPins,
      community: updatedCommunity ? hydrateCommunityRow(updatedCommunity) : undefined,
    });
  }

  if (action === "delete_post") {
    const postId = String(body.postId || "").trim();
    if (!postId) {
      return NextResponse.json(
        { error: "Post ID is required." },
        { status: 400 }
      );
    }

    const { data: targetPost, error: postErr } = await service
      .from("community_posts")
      .select("id, author_id, community_slug, title")
      .eq("id", postId)
      .eq("community_slug", existing.slug)
      .maybeSingle();

    if (postErr || !targetPost) {
      return NextResponse.json(
        { error: "Discussion post not found in this community." },
        { status: 404 }
      );
    }

    const isPostAuthor = Boolean(targetPost.author_id === caller.id);
    if (!isPostAuthor && !ctx.canEdit) {
      return NextResponse.json(
        {
          error:
            "Only the post author, community owner, or an owner-authorised admin can delete this post.",
        },
        { status: 403 }
      );
    }

    const { error: delErr } = await service
      .from("community_posts")
      .delete()
      .eq("id", postId)
      .eq("community_slug", existing.slug);

    if (delErr) {
      return NextResponse.json(
        { error: delErr.message || "Could not delete post." },
        { status: 500 }
      );
    }

    const hydratedExisting = hydrateCommunityRow(existing);
    const currentFallbackPins = Array.isArray(hydratedExisting.pinned_post_ids)
      ? hydratedExisting.pinned_post_ids
      : [];
    let updatedCommunity = null;

    if (currentFallbackPins.includes(postId)) {
      const nextFallbackPins = currentFallbackPins.filter((id) => id !== postId);
      const { isMeta, meta } = extractCommunityMeta(existing.latest_post_preview);
      const nextPreview = encodeFallbackLatestPostPreview(
        existing.latest_post_preview,
        {
          avatarUrl: isMeta ? meta?.avatar_url || null : null,
          rules: isMeta ? meta?.rules || null : null,
          pinnedPostIds: nextFallbackPins,
        }
      );
      const { data: patchedComm } = await service
        .from("communities")
        .update({ latest_post_preview: nextPreview })
        .eq("id", existing.id)
        .select("*")
        .maybeSingle();
      if (patchedComm) updatedCommunity = hydrateCommunityRow(patchedComm);
    }

    if (!isPostAuthor) {
      try {
        await service.from("account_activities").insert({
          user_id: caller.id,
          event_type: "community_post_deleted",
          description: `Removed a member post from ${existing.name}`,
          metadata: {
            community_id: existing.id,
            community_slug: existing.slug,
            post_id: postId,
            post_author_id: targetPost.author_id,
            by_role: ctx.isOwner ? "owner" : "authorized_admin",
          },
        });
      } catch {}
    }

    revalidatePath(`/communities/${existing.slug}`);

    return NextResponse.json({
      ok: true,
      postId,
      community: updatedCommunity || undefined,
    });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
