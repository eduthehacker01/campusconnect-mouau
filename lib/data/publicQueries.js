import { cache } from "react";
import { unstable_cache } from "next/cache";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { getServiceClient } from "@/lib/server/datingPayments";
import {
  findProfileByUsernameServer,
  findProfilesByIdsOrUsernamesServer,
} from "@/lib/server/publicProfiles";
import { hydrateCommunityRow } from "@/lib/utils/communityMeta";
import {
  computeSellerReviewSummary,
  getSellerKey,
  getSellerKeyForPerson,
  getSellerStarTier,
} from "@/lib/utils/sellerRating";
import {
  matchesMarketplaceCategory,
  resolveMarketplaceCategory,
} from "@/lib/constants/marketplace";
import {
  isDeadlineExpired,
  isDeadlineClosingSoon,
  isEventPast,
  tagSampleItems,
  isCleanPublicText,
  hasSensitiveLostFoundDetails,
} from "@/lib/utils/contentStatus";
import { formatEventDateTime } from "@/lib/utils/events";
import { extractJobExtras, extractOpportunityMedia } from "@/lib/utils/format";
import {
  DEFAULT_AD_SETTINGS,
  isAdEligibleForDelivery,
  normalizeAdSettings,
} from "@/lib/constants/advertising";

function matchesLocation(itemLocation, filterLocation) {
  if (!filterLocation || filterLocation === "All Locations") return true;
  if (!itemLocation) return false;
  const needle = filterLocation.split(",")[0].trim().toLowerCase();
  const hay = String(itemLocation).toLowerCase();
  if (needle.startsWith("hybrid") && hay.includes("hybrid")) return true;
  return hay.includes(needle);
}

function matchesQuery(fields, q) {
  if (!q || !q.trim()) return true;
  const term = q.trim().toLowerCase();
  return fields.some((f) => f && String(f).toLowerCase().includes(term));
}

function sanitizeCampusLocation(loc) {
  if (!loc || typeof loc !== "string") return loc;
  if (/82\s*bus\s*stop\s*&\s*ndoro/i.test(loc)) return "Ndoro, Umudike";
  if (/82\s*bus\s*stop/i.test(loc)) return loc.replace(/82\s*bus\s*stop/gi, "Ndoro").trim();
  return loc;
}

const PUBLIC_CACHE_SECONDS = 20;

async function querySupabaseTable(tableName, fallbackData, options = {}) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return tagSampleItems(fallbackData);
  try {
    let query = supabase.from(tableName).select(options.select || "*");
    if (options.eq) {
      for (const [col, val] of Object.entries(options.eq)) {
        query = query.eq(col, val);
      }
    }
    if (options.in) {
      for (const [col, arr] of Object.entries(options.in)) {
        query = query.in(col, arr);
      }
    }
    if (options.orderBy) {
      query = query.order(options.orderBy, { ascending: options.ascending ?? false });
    }
    const timeout = new Promise((resolve) =>
      setTimeout(() => resolve({ data: null, error: new Error("timeout") }), 2200)
    );
    const { data, error } = await Promise.race([query, timeout]);
    if (error || !Array.isArray(data) || data.length === 0) {
      return tagSampleItems(fallbackData);
    }
    return data.map((row) => ({
      ...row,
      ...(row.campus_location ? { campus_location: sanitizeCampusLocation(row.campus_location) } : {}),
      ...(row.area ? { area: sanitizeCampusLocation(row.area) } : {}),
      is_sample: false,
    }));
  } catch {
    return tagSampleItems(fallbackData);
  }
}

const fetchOrFallback = cache(async (tableName, fallbackData, options = {}) => {
  const cacheKey = JSON.stringify({
    tableName,
    select: options.select || "*",
    eq: options.eq || null,
    in: options.in || null,
    orderBy: options.orderBy || null,
    ascending: options.ascending ?? false,
  });

  const cachedFetch = unstable_cache(
    async () => querySupabaseTable(tableName, fallbackData, options),
    ["public-table", cacheKey],
    {
      revalidate: PUBLIC_CACHE_SECONDS,
      ...(options.tags ? { tags: options.tags } : {}),
    }
  );

  return cachedFetch();
});

/* =========================== MARKETPLACE =========================== */
async function querySellerReviewStats(uniqueKeys = []) {
  const stats = {};
  if (uniqueKeys.length === 0) return stats;

  const supabase = getSupabaseServerClient();
  if (!supabase) return stats;

  try {
    let { data, error } = await Promise.race([
      supabase
        .from("seller_reviews")
        .select("seller_key, rating")
        .in("seller_key", uniqueKeys),
      new Promise((resolve) =>
        setTimeout(() => resolve({ data: null, error: new Error("timeout") }), 2200)
      ),
    ]);

    if (error && /rating|column/i.test(error.message || "")) {
      const retry = await supabase
        .from("seller_reviews")
        .select("seller_key")
        .in("seller_key", uniqueKeys);
      data = retry.data;
      error = retry.error;
    }

    if (!error && Array.isArray(data)) {
      const grouped = new Map();
      for (const row of data) {
        if (!row?.seller_key) continue;
        if (!grouped.has(row.seller_key)) grouped.set(row.seller_key, []);
        grouped.get(row.seller_key).push(row);
      }
      for (const [key, rows] of grouped.entries()) {
        stats[key] = computeSellerReviewSummary(rows);
      }
    }
  } catch {
    // Graceful fallback if seller_reviews table is not migrated yet.
  }
  return stats;
}

