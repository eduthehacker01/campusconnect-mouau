import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY")!;
const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY")!;
const webhookSecret = Deno.env.get("PUSH_WEBHOOK_SECRET")!;

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

webpush.setVapidDetails(
  "mailto:support@campusconnect-mouau.vercel.app",
  vapidPublicKey,
  vapidPrivateKey,
);

Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (request.headers.get("authorization") !== `Bearer ${webhookSecret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  let input: { notification_id?: string; user_id?: string };
  try {
    input = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }
  if (!input.notification_id || !input.user_id) {
    return Response.json({ error: "Missing notification identifiers" }, { status: 400 });
  }

  // Only send details from a notification row that actually belongs to this user.
  const { data: notification, error: notificationError } = await supabase
    .from("notifications")
    .select("id,user_id,title,body,href")
    .eq("id", input.notification_id)
    .eq("user_id", input.user_id)
    .maybeSingle();
  if (notificationError) return Response.json({ error: notificationError.message }, { status: 500 });
  if (!notification) return Response.json({ error: "Notification not found" }, { status: 404 });

  const { data: subscriptions, error: subscriptionsError } = await supabase
    .from("push_subscriptions")
    .select("id,endpoint,p256dh,auth")
    .eq("user_id", notification.user_id);
  if (subscriptionsError) return Response.json({ error: subscriptionsError.message }, { status: 500 });

  const payload = JSON.stringify({
    id: notification.id,
    title: notification.title,
    body: notification.body || "You have a new notification.",
    href: notification.href,
  });
  const deliveries = await Promise.allSettled((subscriptions || []).map(async (row) => {
    try {
      await webpush.sendNotification(
        { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
        payload,
      );
    } catch (error) {
      const statusCode =
        typeof error === "object" && error !== null && "statusCode" in error
          ? error.statusCode
          : undefined;
      if (statusCode === 404 || statusCode === 410) {
        await supabase.from("push_subscriptions").delete().eq("id", row.id);
        return;
      }
      throw error;
    }
  }));

  const failed = deliveries.filter((result) => result.status === "rejected").length;
  return Response.json({ sent: deliveries.length - failed, failed });
});
