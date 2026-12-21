import {
  autoRestoreExpiredSuspensions,
  classifyReportSeverity,
  computeQualifyingReportMap,
  getPlatformSettings,
} from "@admin/server/auditAndAlerts";

async function safeCount(queryPromise) {
  try {
    const { count, error } = await queryPromise;
    if (error) return 0;
    return Number(count || 0);
  } catch {
    return 0;
  }
}

async function safeRows(queryPromise) {
  try {
    const { data, error } = await queryPromise;
    if (error || !Array.isArray(data)) return [];
    return data;
  } catch {
    return [];
  }
}

function buildDailySeries(days, buckets) {
  const dayKeys = [];
  const map = new Map();
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("en-NG", { month: "short", day: "numeric", timeZone: "UTC" });
    dayKeys.push(key);
    map.set(key, { date: key, label, count: 0 });
  }
  for (const row of buckets) {
    const iso = row?.created_at || row?.published_at;
    if (!iso) continue;
    const key = String(iso).slice(0, 10);
    if (map.has(key)) {
      map.get(key).count += 1;
    }
  }
  return dayKeys.map((k) => map.get(k));
}

function buildMonthlySeries(months, buckets) {
  const keys = [];
  const map = new Map();
  const now = new Date();
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = d.toISOString().slice(0, 7);
    const label = d.toLocaleDateString("en-NG", { month: "short", year: "2-digit", timeZone: "UTC" });
    keys.push(key);
    map.set(key, { date: key, label, count: 0 });
  }
  for (const row of buckets) {
    const iso = row?.created_at || row?.published_at;
    if (!iso) continue;
    const key = String(iso).slice(0, 7);
    if (map.has(key)) map.get(key).count += 1;
  }
  return keys.map((k) => map.get(k));
}