export const fetchSellerReviewsByKey = cache(async (sellerKey) => {
  if (!sellerKey) return [];
  const supabase = getSupabaseServerClient();
  if (!supabase) return [];

  try {
    const query = supabase
      .from("seller_reviews")
      .select("*")
      .eq("seller_key", sellerKey)
      .order("updated_at", { ascending: false });
    const timeout = new Promise((resolve) =>
      setTimeout(() => resolve({ data: null, error: new Error("timeout") }), 2200)
    );
    const { data, error } = await Promise.race([query, timeout]);
    return !error && Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
});

export const getSellerReviewsForItem = cache(async (item) => {
  return fetchSellerReviewsByKey(getSellerKey(item));
});

export const getSellerReviewsForPerson = cache(async (person) => {
  return fetchSellerReviewsByKey(getSellerKeyForPerson(person));
});

function matchesProductCondition(itemCondition, filterCondition) {
  if (!filterCondition || filterCondition === "All") return true;
  const raw = String(itemCondition || "").trim().toLowerCase();
  const target = String(filterCondition).trim().toLowerCase();
  if (target === "brand new" || target === "new") {
    return raw === "brand new" || raw === "new";
  }
  if (target === "fairly used") {
    return raw === "fairly used" || raw === "like new";
  }
  if (target === "used") {
    return raw === "used" || raw === "fairly used" || raw === "like new";
  }
  return raw === target;
}

function parsePriceTokenNgn(token) {
  const m = String(token || "").trim().toLowerCase().match(/^(\d+(?:\.\d+)?)(k|m)$/);
  if (!m) return null;
  const num = Number(m[1]);
  if (Number.isNaN(num) || num <= 0) return null;
  return m[2] === "m" ? num * 1_000_000 : num * 1_000;
}

function matchesMarketplaceSearch(item, q) {
  if (!q || !q.trim()) return true;
  const raw = q.trim().toLowerCase();
  const searchable = [
    item.title,
    item.category,
    item.condition,
    item.description,
    item.seller_name,
    item.campus_location,
    item.price_ngn !== undefined && item.price_ngn !== null ? String(item.price_ngn) : "",
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (searchable.includes(raw)) return true;

  const tokens = raw.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;

  return tokens.every((token) => {
    if (searchable.includes(token)) return true;
    const budgetNgn = parsePriceTokenNgn(token);
    if (budgetNgn !== null && item.price_ngn !== undefined && item.price_ngn !== null) {
      return Number(item.price_ngn) <= budgetNgn;
    }
    return false;
  });
}

const BOT_MARKETPLACE_SLUGS = new Set([
  "ox-18-inch-rechargeable-standing-fan",
  "hp-elitebook-840-g5-core-i5-16gb",
  "mouka-foam-student-mattress-6x4",
  "2-burner-table-gas-cooker-6kg-cylinder",
  "engineering-basic-sciences-past-questions",
  "retro-oversized-streetwear-tees-absu",
  "retro-oversized-streetwear-tees-umudike",
]);

function isBotMarketplaceListing(item) {
  if (!item) return true;
  if (!item.seller_id) return true;
  if (item.is_sample) return true;
  return BOT_MARKETPLACE_SLUGS.has(item.slug);
}

async function fetchLiveSellerProfilesMap(supabase, sellerIds = []) {
  const uniqueIds = [...new Set(sellerIds.filter(Boolean))];
  const map = new Map();
  if (!supabase || uniqueIds.length === 0) return map;

  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, username, avatar_url, kyc_status")
      .in("id", uniqueIds);
    if (!error && Array.isArray(data)) {
      for (const p of data) {
        if (p?.id) map.set(p.id, p);
      }
      return map;
    }
  } catch {}

  try {
    const { data, error } = await supabase
      .from("public_profiles")
      .select("id, full_name, username, avatar_url")
      .in("id", uniqueIds);
    if (!error && Array.isArray(data)) {
      for (const p of data) {
        if (p?.id) map.set(p.id, p);
      }
    }
  } catch {}

  const missingIds = uniqueIds.filter((id) => !map.has(id));
  if (missingIds.length > 0) {
    try {
      const resolved = await findProfilesByIdsOrUsernamesServer({ ids: missingIds });
      for (const p of resolved) {
        if (p?.id && !map.has(p.id)) map.set(p.id, p);
      }
    } catch {}
  }

  return map;
}

export async function getMarketplaceListingsSafe({
  q = "",
  category = "All",
  location = "All Locations",
  condition = "All",
  minPrice = "",
  maxPrice = "",
  minStars = "",
  verifiedOnly = false,
  sort = "newest",
} = {}) {
  const supabase = getSupabaseServerClient();
  let items = [];
  let loadError = null;

  if (supabase) {
    try {
      const query = supabase
        .from("marketplace_listings")
        .select("*")
        .eq("status", "published")
        .order("created_at", { ascending: false });
      const timeout = new Promise((resolve) =>
        setTimeout(() => resolve({ data: null, error: new Error("Marketplace request timed out.") }), 4000)
      );
      const { data, error } = await Promise.race([query, timeout]);
      if (error) {
        loadError = error.message || "Unable to load marketplace listings.";
      } else if (Array.isArray(data)) {
        items = data.map((row) => ({
          ...row,
          ...(row.campus_location
            ? { campus_location: sanitizeCampusLocation(row.campus_location) }
            : {}),
          is_sample: false,
        }));
      }
    } catch {
      loadError = "Unable to connect to the marketplace database right now.";
    }
  }

  const realItems = items.filter((item) => !isBotMarketplaceListing(item));

  const sellerProfileIds = Array.from(
    new Set(realItems.map((item) => item.seller_id).filter(Boolean))
  );
  const sellerProfileMap =
    sellerProfileIds.length > 0
      ? await fetchLiveSellerProfilesMap(supabase, sellerProfileIds)
      : new Map();

  const normalized = realItems.map((item) => {
    const prof = item.seller_id ? sellerProfileMap.get(item.seller_id) : null;
    const hasBadge = prof?.kyc_status === "approved";
    return {
      ...item,
      seller_username: item.seller_username || prof?.username || null,
      seller_verified: Boolean(item.seller_verified) || hasBadge,
      has_verification_badge: hasBadge,
      category: resolveMarketplaceCategory(item),
    };
  });

  const filtered = normalized.filter((item) => {
    if (!isCleanPublicText(item.title) || !isCleanPublicText(item.description)) {
      return false;
    }
    const catOk = matchesMarketplaceCategory(item, category);
    const locOk =
      matchesLocation(item.campus_location, location) ||
      Boolean(item.pickup_spot && matchesLocation(item.pickup_spot, location));
    const condOk = matchesProductCondition(item.condition, condition);
    const verifiedOk = !verifiedOnly || Boolean(item.seller_verified);
    const qOk = matchesMarketplaceSearch(item, q);
    const minOk = minPrice === "" || Number(item.price_ngn) >= Number(minPrice);
    const maxOk = maxPrice === "" || Number(item.price_ngn) <= Number(maxPrice);
    return catOk && locOk && condOk && verifiedOk && qOk && minOk && maxOk;
  });

  const reviewStatsObj = await querySellerReviewStats(
    [...new Set(filtered.map((item) => getSellerKey(item)).filter(Boolean))]
  );

  const enriched = filtered.map((item) => {
    const stat = reviewStatsObj[getSellerKey(item)];
    const reviewCount = stat?.count || 0;
    const stars = stat?.stars || getSellerStarTier(reviewCount).stars;
    return {
      ...item,
      seller_review_count: reviewCount,
      seller_avg_rating: stat?.averageRating ?? null,
      seller_stars: stars,
    };
  });

  const minStarNum = minStars !== "" ? Number(minStars) : 0;
  const starFiltered =
    minStarNum > 0
      ? enriched.filter((item) => item.seller_stars >= minStarNum)
      : enriched;

  const sorted = [...starFiltered];
  if (sort === "price_asc") {
    sorted.sort((a, b) => Number(a.price_ngn) - Number(b.price_ngn));
  } else if (sort === "price_desc") {
    sorted.sort((a, b) => Number(b.price_ngn) - Number(a.price_ngn));
  } else if (sort === "rating_desc") {
    sorted.sort(
      (a, b) =>
        (b.seller_stars || 0) - (a.seller_stars || 0) ||
        b.seller_review_count - a.seller_review_count ||
        new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    );
  } else if (sort === "featured") {
    sorted.sort((a, b) => Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured)));
  } else {
    sorted.sort(
      (a, b) =>
        new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    );
  }

  return { products: sorted, error: loadError };
}

