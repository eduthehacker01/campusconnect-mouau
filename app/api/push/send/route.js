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

export async function POST(request) {
  const expectedSecret = process.env.PUSH_WEBHOOK_SECRET;
  const vapidPublic = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const vapidPrivate = process.env.VAPID_PRIVATE_KEY;

  if (!expectedSecret || !vapidPublic || !vapidPrivate) {
    return NextResponse.json(
      { error: "Web Push is not configured on the server yet." },
      { status: 503 }
    );
  }

  const authHeader = request.headers.get("authorization") || "";
  if (authHeader !== `Bearer ${expectedSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = getServiceClient();
  if (!supabase) {
    return NextResponse.json({ error: "Missing Supabase service key." }, { status: 503 });
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const notificationId = body.notification_id;
  if (!notificationId) {
    return NextResponse.json({ error: "Missing notification_id." }, { status: 400 });
  }

  const { data: notif, error: notifErr } = await supabase
    .from("notifications")
    .select("id, user_id, title, body, href")
    .eq("id", notificationId)
    .maybeSingle();

  if (notifErr || !notif) {
    return NextResponse.json({ sent: 0, reason: "Notification not found." });
  }

  const { data: subs, error: subsErr } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", notif.user_id);

  if (subsErr || !subs || subs.length === 0) {
    return NextResponse.json({ sent: 0 });
  }

  webpush.setVapidDetails(
    `mailto:${SUPPORT_EMAIL}`,
    vapidPublic,
    vapidPrivate
  );

  const payload = JSON.stringify({
    id: notif.id,
    title: notif.title || "MOUAU Connect",
    body: notif.body || "You have a new message.",
    href: notif.href || "/dashboard/messages",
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
          { TTL: 60 * 60 * 12 }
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
