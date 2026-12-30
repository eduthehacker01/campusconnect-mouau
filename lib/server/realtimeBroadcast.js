/**
 * Sends best-effort Supabase Realtime Broadcast messages from Next.js API routes
 * over the Supabase Realtime HTTP endpoint so connected clients update immediately
 * even before Postgres replication tables are enabled.
 */
export async function sendServerRealtimeBroadcast(messages = []) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey || !Array.isArray(messages) || messages.length === 0) {
    return;
  }

  const cleanMessages = messages
    .filter((m) => m && m.topic && m.event)
    .slice(0, 50);
  if (cleanMessages.length === 0) return;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1200);

  try {
    await fetch(`${url.replace(/\/+$/, "")}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
      body: JSON.stringify({ messages: cleanMessages }),
      signal: controller.signal,
    });
  } catch {
    // Best-effort instant ping; clients also poll cleanly as backup.
  } finally {
    clearTimeout(timeout);
  }
}

export async function broadcastServerNotifications(recipientIds = [], payload = {}) {
  const uniqueIds = Array.from(
    new Set((recipientIds || []).map((id) => String(id || "").trim()).filter(Boolean))
  ).slice(0, 45);
  if (uniqueIds.length === 0) return;

  await sendServerRealtimeBroadcast(
    uniqueIds.map((id) => ({
      topic: `live-notifs:${id}`,
      event: "ping",
      payload: { ...payload, at: Date.now() },
    }))
  );
}

export async function broadcastServerDatingUpdate(recipientIds = [], payload = {}) {
  const uniqueIds = Array.from(
    new Set((recipientIds || []).map((id) => String(id || "").trim()).filter(Boolean))
  ).slice(0, 20);
  if (uniqueIds.length === 0) return;

  const at = Date.now();
  const messages = [];
  for (const id of uniqueIds) {
    messages.push({
      topic: `dating-live:${id}`,
      event: "dating_update",
      payload: { ...payload, at },
    });
    messages.push({
      topic: `live-notifs:${id}`,
      event: "ping",
      payload: { ...payload, at },
    });
  }

  await sendServerRealtimeBroadcast(messages);
}