export async function getMarketplaceListings(filters = {}) {
  const { products } = await getMarketplaceListingsSafe(filters);
  return products;
}

export const getMarketplaceBySlug = cache(async (slug) => {
  if (!slug) return { item: null, related: [], sellerListings: [] };

  const supabase = getSupabaseServerClient();
  let item = null;

  if (supabase) {
    try {
      const { data } = await supabase
        .from("marketplace_listings")
        .select("*")
        .eq("slug", slug)
        .in("status", ["published", "sold"])
        .maybeSingle();
      if (data && !isBotMarketplaceListing(data)) {
        item = {
          ...data,
          ...(data.campus_location
            ? { campus_location: sanitizeCampusLocation(data.campus_location) }
            : {}),
          category: resolveMarketplaceCategory(data),
          is_sample: false,
        };
      }
    } catch {
      // Ignore lookup error
    }
  }

  if (!item) return { item: null, related: [], sellerListings: [] };

  if (supabase && item.seller_id) {
    const profileMap = await fetchLiveSellerProfilesMap(supabase, [item.seller_id]);
    const prof = profileMap.get(item.seller_id);
    if (prof) {
      const hasBadge = prof.kyc_status === "approved";
      item = {
        ...item,
        seller_name: item.seller_name || prof.full_name || "MOUAU Seller",
        seller_username: item.seller_username || prof.username || null,
        seller_avatar_url: prof.avatar_url || null,
        seller_verified: Boolean(item.seller_verified) || hasBadge,
        has_verification_badge: hasBadge,
      };
    }
  }

  const allPublished = await getMarketplaceListings();
  const sellerListings = item.seller_id
    ? allPublished
        .filter((i) => i.seller_id === item.seller_id && i.slug !== slug)
        .slice(0, 3)
    : [];

  const sellerSlugs = new Set(sellerListings.map((s) => s.slug));
  const related = allPublished
    .filter(
      (i) =>
        i.slug !== slug &&
        !sellerSlugs.has(i.slug) &&
        (i.category === item.category || i.campus_location === item.campus_location)
    )
    .slice(0, 3);

  return { item, related, sellerListings };
});

