import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAuthenticatedUser } from "@/lib/server/adminAuth";
import { getServiceClient } from "@/lib/server/datingPayments";

export const dynamic = "force-dynamic";

async function syncExactMemberCount(service, slug) {
  const { count, error } = await service
    .from("community_memberships")
    .select("*", { count: "exact", head: true })
    .eq("community_slug", slug);

  if (error || typeof count !== "number") return null;

  await service
    .from("communities")
    .update({ member_count: count })
    .eq("slug", slug);

  return count;
}

export async function POST(request) {
  const service = getServiceClient();
  if (!service) {
    return NextResponse.json(
      { error: "Membership sync service unavailable." },
      { status: 503 }
    );
  }

  const auth = await requireAuthenticatedUser(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const caller = auth.user;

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

  const { data: community, error: commErr } = await service
    .from("communities")
    .select("id, slug, name, admin_id, is_public")
    .eq("slug", slug)
    .maybeSingle();

  if (commErr || !community) {
    return NextResponse.json({ error: "Community not found." }, { status: 404 });
  }

  if (!community.is_public && community.admin_id !== caller.id) {
    return NextResponse.json(
      { error: "This community is private." },
      { status: 403 }
    );
  }

  const { data: existing } = await service
    .from("community_memberships")
    .select("id")
    .eq("user_id", caller.id)
    .eq("community_slug", slug)
    .maybeSingle();

  const shouldJoin =
    mode === "join" ? true : mode === "leave" ? false : !Boolean(existing);

  let nextIsMember = Boolean(existing);
  const communityName = String(body.communityName || community.name || slug).trim();

  if (shouldJoin && !existing) {
    const isOwner = Boolean(community.admin_id === caller.id);
    const { error: insErr } = await service
      .from("community_memberships")
      .insert({
        user_id: caller.id,
        community_slug: slug,
        community_name: communityName,
        role: isOwner ? "admin" : "member",
      });
    if (insErr) {
      return NextResponse.json(
        { error: insErr.message || "Could not join community." },
        { status: 400 }
      );
    }
    nextIsMember = true;
    try {
      await service.from("account_activities").insert({
        user_id: caller.id,
        event_type: "joined_community",
        description: `Joined community ${communityName}`,
      });
    } catch {}
  } else if (!shouldJoin && existing) {
    const { error: delErr } = await service
      .from("community_memberships")
      .delete()
      .eq("id", existing.id)
      .eq("user_id", caller.id);
    if (delErr) {
      return NextResponse.json(
        { error: delErr.message || "Could not leave community." },
        { status: 400 }
      );
    }
    nextIsMember = false;
    try {
      await service.from("account_activities").insert({
        user_id: caller.id,
        event_type: "left_community",
        description: `Left community ${communityName}`,
      });
    } catch {}
  }

  const exactCount = await syncExactMemberCount(service, slug);

  try {
    revalidatePath("/communities");
    revalidatePath(`/communities/${slug}`);
    revalidatePath("/dashboard/communities");
  } catch {}

  return NextResponse.json({
    ok: true,
    isMember: nextIsMember,
    memberCount: exactCount,
  });
}
