import { getSupabaseBrowserClient } from "@/lib/supabase/client";

const MAX_BYTES = 25 * 1024 * 1024; // 25MB

function safeExt(name, fallback) {
  const ext = (name?.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return ext && ext.length <= 8 ? ext : fallback;
}

/** Uploads a photo, file or voice note to the chat-media bucket. */
export async function uploadChatMedia(userId, fileOrBlob, { name, fallbackExt = "bin" } = {}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !fileOrBlob) {
    return { url: null, error: "Upload unavailable." };
  }
  if (fileOrBlob.size > MAX_BYTES) {
    return { url: null, error: "File is too large. The limit is 25MB." };
  }

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { url: null, error: "You appear to be offline. Reconnect and try again." };
  }

  const ext = safeExt(name || fileOrBlob.name, fallbackExt);
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const path = `${userId}/${unique}.${ext}`;

  let error = null;
  try {
    const res = await Promise.race([
      supabase.storage.from("chat-media").upload(path, fileOrBlob, {
        cacheControl: "31536000",
        upsert: false,
        contentType: fileOrBlob.type || undefined,
      }),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Upload timed out.")), 35000)
      ),
    ]);
    error = res?.error || null;
  } catch (err) {
    error = err;
  }

  if (error) {
    const msg = error?.message || "Failed to fetch";
    const hint = /bucket/i.test(msg)
      ? " (the chat-media storage bucket has not been created yet)"
      : /failed to fetch|timed out|network|load failed/i.test(msg)
      ? " (connection dropped or file exceeds server limit — try a smaller file)"
      : "";
    return { url: null, error: `Upload failed: ${msg}${hint}` };
  }

  const { data } = supabase.storage.from("chat-media").getPublicUrl(path);
  return { url: data?.publicUrl || null, error: null };
}

/** Finds a member's auth user id from their username (needed to ring them). */
export async function resolveUserIdByUsername(username) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !username) return null;
  const { data } = await supabase
    .from("public_profiles")
    .select("id")
    .ilike("username", username)
    .maybeSingle();
  if (data?.id) return data.id;

  if (typeof window !== "undefined") {
    try {
      const res = await fetch(
        `/api/people/lookup?mode=resolve&username=${encodeURIComponent(username)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const json = await res.json();
        return json?.profiles?.[0]?.id || null;
      }
    } catch {}
  }
  return null;
}