/* =========================== JOBS =========================== */
function enrichJobLifecycle(job) {
  const extras = extractJobExtras(job);
  const deadlineExpired = isDeadlineExpired(job.deadline);
  const closedByEmployer = job.status === "closed";
  return {
    ...job,
    job_type: extras.customJobType || job.job_type,
    description: extras.cleanDescription,
    external_apply_url: extras.externalApplyUrl || null,
    external_host: extras.externalHost || "",
    image_url: extras.primaryImageUrl || null,
    image_urls: extras.images,
    is_external: extras.isExternal,
    is_closed: closedByEmployer,
    is_deadline_expired: deadlineExpired,
    is_expired: closedByEmployer || deadlineExpired,
  };
}

export async function getJobs({
  q = "",
  type = "All",
  location = "All Locations",
} = {}) {
  // Query live jobs directly so newly published or closed jobs appear immediately
  // for all users without stale unstable_cache lag, while keeping drafts/pending/rejected hidden.
  const items = await querySupabaseTable("jobs", [], {
    in: { status: ["published", "closed"] },
    orderBy: "created_at",
  });

  return items
    .map(enrichJobLifecycle)
    .filter((job) => {
      const jt = String(job.job_type || "").toLowerCase();
      const typeOk =
        type === "All" ||
        job.job_type === type ||
        (type === "SIWES / Internship" && (jt === "internship" || jt.includes("siwes"))) ||
        (type === "Quick Gigs" && (jt === "freelance" || jt === "temporary" || jt.includes("gig")));
      const locOk = matchesLocation(job.campus_location, location);
      const qOk = matchesQuery(
        [job.title, job.employer_name, job.job_type, job.description, job.campus_location],
        q
      );
      return typeOk && locOk && qOk;
    })
    .sort((a, b) => Number(a.is_expired) - Number(b.is_expired));
}

export const getJobBySlug = cache(async (slug) => {
  const items = await getJobs();
  let job = items.find((j) => j.slug === slug) || null;
  if (!job) {
    const supabase = getSupabaseServerClient();
    if (supabase) {
      try {
        const { data } = await supabase
          .from("jobs")
          .select("*")
          .eq("slug", slug)
          .in("status", ["published", "closed"])
          .maybeSingle();
        if (data) job = enrichJobLifecycle(data);
      } catch {
        // Ignore lookup error
      }
    }
  }
  if (!job) return { job: null, related: [] };
  const related = items
    .filter((j) => j.slug !== slug && !j.is_expired)
    .slice(0, 3);
  return { job, related };
});