export async function fetchAdminOverviewData(service) {
  autoRestoreExpiredSuspensions(service).catch(() => {});

  const sinceIso = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const nowIso = new Date().toISOString();

  // Batch Supabase queries cleanly (9-10 concurrent queries per wave) so the
  // Supabase connection pooler is never saturated during dashboard cold loads.
  const [
    settings,
    reportMap,
    totalUsers,
    activeUsers,
    suspendedUsers,
    bannedUsers,
    pendingReportsStd,
    underReviewReportsStd,
    resolvedReportsStd,
  ] = await Promise.all([
    getPlatformSettings(service),
    computeQualifyingReportMap(service),
    safeCount(service.from("profiles").select("id", { count: "exact", head: true })),
    safeCount(service.from("profiles").select("id", { count: "exact", head: true }).eq("account_status", "active")),
    safeCount(service.from("profiles").select("id", { count: "exact", head: true }).eq("account_status", "suspended")),
    safeCount(service.from("profiles").select("id", { count: "exact", head: true }).eq("account_status", "banned")),
    safeCount(service.from("reports").select("id", { count: "exact", head: true }).in("status", ["open", "pending", "escalated"])),
    safeCount(service.from("reports").select("id", { count: "exact", head: true }).eq("status", "under_review")),
    safeCount(service.from("reports").select("id", { count: "exact", head: true }).in("status", ["reviewed", "resolved", "dismissed", "rejected"])),
  ]);

  const [
    datingReportsCount,
    communityPostsCount,
    blogArticlesCount,
    totalEvents,
    upcomingEvents,
    pastEvents,
    totalCommunities,
    totalBusinesses,
    verificationRequests,
    roleVerificationRequests,
  ] = await Promise.all([
    safeCount(service.from("dating_reports").select("id", { count: "exact", head: true })),
    safeCount(service.from("community_posts").select("id", { count: "exact", head: true })),
    safeCount(service.from("blog_articles").select("id", { count: "exact", head: true }).eq("status", "published")),
    safeCount(service.from("events").select("id", { count: "exact", head: true })),
    safeCount(service.from("events").select("id", { count: "exact", head: true }).eq("status", "published").gte("starts_at", nowIso)),
    safeCount(service.from("events").select("id", { count: "exact", head: true }).or(`status.eq.past,starts_at.lt.${nowIso}`)),
    safeCount(service.from("communities").select("id", { count: "exact", head: true })),
    safeCount(service.from("businesses").select("id", { count: "exact", head: true })),
    safeCount(service.from("verification_requests").select("id", { count: "exact", head: true }).in("status", ["pending", "under_review", "info_requested"])),
    safeCount(
      service
        .from("verification_requests")
        .select("id", { count: "exact", head: true })
        .like("id_document_type", "ROLE_APP:%")
        .in("status", ["pending", "under_review", "info_requested"])
    ),
  ]);

  const [
    adsRows,
    recentRegistrations,
    latestReportsRows,
    recentSuspensionsRows,
    recentRemovalsRows,
    recentLogs,
    recentUsersSeriesRows,
    recentReportsSeriesRows,
    recentDatingSeriesRows,
    recentPostsRows,
    recentBlogsRows,
    recentEventsRows,
  ] = await Promise.all([
    safeRows(service.from("advertisements").select("id, title, advertiser_name, format, status, payment_reference, amount_ngn, impressions_count, clicks_count, starts_at, expires_at, created_at").order("created_at", { ascending: false }).limit(200)),
    safeRows(service.from("profiles").select("id, full_name, username, role, account_category, kyc_status, account_status, admin_role, created_at").order("created_at", { ascending: false }).limit(8)),
    safeRows(service.from("reports").select("id, target_type, target_id, target_title, reason, status, created_at").order("created_at", { ascending: false }).limit(6)),
    safeRows(service.from("profiles").select("id, full_name, username, account_status, suspended_until, suspension_reason, banned_at, ban_reason, updated_at").in("account_status", ["suspended", "banned"]).order("updated_at", { ascending: false }).limit(6)),
    safeRows(service.from("content_moderation_archive").select("id, target_table, target_id, title_preview, moderation_action, reason, moderator_role, created_at").order("created_at", { ascending: false }).limit(6)),
    safeRows(service.from("admin_activity_logs").select("id, admin_id, admin_role, action, target_type, target_id, reason, created_at").order("created_at", { ascending: false }).limit(8)),
    safeRows(service.from("profiles").select("created_at").order("created_at", { ascending: false }).limit(500)),
    safeRows(service.from("reports").select("created_at").gte("created_at", sinceIso)),
    safeRows(service.from("dating_reports").select("created_at").gte("created_at", sinceIso)),
    safeRows(service.from("community_posts").select("created_at").gte("created_at", sinceIso)),
    safeRows(service.from("blog_articles").select("published_at").gte("published_at", sinceIso)),
    safeRows(service.from("events").select("created_at").gte("created_at", sinceIso)),
  ]);

  // Fallback for recentRegistrations if migration 052 columns not applied yet
  const safeRegistrations =
    recentRegistrations.length > 0
      ? recentRegistrations
      : await safeRows(
          service
            .from("profiles")
            .select("id, full_name, username, role, account_category, kyc_status, is_admin, created_at")
            .order("created_at", { ascending: false })
            .limit(8)
        );

  // Critical 10+ report alert accounts
  const criticalReportUsers = [];
  for (const [uid, bucket] of reportMap.entries()) {
    if (bucket.qualifyingCount >= settings.critical_report_threshold) {
      criticalReportUsers.push({
        userId: uid,
        qualifyingCount: bucket.qualifyingCount,
        totalCount: bucket.totalCount,
        severity: classifyReportSeverity(bucket.qualifyingCount, settings),
      });
    }
  }
  criticalReportUsers.sort((a, b) => b.qualifyingCount - a.qualifyingCount);

  if (criticalReportUsers.length > 0) {
    const { data: critProfiles } = await service
      .from("profiles")
      .select("id, full_name, username, email, account_status")
      .in("id", criticalReportUsers.slice(0, 20).map((c) => c.userId));
    const pMap = new Map((critProfiles || []).map((p) => [p.id, p]));
    for (const c of criticalReportUsers) {
      c.user = pMap.get(c.userId) || null;
    }
  }

  const nowMs = Date.now();
  let activeAds = 0;
  let pendingAds = 0;
  let totalAdImpressions = 0;
  let totalAdClicks = 0;
  let totalAdRevenueNgn = 0;

  for (const ad of adsRows) {
    totalAdImpressions += Number(ad.impressions_count || 0);
    totalAdClicks += Number(ad.clicks_count || 0);
    if (ad.payment_reference) {
      totalAdRevenueNgn += Number(ad.amount_ngn || 0);
    }
    const expMs = ad.expires_at ? new Date(ad.expires_at).getTime() : 0;
    if (["active", "approved"].includes(ad.status) && ad.payment_reference && expMs > nowMs) {
      activeAds += 1;
    } else if (["pending_review", "paid", "pending_payment"].includes(ad.status)) {
      pendingAds += 1;
    }
  }

  const resolvedActiveUsers =
    activeUsers === 0 && suspendedUsers === 0 && bannedUsers === 0 && totalUsers > 0
      ? totalUsers
      : activeUsers;

  return {
    metrics: {
      totalUsers,
      activeUsers: resolvedActiveUsers,
      suspendedUsers,
      bannedUsers,
      pendingReports: pendingReportsStd + datingReportsCount,
      underReviewReports: underReviewReportsStd,
      resolvedReports: resolvedReportsStd,
      publishedPosts: communityPostsCount + blogArticlesCount,
      totalEvents,
      upcomingEvents,
      pastEvents,
      activeAds,
      pendingAds,
      verificationRequests,
      roleVerificationRequests,
      totalCommunities,
      totalBusinesses,
      totalAdImpressions,
      totalAdClicks,
      totalAdRevenueNgn,
      criticalAlertCount: criticalReportUsers.length,
    },
    criticalReportUsers,
    thresholds: {
      elevated: settings.elevated_report_threshold,
      high: settings.high_priority_report_threshold,
      critical: settings.critical_report_threshold,
    },
    charts: {
      userGrowth: buildDailySeries(14, recentUsersSeriesRows.filter((u) => u.created_at >= sinceIso)),
      monthlyUsers: buildMonthlySeries(6, recentUsersSeriesRows),
      reportsTrend: buildDailySeries(14, [...recentReportsSeriesRows, ...recentDatingSeriesRows]),
      contentPublishing: buildDailySeries(14, [...recentPostsRows, ...recentBlogsRows, ...recentEventsRows]),
      adCampaignActivity: buildDailySeries(14, adsRows.filter((a) => a.created_at >= sinceIso)),
    },
    recentRegistrations: safeRegistrations.map((u) => ({
      id: u.id,
      full_name: u.full_name || "MOUAU Member",
      username: u.username || "",
      role: u.role || u.account_category || "Member",
      kyc_status: u.kyc_status || "unverified",
      account_status: u.account_status || "active",
      admin_role: u.admin_role || null,
      created_at: u.created_at,
    })),
    latestReports: latestReportsRows,
    recentSuspensions: recentSuspensionsRows,
    recentContentRemovals: recentRemovalsRows,
    recentAds: adsRows.slice(0, 6),
    recentAdminActions: recentLogs,
  };
}
