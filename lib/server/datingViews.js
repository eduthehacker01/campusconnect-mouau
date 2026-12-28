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

/**
 * Fetches all dating profile view events for `viewedId`, combining native
 * multi-row `dating_views` entries with pre-069 archived repeat visits.
 * Masks viewer identities unless `viewedId` has active Premium access.
 */
export async function fetchDatingProfileViews(service, viewedId, { now = new Date() } = {}) {
  if (!service || !viewedId) {
    return { views: [], error: "Service unavailable." };
  }

  const [accessRes, blocksRes, directViewsRes, activityViewsRes] = await Promise.all([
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
      .from("account_activities")
      .select("user_id, metadata, created_at")
      .eq("event_type", "dating_profile_view")
      .eq("metadata->>viewed_id", viewedId)
      .order("created_at", { ascending: false })
      .limit(60),
  ]);

  if (directViewsRes.error) {
    return {
      views: [],
      error: directViewsRes.error.message || "Could not load profile views.",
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

  const pushEntry = (viewerId, viewedAt) => {
    if (!viewerId || viewerId === viewedId || blockedIds.has(viewerId) || !viewedAt) return;
    const dedupeKey = `${viewerId}::${viewedAt}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);
    combined.push({ viewer_id: viewerId, viewed_at: viewedAt });
  };

  for (const row of directViewsRes.data || []) {
    pushEntry(row.viewer_id, row.viewed_at);
  }

  for (const act of activityViewsRes.data || []) {
    const viewerId = act.metadata?.viewer_id || act.user_id;
    const viewedAt = act.metadata?.viewed_at || act.created_at;
    pushEntry(viewerId, viewedAt);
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
 * Deduplicates network retries via `visitId` without suppressing legitimate
 * repeat visits, and preserves repeat history even before migration 069 runs.
 */
export async function recordDatingProfileView(
  service,
  { viewerId, viewedId, visitId = "", now = new Date() }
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

  // Respect blocks & restricted accounts
  const [blockRes, viewerProfRes, targetProfRes] = await Promise.all([
    service
      .from("dating_blocks")
      .select("id")
      .or(
        `and(blocker_id.eq.${viewerId},blocked_id.eq.${viewedId}),and(blocker_id.eq.${viewedId},blocked_id.eq.${viewerId})`
      )
      .limit(1)
      .maybeSingle(),
    service
      .from("profiles")
      .select("account_status")
      .eq("id", viewerId)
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
  const viewerStatus = String(viewerProfRes.data?.account_status || "active").toLowerCase();
  if (viewerStatus === "suspended" || viewerStatus === "banned") {
    return { ok: true, ignored: true };
  }
  if (!targetProfRes.data?.user_id) {
    return { ok: true, ignored: true };
  }

  const nowIso = now.toISOString();

  // Attempt insert with visit_id first (post-069 schema)
  let insertPayload = cleanVisitId
    ? { viewer_id: viewerId, viewed_id: viewedId, viewed_at: nowIso, visit_id: cleanVisitId }
    : { viewer_id: viewerId, viewed_id: viewedId, viewed_at: nowIso };

  let { error: insertErr } = await service.from("dating_views").insert(insertPayload);

  // If pre-069 DB doesn't have visit_id column yet, check cross-lambda idempotency & retry without visit_id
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
    const { data: dupMarker } = await service
      .from("account_activities")
      .select("id")
      .eq("user_id", viewerId)
      .in("event_type", ["dating_profile_view", "dating_profile_view_token"])
      .eq("metadata->>visit_id", cleanVisitId)
      .limit(1)
      .maybeSingle();
    if (dupMarker?.id) {
      return { ok: true, deduplicated: true };
    }

    const retry = await service
      .from("dating_views")
      .insert({ viewer_id: viewerId, viewed_id: viewedId, viewed_at: nowIso });
    insertErr = retry.error;
  }

  if (!insertErr) {
    if (missingVisitIdColumn && cleanVisitId) {
      await service.from("account_activities").insert({
        user_id: viewerId,
        event_type: "dating_profile_view_token",
        description: "Dating profile view token",
        metadata: { visit_id: cleanVisitId, viewed_id: viewedId },
      });
    }
    return { ok: true, viewed_at: nowIso };
  }

  // If unique violation came from visit_id retry, deduplicate cleanly
  const errBlob = `${insertErr.message || ""} ${insertErr.details || ""} ${insertErr.constraint || ""}`;
  if (
    insertErr.code === "23505" &&
    cleanVisitId &&
    /visit_id/i.test(errBlob)
  ) {
    return { ok: true, deduplicated: true };
  }

  // Pre-069 fallback: unique (viewer_id, viewed_id) still exists on live DB.
  // Archive previous timestamp into viewerId-owned account_activities and update dating_views.
  if (insertErr.code === "23505" || /duplicate key/i.test(insertErr.message || "")) {
    if (cleanVisitId) {
      const { data: dupAct } = await service
        .from("account_activities")
        .select("id")
        .eq("user_id", viewerId)
        .in("event_type", ["dating_profile_view", "dating_profile_view_token"])
        .eq("metadata->>visit_id", cleanVisitId)
        .limit(1)
        .maybeSingle();
      if (dupAct?.id) {
        return { ok: true, deduplicated: true };
      }
    }

    const { data: existing } = await service
      .from("dating_views")
      .select("viewed_at")
      .eq("viewer_id", viewerId)
      .eq("viewed_id", viewedId)
      .maybeSingle();

    const ops = [
      service
        .from("dating_views")
        .update({ viewed_at: nowIso })
        .eq("viewer_id", viewerId)
        .eq("viewed_id", viewedId),
      service.from("notifications").insert({
        user_id: viewedId,
        type: "view",
        title: "Someone viewed your dating profile 👀",
        body: "Open MOUAU Dating to see who checked out your profile.",
        href: "/dating",
      }),
    ];

    if (existing?.viewed_at) {
      ops.push(
        service.from("account_activities").insert({
          user_id: viewerId,
          event_type: "dating_profile_view",
          description: "Dating profile view",
          metadata: {
            viewer_id: viewerId,
            viewed_id: viewedId,
            viewed_at: existing.viewed_at,
            ...(cleanVisitId ? { visit_id: cleanVisitId } : {}),
          },
        })
      );
    }

    await Promise.allSettled(ops);
    return { ok: true, viewed_at: nowIso };
  }

  return {
    ok: false,
    status: 500,
    error: insertErr.message || "Could not record profile view.",
  };
}
