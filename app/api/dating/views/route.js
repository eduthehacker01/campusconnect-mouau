import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { getServiceClient } from "@/lib/server/datingPayments";

export const dynamic = "force-dynamic";

async function authenticateViewer(request) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return { error: "Please log in first.", status: 401 };

  const anon = getSupabaseServerClient();
  if (!anon) return { error: "Auth service not configured.", status: 503 };

  const { data, error } = await anon.auth.getUser(token);
  if (error || !data?.user) {
    return { error: "Your session has expired. Log in again.", status: 401 };
  }
  return { user: data.user };
}

export async function GET(request) {
  const auth = await authenticateViewer(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const service = getServiceClient();
  if (!service) {
    return NextResponse.json({ error: "Service unavailable." }, { status: 503 });
  }

  const viewedId = auth.user.id;

  const [accessRes, blocksRes, directViewsRes, activityViewsRes] = await Promise.all([
    service
      .from("dating_access")
      .select("paid_until")
      .eq("user_id", viewedId)
      .maybeSingle(),
    service
      .from("dating_blocks")
      .select("blocker_id, blocked_id")
      .or(`blocker_id.eq.${viewedId},blocked_id.eq.${viewedId}`),
    service
      .from("dating_views")
      .select("viewer_id, viewed_at")
      .eq("viewed_id", viewedId)
      .order("viewed_at", { ascending: false })
      .limit(60),
    service
      .from("account_activities")
      .select("user_id, metadata, created_at")
      .eq("event_type", "dating_profile_view")
      .eq("metadata->>viewed_id", viewedId)
      .order("created_at", { ascending: false })
      .limit(60),
  ]);

  if (directViewsRes.error) {
    return NextResponse.json(
      { error: directViewsRes.error.message || "Could not load profile views." },
      { status: 500 }
    );
  }

  const paidUntil = accessRes.data?.paid_until || null;
  const hasAccess = Boolean(paidUntil && new Date(paidUntil).getTime() > Date.now());

  const blockedIds = new Set();
  for (const b of blocksRes.data || []) {
    if (b.blocker_id && b.blocker_id !== viewedId) blockedIds.add(b.blocker_id);
    if (b.blocked_id && b.blocked_id !== viewedId) blockedIds.add(b.blocked_id);
  }

  const combined = [];
  const seenKeys = new Set();

  const pushEntry = (viewerId, viewedAt) => {
    if (!viewerId || viewerId === viewedId || blockedIds.has(viewerId) || !viewedAt) return;
    const dedupeKey = `${viewerId}::${viewedAt}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);
    combined.push({ viewer_id: viewerId, viewed_at: viewedAt });
  };

  for (const row of directViewsRes.data || []) {
    pushEntry(row.viewer_id, row.viewed_at);
  }

  for (const act of activityViewsRes.data || []) {
    const viewerId = act.metadata?.viewer_id || act.user_id;
    const viewedAt = act.metadata?.viewed_at || act.created_at;
    pushEntry(viewerId, viewedAt);
  }

  combined.sort(
    (a, b) => new Date(b.viewed_at).getTime() - new Date(a.viewed_at).getTime()
  );
  const limited = combined.slice(0, 60);

  if (limited.length === 0) {
    return NextResponse.json({ views: [] });
  }

  const viewerIds = Array.from(new Set(limited.map((v) => v.viewer_id)));
  const { data: profiles } = await service
    .from("dating_profiles")
    .select("user_id, display_name, age, location, photo_url")
    .in("user_id", viewerIds);

  const profileMap = new Map((profiles || []).map((p) => [p.user_id, p]));

  const views = limited
    .map((entry) => {
      const p = profileMap.get(entry.viewer_id);
      if (!p) return null;
      return {
        user_id: hasAccess ? p.user_id : null,
        display_name: hasAccess ? p.display_name : "Someone nearby",
        age: hasAccess ? p.age : null,
        location: hasAccess ? p.location : "MOUAU · Umudike",
        photo_url: p.photo_url,
        viewed_at: entry.viewed_at,
        is_locked: !hasAccess,
      };
    })
    .filter(Boolean);

  return NextResponse.json({ views });
}

export async function POST(request) {
  const auth = await authenticateViewer(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const service = getServiceClient();
  if (!service) {
    return NextResponse.json({ error: "Service unavailable." }, { status: 503 });
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const viewerId = auth.user.id;
  const viewedId = typeof body.viewedId === "string" ? body.viewedId.trim() : "";
  if (!viewedId || viewedId === viewerId) {
    return NextResponse.json({ error: "Invalid target profile." }, { status: 400 });
  }

  // Respect dating blocks
  const { data: blockRow } = await service
    .from("dating_blocks")
    .select("id")
    .or(
      `and(blocker_id.eq.${viewerId},blocked_id.eq.${viewedId}),and(blocker_id.eq.${viewedId},blocked_id.eq.${viewerId})`
    )
    .limit(1)
    .maybeSingle();

  if (blockRow?.id) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const nowIso = new Date().toISOString();

  // Primary write: insert new view row (succeeds directly once migration 069 is applied)
  const { error: insertErr } = await service
    .from("dating_views")
    .insert({ viewer_id: viewerId, viewed_id: viewedId, viewed_at: nowIso });

  if (!insertErr) {
    return NextResponse.json({ ok: true, viewed_at: nowIso });
  }

  // Fallback when unique (viewer_id, viewed_id) still exists on live DB:
  // preserve the previous timestamp in account_activities (owned by viewerId so
  // viewedId's browser RLS cannot inspect viewer_id) and update dating_views to nowIso.
  if (insertErr.code === "23505" || /duplicate key/i.test(insertErr.message || "")) {
    const { data: existing } = await service
      .from("dating_views")
      .select("viewed_at")
      .eq("viewer_id", viewerId)
      .eq("viewed_id", viewedId)
      .maybeSingle();

    const ops = [
      service
        .from("dating_views")
        .update({ viewed_at: nowIso })
        .eq("viewer_id", viewerId)
        .eq("viewed_id", viewedId),
      service.from("notifications").insert({
        user_id: viewedId,
        type: "view",
        title: "Someone viewed your dating profile 👀",
        body: "Open MOUAU Dating to see who checked out your profile.",
        href: "/dating",
      }),
    ];

    if (existing?.viewed_at) {
      ops.push(
        service.from("account_activities").insert({
          user_id: viewerId,
          event_type: "dating_profile_view",
          description: "Dating profile view",
          metadata: {
            viewer_id: viewerId,
            viewed_id: viewedId,
            viewed_at: existing.viewed_at,
          },
        })
      );
    }

    await Promise.allSettled(ops);
    return NextResponse.json({ ok: true, viewed_at: nowIso });
  }

  return NextResponse.json(
    { error: insertErr.message || "Could not record profile view." },
    { status: 500 }
  );
}