/* =========================== EVENTS =========================== */
export async function getEvents({
  q = "",
  category = "All",
  location = "All Locations",
  when = "",
  price = "",
  from = "",
  to = "",
} = {}) {
  const items = await fetchOrFallback("events", [], {
    in: { status: ["published", "cancelled"] },
    orderBy: "starts_at",
    ascending: true,
  });

  return items
    .filter((ev) => ev.status === "cancelled" || (ev.starts_at && !Number.isNaN(new Date(ev.starts_at).getTime())))
    .map((ev) => ({
      ...ev,
      date_label: formatEventDateTime(ev.starts_at, ev.ends_at),
      is_cancelled: ev.status === "cancelled",
      is_past: isEventPast(ev.ends_at || ev.starts_at),
    }))
    .filter((ev) => {
      const catOk = category === "All" || ev.category === category;
      const locOk = matchesLocation(ev.campus_location, location);
      const entry = String(ev.entry_fee || "free").trim();
      const isFree = /^free(?:\b|\s*\()/i.test(entry) || entry === "₦0";
      const priceOk = price === "free" ? isFree : price === "paid" ? !isFree : true;
      const eventDate = new Date(ev.starts_at);
      const todayParts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).reduce((acc, part) => { acc[part.type] = part.value; return acc; }, {});
      const startToday = new Date(`${todayParts.year}-${todayParts.month}-${todayParts.day}T00:00:00+01:00`);
      const endToday = new Date(startToday.getTime() + 86400000);
      const weekday = new Date(`${todayParts.year}-${todayParts.month}-${todayParts.day}T12:00:00Z`).getUTCDay();
      const weekStart = new Date(startToday.getTime() - ((weekday + 6) % 7) * 86400000);
      const weekEnd = new Date(weekStart.getTime() + 7 * 86400000);
      const nextMonth = new Date(Date.UTC(Number(todayParts.year), Number(todayParts.month), 1));
      const endMonth = new Date(`${nextMonth.toISOString().slice(0, 10)}T00:00:00+01:00`);
      const periodOk = when === "today"
        ? eventDate >= startToday && eventDate < endToday
        : when === "week"
          ? eventDate >= weekStart && eventDate < weekEnd
          : when === "month"
            ? eventDate >= startToday && eventDate < endMonth
            : true;
      const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).format(eventDate);
      const dateRangeOk = (!from || localDate >= from) && (!to || localDate <= to);
      const qOk = matchesQuery(
        [ev.title, ev.category, ev.venue, ev.campus_location, ev.directions, ev.organiser_name, ev.description],
        q
      );
      return catOk && locOk && qOk && priceOk && periodOk && dateRangeOk;
    });
}

export const getEventBySlug = cache(async (slug) => {
  const items = await getEvents();
  const event = items.find((e) => e.slug === slug) || null;
  if (!event) return { event: null, upcoming: [] };
  const upcoming = items.filter((e) => e.slug !== slug).slice(0, 3);
  return { event, upcoming };
});

/* =========================== PEOPLE =========================== */
export async function getPeople({
  q = "",
  interest = "All",
  location = "All Locations",
  department = "All",
  college = "All",
} = {}) {
  const items = await fetchOrFallback("public_profiles", [], {
    tags: ["public-profiles"],
  });
  return items
    .filter(
      (person) =>
        person.is_public !== false &&
        /^[a-z0-9][a-z0-9._-]{1,39}$/i.test(String(person.username || ""))
    )
    .map((person) => ({
      ...person,
      bio: isCleanPublicText(person.bio) ? person.bio : "",
    }))
    .filter((person) => {
      const intOk =
        interest === "All" ||
        (Array.isArray(person.interests) && person.interests.includes(interest));
      const locOk = matchesLocation(person.campus_location, location);
      const deptOk = department === "All" || person.department === department;
      const collegeOk = college === "All" || person.college === college || person.faculty === college;
      const qOk = matchesQuery(
        [
          person.full_name,
          person.department,
          person.college,
          person.bio,
          ...(person.interests || []),
        ],
        q
      );
      return intOk && locOk && deptOk && collegeOk && qOk;
    });
}

export const getPersonByUsername = cache(async (username) => {
  if (!username) return null;
  const cachedLookup = unstable_cache(
    async () => findProfileByUsernameServer(username),
    ["person-username", username.toLowerCase()],
    { revalidate: PUBLIC_CACHE_SECONDS, tags: ["public-profiles"] }
  );

  const direct = await cachedLookup();
  if (direct) return direct;

  const people = await getPeople();
  return (
    people.find(
      (p) => p.username && p.username.toLowerCase() === username.toLowerCase()
    ) || null
  );
});

/* =========================== COMMUNITIES =========================== */
async function attachLiveCommunityMemberCounts(rows = []) {
  if (!Array.isArray(rows) || rows.length === 0) return rows;
  const service = getServiceClient();
  if (!service) return rows;

  const slugs = Array.from(new Set(rows.map((r) => r?.slug).filter(Boolean)));
  if (slugs.length === 0) return rows;

  try {
    const { data: memberships, error } = await service
      .from("community_memberships")
      .select("community_slug, user_id")
      .in("community_slug", slugs)
      .limit(10000);

    if (error || !Array.isArray(memberships)) return rows;

    const membersBySlug = new Map();
    for (const m of memberships) {
      if (!m?.community_slug || !m?.user_id) continue;
      if (!membersBySlug.has(m.community_slug)) {
        membersBySlug.set(m.community_slug, new Set());
      }
      membersBySlug.get(m.community_slug).add(String(m.user_id));
    }

    return rows.map((row) => {
      if (!row?.slug) return row;
      const set = new Set(membersBySlug.get(row.slug) || []);
      if (row.admin_id) set.add(String(row.admin_id));
      if (Array.isArray(row.authorized_admin_ids)) {
        for (const aid of row.authorized_admin_ids) {
          if (aid) set.add(String(aid));
        }
      }
      const liveCount = set.size;
      if (liveCount !== Number(row.member_count || 0)) {
        service
          .from("communities")
          .update({ member_count: liveCount })
          .eq("slug", row.slug)
          .then(
            () => {},
            () => {}
          );
      }
      return {
        ...row,
        member_count: liveCount,
      };
    });
  } catch {
    return rows;
  }
}

