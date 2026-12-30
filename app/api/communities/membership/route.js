import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { requireAuthenticatedUser } from "@/lib/server/adminAuth";
import { getServiceClient } from "@/lib/server/datingPayments";
import {
  encodeFallbackLatestPostPreview,
  extractCommunityMeta,
  reconcileCommunityMemberIds,
} from "@/lib/utils/communityMeta";

export const dynamic = "force-dynamic";

function createUserTokenClient(token) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon || !token) return null;
  return createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

function isPermissionDeniedError(err) {
  if (!err) return false;
  return /permission denied|42501/i.test(`${err.message || ""} ${err.code || ""}`);
}

export async function POST(request) {
  const service = getServiceClient();
  const auth = await requireAuthenticatedUser(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const caller = auth.user;
  const userClient = createUserTokenClient(auth.token);

  if (!service && !userClient) {
    return NextResponse.json(
      { error: "Membership sync service unavailable." },
      { status: 503 }
    );
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const slug = String(body.slug || "").trim();
  const mode = String(body.mode || "toggle").trim().toLowerCase();
  if (!slug || !["join", "leave", "toggle"].includes(mode)) {
    return NextResponse.json(
      { error: "Valid community slug and mode are required." },
      { status: 400 }
    );
  }

  const dbForPublic = service || userClient;
  if (service) {
    const { data: profile } = await service
      .from("profiles")
      .select("account_status, suspended_until")
      .eq("id", caller.id)
      .maybeSingle();

    const accStatus = String(profile?.account_status || "active").toLowerCase();
    if (accStatus === "banned" || accStatus === "deleted") {
      return NextResponse.json(
        { error: "Your account cannot modify community memberships." },
        { status: 403 }
      );
    }
    if (accStatus === "suspended") {
      const untilMs = profile?.suspended_until
        ? new Date(profile.suspended_until).getTime()
        : 0;
      if (!Number.isFinite(untilMs) || untilMs > Date.now()) {
        return NextResponse.json(
          { error: "Suspended accounts cannot join or leave communities." },
          { status: 403 }
        );
      }
    }
  }

  const { data: community, error: commErr } = await dbForPublic
    .from("communities")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();

  if (commErr) {
    return NextResponse.json(
      { error: commErr.message || "Could not load community." },
      { status: 500 }
    );
  }
  if (!community) {
    return NextResponse.json({ error: "Community not found." }, { status: 404 });
  }

  if (!community.is_public && community.admin_id !== caller.id) {
    return NextResponse.json(
      { error: "This community is private." },
      { status: 403 }
    );
  }

  // Check existing membership (fall back to caller's authenticated client if service_role lacks grant on community_memberships)
  let membershipClient = service || userClient;
  let existing = null;
  let existingErr = null;

  const firstLookup = await membershipClient
    .from("community_memberships")
    .select("id")
    .eq("user_id", caller.id)
    .eq("community_slug", slug)
    .maybeSingle();

  existing = firstLookup.data;
  existingErr = firstLookup.error;

  if (existingErr && isPermissionDeniedError(existingErr) && userClient && membershipClient !== userClient) {
    membershipClient = userClient;
    const retryLookup = await membershipClient
      .from("community_memberships")
      .select("id")
      .eq("user_id", caller.id)
      .eq("community_slug", slug)
      .maybeSingle();
    existing = retryLookup.data;
    existingErr = retryLookup.error;
  }

  if (existingErr) {
    return NextResponse.json(
      { error: existingErr.message || "Could not verify community membership." },
      { status: 400 }
    );
  }

  const shouldJoin =
    mode === "join" ? true : mode === "leave" ? false : !Boolean(existing);

  let nextIsMember = Boolean(existing);
  let delta = 0;
  const communityName = String(body.communityName || community.name || slug).trim();

  if (shouldJoin && !existing) {
    const isOwner = Boolean(community.admin_id === caller.id);
    const insertPayload = {
      user_id: caller.id,
      community_slug: slug,
      community_name: communityName,
      role: isOwner ? "admin" : "member",
    };
    let { error: insErr } = await membershipClient
      .from("community_memberships")
      .insert(insertPayload);
    if (insErr && isPermissionDeniedError(insErr) && userClient && membershipClient !== userClient) {
      membershipClient = userClient;
      const retryIns = await membershipClient
        .from("community_memberships")
        .insert(insertPayload);
      insErr = retryIns.error;
    }
    if (insErr) {
      return NextResponse.json(
        { error: insErr.message || "Could not join community." },
        { status: 400 }
      );
    }
    nextIsMember = true;
    delta = 1;
    try {
      await (service || userClient).from("account_activities").insert({
        user_id: caller.id,
        event_type: "joined_community",
        description: `Joined community ${communityName}`,
      });
    } catch {}
  } else if (!shouldJoin && existing) {
    let { error: delErr } = await membershipClient
      .from("community_memberships")
      .delete()
      .eq("id", existing.id)
      .eq("user_id", caller.id);
    if (delErr && isPermissionDeniedError(delErr) && userClient && membershipClient !== userClient) {
      membershipClient = userClient;
      const retryDel = await membershipClient
        .from("community_memberships")
        .delete()
        .eq("id", existing.id)
        .eq("user_id", caller.id);
      delErr = retryDel.error;
    }
    if (delErr) {
      return NextResponse.json(
        { error: delErr.message || "Could not leave community." },
        { status: 400 }
      );
    }
    nextIsMember = false;
    delta = -1;
    try {
      await (service || userClient).from("account_activities").insert({
        user_id: caller.id,
        event_type: "left_community",
        description: `Left community ${communityName}`,
      });
    } catch {}
  }

  let nextMemberCount = null;
  if (service) {
    const { data: memRows, error: rowsErr } = await service
      .from("community_memberships")
      .select("user_id")
      .eq("community_slug", slug)
      .limit(5000);

    const serverRows = !rowsErr && Array.isArray(memRows) ? memRows : null;
    const reconciled = reconcileCommunityMemberIds(community, {
      membershipRows: serverRows,
      callerId: caller.id,
      callerIsMember: nextIsMember,
    });
    nextMemberCount = reconciled.memberCount;

    const { isMeta, meta } = extractCommunityMeta(community.latest_post_preview);
    const nextPreview = encodeFallbackLatestPostPreview(
      community.latest_post_preview,
      {
        avatarUrl: isMeta ? meta?.avatar_url || null : null,
        rules: isMeta ? meta?.rules || null : null,
        memberIds: reconciled.memberIds,
      }
    );

    const { error: updateCommErr } = await service
      .from("communities")
      .update({
        member_count: nextMemberCount,
        latest_post_preview: nextPreview,
      })
      .eq("slug", slug);

    if (updateCommErr) {
      await service
        .from("communities")
        .update({ member_count: nextMemberCount })
        .eq("slug", slug);
    }
  }

  try {
    revalidatePath("/communities");
    revalidatePath(`/communities/${slug}`);
    revalidatePath("/dashboard/communities");
  } catch {}

  return NextResponse.json({
    ok: true,
    isMember: nextIsMember,
    memberCount: nextMemberCount,
  });
}
