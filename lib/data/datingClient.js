import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { validateCleanFields } from "@/lib/utils/profanity";
import {
  broadcastDatingUpdate,
  broadcastDatingMessageSignal,
} from "@/lib/data/socialRealtime";

const SEEN_VIEWS_STORAGE_PREFIX = "cc_dating_seen_views_";
const SEEN_LIKES_STORAGE_PREFIX = "cc_dating_seen_likes_";
const DECLINED_LIKES_STORAGE_PREFIX = "cc_dating_declined_likes_";

function getDatingViewKey(row) {
  return `${row?.viewed_at || ""}::${row?.photo_url || ""}`;
}

function getDatingLikeKey(row) {
  return `${row?.liked_at || ""}::${row?.photo_url || ""}`;
}

function readSeenDatingKeys(storageKey) {
  if (typeof window === "undefined" || !storageKey) return new Set();
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed) : new Set();
  } catch {
    return new Set();
  }
}

function markDatingRowsSeen(storageKey, rows, keyFn) {
  if (typeof window === "undefined" || !storageKey || !Array.isArray(rows)) return;
  try {
    const seen = readSeenDatingKeys(storageKey);
    let added = false;
    for (const row of rows) {
      const key = keyFn(row);
      if (key && key !== "::" && !seen.has(key)) {
        seen.add(key);
        added = true;
      }
    }
    if (!added) return;
    window.localStorage.setItem(storageKey, JSON.stringify(Array.from(seen).slice(-500)));
  } catch {}
}

function countUnseenDatingRows(storageKey, rows, keyFn) {
  if (!Array.isArray(rows) || rows.length === 0) return 0;
  const seen = readSeenDatingKeys(storageKey);
  if (seen.size === 0) return rows.length;
  let count = 0;
  for (const row of rows) {
    const key = keyFn(row);
    if (!seen.has(key)) count += 1;
  }
  return count;
}

export function markDatingViewsSeen(userId, viewRows = []) {
  if (!userId) return;
  markDatingRowsSeen(`${SEEN_VIEWS_STORAGE_PREFIX}${userId}`, viewRows, getDatingViewKey);
}

export function countUnseenDatingViews(userId, viewRows = []) {
  if (!userId) return 0;
  return countUnseenDatingRows(`${SEEN_VIEWS_STORAGE_PREFIX}${userId}`, viewRows, getDatingViewKey);
}

export function markDatingLikesSeen(userId, likeRows = []) {
  if (!userId) return;
  markDatingRowsSeen(`${SEEN_LIKES_STORAGE_PREFIX}${userId}`, likeRows, getDatingLikeKey);
}

export function countUnseenDatingLikes(userId, likeRows = []) {
  if (!userId) return 0;
  return countUnseenDatingRows(`${SEEN_LIKES_STORAGE_PREFIX}${userId}`, likeRows, getDatingLikeKey);
}

function readDeclinedDatingLikeIds(userId) {
  return userId ? readSeenDatingKeys(`${DECLINED_LIKES_STORAGE_PREFIX}${userId}`) : new Set();
}

function addDeclinedDatingLikeId(userId, targetUserId) {
  if (typeof window === "undefined" || !userId || !targetUserId) return;
  try {
    const key = `${DECLINED_LIKES_STORAGE_PREFIX}${userId}`;
    const set = readDeclinedDatingLikeIds(userId);
    set.add(targetUserId);
    window.localStorage.setItem(key, JSON.stringify(Array.from(set).slice(-500)));
  } catch {}
}

function filterDeclinedLikes(userId, rows = []) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const declined = readDeclinedDatingLikeIds(userId);
  if (declined.size === 0) return rows;
  return rows.filter((r) => !r?.user_id || !declined.has(r.user_id));
}

async function attachOnlineActivityToLikes(supabase, rows = []) {
  if (!supabase || !Array.isArray(rows) || rows.length === 0) return rows;
  const ids = Array.from(
    new Set(
      rows
        .filter((r) => r?.user_id && !r?.last_active_at)
        .map((r) => r.user_id)
    )
  );
  if (ids.length === 0) return rows;
  try {
    const { data } = await supabase
      .from("dating_profiles")
      .select("user_id, last_active_at, updated_at")
      .in("user_id", ids);
    if (!Array.isArray(data) || data.length === 0) return rows;
    const map = new Map(data.map((p) => [p.user_id, p]));
    return rows.map((r) => {
      const p = r?.user_id ? map.get(r.user_id) : null;
      return p
        ? { ...r, last_active_at: p.last_active_at || p.updated_at || null }
        : r;
    });
  } catch {
    return rows;
  }
}

