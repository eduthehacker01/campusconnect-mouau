import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { getServiceClient } from "@/lib/server/datingPayments";
import { isAdEligibleForDelivery } from "@/lib/constants/advertising";

export const dynamic = "force-dynamic";

const ALLOWED_EVENTS = new Set(["impression", "click"]);
const WINDOW_MS = 60 * 1000;
const recentIpHits = new Map();

function isMetricRateLimited(key) {
  const now = Date.now();
  const hits = (recentIpHits.get(key) || []).filter((ts) => now - ts < WINDOW_MS);
  if (hits.length >= 20) {
    recentIpHits.set(key, hits);
    return true;
  }
  hits.push(now);
  recentIpHits.set(key, hits);
  return false;
}

export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const adId = typeof body.adId === "string" ? body.adId.trim() : "";
  const eventType = typeof body.eventType === "string" ? body.eventType.trim() : "";
  const placement =
    typeof body.placement === "string" && body.placement.trim()
      ? body.placement.trim().slice(0, 40)
      : "homepage";

  if (!adId || !ALLOWED_EVENTS.has(eventType)) {
    return NextResponse.json({ error: "Invalid tracking payload." }, { status: 400 });
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local";

  if (isMetricRateLimited(`${ip}:${adId}:${eventType}`)) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  const service = getServiceClient();
  if (!service) {
    return NextResponse.json({ ok: true, tracked: false });
  }

  let viewerUserId = null;
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (token) {
    const anon = getSupabaseServerClient();
    const { data } = (await anon?.auth.getUser(token)) || {};
    if (data?.user?.id) viewerUserId = data.user.id;
  }

  const { data: ad } = await service
    .from("advertisements")
    .select("id, status, payment_reference, starts_at, expires_at, impressions_count, clicks_count")
    .eq("id", adId)
    .maybeSingle();

  if (!isAdEligibleForDelivery(ad)) {
    return NextResponse.json({ ok: false, error: "Campaign is not active." }, { status: 404 });
  }

  await service.from("ad_events").insert({
    ad_id: ad.id,
    event_type: eventType,
    placement,
    viewer_user_id: viewerUserId,
  });

  const col = eventType === "click" ? "clicks_count" : "impressions_count";
  const nextVal = Math.max(0, Number(ad[col] || 0)) + 1;
  await service.from("advertisements").update({ [col]: nextVal }).eq("id", ad.id);

  return NextResponse.json({ ok: true, tracked: true });
}
