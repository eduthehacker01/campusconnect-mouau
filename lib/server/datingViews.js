import crypto from "node:crypto";
import { broadcastServerDatingUpdate } from "@/lib/server/realtimeBroadcast";

const RECENT_VISIT_CACHE_TTL_MS = 5 * 60 * 1000;
const recentVisitCache = new Map();

function pruneRecentVisitCache(nowMs) {
  if (recentVisitCache.size <= 500) return;
  for (const [k, expiresAt] of recentVisitCache.entries()) {
    if (expiresAt <= nowMs) recentVisitCache.delete(k);
  }
}

export function clearRecentVisitCacheForTests() {
  recentVisitCache.clear();
}

function normalizeIsoTimestamp(value) {
  if (!value) return "";
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : String(value).trim();
}

function getSealKey(secretHint = "") {
  const secret =
    secretHint ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.DATING_VIEW_TOKEN_SECRET ||
    "mouau-dating-view-seal-fallback";
  return crypto.createHash("sha256").update(secret).digest();
}

function sealViewToken(payload, secretHint = "") {
  const key = getSealKey(secretHint);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = JSON.stringify(payload);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

function unsealViewToken(token, secretHint = "") {
  if (!token || typeof token !== "string") return null;
  try {
    const raw = Buffer.from(token, "base64url");
    if (raw.length < 29) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const ciphertext = raw.subarray(28);
    const key = getSealKey(secretHint);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    const parsed = JSON.parse(decrypted.toString("utf8"));
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function extractSealedTokenFromNotification(row) {
  if (typeof row?.metadata?.rv === "string" && row.metadata.rv) {
    return row.metadata.rv;
  }
  if (typeof row?.href === "string") {
    const idx = row.href.indexOf("rv=");
    if (idx !== -1) {
      return row.href.slice(idx + 3).split("&")[0];
    }
  }
  return "";
}

async function insertSealedViewNotification(service, { viewedId, token }) {
  const baseRow = {
    user_id: viewedId,
    type: "view",
    title: "Someone viewed your dating profile 👀",
    body: "Open MOUAU Dating to see who checked out your profile.",
    href: "/dating",
  };

  if (token) {
    const withMeta = await service
      .from("notifications")
      .insert({ ...baseRow, metadata: { rv: token } });
    if (!withMeta.error) return { error: null };

    // Fallback if migration 038 didn't add notifications.metadata column yet
    if (
      withMeta.error.code === "42703" ||
      withMeta.error.code === "PGRST204" ||
      /metadata/i.test(withMeta.error.message || "")
    ) {
      const withHref = await service
        .from("notifications")
        .insert({ ...baseRow, href: `/dating?rv=${encodeURIComponent(token)}` });
      return { error: withHref.error || null };
    }
    return { error: withMeta.error };
  }

  const res = await service.from("notifications").insert(baseRow);
  return { error: res.error || null };
}

/**
 * Fetches all dating profile view events for `viewedId`, combining native
 * multi-row `dating_views` entries with encrypted `notifications` archive
 * entries (used automatically when migration 069 hasn't dropped the single-row
 * unique constraint yet). Masks viewer identities unless Premium is active.
 */
export async function fetchDatingProfileViews(
  service,
  viewedId,
  { now = new Date(), sealSecret = "" } = {}
) {
  if (!service || !viewedId) {
    return { views: [], error: "Service unavailable." };
  }

  const [accessRes, blocksRes, directViewsRes, notifViewsRes] = await Promise.all([
    service
      .from("dating_access")
      .select("paid_until")
      .eq("user_id", viewedId)
      .maybeSingle(),
    service
      .from("dating_blocks")
      .select("blocker_id, blocked_id")
      .or(`blocker_id.eq.${viewedId},blocked_id.eq.${viewedId}`),
    service
      .from("dating_views")
      .select("viewer_id, viewed_at")
      .eq("viewed_id", viewedId)
      .order("viewed_at", { ascending: false })
      .limit(60),
    service
      .from("notifications")
      .select("*")
      .eq("user_id", viewedId)
      .eq("type", "view")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  if (directViewsRes.error) {
    return {
      views: [],
      error: directViewsRes.error.message || "Could not load profile views.",
    };
  }
  if (notifViewsRes.error) {
    return {
      views: [],
      error: notifViewsRes.error.message || "Could not load view history.",
    };
  }

  const paidUntil = accessRes.data?.paid_until || null;
  const hasAccess = Boolean(paidUntil && new Date(paidUntil).getTime() > now.getTime());

  const blockedIds = new Set();
  for (const b of blocksRes.data || []) {
    if (b.blocker_id && b.blocker_id !== viewedId) blockedIds.add(b.blocker_id);
    if (b.blocked_id && b.blocked_id !== viewedId) blockedIds.add(b.blocked_id);
  }

  const combined = [];
  const seenKeys = new Set();

  const pushEntry = (viewerId, viewedAt, visitId = "") => {
    if (!viewerId || viewerId === viewedId || blockedIds.has(viewerId) || !viewedAt) return;
    const canonicalIso = normalizeIsoTimestamp(viewedAt);
    if (!canonicalIso) return;
    const timeKey = `${viewerId}::${canonicalIso}`;
    // Deduplicate identical visit timestamps across Postgres (+00:00) and JS ISO (Z)
    // as well as mirrored visitId tokens from pre-069 fallbacks.
    const visitKey = visitId ? `visit::${visitId}` : "";
    if (seenKeys.has(timeKey) || (visitKey && seenKeys.has(visitKey))) return;
    seenKeys.add(timeKey);
    if (visitKey) seenKeys.add(visitKey);
    combined.push({ viewer_id: viewerId, viewed_at: canonicalIso });
  };

  // Process sealed notification view entries first (they may carry visitId)
  for (const n of notifViewsRes.data || []) {
    const token = extractSealedTokenFromNotification(n);
    if (!token) continue;
    const unsealed = unsealViewToken(token, sealSecret);
    if (!unsealed || unsealed.t !== viewedId || !unsealed.v || !unsealed.at) continue;
    pushEntry(unsealed.v, unsealed.at, unsealed.id || "");
  }

  for (const row of directViewsRes.data || []) {
    pushEntry(row.viewer_id, row.viewed_at);
  }

  combined.sort(
    (a, b) => new Date(b.viewed_at).getTime() - new Date(a.viewed_at).getTime()
  );
  const limited = combined.slice(0, 60);

  if (limited.length === 0) {
    return { views: [], error: null };
  }

  const viewerIds = Array.from(new Set(limited.map((v) => v.viewer_id)));
  const { data: profiles } = await service
    .from("dating_profiles")
    .select("user_id, display_name, age, location, photo_url")
    .in("user_id", viewerIds);

  const profileMap = new Map((profiles || []).map((p) => [p.user_id, p]));

  const views = limited
    .map((entry) => {
      const p = profileMap.get(entry.viewer_id);
      if (!p) return null;
      return {
        user_id: hasAccess ? p.user_id : null,
        display_name: hasAccess ? p.display_name : "Someone nearby",
        age: hasAccess ? p.age : null,
        location: hasAccess ? p.location : "MOUAU · Umudike",
        photo_url: p.photo_url,
        viewed_at: entry.viewed_at,
        is_locked: !hasAccess,
      };
    })
    .filter(Boolean);

  return { views, error: null };
}

/**
 * Records a genuine dating profile view event from `viewerId` to `viewedId`.
 * Uses ONLY tables granted to service_role (`dating_views`, `notifications`,
 * `dating_blocks`, `dating_profiles`) with explicit error propagation.
 */
export async function recordDatingProfileView(
  service,
  { viewerId, viewedId, visitId = "", now = new Date(), sealSecret = "" }
) {
  if (!service || !viewerId || !viewedId || viewerId === viewedId) {
    return { ok: false, status: 400, error: "Invalid target profile." };
  }

  const cleanVisitId =
    typeof visitId === "string" ? visitId.trim().slice(0, 96) : "";
  const nowMs = now.getTime();

  if (cleanVisitId) {
    pruneRecentVisitCache(nowMs);
    const cacheKey = `${viewerId}::${viewedId}::${cleanVisitId}`;
    const existingExpiry = recentVisitCache.get(cacheKey);
    if (existingExpiry && existingExpiry > nowMs) {
      return { ok: true, deduplicated: true };
    }
    recentVisitCache.set(cacheKey, nowMs + RECENT_VISIT_CACHE_TTL_MS);
  }

  // Respect dating blocks and ensure target profile exists
  const [blockRes, targetProfRes] = await Promise.all([
    service
      .from("dating_blocks")
      .select("id")
      .or(
        `and(blocker_id.eq.${viewerId},blocked_id.eq.${viewedId}),and(blocker_id.eq.${viewedId},blocked_id.eq.${viewerId})`
      )
      .limit(1)
      .maybeSingle(),
    service
      .from("dating_profiles")
      .select("user_id")
      .eq("user_id", viewedId)
      .maybeSingle(),
  ]);

  if (blockRes.data?.id) {
    return { ok: true, ignored: true };
  }
  if (!targetProfRes.data?.user_id) {
    return { ok: true, ignored: true };
  }

  const nowIso = now.toISOString();

  // Attempt insert with visit_id first (post-069 schema)
  const insertPayload = cleanVisitId
    ? { viewer_id: viewerId, viewed_id: viewedId, viewed_at: nowIso, visit_id: cleanVisitId }
    : { viewer_id: viewerId, viewed_id: viewedId, viewed_at: nowIso };

  let { error: insertErr } = await service.from("dating_views").insert(insertPayload);
  let missingVisitIdColumn = false;

  if (
    insertErr &&
    cleanVisitId &&
    insertErr.code !== "23505" &&
    (insertErr.code === "42703" ||
      insertErr.code === "PGRST204" ||
      /column.*visit_id|could not find the 'visit_id' column/i.test(insertErr.message || ""))
  ) {
    missingVisitIdColumn = true;

    // Cross-lambda idempotency check in notifications before inserting without visit_id
    const { data: recentNotifs } = await service
      .from("notifications")
      .select("*")
      .eq("user_id", viewedId)
      .eq("type", "view")
      .order("created_at", { ascending: false })
      .limit(30);

    for (const n of recentNotifs || []) {
      const unsealed = unsealViewToken(extractSealedTokenFromNotification(n), sealSecret);
      if (unsealed && unsealed.id === cleanVisitId) {
        return { ok: true, deduplicated: true };
      }
    }

    const retry = await service
      .from("dating_views")
      .insert({ viewer_id: viewerId, viewed_id: viewedId, viewed_at: nowIso });
    insertErr = retry.error;
  }

  if (!insertErr) {
    // If 069 hasn't added visit_id/trg_notify_dating_view yet, also record sealed notification token
    if (missingVisitIdColumn) {
      const token = sealViewToken(
        { v: viewerId, t: viewedId, at: nowIso, id: cleanVisitId },
        sealSecret
      );
      await insertSealedViewNotification(service, { viewedId, token });
    }
    await broadcastServerDatingUpdate([viewedId], { kind: "view", viewed_at: nowIso });
    return { ok: true, viewed_at: nowIso };
  }

  const errBlob = `${insertErr.message || ""} ${insertErr.details || ""} ${insertErr.constraint || ""}`;
  if (
    insertErr.code === "23505" &&
    cleanVisitId &&
    /visit_id/i.test(errBlob)
  ) {
    return { ok: true, deduplicated: true };
  }

  // Pre-069 fallback: unique (viewer_id, viewed_id) exists on dating_views.
  // Preserve prior timestamp (if not yet sealed in notifications) + record new visit in notifications.
  if (insertErr.code === "23505" || /duplicate key/i.test(insertErr.message || "")) {
    const [{ data: existing }, { data: recentNotifs }] = await Promise.all([
      service
        .from("dating_views")
        .select("viewed_at")
        .eq("viewer_id", viewerId)
        .eq("viewed_id", viewedId)
        .maybeSingle(),
      service
        .from("notifications")
        .select("*")
        .eq("user_id", viewedId)
        .eq("type", "view")
        .order("created_at", { ascending: false })
        .limit(40),
    ]);

    const seenPairs = new Set();
    for (const n of recentNotifs || []) {
      const unsealed = unsealViewToken(extractSealedTokenFromNotification(n), sealSecret);
      if (!unsealed) continue;
      if (cleanVisitId && unsealed.id === cleanVisitId) {
        return { ok: true, deduplicated: true };
      }
      if (unsealed.v && unsealed.at) {
        seenPairs.add(`${unsealed.v}::${normalizeIsoTimestamp(unsealed.at)}`);
      }
    }

    // If the earlier row in dating_views wasn't in notifications yet (e.g., created pre-deploy),
    // seal & preserve it in notifications before overwriting dating_views.viewed_at.
    const normalizedExistingAt = normalizeIsoTimestamp(existing?.viewed_at);
    if (normalizedExistingAt && !seenPairs.has(`${viewerId}::${normalizedExistingAt}`)) {
      const legacyToken = sealViewToken(
        {
          v: viewerId,
          t: viewedId,
          at: normalizedExistingAt,
          id: `legacy-${viewerId}-${normalizedExistingAt}`,
        },
        sealSecret
      );
      const { error: legacyErr } = await insertSealedViewNotification(service, {
        viewedId,
        token: legacyToken,
      });
      if (legacyErr) {
        return {
          ok: false,
          status: 500,
          error: legacyErr.message || "Could not preserve prior profile view.",
        };
      }
    }

    const newToken = sealViewToken(
      { v: viewerId, t: viewedId, at: nowIso, id: cleanVisitId || `v-${nowMs}` },
      sealSecret
    );

    const [updRes, notifRes] = await Promise.all([
      service
        .from("dating_views")
        .update({ viewed_at: nowIso })
        .eq("viewer_id", viewerId)
        .eq("viewed_id", viewedId),
      insertSealedViewNotification(service, { viewedId, token: newToken }),
    ]);

    if (updRes.error) {
      return {
        ok: false,
        status: 500,
        error: updRes.error.message || "Could not update profile view.",
      };
    }
    if (notifRes.error) {
      return {
        ok: false,
        status: 500,
        error: notifRes.error.message || "Could not record repeat profile view.",
      };
    }

    await broadcastServerDatingUpdate([viewedId], { kind: "view", viewed_at: nowIso });
    return { ok: true, viewed_at: nowIso };
  }

  return {
    ok: false,
    status: 500,
    error: insertErr.message || "Could not record profile view.",
  };
}
