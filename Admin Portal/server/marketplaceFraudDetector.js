/**
 * Server-side Marketplace Suspicious Activity & Fraud Signal Detector.
 * Produces review alerts for authorized admins ONLY — never auto-bans or accuses users.
 */

function normalizeTitle(title) {
  return String(title || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function median(numbers) {
  if (!numbers.length) return 0;
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

export async function detectMarketplaceFraudSignals(service, qualifyingMap) {
  if (!service) return [];

  const { data: listings, error } = await service
    .from("marketplace_listings")
    .select("id, slug, seller_id, seller_name, seller_verified, title, category, price_ngn, status, created_at")
    .in("status", ["published", "pending"])
    .order("created_at", { ascending: false })
    .limit(600);

  if (error || !Array.isArray(listings) || listings.length === 0) {
    return [];
  }

  const sellerIds = Array.from(
    new Set(listings.map((l) => l.seller_id).filter(Boolean))
  );
  const profileMap = new Map();
  if (sellerIds.length > 0) {
    const { data: profs } = await service
      .from("profiles")
      .select("id, full_name, username, email, created_at, account_status, kyc_status, phone_verified")
      .in("id", sellerIds.slice(0, 300));
    for (const p of profs || []) profileMap.set(p.id, p);
  }

  // Group listings by seller and by category for price comparison
  const bySeller = new Map();
  const pricesByCategory = new Map();
  for (const item of listings) {
    if (item.seller_id) {
      if (!bySeller.has(item.seller_id)) bySeller.set(item.seller_id, []);
      bySeller.get(item.seller_id).push(item);
    }
    const cat = String(item.category || "Others").trim();
    const price = Number(item.price_ngn || 0);
    if (price > 0) {
      if (!pricesByCategory.has(cat)) pricesByCategory.set(cat, []);
      pricesByCategory.get(cat).push(price);
    }
  }

  // Compute reliable category medians (only when >= 4 active items & median >= ₦20,000)
  const categoryMedians = new Map();
  for (const [cat, prices] of pricesByCategory.entries()) {
    if (prices.length >= 4) {
      const med = median(prices);
      if (med >= 20000) {
        categoryMedians.set(cat, med);
      }
    }
  }

  const nowMs = Date.now();
  const ONE_HOUR_MS = 60 * 60 * 1000;
  const ONE_DAY_MS = 24 * ONE_HOUR_MS;
  const alerts = [];

  for (const [sellerId, sellerListings] of bySeller.entries()) {
    const prof = profileMap.get(sellerId) || null;
    const signals = [];

    // 1. Repeated identical product listings
    const titleCounts = new Map();
    for (const item of sellerListings) {
      const norm = normalizeTitle(item.title);
      if (norm.length < 4) continue;
      titleCounts.set(norm, (titleCounts.get(norm) || 0) + 1);
    }
    const duplicateTitles = Array.from(titleCounts.entries()).filter(([, c]) => c >= 2);
    if (duplicateTitles.length > 0) {
      signals.push({
        code: "duplicate_listings",
        severity: duplicateTitles.some(([, c]) => c >= 3) ? "high" : "elevated",
        label: "Repeated identical listings",
        detail: `${duplicateTitles.length} duplicated title(s) across active listings (max ${Math.max(
          ...duplicateTitles.map(([, c]) => c)
        )}x).`,
      });
    }

    // 2. Unusually frequent listing creation
    const lastHourCount = sellerListings.filter(
      (i) => nowMs - new Date(i.created_at).getTime() <= ONE_HOUR_MS
    ).length;
    const lastDayCount = sellerListings.filter(
      (i) => nowMs - new Date(i.created_at).getTime() <= ONE_DAY_MS
    ).length;
    if (lastHourCount >= 5 || lastDayCount >= 10) {
      signals.push({
        code: "rapid_listing_burst",
        severity: lastHourCount >= 8 || lastDayCount >= 15 ? "high" : "elevated",
        label: "Unusually frequent listing creation",
        detail: `${lastHourCount} listing(s) in the last hour · ${lastDayCount} in the last 24h.`,
      });
    }

    // 3. Multiple distinct reporters against this seller
    const reportBucket = qualifyingMap?.get(sellerId);
    const distinctReporters = Number(reportBucket?.qualifyingCount || 0);
    if (distinctReporters >= 2) {
      signals.push({
        code: "multiple_seller_reports",
        severity:
          distinctReporters >= 10
            ? "critical"
            : distinctReporters >= 7
            ? "high"
            : distinctReporters >= 4
            ? "elevated"
            : "normal",
        label: `Multiple reports (${distinctReporters} distinct reporters)`,
        detail: `${reportBucket.totalCount} total report(s) recorded against this seller.`,
      });
    }

    // 4. Suspicious new-account high-value or rapid activity
    const accountAgeMs = prof?.created_at
      ? nowMs - new Date(prof.created_at).getTime()
      : Infinity;
    const hasHighValueListing = sellerListings.some(
      (i) => Number(i.price_ngn || 0) >= 150000
    );
    if (
      accountAgeMs <= ONE_DAY_MS &&
      (sellerListings.length >= 3 || hasHighValueListing) &&
      prof?.kyc_status !== "approved"
    ) {
      signals.push({
        code: "new_account_high_risk",
        severity: "elevated",
        label: "New account high-velocity / high-value activity",
        detail: `Account <24h old with ${sellerListings.length} active listing(s)${
          hasHighValueListing ? " including high-value item (₦150k+)" : ""
        }.`,
      });
    }

    // 5. Unusually low prices compared to category median
    const lowPriceListings = [];
    for (const item of sellerListings) {
      const cat = String(item.category || "Others").trim();
      const med = categoryMedians.get(cat);
      const price = Number(item.price_ngn || 0);
      if (med && price > 0 && price < med * 0.25) {
        lowPriceListings.push({
          slug: item.slug,
          title: item.title,
          price_ngn: price,
          categoryMedian: Math.round(med),
        });
      }
    }
    if (lowPriceListings.length > 0) {
      signals.push({
        code: "unusually_low_price",
        severity: "elevated",
        label: "Unusually low price vs category median",
        detail: `${lowPriceListings.length} listing(s) priced below 25% of category median (e.g. "${lowPriceListings[0].title}" at ₦${lowPriceListings[0].price_ngn.toLocaleString("en-NG")} vs median ₦${lowPriceListings[0].categoryMedian.toLocaleString("en-NG")}).`,
      });
    }

    if (signals.length > 0) {
      const rank = { critical: 4, high: 3, elevated: 2, normal: 1 };
      const topSeverity = signals.reduce(
        (best, s) => (rank[s.severity] > rank[best] ? s.severity : best),
        "normal"
      );
      alerts.push({
        sellerId,
        sellerName: prof?.full_name || sellerListings[0]?.seller_name || "MOUAU Seller",
        username: prof?.username || null,
        email: prof?.email || null,
        accountStatus: prof?.account_status || "active",
        kycStatus: prof?.kyc_status || "unverified",
        phoneVerified: Boolean(prof?.phone_verified),
        activeListingCount: sellerListings.length,
        distinctReporters,
        topSeverity,
        signals,
        sampleListings: sellerListings.slice(0, 3).map((l) => ({
          id: l.id,
          slug: l.slug,
          title: l.title,
          price_ngn: l.price_ngn,
          category: l.category,
        })),
      });
    }
  }

  const order = { critical: 4, high: 3, elevated: 2, normal: 1 };
  alerts.sort(
    (a, b) =>
      order[b.topSeverity] - order[a.topSeverity] ||
      b.distinctReporters - a.distinctReporters ||
      b.signals.length - a.signals.length
  );

  return alerts.slice(0, 50);
}