/* ---------------------------- ACCESS & PROFILE ---------------------------- */
export async function fetchDatingState(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) {
    return {
      paidUntil: null,
      hasAccess: false,
      profile: null,
      likesUsedToday: 0,
      incomingLikesCount: 0,
      whoLikedMeList: [],
      viewsCount: 0,
      whoViewedMeList: [],
    };
  }

  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const [
    { data: access },
    { data: profile },
    { count: likesUsedToday },
    { data: whoLikedMe },
    whoViewedMe,
    { count: unreadChatCount },
  ] = await Promise.all([
    supabase
      .from("dating_access")
      .select("paid_until")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase.from("dating_profiles").select("*").eq("user_id", userId).maybeSingle(),
    supabase
      .from("dating_likes")
      .select("id", { count: "exact", head: true })
      .eq("from_user", userId)
      .gte("created_at", since24h),
    supabase.rpc("get_who_liked_me"),
    fetchWhoViewedMe(),
    supabase
      .from("dating_messages")
      .select("id", { count: "exact", head: true })
      .eq("recipient_id", userId)
      .eq("is_read", false),
  ]);

  const paidUntil = access?.paid_until || null;
  const hasAccess = Boolean(paidUntil && new Date(paidUntil).getTime() > Date.now());
  const viewRows = Array.isArray(whoViewedMe) ? whoViewedMe : [];
  const likeRows = filterDeclinedLikes(userId, Array.isArray(whoLikedMe) ? whoLikedMe : []);
  return {
    paidUntil,
    hasAccess,
    profile: profile || null,
    likesUsedToday: likesUsedToday || 0,
    incomingLikesCount: countUnseenDatingLikes(userId, likeRows),
    whoLikedMeList: likeRows,
    viewsCount: countUnseenDatingViews(userId, viewRows),
    whoViewedMeList: viewRows,
    unreadChatCount: unreadChatCount || 0,
  };
}

export async function touchDatingPresence(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return;
  try {
    await supabase
      .from("dating_profiles")
      .update({ last_active_at: new Date().toISOString() })
      .eq("user_id", userId);
  } catch {
    // Ignore if migration 021 hasn't been applied yet
  }
}

export async function fetchWhoLikedMe(userId = null) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("get_who_liked_me");
  if (error || !Array.isArray(data)) return [];
  const filtered = filterDeclinedLikes(userId, data);
  return attachOnlineActivityToLikes(supabase, filtered);
}

export async function declineDatingLike(userId, targetUserId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !targetUserId) return { error: "Invalid request." };
  addDeclinedDatingLikeId(userId, targetUserId);
  await Promise.allSettled([
    supabase
      .from("dating_passes")
      .upsert({ from_user: userId, to_user: targetUserId }, { onConflict: "from_user,to_user" }),
    supabase
      .from("dating_likes")
      .delete()
      .eq("from_user", targetUserId)
      .eq("to_user", userId),
  ]);
  return { error: null };
}

export async function fetchWhoViewedMe() {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return [];
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (token) {
      const res = await fetch("/api/dating/views", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.views)) return json.views;
      }
    }
  } catch {}

  const { data, error } = await supabase.rpc("get_who_viewed_me");
  return error || !Array.isArray(data) ? [] : data;
}

export async function fetchWhoILiked() {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("get_who_i_liked");
  return error || !Array.isArray(data) ? [] : data;
}

export async function unlikeDatingProfile(userId, targetUserId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !targetUserId) return { error: "Invalid request." };
  const { error } = await supabase
    .from("dating_likes")
    .delete()
    .eq("from_user", userId)
    .eq("to_user", targetUserId);
  return { error: error?.message || null };
}

const recentRecordedViewAt = new Map();

