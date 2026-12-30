import { getSupabaseBrowserClient } from "@/lib/supabase/client";

async function publishToCanonicalChannel(channelName, eventName, payload = {}) {
  if (typeof window === "undefined" || !channelName || !eventName) return;
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return;

  const existing = supabase
    .getChannels?.()
    ?.find(
      (ch) =>
        (ch?.topic === `realtime:${channelName}` || ch?.topic === channelName) &&
        ch?.state === "joined"
    );

  if (existing) {
    try {
      await existing.send({
        type: "broadcast",
        event: eventName,
        payload: { ...payload, at: Date.now() },
      });
    } catch {}
    return;
  }

  let tempChannel = null;
  try {
    tempChannel = supabase.channel(channelName);
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 1500);
      tempChannel.subscribe((status) => {
        if (status === "SUBSCRIBED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          clearTimeout(timer);
          resolve();
        }
      });
    });
    await tempChannel.send({
      type: "broadcast",
      event: eventName,
      payload: { ...payload, at: Date.now() },
    });
  } catch {
    // Non-blocking broadcast
  } finally {
    if (tempChannel) {
      setTimeout(() => {
        try {
          supabase.removeChannel(tempChannel);
        } catch {}
      }, 400);
    }
  }
}

export function broadcastCommunityFeedUpdate(communitySlug, payload = {}) {
  if (!communitySlug) return;
  void publishToCanonicalChannel(`community-feed:${communitySlug}`, "feed_update", payload);
}

export function broadcastBlogEngagementUpdate(articleId, payload = {}) {
  if (!articleId) return;
  void publishToCanonicalChannel(`blog-engagement:${articleId}`, "engagement_update", payload);
}

export function broadcastUserNotificationPing(recipientIds = [], payload = {}) {
  const uniqueIds = Array.from(
    new Set((recipientIds || []).map((id) => String(id || "").trim()).filter(Boolean))
  ).slice(0, 20);
  for (const id of uniqueIds) {
    void publishToCanonicalChannel(`live-notifs:${id}`, "ping", payload);
  }
}