export async function getCommunities({ q = "", category = "All" } = {}) {
  const supabase = getSupabaseServerClient();
  let dbItems = [];
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("communities")
        .select("*")
        .eq("is_public", true)
        .order("created_at", { ascending: false });
      if (!error && Array.isArray(data)) {
        const hydrated = data.map((row) =>
          hydrateCommunityRow({
            ...row,
            ...(row.campus_location
              ? { campus_location: sanitizeCampusLocation(row.campus_location) }
              : {}),
            is_sample: false,
          })
        );
        dbItems = await attachLiveCommunityMemberCounts(hydrated);
      }
    } catch {
      dbItems = [];
    }
  }

  return dbItems.filter((c) => {
    const catOk = category === "All" || c.category === category;
    const qOk = matchesQuery([c.name, c.category, c.description, c.admin_name], q);
    return catOk && qOk;
  });
}

export const getCommunityBySlug = cache(async (slug) => {
  if (!slug) return null;
  const supabase = getSupabaseServerClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("communities")
        .select("*")
        .eq("slug", slug)
        .eq("is_public", true)
        .maybeSingle();
      if (!error && data) {
        const hydrated = hydrateCommunityRow({
          ...data,
          ...(data.campus_location
            ? { campus_location: sanitizeCampusLocation(data.campus_location) }
            : {}),
          is_sample: false,
        });
        const [withLiveCount] = await attachLiveCommunityMemberCounts([hydrated]);
        return withLiveCount || hydrated;
      }
    } catch {
      // Fall through to seed lookup
    }
  }
  return null;
});

/* =========================== SERVICES =========================== */
export async function getServices({
  q = "",
  category = "All",
  location = "All Locations",
} = {}) {
  const items = await querySupabaseTable("services", [], {
    eq: { status: "published" },
    orderBy: "created_at",
    ascending: false,
  });
  const providerIds = [...new Set(items.map((sv) => sv.provider_id).filter(Boolean))];
  const usernameById = new Map();
  if (providerIds.length > 0) {
    const supabase = getSupabaseServerClient();
    if (supabase) {
      try {
        const { data: profiles } = await supabase
          .from("public_profiles")
          .select("id, username")
          .in("id", providerIds);
        if (Array.isArray(profiles)) {
          for (const p of profiles) {
            if (p?.id && p?.username) usernameById.set(p.id, p.username);
          }
        }
      } catch {}
    }
  }

  return items
    .map((sv) => ({
      ...sv,
      provider_username: sv.provider_username || usernameById.get(sv.provider_id) || "",
    }))
    .filter((sv) => {
      const catOk = category === "All" || sv.category === category;
      const locOk = matchesLocation(sv.campus_location, location);
      const qOk = matchesQuery(
        [sv.title, sv.category, sv.provider_name, sv.description],
        q
      );
      return catOk && locOk && qOk;
    });
}

export const getServiceBySlug = cache(async (slug) => {
  const cleanSlug = decodeURIComponent(String(slug || "")).trim();
  if (!cleanSlug) return null;
  const supabase = getSupabaseServerClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("services")
        .select("*")
        .eq("slug", cleanSlug)
        .eq("status", "published")
        .maybeSingle();
      if (!error && data) {
        let providerUsername = data.provider_username || "";
        if (!providerUsername && data.provider_id) {
          const { data: prof } = await supabase
            .from("public_profiles")
            .select("username")
            .eq("id", data.provider_id)
            .maybeSingle();
          providerUsername = prof?.username || "";
        }
        return {
          ...data,
          campus_location: data.campus_location ? sanitizeCampusLocation(data.campus_location) : data.campus_location,
          provider_username: providerUsername,
          is_sample: false,
        };
      }
    } catch {}
  }
  const items = await getServices();
  return items.find((s) => s.slug === cleanSlug || s.id === cleanSlug) || null;
});

/* =========================== ACCOMMODATION =========================== */
export async function getAccommodations({
  q = "",
  type = "All",
  location = "All Locations",
  minPrice = "",
  maxPrice = "",
  sort = "newest",
} = {}) {
  const items = await querySupabaseTable("accommodations", [], {
    eq: { status: "published" },
    orderBy: "created_at",
    ascending: false,
  });
  const filtered = items.filter((acc) => {
    const typeOk = type === "All" || acc.listing_type === type;
    const locOk = matchesLocation(acc.campus_location, location);
    const qOk = matchesQuery([acc.title, acc.area, acc.description, acc.listing_type], q);
    const minOk = minPrice === "" || Number(acc.price_ngn) >= Number(minPrice);
    const maxOk = maxPrice === "" || Number(acc.price_ngn) <= Number(maxPrice);
    return typeOk && locOk && qOk && minOk && maxOk;
  });

  const sorted = [...filtered];
  if (sort === "price_asc") {
    sorted.sort((a, b) => Number(a.price_ngn) - Number(b.price_ngn));
  } else if (sort === "price_desc") {
    sorted.sort((a, b) => Number(b.price_ngn) - Number(a.price_ngn));
  }
  return sorted;
}

