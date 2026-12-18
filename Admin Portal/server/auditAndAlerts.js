export const DEFAULT_PLATFORM_SETTINGS = {
  id: 1,
  default_suspension_hours: 48,
  elevated_report_threshold: 4,
  high_priority_report_threshold: 7,
  critical_report_threshold: 10,
  auto_flag_on_critical_reports: true,
  require_deletion_reason: true,
  appeals_enabled: true,
  verification_auto_notify: true,
};

export async function getPlatformSettings(service) {
  if (!service) return { ...DEFAULT_PLATFORM_SETTINGS };
  try {
    const { data, error } = await service
      .from("platform_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();
    if (error || !data) return { ...DEFAULT_PLATFORM_SETTINGS };
    return {
      ...DEFAULT_PLATFORM_SETTINGS,
      ...data,
      default_suspension_hours: Math.max(1, Number(data.default_suspension_hours) || 48),
      elevated_report_threshold: Math.max(2, Number(data.elevated_report_threshold) || 4),
      high_priority_report_threshold: Math.max(3, Number(data.high_priority_report_threshold) || 7),
      critical_report_threshold: Math.max(5, Number(data.critical_report_threshold) || 10),
    };
  } catch {
    return { ...DEFAULT_PLATFORM_SETTINGS };
  }
}

export async function logAdminAction(
  service,
  { adminId, adminRole, action, targetType = null, targetId = null, reason = null, metadata = {} }
) {
  if (!service || !action) return { error: null };
  try {
    const { error } = await service.from("admin_activity_logs").insert({
      admin_id: adminId || null,
      admin_role: adminRole || "unknown",
      action,
      target_type: targetType,
      target_id: targetId ? String(targetId) : null,
      reason: reason ? String(reason).slice(0, 500) : null,
      metadata: metadata && typeof metadata === "object" ? metadata : {},
    });
    return { error };
  } catch (e) {
    return { error: e };
  }
}

export async function createAdminNotification(
  service,
  {
    targetRole = null,
    targetAdminId = null,
    type = "system",
    severity = "info",
    title,
    body = "",
    href = "/admin-portal",
  }
) {
  if (!service || !title) return;
  try {
    await service.from("admin_notifications").insert({
      target_role: targetRole,
      target_admin_id: targetAdminId,
      type,
      severity: ["info", "warning", "critical"].includes(severity) ? severity : "info",
      title: String(title).slice(0, 200),
      body: body ? String(body).slice(0, 1000) : null,
      href: href || "/admin-portal",
    });
  } catch {}
}

export async function notifyPlatformUser(
  service,
  { userId, type = "moderation", title, body = "", href = "/dashboard/account" }
) {
  if (!service || !userId || !title) return;
  try {
    await service.from("notifications").insert({
      user_id: userId,
      type,
      title: String(title).slice(0, 200),
      body: body ? String(body).slice(0, 1000) : null,
      href,
    });
  } catch {}
}

/**
 * Automatically lifts any expired temporary suspensions so DB state stays consistent
 * across user lists, admin overviews, and user access checks.
 */
export async function autoRestoreExpiredSuspensions(service, specificUserId = null) {
  if (!service) return;
  try {
    let query = service
      .from("profiles")
      .update({
        account_status: "active",
        suspended_until: null,
        suspension_reason: null,
        updated_at: new Date().toISOString(),
      })
      .eq("account_status", "suspended")
      .lte("suspended_until", new Date().toISOString());

    if (specificUserId) {
      query = query.eq("id", specificUserId);
    }
    await query;
  } catch {}
}

/**
 * Computes deduplicated qualifying report counts per reported user across both
 * `reports` and `dating_reports` (excluding dismissed/rejected reports).
 */
export async function computeQualifyingReportMap(service, specificUserId = null) {
  const userBuckets = new Map();
  if (!service) return userBuckets;

  const IGNORED_STATUSES = new Set(["rejected", "dismissed"]);

  let stdQuery = service
    .from("reports")
    .select("id, reporter_id, reporter_fingerprint, reported_user_id, target_type, target_id, reason, status, created_at")
    .order("created_at", { ascending: false });
  let datingQuery = service
    .from("dating_reports")
    .select("id, reporter_id, reported_user, reason, status, created_at")
    .order("created_at", { ascending: false });

  if (specificUserId) {
    stdQuery = stdQuery.eq("reported_user_id", specificUserId).limit(200);
    datingQuery = datingQuery.eq("reported_user", specificUserId).limit(200);
  } else {
    stdQuery = stdQuery.limit(2000);
    datingQuery = datingQuery.limit(1000);
  }

  const [stdRes, datingRes] = await Promise.all([stdQuery, datingQuery]);

  const registerIncident = (reportedUserId, reporterKey, dedupeKey, reportObj) => {
    if (!reportedUserId) return;
    if (!userBuckets.has(reportedUserId)) {
      userBuckets.set(reportedUserId, {
        qualifyingCount: 0, // Distinct reporters (used for 1-3 / 4-6 / 7-9 / 10+ thresholds)
        distinctIncidentCount: 0,
        totalCount: 0,
        seenReporters: new Set(),
        seenKeys: new Set(),
        reasons: new Set(),
        reports: [],
      });
    }
    const entry = userBuckets.get(reportedUserId);
    entry.totalCount += 1;
    entry.reports.push(reportObj);
    if (reportObj.reason) entry.reasons.add(reportObj.reason);
    const st = String(reportObj.status || "pending").toLowerCase();
    if (!IGNORED_STATUSES.has(st)) {
      if (!entry.seenKeys.has(dedupeKey)) {
        entry.seenKeys.add(dedupeKey);
        entry.distinctIncidentCount += 1;
      }
      if (reporterKey && !entry.seenReporters.has(reporterKey)) {
        entry.seenReporters.add(reporterKey);
        entry.qualifyingCount += 1;
      }
    }
  };

  for (const r of stdRes.data || []) {
    if (!r.reported_user_id) continue;
    const reporterKey = r.reporter_id
      ? `u:${r.reporter_id}`
      : r.reporter_fingerprint
      ? `g:${r.reporter_fingerprint}`
      : `r:${r.id}`;
    const dedupeKey = `${reporterKey}::${r.target_type}::${r.target_id}`;
    registerIncident(r.reported_user_id, reporterKey, dedupeKey, { ...r, source: "reports" });
  }

  for (const dr of datingRes.data || []) {
    if (!dr.reported_user) continue;
    const reporterKey = dr.reporter_id ? `u:${dr.reporter_id}` : `dr:${dr.id}`;
    const dedupeKey = `${reporterKey}::dating_profile::${dr.reported_user}`;
    registerIncident(dr.reported_user, reporterKey, dedupeKey, {
      ...dr,
      reported_user_id: dr.reported_user,
      target_type: "dating_profile",
      target_id: dr.reported_user,
      source: "dating_reports",
    });
  }

  return userBuckets;
}

export function classifyReportSeverity(count, settings = DEFAULT_PLATFORM_SETTINGS) {
  const c = Number(count || 0);
  if (c >= settings.critical_report_threshold) {
    return { tier: "critical", label: "Critical Alert (10+)", tone: "rose" };
  }
  if (c >= settings.high_priority_report_threshold) {
    return { tier: "high", label: "High-Priority (7-9)", tone: "orange" };
  }
  if (c >= settings.elevated_report_threshold) {
    return { tier: "elevated", label: "Increased Attention (4-6)", tone: "amber" };
  }
  return { tier: "normal", label: "Normal Monitoring (1-3)", tone: "slate" };
}
