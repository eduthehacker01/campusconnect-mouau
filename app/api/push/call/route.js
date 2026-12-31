import { NextResponse } from "next/server";
import * as webpush from "web-push";
import { createClient } from "@supabase/supabase-js";
import { SUPPORT_EMAIL } from "@/lib/constants/site";

export const dynamic = "force-dynamic";

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Sends an immediate high-priority Web Push notification to all of a recipient's
 * subscribed devices (phones & laptops) for incoming calls and missed calls.
 * Authenticated using the caller's Supabase access token.
 */
export async function POST(request) {
  const vapidPublic = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const vapidPrivate = process.env.VAPID_PRIVATE_KEY;

  if (!vapidPublic || !vapidPrivate) {
    return NextResponse.json({ ok: false, sent: 0, reason: "Push not configured." });
  }

  const supabase = getServiceClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, sent: 0, reason: "Missing service client." });
  }

  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: authData, error: authErr } = await supabase.auth.getUser(token);
  const caller = authData?.user;
  if (authErr || !caller?.id) {
    return NextResponse.json({ error: "Invalid session." }, { status: 401 });
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const recipientId = String(body.recipientId || "").trim();
  const kind =
    body.kind === "missed"
      ? "missed"
      : body.kind === "cancelled"
      ? "cancelled"
      : "incoming";
  const video = Boolean(body.video);
  const source = body.source === "dating" ? "dating" : "messages";
  const callerName = String(body.callerName || "MOUAU Member").trim().slice(0, 80);
  const callerUsername = String(body.callerUsername || "").trim().slice(0, 60);

  if (!recipientId || recipientId === caller.id) {
    return NextResponse.json({ error: "Invalid recipient." }, { status: 400 });
  }

  const callTypeLabel = video ? "video call" : "voice call";
  const title =
    kind === "missed" || kind === "cancelled"
      ? `Missed ${callTypeLabel}`
      : `Incoming ${callTypeLabel}`;
  const notifBody =
    kind === "missed" || kind === "cancelled"
      ? `You missed a ${callTypeLabel} from ${callerName}.`
      : source === "dating"
      ? `${callerName} is calling you on MOUAU Dating…`
      : `${callerName} is calling you on MOUAU Connect…`;

  const params = new URLSearchParams();
  if (source !== "dating") {
    if (callerUsername) params.set("to", callerUsername);
    if (callerName) params.set("name", callerName);
  }
  if (kind === "incoming") {
    params.set("call", "incoming");
    params.set("callerId", caller.id);
    if (video) params.set("video", "1");
  }
  const query = params.toString();
  const basePath = source === "dating" ? "/dating" : "/dashboard/messages";
  const href = query ? `${basePath}?${query}` : basePath;

  const { data: subs, error: subsErr } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", recipientId);

  if (subsErr || !subs || subs.length === 0) {
    return NextResponse.json({ ok: true, sent: 0 });
  }

  webpush.setVapidDetails(
    `mailto:${SUPPORT_EMAIL}`,
    vapidPublic,
    vapidPrivate
  );

  const payload = JSON.stringify({
    id: `call-${caller.id}-${kind}`,
    kind:
      kind === "missed"
        ? "missed_call"
        : kind === "cancelled"
        ? "cancelled_call"
        : "incoming_call",
    tag: `mouau-call-${caller.id}`,
    callerId: caller.id,
    callerName,
    callerUsername,
    video,
    title,
    body: notifBody,
    href,
  });

  let sent = 0;
  const expiredIds = [];

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payload,
          {
            TTL: kind === "incoming" ? 60 : 60 * 60 * 12,
            urgency: "high",
          }
        );
        sent += 1;
      } catch (err) {
        const status = err?.statusCode;
        if (status === 404 || status === 410) {
          expiredIds.push(sub.id);
        }
      }
    })
  );

  if (expiredIds.length > 0) {
    await supabase.from("push_subscriptions").delete().in("id", expiredIds);
  }

  return NextResponse.json({ ok: true, sent, pruned: expiredIds.length });
}