export async function recordDatingView(viewerId, viewedId, visitId = "") {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !viewerId || !viewedId || viewerId === viewedId) return;

  const pairKey = `${viewerId}::${viewedId}`;
  const nowMs = Date.now();
  const prevMs = recentRecordedViewAt.get(pairKey) || 0;
  if (nowMs - prevMs < 800) return;
  recentRecordedViewAt.set(pairKey, nowMs);

  const cleanVisitId =
    typeof visitId === "string" ? visitId.trim().slice(0, 96) : "";

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (token) {
      const res = await fetch("/api/dating/views", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          viewedId,
          ...(cleanVisitId ? { visitId: cleanVisitId } : {}),
        }),
      });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        if (!json?.deduplicated && !json?.ignored) {
          broadcastDatingUpdate([viewedId], { kind: "view", viewerId });
        }
        return;
      }
    }
  } catch {}

  const viewedAt = new Date().toISOString();
  const { error } = await supabase
    .from("dating_views")
    .insert({ viewer_id: viewerId, viewed_id: viewedId, viewed_at: viewedAt });
  // Pre-069 compatibility if unique (viewer_id, viewed_id) still exists on live DB
  if (error && (error.code === "23505" || /duplicate key/i.test(error.message || ""))) {
    const { error: upsertErr } = await supabase
      .from("dating_views")
      .upsert(
        { viewer_id: viewerId, viewed_id: viewedId, viewed_at: viewedAt },
        { onConflict: "viewer_id,viewed_id" }
      );
    if (!upsertErr) {
      broadcastDatingUpdate([viewedId], { kind: "view", viewerId });
    }
    return;
  }
  if (!error) {
    broadcastDatingUpdate([viewedId], { kind: "view", viewerId });
  }
}

export async function fetchDatingProfileById(targetUserId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !targetUserId) return null;
  const { data, error } = await supabase
    .from("dating_profiles")
    .select("*")
    .eq("user_id", targetUserId)
    .maybeSingle();
  return error || !data ? null : data;
}

/* -------------------------- PRIVATE DATING CHAT -------------------------- */
export async function fetchDatingMessages(userId, peerUserId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !peerUserId) return [];
  const { data, error } = await supabase
    .from("dating_messages")
    .select("*")
    .or(
      `and(sender_id.eq.${userId},recipient_id.eq.${peerUserId}),and(sender_id.eq.${peerUserId},recipient_id.eq.${userId})`
    )
    .order("created_at", { ascending: true })
    .limit(120);
  return error || !Array.isArray(data) ? [] : data;
}

export async function sendDatingMessage(
  senderId,
  recipientId,
  body,
  replyTo = null,
  attachment = null
) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !senderId || !recipientId) {
    return { message: null, error: "Please log in." };
  }
  const clean = String(body || "").trim();
  if (!clean && !attachment?.url) {
    return { message: null, error: "Message cannot be empty." };
  }

  const row = {
    sender_id: senderId,
    recipient_id: recipientId,
    body: clean || "Attachment",
  };
  if (replyTo?.id) {
    row.reply_to_id = replyTo.id;
    row.reply_to_sender = String(replyTo.sender || "Match").slice(0, 80);
    row.reply_to_body = String(replyTo.body || "").slice(0, 180);
  }
  if (attachment?.url) {
    row.attachment_url = attachment.url;
    row.attachment_type = attachment.type || "file";
    row.attachment_name = attachment.name || null;
    row.attachment_duration = Number.isFinite(attachment.duration)
      ? Math.round(attachment.duration)
      : null;
    row.is_view_once = Boolean(attachment.viewOnce);
    row.view_once_opened = false;
  }

  let { data, error } = await supabase
    .from("dating_messages")
    .insert(row)
    .select()
    .single();

  if (error && replyTo?.id && !attachment?.url && /reply_to_/i.test(error.message || "")) {
    const retry = await supabase
      .from("dating_messages")
      .insert({ sender_id: senderId, recipient_id: recipientId, body: clean })
      .select()
      .single();
    data = retry.data
      ? {
          ...retry.data,
          reply_to_id: replyTo.id,
          reply_to_sender: replyTo.sender,
          reply_to_body: replyTo.body,
        }
      : null;
    error = retry.error;
  }

  if (error) return { message: null, error: error.message };
  broadcastDatingMessageSignal(recipientId, senderId, data);
  return { message: data, error: null };
}

export async function markDatingViewOnceOpened(messageId, recipientId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !messageId || !recipientId) return;
  try {
    await supabase
      .from("dating_messages")
      .update({ view_once_opened: true, is_read: true })
      .eq("id", messageId)
      .eq("recipient_id", recipientId);
  } catch {}
}

async function callDatingManageApi(payload) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { handled: false };
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) return { handled: false };
    const res = await fetch("/api/messages/manage", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ ...payload, table: "dating_messages" }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.status === 503) return { handled: false };
    if (!res.ok) return { handled: true, message: null, error: json.error || "Action failed." };
    return { handled: true, message: json.message || null, error: null };
  } catch {
    return { handled: false };
  }
}

