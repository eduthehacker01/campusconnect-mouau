export const MAX_AD_TOTAL_MEDIA = 3; // Max 3 images, or up to 2 images + 1 short video
export const MAX_AD_VIDEO_SECONDS = 20;
export const MAX_AD_VIDEO_BYTES = 10 * 1024 * 1024; // 10MB

export const DEFAULT_AD_SETTINGS = {
  id: 1,
  standard_daily_price_ngn: 1000,
  fullscreen_daily_price_ngn: 1000,
  min_duration_days: 1,
  max_duration_days: 30,
  launch_frequency_hours: 24,
  launch_countdown_seconds: 20,
  standard_enabled: true,
  fullscreen_enabled: true,
};

export const AD_FORMATS = [
  {
    value: "standard",
    label: "All-In-One Sponsored & Full-Screen Launch",
    shortLabel: "₦1,000 / 24h All-In-One",
    summary:
      "Includes feed placements (Homepage, Marketplace, Food & Businesses, Services, Events, Explore) and the Full-Screen Launch slideshow with 20s Skip Ad — all at one flat ₦1,000/24h rate.",
  },
];

export const AD_PLACEMENTS = [
  { key: "homepage", label: "Homepage", description: "Featured community feed on MOUAU Connect home" },
  { key: "marketplace", label: "Marketplace", description: "Alongside campus and local product discovery" },
  { key: "food", label: "Food & Businesses", description: "Restaurants, food vendors & Umudike brands" },
  { key: "services", label: "Services", description: "Skill providers, repairs, tutoring & salons" },
  { key: "events", label: "Events", description: "Concerts, conferences & campus programmes" },
  { key: "explore", label: "Explore Feeds", description: "Accommodation, Opportunities, Communities & People" },
  { key: "launch", label: "Full-Screen Launch Overlay", description: "Slideshow overlay (up to 3 images or 2 images + 20s video · 20s Skip Ad)" },
];

export const AD_CATEGORIES = [
  "Food & Restaurants",
  "Fashion & Clothing",
  "Electronics & Gadgets",
  "Services & Skills",
  "Events & Entertainment",
  "Accommodation & Hostels",
  "Training & Education",
  "Health & Beauty",
  "General Business",
];

export const AD_AUDIENCES = [
  "All MOUAU Community",
  "MOUAU Undergraduate & Postgraduate Students",
  "Graduates & NYSC Members",
  "Umudike & Umuahia Residents",
  "Local Shoppers & Event Attendees",
];

export const AD_CTA_OPTIONS = [
  "Learn More",
  "Shop Now",
  "Visit Page",
  "Contact Advertiser",
  "Order Now",
  "Register Now",
  "Book Service",
];