export const getAccommodationBySlug = cache(async (slug) => {
  const cleanSlug = decodeURIComponent(String(slug || "")).trim();
  if (!cleanSlug) return null;
  const supabase = getSupabaseServerClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("accommodations")
        .select("*")
        .eq("slug", cleanSlug)
        .eq("status", "published")
        .maybeSingle();
      if (!error && data) {
        return {
          ...data,
          campus_location: data.campus_location ? sanitizeCampusLocation(data.campus_location) : data.campus_location,
          is_sample: false,
        };
      }
    } catch {}
  }
  const items = await getAccommodations();
  return items.find((a) => a.slug === cleanSlug || a.id === cleanSlug) || null;
});

/* =========================== OPPORTUNITIES =========================== */
export async function getOpportunities({
  q = "",
  type = "All",
  location = "All Locations",
} = {}) {
  const items = await querySupabaseTable("opportunities", [], {
    in: { status: ["published", "expired", "closed"] },
    orderBy: "created_at",
    ascending: false,
  });
  return items
    .map((op) => {
      const parsed = extractOpportunityMedia(op);
      const resolvedLocation = parsed.campusLocation || "";
      return {
        ...op,
        campus_location: resolvedLocation,
        is_closed: op.status === "closed",
        is_expired: op.status === "expired" || (op.status !== "closed" && isDeadlineExpired(op.deadline)),
        is_closing_soon: op.status === "published" && !isDeadlineExpired(op.deadline) && isDeadlineClosingSoon(op.deadline),
      };
    })
    .filter((op) => {
      const typeOk = type === "All" || op.opportunity_type === type;
      const locOk =
        !location ||
        location === "All Locations" ||
        matchesLocation(op.campus_location, location);
      const qOk = matchesQuery(
        [op.title, op.opportunity_type, op.source_name, op.campus_location, op.eligibility, op.description],
        q
      );
      return typeOk && locOk && qOk;
    })
    .sort((a, b) => Number(a.is_expired) - Number(b.is_expired));
}

export const getOpportunityBySlug = cache(async (slug) => {
  const items = await getOpportunities();
  return items.find((o) => o.slug === slug) || null;
});

/* =========================== BLOGGERS & ARTICLES =========================== */
export async function getArticles({ q = "", category = "All", authorUsername = "" } = {}) {
  const items = await querySupabaseTable("blog_articles", [], {
    eq: { status: "published" },
    orderBy: "published_at",
    ascending: false,
  });
  const usernames = [...new Set(items.map((item) => item.author_username).filter(Boolean))];
  const authors = new Map();
  const supabase = getSupabaseServerClient();
  if (supabase && usernames.length) {
    try {
      const { data } = await supabase
        .from("public_profiles")
        .select("username, role, is_verified_blogger")
        .in("username", usernames);
      for (const profile of data || []) authors.set(profile.username.toLowerCase(), profile);
    } catch {
      // Public articles remain readable when author metadata is unavailable.
    }
  }
  return items.map((art) => {
    const author = authors.get(String(art.author_username || "").toLowerCase());
    return {
      ...art,
      author_is_blogger: Boolean(author && (author.is_verified_blogger || author.role === "Blogger")),
      author_verified: Boolean(author?.is_verified_blogger),
    };
  }).filter((art) => {
    const catOk = category === "All" || art.category === category;
    const authorOk = !authorUsername || art.author_username === authorUsername;
    const qOk = matchesQuery(
      [art.title, art.category, art.author_name, art.excerpt],
      q
    );
    return catOk && authorOk && qOk;
  });
}

export const getArticleBySlug = cache(async (slug) => {
  const items = await getArticles();
  const article = items.find((a) => a.slug === slug) || null;
  if (!article) return { article: null, moreArticles: [] };
  const moreArticles = items.filter((a) => a.slug !== slug).slice(0, 2);
  return { article, moreArticles };
});

export async function getBloggers() {
  const people = await getPeople();
  return people.filter((p) => p.is_verified_blogger || p.role === "Blogger");
}

/* =========================== LOST & FOUND =========================== */
export async function getLostFoundItems({
  q = "",
  status = "All",
  location = "All Locations",
} = {}) {
  const items = await querySupabaseTable("lost_and_found_items", [], {
    in: { status: ["published", "resolved"] },
    orderBy: "created_at",
    ascending: false,
  });
  return items.map((lf) => ({ ...lf, is_resolved: lf.status === "resolved" })).filter((lf) => {
    if (hasSensitiveLostFoundDetails(lf.title, lf.area_detail, lf.description, lf.contact_instructions)) return false;
    const stOk = status === "All" || lf.item_status === status;
    const locOk = matchesLocation(lf.campus_location, location);
    const qOk = matchesQuery([lf.title, lf.area_detail, lf.description], q);
    return stOk && locOk && qOk;
  });
}