export async function editDatingMessage(messageId, userId, newBody) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !messageId || !userId) {
    return { message: null, error: "Invalid edit request." };
  }
  const cleanBody = String(newBody || "").trim();
  if (!cleanBody) return { message: null, error: "Message cannot be empty." };

  const apiRes = await callDatingManageApi({ action: "edit", messageId, newBody: cleanBody });
  if (apiRes.handled) return { message: apiRes.message, error: apiRes.error };

  const editedAt = new Date().toISOString();
  let { data, error } = await supabase
    .from("dating_messages")
    .update({ body: cleanBody, edited_at: editedAt })
    .eq("id", messageId)
    .eq("sender_id", userId)
    .select()
    .maybeSingle();

  if (error && /edited_at/i.test(error.message || "")) {
    const retry = await supabase
      .from("dating_messages")
      .update({ body: cleanBody })
      .eq("id", messageId)
      .eq("sender_id", userId)
      .select()
      .maybeSingle();
    data = retry.data ? { ...retry.data, edited_at: editedAt } : null;
    error = retry.error;
  }

  if (error) return { message: null, error: error.message };
  if (!data) return { message: null, error: "Could not edit message." };
  return { message: data, error: null };
}

export async function deleteDatingMessageForEveryone(messageId, userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !messageId || !userId) {
    return { message: null, error: "Invalid delete request." };
  }

  const apiRes = await callDatingManageApi({ action: "delete_everyone", messageId });
  if (apiRes.handled) return { message: apiRes.message, error: apiRes.error };

  const deletedText = "🚫 This message was deleted";
  let { data, error } = await supabase
    .from("dating_messages")
    .update({ body: deletedText, is_deleted: true })
    .eq("id", messageId)
    .eq("sender_id", userId)
    .select()
    .maybeSingle();

  if (error && /is_deleted/i.test(error.message || "")) {
    const retry = await supabase
      .from("dating_messages")
      .update({ body: deletedText })
      .eq("id", messageId)
      .eq("sender_id", userId)
      .select()
      .maybeSingle();
    data = retry.data ? { ...retry.data, is_deleted: true } : null;
    error = retry.error;
  }

  if (error) return { message: null, error: error.message };
  if (!data) return { message: null, error: "Could not delete message for everyone." };
  return { message: data, error: null };
}

export async function deleteDatingMessageForMe(messageId, userId, isSender) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !messageId || !userId) return { error: null };
  const col = isSender ? "deleted_for_sender" : "deleted_for_recipient";
  const ownerCol = isSender ? "sender_id" : "recipient_id";
  try {
    const { error } = await supabase
      .from("dating_messages")
      .update({ [col]: true })
      .eq("id", messageId)
      .eq(ownerCol, userId);
    if (error && /deleted_for_/i.test(error.message || "")) return { error: null };
    return { error: error?.message || null };
  } catch {
    return { error: null };
  }
}

export async function markDatingMessagesRead(userId, peerUserId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !peerUserId) return;
  await supabase
    .from("dating_messages")
    .update({ is_read: true })
    .eq("recipient_id", userId)
    .eq("sender_id", peerUserId)
    .eq("is_read", false);
}

