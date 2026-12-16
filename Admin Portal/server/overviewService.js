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

export async function fetchAdminOverviewData(service) {
  const sinceIso = new Date(Date.now() - 14 * 86_400_000).toISOString();

  const [
    totalUsers,
    activeUsers,
    suspendedUsers,
    bannedUsers,
    pendingReportsStd,
    resolvedReportsStd,
    datingReportsCount,
    communityPostsCount,
    blogArticlesCount,
    totalEvents,
    totalCommunities,
    verificationRequests,
    adsRows,
    recentRegistrations,
    recentLogs,
    recentUsersSeriesRows,
    recentReportsRows,
    recentDatingReportsRows,
    recentPostsRows,
    recentBlogsRows,
    recentEventsRows,
  ] = await Promise.all([
    safeCount(service.from("profiles").select("id", { count: "exact", head: true })),
    safeCount(service.from("profiles").select("id", { count: "exact", head: true }).eq("account_status", "active")),
    safeCount(service.from("profiles").select("id", { count: "exact", head: true }).eq("account_status", "suspended")),
    safeCount(service.from("profiles").select("id", { count: "exact", head: true }).eq("account_status", "banned")),
    safeCount(service.from("reports").select("id", { count: "exact", head: true }).in("status", ["open", "pending", "under_review", "escalated"])),
    safeCount(service.from("reports").select("id", { count: "exact", head: true }).in("status", ["reviewed", "resolved", "dismissed", "rejected"])),
    safeCount(service.from("dating_reports").select("id", { count: "exact", head: true })),
    safeCount(service.from("community_posts").select("id", { count: "exact", head: true })),
    safeCount(service.from("blog_articles").select("id", { count: "exact", head: true }).eq("status", "published")),
    safeCount(service.from("events").select("id", { count: "exact", head: true })),
    safeCount(service.from("communities").select("id", { count: "exact", head: true })),
    safeCount(service.from("verification_requests").select("id", { count: "exact", head: true }).in("status", ["pending", "under_review"])),
    safeRows(service.from("advertisements").select("id, title, format, status, payment_reference, amount_ngn, impressions_count, clicks_count, starts_at, expires_at, created_at").order("created_at", { ascending: false }).limit(200)),
    safeRows(service.from("profiles").select("id, full_name, username, role, account_category, kyc_status, is_admin, created_at").order("created_at", { ascending: false }).limit(8)),
    safeRows(service.from("admin_activity_logs").select("id, admin_id, admin_role, action, target_type, target_id, reason, created_at").order("created_at", { ascending: false }).limit(8)),
    safeRows(service.from("profiles").select("created_at").gte("created_at", sinceIso)),
    safeRows(service.from("reports").select("created_at").gte("created_at", sinceIso)),
    safeRows(service.from("dating_reports").select("created_at").gte("created_at", sinceIso)),
    safeRows(service.from("community_posts").select("created_at").gte("created_at", sinceIso)),
    safeRows(service.from("blog_articles").select("published_at").gte("published_at", sinceIso)),
    safeRows(service.from("events").select("created_at").gte("created_at", sinceIso)),
  ]);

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

  // Fallback for activeUsers if migration 052 account_status column has not been added yet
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
      resolvedReports: resolvedReportsStd,
      publishedPosts: communityPostsCount + blogArticlesCount,
      totalEvents,
      activeAds,
      pendingAds,
      verificationRequests,
      totalCommunities,
      totalAdImpressions,
      totalAdClicks,
      totalAdRevenueNgn,
    },
    charts: {
      userGrowth: buildDailySeries(14, recentUsersSeriesRows),
      reportsTrend: buildDailySeries(14, [...recentReportsRows, ...recentDatingReportsRows]),
      contentPublishing: buildDailySeries(14, [...recentPostsRows, ...recentBlogsRows, ...recentEventsRows]),
      adCampaignActivity: buildDailySeries(14, adsRows.filter((a) => a.created_at >= sinceIso)),
    },
    recentRegistrations: recentRegistrations.map((u) => ({
      id: u.id,
      full_name: u.full_name || "MOUAU Member",
      username: u.username || "",
      role: u.role || u.account_category || "Member",
      kyc_status: u.kyc_status || "unverified",
      account_status: u.account_status || "active",
      admin_role: u.admin_role || null,
      created_at: u.created_at,
    })),
    recentAdminActions: recentLogs,
  };
}