export const getLostFoundBySlug = cache(async (slug) => {
  const cleanSlug = decodeURIComponent(String(slug || "")).trim();
  if (!cleanSlug) return null;
  const supabase = getSupabaseServerClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("lost_and_found_items")
        .select("*")
        .eq("slug", cleanSlug)
        .in("status", ["published", "resolved"])
        .maybeSingle();
      if (!error && data && !hasSensitiveLostFoundDetails(data.title, data.area_detail, data.description, data.contact_instructions)) {
        let reporterUsername = "";
        let reporterName = "";
        if (data.reporter_id) {
          const { data: prof } = await supabase
            .from("public_profiles")
            .select("username, full_name")
            .eq("id", data.reporter_id)
            .maybeSingle();
          reporterUsername = prof?.username || "";
          reporterName = prof?.full_name || "";
        }
        return {
          ...data,
          campus_location: data.campus_location ? sanitizeCampusLocation(data.campus_location) : data.campus_location,
          is_resolved: data.status === "resolved",
          reporter_username: reporterUsername,
          reporter_name: reporterName,
          is_sample: false,
        };
      }
    } catch {}
  }
  const items = await getLostFoundItems();
  return items.find((l) => l.slug === cleanSlug || l.id === cleanSlug) || null;
});

/* =========================== FOOD & BUSINESSES =========================== */
export async function getBusinesses({
  q = "",
  type = "All",
  location = "All Locations",
} = {}) {
  const items = await querySupabaseTable("businesses", [], {
    eq: { status: "published" },
    orderBy: "created_at",
    ascending: false,
  });
  return items.filter((b) => {
    const typeOk = type === "All" || b.business_type === type;
    const locOk = matchesLocation(b.campus_location, location);
    const qOk = matchesQuery(
      [b.name, b.business_type, b.specialty, b.address, b.description],
      q
    );
    return typeOk && locOk && qOk;
  });
}

export const getBusinessBySlug = cache(async (slug) => {
  const cleanSlug = decodeURIComponent(String(slug || "")).trim();
  if (!cleanSlug) return null;
  const supabase = getSupabaseServerClient();
  let business = null;
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("businesses")
        .select("*")
        .eq("slug", cleanSlug)
        .eq("status", "published")
        .maybeSingle();
      if (!error && data) {
        business = {
          ...data,
          campus_location: data.campus_location ? sanitizeCampusLocation(data.campus_location) : data.campus_location,
          is_sample: false,
        };
      }
    } catch {}
  }
  if (!business) {
    const items = await getBusinesses();
    business = items.find((b) => b.slug === cleanSlug || b.id === cleanSlug) || null;
  }
  if (!business) return null;
  if (!supabase) return { ...business, menu_items: [] };
  try {
    const [menuResult, ownerResult] = await Promise.all([
      supabase
        .from("business_menu_items")
        .select("id, name, category, price_ngn, description")
        .eq("business_id", business.id)
        .order("category", { ascending: true })
        .order("name", { ascending: true }),
      business.owner_id
        ? supabase.from("public_profiles").select("username").eq("id", business.owner_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    let ownerUsername = ownerResult.data?.username || "";
    if (!ownerUsername && business.owner_id) {
      const resolvedOwner = await findProfilesByIdsOrUsernamesServer({
        ids: [business.owner_id],
      });
      ownerUsername = resolvedOwner[0]?.username || "";
    }
    return {
      ...business,
      owner_username: ownerUsername,
      menu_items: Array.isArray(menuResult.data) ? menuResult.data : [],
    };
  } catch {
    return { ...business, owner_username: "", menu_items: [] };
  }
});

/* =========================== ADVERTISING =========================== */
export const getPublicAdSettings = cache(async () => {
  const supabase = getSupabaseServerClient();
  if (!supabase) return { ...DEFAULT_AD_SETTINGS };
  try {
    const { data, error } = await supabase
      .from("ad_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();
    if (error || !data) return { ...DEFAULT_AD_SETTINGS };
    return normalizeAdSettings(data);
  } catch {
    return { ...DEFAULT_AD_SETTINGS };
  }
});

export async function getActiveAdvertisements({ format = "standard", placement = null, limit = 6 } = {}) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return [];
  try {
    const nowIso = new Date().toISOString();
    let query = supabase
      .from("advertisements")
      .select("*")
      .eq("format", format)
      .in("status", ["active", "approved"])
      .not("payment_reference", "is", null)
      .lte("starts_at", nowIso)
      .gt("expires_at", nowIso)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (placement) {
      query = query.contains("placements", [placement]);
    }

    const { data, error } = await query;
    if (error || !Array.isArray(data)) return [];
    return data.filter((ad) => isAdEligibleForDelivery(ad));
  } catch {
    return [];
  }
}