export async function fetchDatingChatsSummary(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return [];

  const [{ data: matches }, msgRes] = await Promise.all([
    supabase.rpc("get_dating_matches"),
    supabase
      .from("dating_messages")
      .select("id, sender_id, recipient_id, body, is_read, created_at, attachment_type, is_view_once")
      .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  let msgs = msgRes.data;
  if (msgRes.error) {
    const fallback = await supabase
      .from("dating_messages")
      .select("id, sender_id, recipient_id, body, is_read, created_at")
      .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`)
      .order("created_at", { ascending: false })
      .limit(200);
    msgs = fallback.data;
  }

  const matchList = Array.isArray(matches) ? matches : [];
  const msgList = Array.isArray(msgs) ? msgs : [];

  const summary = matchList.map((m) => {
    const thread = msgList.filter(
      (x) =>
        (x.sender_id === userId && x.recipient_id === m.user_id) ||
        (x.sender_id === m.user_id && x.recipient_id === userId)
    );
    const lastMessage = thread[0] || null;
    const unreadCount = thread.filter(
      (x) => x.recipient_id === userId && !x.is_read
    ).length;

    return {
      ...m,
      lastMessage,
      unreadCount,
      sortTime: lastMessage
        ? new Date(lastMessage.created_at).getTime()
        : new Date(m.matched_at || 0).getTime(),
    };
  });

  summary.sort((a, b) => b.sortTime - a.sortTime);
  return summary;
}

async function compressImageForUpload(file, maxDim = 1280, quality = 0.82) {
  if (
    typeof window === "undefined" ||
    !file?.type?.startsWith("image/") ||
    file.type === "image/gif" ||
    file.size <= 350 * 1024
  ) {
    return file;
  }
  try {
    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = imgUrl;
      });
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;
      ctx.drawImage(img, 0, 0, w, h);
      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality)
      );
      if (blob && blob.size < file.size) {
        return new File([blob], "photo.jpg", { type: "image/jpeg" });
      }
      return file;
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  } catch {
    return file;
  }
}

function isNetworkFetchError(err) {
  const msg = String(err?.message || err || "");
  return /failed to fetch|network|load failed|fetch failed|timeout/i.test(msg);
}

export async function uploadDatingPhoto(userId, file) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !file) return { url: null, error: "Upload unavailable." };
  if (!file.type.startsWith("image/")) {
    return { url: null, error: "Please choose an image file." };
  }
  if (file.size > 6 * 1024 * 1024) {
    return { url: null, error: "Each photo must be smaller than 6MB." };
  }

  const preparedFile = await compressImageForUpload(file);
  const ext = (preparedFile.name.split(".").pop() || "jpg")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `${userId}/${unique}.${ext || "jpg"}`;

  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const { error } = await supabase.storage
        .from("dating-photos")
        .upload(path, preparedFile, {
          cacheControl: "3600",
          upsert: attempt > 0,
          contentType: preparedFile.type || "image/jpeg",
        });
      if (!error) {
        const { data } = supabase.storage.from("dating-photos").getPublicUrl(path);
        return { url: data?.publicUrl || null, error: null };
      }
      lastErr = error;
    } catch (e) {
      lastErr = e;
    }
    if (!isNetworkFetchError(lastErr) || attempt === 1) break;
    await new Promise((r) => setTimeout(r, 700));
  }

  return {
    url: null,
    error: isNetworkFetchError(lastErr)
      ? "Network error while uploading photo. Check your internet connection and tap Create profile again."
      : lastErr?.message || "Could not upload photo.",
  };
}

export async function uploadDatingVideo(userId, file) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !file) return { url: null, error: "Upload unavailable." };
  if (!file.type.startsWith("video/")) {
    return { url: null, error: "Please select a video file (MP4, MOV, or WebM)." };
  }
  if (file.size > 25 * 1024 * 1024) {
    return { url: null, error: "Video must be smaller than 25MB." };
  }

  const ext = (file.name.split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "");
  const unique = `vid-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `${userId}/${unique}.${ext || "mp4"}`;

  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const { error } = await supabase.storage
        .from("dating-photos")
        .upload(path, file, {
          cacheControl: "3600",
          upsert: attempt > 0,
          contentType: file.type || "video/mp4",
        });
      if (!error) {
        const { data } = supabase.storage.from("dating-photos").getPublicUrl(path);
        return { url: data?.publicUrl || null, error: null };
      }
      lastErr = error;
    } catch (e) {
      lastErr = e;
    }
    if (!isNetworkFetchError(lastErr) || attempt === 1) break;
    await new Promise((r) => setTimeout(r, 700));
  }

  return {
    url: null,
    error: isNetworkFetchError(lastErr)
      ? "Network error while uploading video. Check your connection or try a smaller clip."
      : lastErr?.message || "Could not upload video.",
  };
}

export async function saveDatingProfile(userId, values) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return { profile: null, error: "Please log in." };

  const cleanErr = validateCleanFields({
    "Display name": values?.display_name,
    Bio: values?.bio,
    "What I love": values?.what_i_love,
    "Personality prompt": values?.personality_prompt,
  });
  if (cleanErr) return { profile: null, error: cleanErr };

  const cleanPhotos = Array.isArray(values.photos)
    ? values.photos.filter(Boolean).slice(0, 6)
    : [];
  const mainPhoto = cleanPhotos[0] || values.photo_url || null;

  const payload = {
    user_id: userId,
    display_name: values.display_name.trim(),
    age: Number(values.age),
    gender: values.gender,
    interested_in: values.interested_in,
    location: values.location?.trim() || null,
    bio: values.bio?.trim() || null,
    interests: values.interests || [],
    photo_url: mainPhoto,
    photos: cleanPhotos.length > 0 ? cleanPhotos : mainPhoto ? [mainPhoto] : [],
    video_url: values.video_url || null,
    looking_for: values.looking_for?.trim() || null,
    what_i_love: values.what_i_love?.trim() || null,
    love_language: values.love_language?.trim() || null,
    department_or_job: values.department_or_job?.trim() || null,
    personality_prompt: values.personality_prompt?.trim() || null,
    is_visible: values.is_visible !== false,
    confirmed_18: true,
    updated_at: new Date().toISOString(),
  };

  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const { data, error } = await supabase
        .from("dating_profiles")
        .upsert(payload, { onConflict: "user_id" })
        .select()
        .single();
      if (!error) return { profile: data, error: null };
      lastErr = error;
    } catch (e) {
      lastErr = e;
    }
    if (!isNetworkFetchError(lastErr) || attempt === 1) break;
    await new Promise((r) => setTimeout(r, 700));
  }

  return {
    profile: null,
    error: isNetworkFetchError(lastErr)
      ? "Network connection dropped while saving your profile. Please check your signal and tap Create profile again."
      : lastErr?.message || "Could not save profile.",
  };
}

