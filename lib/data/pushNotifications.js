import { getSupabaseBrowserClient } from "@/lib/supabase/client";

function decodeApplicationServerKey(value) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

export function canUsePushNotifications() {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export async function getPushSubscriptionStatus(userId) {
  if (!canUsePushNotifications() || !userId) return { supported: false, enabled: false };
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return { supported: true, enabled: false };

  const supabase = getSupabaseBrowserClient();
  const { data, error } = await supabase
    .from("push_subscriptions")
    .select("id")
    .eq("user_id", userId)
    .eq("endpoint", subscription.endpoint)
    .maybeSingle();
  if (error) throw error;
  return { supported: true, enabled: Boolean(data) };
}

export async function enablePushNotifications(userId) {
  if (!canUsePushNotifications()) throw new Error("This browser does not support push notifications.");
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!publicKey) throw new Error("Push notifications are not configured yet. Ask the site administrator to finish setup.");

  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Allow notifications in your browser settings to enable alerts.");

  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: decodeApplicationServerKey(publicKey),
  });
  const json = subscription.toJSON();
  const supabase = getSupabaseBrowserClient();
  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      user_id: userId,
      endpoint: subscription.endpoint,
      p256dh: json.keys?.p256dh,
      auth: json.keys?.auth,
      expiration_time: subscription.expirationTime
        ? new Date(subscription.expirationTime).toISOString()
        : null,
    },
    { onConflict: "endpoint" }
  );
  if (error) {
    await subscription.unsubscribe();
    throw error;
  }
}

export async function disablePushNotifications(userId) {
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;

  const supabase = getSupabaseBrowserClient();
  const { error } = await supabase
    .from("push_subscriptions")
    .delete()
    .eq("user_id", userId)
    .eq("endpoint", subscription.endpoint);
  if (error) throw error;
  await subscription.unsubscribe();
}

/**
 * Silently ensures the browser's Web Push subscription is registered and saved
 * in `push_subscriptions` whenever Notification.permission is already "granted".
 */
export async function syncPushSubscriptionIfGranted(userId) {
  if (!userId || !canUsePushNotifications()) return;
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!publicKey) return;

  try {
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeApplicationServerKey(publicKey),
      });
    }
    const json = subscription.toJSON();
    if (!subscription.endpoint || !json?.keys?.p256dh || !json?.keys?.auth) return;

    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    await supabase.from("push_subscriptions").upsert(
      {
        user_id: userId,
        endpoint: subscription.endpoint,
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
        expiration_time: subscription.expirationTime
          ? new Date(subscription.expirationTime).toISOString()
          : null,
      },
      { onConflict: "endpoint" }
    );
  } catch {
    // Non-blocking background sync
  }
}
