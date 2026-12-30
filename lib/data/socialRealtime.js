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
      const timer = setTimeout(resolve, 1000);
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

export function broadcastDatingUpdate(recipientIds = [], payload = {}) {
  const uniqueIds = Array.from(
    new Set((recipientIds || []).map((id) => String(id || "").trim()).filter(Boolean))
  ).slice(0, 20);
  for (const id of uniqueIds) {
    void publishToCanonicalChannel(`dating-live:${id}`, "dating_update", payload);
    void publishToCanonicalChannel(`live-notifs:${id}`, "ping", payload);
  }
}

export function broadcastDirectMessageSignal(
  recipientUsername,
  recipientId = null,
  message = {}
) {
  const to = String(recipientUsername || "")
    .trim()
    .replace(/^@+/, "")
    .toLowerCase();
  if (to) {
    void publishToCanonicalChannel("mouau:typing", "dm_new", {
      to,
      to_id: recipientId || message?.recipient_id || null,
      from_id: message?.sender_id || null,
      from: String(message?.sender_username || "")
        .trim()
        .replace(/^@+/, "")
        .toLowerCase(),
      message,
    });
  }
  const targetId = recipientId || message?.recipient_id;
  if (targetId) {
    void publishToCanonicalChannel(`live-notifs:${targetId}`, "ping", {
      kind: "direct_message",
    });
  }
}

export function broadcastDatingMessageSignal(recipientId, senderId, message = {}) {
  if (!recipientId) return;
  void publishToCanonicalChannel("mouau:dating-typing", "dating_dm", {
    to: recipientId,
    from: senderId || message?.sender_id || null,
    message,
  });
  void publishToCanonicalChannel(`dating-live:${recipientId}`, "dating_update", {
    kind: "message",
    fromUserId: senderId || message?.sender_id || null,
  });
  void publishToCanonicalChannel(`live-notifs:${recipientId}`, "ping", {
    kind: "dating_message",
  });
}