export async function deleteDatingProfile(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return { error: "Please log in." };
  const { error } = await supabase.from("dating_profiles").delete().eq("user_id", userId);
  return { error: error?.message || null };
}

export async function updateDatingInterestedIn(userId, interestedIn) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !interestedIn) return { error: "Invalid request." };
  const { error } = await supabase
    .from("dating_profiles")
    .update({
      interested_in: interestedIn,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId);
  return { error: error?.message || null };
}

/* ------------------------------- DISCOVER -------------------------------- */
function wantsGender(interestedIn, gender) {
  if (interestedIn === "Everyone") return true;
  if (interestedIn === "Men") return gender === "Man";
  if (interestedIn === "Women") return gender === "Woman";
  return true;
}

export async function fetchDiscoverProfiles(me) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !me?.user_id) return [];

  const [{ data: profiles }, { data: myLikes }, passedIds, blocksRes, verifiedRes] =
    await Promise.all([
      supabase
        .from("dating_profiles")
        .select("*")
        .neq("user_id", me.user_id)
        .order("updated_at", { ascending: false })
        .limit(200),
      supabase.from("dating_likes").select("to_user").eq("from_user", me.user_id),
      fetchPassedDatingUserIds(me.user_id),
      supabase
        .from("dating_blocks")
        .select("blocker_id, blocked_id")
        .or(`blocker_id.eq.${me.user_id},blocked_id.eq.${me.user_id}`),
      supabase.rpc("get_verified_dating_user_ids"),
    ]);

  const liked = new Set((myLikes || []).map((l) => l.to_user));
  const passed = new Set(passedIds || []);
  const blocked = new Set();
  if (!blocksRes?.error && Array.isArray(blocksRes?.data)) {
    for (const row of blocksRes.data) {
      if (row.blocker_id === me.user_id) blocked.add(row.blocked_id);
      if (row.blocked_id === me.user_id) blocked.add(row.blocker_id);
    }
  }
  const verifiedSet = new Set(
    !verifiedRes?.error && Array.isArray(verifiedRes?.data)
      ? verifiedRes.data.map((r) => r.user_id)
      : []
  );

  return (profiles || [])
    .filter(
      (p) =>
        !liked.has(p.user_id) &&
        !passed.has(p.user_id) &&
        !blocked.has(p.user_id) &&
        wantsGender(me.interested_in, p.gender) &&
        wantsGender(p.interested_in, me.gender)
    )
    .map((p) => ({
      ...p,
      is_verified: verifiedSet.has(p.user_id),
    }));
}

/* --------------------------- LIKES, MATCHES, REPORTS --------------------------- */
export async function likeDatingProfile(userId, targetUserId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !targetUserId) {
    return { matched: false, peerUsername: null, limitReached: false, error: "Please log in." };
  }

  const { error } = await supabase
    .from("dating_likes")
    .insert({ from_user: userId, to_user: targetUserId });

  if (error && error.code !== "23505") {
    const isQuota =
      error.code === "42501" ||
      /row-level security|policy/i.test(error.message || "");
    return {
      matched: false,
      peerUsername: null,
      limitReached: isQuota,
      error: isQuota
        ? "You have used your 5 free likes for today. Upgrade for unlimited likes!"
        : error.message,
    };
  }

  const { data: back } = await supabase
    .from("dating_likes")
    .select("id")
    .eq("from_user", targetUserId)
    .eq("to_user", userId)
    .maybeSingle();

  let peerUsername = null;
  if (back) {
    const { data: matches } = await supabase.rpc("get_dating_matches");
    const found = (matches || []).find((m) => m.user_id === targetUserId);
    peerUsername = found?.username || null;
  }

  broadcastDatingUpdate([targetUserId], {
    kind: back ? "match" : "like",
    fromUserId: userId,
  });

  return { matched: Boolean(back), peerUsername, limitReached: false, error: null };
}