export const AD_STATUS_META = {
  draft: { label: "Draft", tone: "bg-slate-500/15 text-slate-300 border-slate-500/30" },
  pending_payment: { label: "Pending Payment", tone: "bg-amber-500/15 text-amber-300 border-amber-500/30" },
  paid: { label: "Paid", tone: "bg-sky-500/15 text-sky-300 border-sky-500/30" },
  pending_review: { label: "Pending Review", tone: "bg-amber-500/15 text-amber-200 border-amber-500/35" },
  approved: { label: "Approved", tone: "bg-brand-500/15 text-brand-300 border-brand-500/35" },
  rejected: { label: "Rejected", tone: "bg-rose-500/15 text-rose-300 border-rose-500/35" },
  active: { label: "Active", tone: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40" },
  paused: { label: "Paused", tone: "bg-slate-500/15 text-slate-300 border-white/15" },
  completed: { label: "Completed", tone: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30" },
  expired: { label: "Expired", tone: "bg-slate-600/20 text-slate-400 border-white/10" },
};

export const AD_REPORT_REASONS = [
  "Scam advertisement",
  "Fake investment promise",
  "Misleading claim",
  "Prohibited or illegal product",
  "Impersonation",
  "Fraudulent job advert",
  "Malicious link",
  "Inappropriate Content",
  "Other",
];

export const AD_GUIDELINES = [
  "No scam advertisements, pyramid schemes, or fake investment promises.",
  "No misleading claims, counterfeit goods, or false urgency.",
  "No illegal products, controlled substances, or prohibited weapons.",
  "No impersonation of MOUAU administration, brands, or individuals.",
  "No fraudulent job offers or recruitment fees.",
  "No malicious, phishing, or unsafe redirect links.",
  "No misleading payment requests or unverified transfer instructions.",
];

export function normalizeAdSettings(raw) {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_AD_SETTINGS };
  const dailyPrice = Math.max(
    100,
    Number(raw.standard_daily_price_ngn) || DEFAULT_AD_SETTINGS.standard_daily_price_ngn
  );
  return {
    id: 1,
    standard_daily_price_ngn: dailyPrice,
    fullscreen_daily_price_ngn: dailyPrice,
    min_duration_days: Math.max(
      1,
      Number(raw.min_duration_days) || DEFAULT_AD_SETTINGS.min_duration_days
    ),
    max_duration_days: Math.min(
      90,
      Math.max(1, Number(raw.max_duration_days) || DEFAULT_AD_SETTINGS.max_duration_days)
    ),
    launch_frequency_hours: Math.max(
      1,
      Number(raw.launch_frequency_hours) || DEFAULT_AD_SETTINGS.launch_frequency_hours
    ),
    launch_countdown_seconds: (() => {
      const rawSec = Number(raw.launch_countdown_seconds);
      if (!Number.isFinite(rawSec) || rawSec < 3) {
        return DEFAULT_AD_SETTINGS.launch_countdown_seconds;
      }
      if (rawSec === 5 && !raw.updated_by) {
        return DEFAULT_AD_SETTINGS.launch_countdown_seconds;
      }
      return Math.min(25, rawSec);
    })(),
    standard_enabled: raw.standard_enabled !== false,
    fullscreen_enabled: raw.fullscreen_enabled !== false,
    updated_at: raw.updated_at || null,
  };
}

export function getAdDailyRateNgn(_format, settings = DEFAULT_AD_SETTINGS) {
  return normalizeAdSettings(settings).standard_daily_price_ngn;
}

export function calculateCampaignCostNgn(format, durationDays, settings = DEFAULT_AD_SETTINGS) {
  const s = normalizeAdSettings(settings);
  const days = Math.max(s.min_duration_days, Math.min(s.max_duration_days, Math.floor(Number(durationDays) || 1)));
  return getAdDailyRateNgn(format, s) * days;
}

export function sanitizeDestinationUrl(rawUrl) {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/")) return trimmed;
  try {
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(candidate);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function resolveAdContactHref(contactInfo) {
  const contact = String(contactInfo || "").trim();
  if (!contact) return null;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) {
    return `mailto:${contact}`;
  }
  const digits = contact.replace(/[^\d+]/g, "");
  if (digits.length >= 7) {
    return `tel:${digits}`;
  }
  if (/^(https?:\/\/|wa\.me\/)/i.test(contact)) {
    return sanitizeDestinationUrl(contact);
  }
  return null;
}

export function resolveAdChatHref(ad) {
  if (!ad?.advertiser_id) return null;
  const params = new URLSearchParams({
    sellerId: String(ad.advertiser_id),
    name: String(ad.advertiser_name || ad.title || "Advertiser"),
    itemTitle: String(ad.title || "Sponsored Advert"),
  });
  return `/dashboard/messages?${params.toString()}`;
}

export function computeEffectiveAdStatus(ad, nowMs = Date.now()) {
  if (!ad) return "draft";
  const status = ad.status || "draft";
  if ((status === "active" || status === "approved" || status === "paused") && ad.expires_at) {
    const expMs = new Date(ad.expires_at).getTime();
    if (Number.isFinite(expMs) && expMs <= nowMs) {
      return status === "paused" ? "expired" : "completed";
    }
  }
  return status;
}

export function isAdEligibleForDelivery(ad, nowMs = Date.now()) {
  if (!ad || !ad.payment_reference) return false;
  if (!["active", "approved"].includes(ad.status)) return false;
  const startMs = new Date(ad.starts_at).getTime();
  const expMs = new Date(ad.expires_at).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(expMs)) return false;
  return startMs <= nowMs && expMs > nowMs;
}

export function isAdVideoUrl(url) {
  const clean = String(url || "").split("?")[0].split("#")[0].toLowerCase();
  return /\.(mp4|webm|mov|m4v)$/.test(clean);
}

export function getAdMediaItems(ad) {
  if (!ad) return [];
  const rawUrls = [];
  if (ad.image_url) rawUrls.push(ad.image_url);
  if (Array.isArray(ad.supporting_images)) {
    for (const u of ad.supporting_images) {
      if (u && !rawUrls.includes(u)) rawUrls.push(u);
    }
  }
  return rawUrls.slice(0, MAX_AD_TOTAL_MEDIA).map((url) => ({
    url,
    type: isAdVideoUrl(url) ? "video" : "image",
  }));
}