export async function fetchDatingMatches() {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("get_dating_matches");
  return error || !Array.isArray(data) ? [] : data;
}

const DATING_BLOCKS_STORAGE_PREFIX = "cc_dating_blocks_";

function readLocalDatingBlocks(userId) {
  if (typeof window === "undefined" || !userId) return [];
  try {
    const raw = window.localStorage.getItem(`${DATING_BLOCKS_STORAGE_PREFIX}${userId}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalDatingBlocks(userId, ids) {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(
      `${DATING_BLOCKS_STORAGE_PREFIX}${userId}`,
      JSON.stringify(Array.from(new Set(ids)))
    );
  } catch {
    // ignore storage errors
  }
}

const DATING_PASSES_STORAGE_PREFIX = "cc_dating_passes_";

function readLocalDatingPasses(userId) {
  if (typeof window === "undefined" || !userId) return [];
  try {
    const raw = window.localStorage.getItem(`${DATING_PASSES_STORAGE_PREFIX}${userId}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalDatingPasses(userId, ids) {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(
      `${DATING_PASSES_STORAGE_PREFIX}${userId}`,
      JSON.stringify(Array.from(new Set(ids)))
    );
  } catch {
    // ignore storage errors
  }
}

export async function fetchPassedDatingUserIds(userId) {
  const local = readLocalDatingPasses(userId);
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return local;
  try {
    const { data, error } = await supabase
      .from("dating_passes")
      .select("to_user")
      .eq("from_user", userId);
    if (error) return local;
    const merged = Array.from(
      new Set([...local, ...(data || []).map((r) => r.to_user).filter(Boolean)])
    );
    writeLocalDatingPasses(userId, merged);
    return merged;
  } catch {
    return local;
  }
}

export async function recordDatingPass(userId, targetUserId) {
  if (!userId || !targetUserId) return { error: null };
  const existing = readLocalDatingPasses(userId);
  writeLocalDatingPasses(userId, [...existing, targetUserId]);
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { error: null };
  try {
    await supabase
      .from("dating_passes")
      .upsert(
        { from_user: userId, to_user: targetUserId },
        { onConflict: "from_user,to_user" }
      );
  } catch {}
  return { error: null };
}

export async function unpassDatingProfile(userId, targetUserId) {
  if (!userId || !targetUserId) return { error: null };
  const existing = readLocalDatingPasses(userId);
  writeLocalDatingPasses(
    userId,
    existing.filter((id) => id !== targetUserId)
  );
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { error: null };
  try {
    await supabase
      .from("dating_passes")
      .delete()
      .eq("from_user", userId)
      .eq("to_user", targetUserId);
  } catch {}
  return { error: null };
}

export async function fetchBlockedDatingUserIds(userId) {
  const local = readLocalDatingBlocks(userId);
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return local;
  try {
    const { data, error } = await supabase
      .from("dating_blocks")
      .select("blocked_id")
      .eq("blocker_id", userId);
    if (error) return local;
    const merged = Array.from(
      new Set([...local, ...(data || []).map((r) => r.blocked_id).filter(Boolean)])
    );
    writeLocalDatingBlocks(userId, merged);
    return merged;
  } catch {
    return local;
  }
}

export async function reportDatingUser(reporterId, reportedUser, reason) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !reporterId || !reportedUser) return { error: "Please log in." };

  const [{ data: myLike }, { data: theirLike }, { data: chatMsgs }] =
    await Promise.all([
      supabase
        .from("dating_likes")
        .select("id")
        .eq("from_user", reporterId)
        .eq("to_user", reportedUser)
        .maybeSingle(),
      supabase
        .from("dating_likes")
        .select("id")
        .eq("from_user", reportedUser)
        .eq("to_user", reporterId)
        .maybeSingle(),
      supabase
        .from("dating_messages")
        .select("id")
        .or(
          `and(sender_id.eq.${reporterId},recipient_id.eq.${reportedUser}),and(sender_id.eq.${reportedUser},recipient_id.eq.${reporterId})`
        )
        .limit(1),
    ]);

  if (!myLike?.id || !theirLike?.id) {
    return { error: "You can only report someone you have matched with." };
  }
  if (!Array.isArray(chatMsgs) || chatMsgs.length === 0) {
    return {
      error: "You can only report a match after you have started texting in chat.",
    };
  }

  const { error } = await supabase.from("dating_reports").insert({
    reporter_id: reporterId,
    reported_user: reportedUser,
    reason,
  });
  return { error: error?.message || null };
}

export async function unmatchDatingUser(userId, targetUserId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !targetUserId) return { error: "Invalid request." };
  const { error } = await supabase
    .from("dating_likes")
    .delete()
    .eq("from_user", userId)
    .eq("to_user", targetUserId);
  return { error: error?.message || null };
}

export async function blockDatingUser(userId, targetUserId) {
  if (!userId || !targetUserId) return { error: "Invalid request." };
  const local = readLocalDatingBlocks(userId);
  writeLocalDatingBlocks(userId, [...local, targetUserId]);

  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { error: null };

  const { error: blockErr } = await supabase
    .from("dating_blocks")
    .upsert(
      { blocker_id: userId, blocked_id: targetUserId },
      { onConflict: "blocker_id,blocked_id" }
    );

  if (blockErr && !/dating_blocks/i.test(blockErr.message || "")) {
    return { error: blockErr.message };
  }
  return { error: null };
}

export async function unblockDatingUser(userId, targetUserId) {
  if (!userId || !targetUserId) return { error: "Invalid request." };
  const local = readLocalDatingBlocks(userId).filter((id) => id !== targetUserId);
  writeLocalDatingBlocks(userId, local);

  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { error: null };

  const { error } = await supabase
    .from("dating_blocks")
    .delete()
    .eq("blocker_id", userId)
    .eq("blocked_id", targetUserId);

  if (error && !/dating_blocks/i.test(error.message || "")) {
    return { error: error.message };
  }
  return { error: null };
}

/* -------------------------------- PAYMENTS -------------------------------- */
let paystackScriptPromise = null;
function loadPaystackScript() {
  if (typeof window === "undefined") return Promise.reject(new Error("No window"));
  if (window.PaystackPop) return Promise.resolve();
  if (!paystackScriptPromise) {
    paystackScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://js.paystack.co/v1/inline.js";
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        paystackScriptPromise = null;
        reject(new Error("Could not load Paystack. Check your connection."));
      };
      document.body.appendChild(script);
    });
  }
  return paystackScriptPromise;
}

export async function verifyDatingPayment(reference) {
  const supabase = getSupabaseBrowserClient();
  const { data } = (await supabase?.auth.getSession()) || {};
  const token = data?.session?.access_token;
  if (!token) return { ok: false, error: "Please log in again." };

  try {
    const res = await fetch("/api/dating/verify", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ reference }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: json.error || "Could not verify payment." };
    return { ok: true, paidUntil: json.paidUntil };
  } catch {
    return { ok: false, error: "Network error while verifying payment." };
  }
}

/**
 * Opens the Paystack checkout. Resolves with { ok, paidUntil } once the payment
 * has been verified by OUR server (never trust the browser callback alone).
 */
export async function startDatingCheckout({ userId, email, amountKobo }) {
  const publicKey = process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY;
  if (!publicKey) {
    return { ok: false, error: "Payments are not switched on yet. Please try again soon." };
  }
  if (!email) return { ok: false, error: "Your account needs an email address to pay." };

  try {
    await loadPaystackScript();
  } catch (e) {
    return { ok: false, error: e.message };
  }

  return new Promise((resolve) => {
    const reference = `MCD-${userId.slice(0, 8)}-${Date.now()}`;
    let finished = false;

    const handler = window.PaystackPop.setup({
      key: publicKey,
      email,
      amount: amountKobo,
      currency: "NGN",
      ref: reference,
      metadata: {
        user_id: userId,
        product: "mouau-connect-dating-monthly",
      },
      // Must be a plain (non-async) function for Paystack inline.
      callback: function (response) {
        finished = true;
        verifyDatingPayment(response.reference).then(resolve);
      },
      onClose: function () {
        if (!finished) resolve({ ok: false, cancelled: true });
      },
    });
    handler.openIframe();
  });
}
