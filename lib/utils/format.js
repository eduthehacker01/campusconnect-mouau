export function initials(name = "") {
  return (
    String(name)
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join("") || "MC"
  );
}

export function formatNaira(amount) {
  if (amount === null || amount === undefined || amount === "") {
    return "Contact for price";
  }
  const cleaned = typeof amount === "string" ? amount.replace(/,/g, "").trim() : amount;
  if (cleaned === "") return "Contact for price";
  const num = Number(cleaned);
  if (Number.isNaN(num)) return String(amount);
  return `₦${num.toLocaleString("en-NG")}`;
}

export function formatNairaText(value, fallback = "Contact for quote") {
  const raw = String(value ?? "").trim();
  if (!raw) return fallback;

  // Bare whole-value price (e.g. "10000", "10,000", "NGN 10000", "N10,000", "₦10000")
  const bareMatch = raw.match(/^(?:₦|NGN|N)?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/i);
  if (bareMatch) {
    const num = Number(`${bareMatch[1].replace(/,/g, "")}${bareMatch[2] ? `.${bareMatch[2]}` : ""}`);
    if (Number.isFinite(num)) {
      return `₦${num.toLocaleString("en-NG", {
        minimumFractionDigits: bareMatch[2] ? 2 : 0,
        maximumFractionDigits: 2,
      })}`;
    }
  }

  // Normalize explicit ₦ / NGN values inside longer pricing descriptions
  let formatted = raw.replace(/(?:₦|NGN)\s*(\d[\d,]*(?:\.\d{1,2})?)/gi, (_, amt) => {
    const dec = amt.includes(".") ? amt.split(".")[1] : "";
    const num = Number(amt.replace(/,/g, ""));
    return Number.isFinite(num)
      ? `₦${num.toLocaleString("en-NG", {
          minimumFractionDigits: dec ? Math.min(2, dec.length) : 0,
          maximumFractionDigits: 2,
        })}`
      : `₦${amt}`;
  });

  // Automatically prepend ₦ to numeric price amounts when no foreign currency symbol is used
  if (!/[$€£]/.test(formatted)) {
    formatted = formatted.replace(
      /(^|[^\d.,₦$€£])(\d{1,3}(?:,\d{3})+|\d{3,})(?:\.(\d{1,2}))?(?=$|\s|[/\-–—),;:])/g,
      (full, prefix, intPart, decPart, offset, str) => {
        const after = str.slice(offset + full.length).trimStart().toLowerCase();
        if (
          /^(%|\/7\b|hr\b|hrs\b|hour\b|hours\b|min\b|mins\b|day\b|days\b|wk\b|wks\b|week\b|weeks\b|yr\b|yrs\b|year\b|years\b|level\b|lvl\b)/i.test(
            after
          )
        ) {
          return full;
        }
        const num = Number(`${intPart.replace(/,/g, "")}${decPart ? `.${decPart}` : ""}`);
        if (!Number.isFinite(num)) return full;
        return `${prefix}₦${num.toLocaleString("en-NG", {
          minimumFractionDigits: decPart ? 2 : 0,
          maximumFractionDigits: 2,
        })}`;
      }
    );
  }

  return formatted;
}

export function slugify(text = "") {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function formatDateShort(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString("en-NG", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export const INPUT_CLASS =
  "w-full rounded-lg bg-forest-950/90 border border-white/[0.12] px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-400/70 transition focus:outline-none focus:border-brand-500/80 focus:ring-2 focus:ring-brand-500/20";

export function extractOpportunityMedia(item) {
  const rawDesc = String(item?.description || "");
  let cleanDescription = rawDesc;
  let fallbackUrls = [];
  let fallbackLocation = "";

  // Strip optional zero-downtime trailers if SQL migrations haven't been run yet
  for (let i = 0; i < 2; i += 1) {
    const mediaMatch = cleanDescription.match(/\n{1,2}__opp_media__:(\[[^\n]*\])$/);
    if (mediaMatch) {
      cleanDescription = cleanDescription.slice(0, mediaMatch.index).trimEnd();
      try {
        const parsed = JSON.parse(mediaMatch[1]);
        if (Array.isArray(parsed)) fallbackUrls = parsed;
      } catch {}
      continue;
    }
    const locMatch = cleanDescription.match(/\n{1,2}__opp_loc__:([^\n]+)$/);
    if (locMatch) {
      cleanDescription = cleanDescription.slice(0, locMatch.index).trimEnd();
      fallbackLocation = locMatch[1].trim();
      continue;
    }
    break;
  }

  const colUrls = Array.isArray(item?.image_urls)
    ? item.image_urls
    : Array.isArray(item?.media_urls)
    ? item.media_urls
    : [];

  const merged = [...colUrls, ...fallbackUrls]
    .filter((u) => typeof u === "string" && /^https?:\/\//i.test(u.trim()))
    .map((u) => u.trim());

  const campusLocation = String(item?.campus_location || fallbackLocation || "").trim();

  return {
    images: [...new Set(merged)].slice(0, 6),
    campusLocation,
    cleanDescription,
  };
}

function extractSectionMedia(item, { primaryUrlKey, textKey, markerName, maxItems = 10 }) {
  const rawText = String(item?.[textKey] || "");
  const markerPattern = new RegExp(`\\n{1,2}${markerName}:(\\[[\\s\\S]*\\])$`);
  const markerMatch = rawText.match(markerPattern);
  let fallbackItems = [];
  let cleanText = rawText;

  if (markerMatch) {
    cleanText = rawText.slice(0, markerMatch.index).trimEnd();
    try {
      const parsed = JSON.parse(markerMatch[1]);
      if (Array.isArray(parsed)) fallbackItems = parsed;
    } catch {}
  }

  const normalized = [];
  const seenUrls = new Set();

  const pushEntry = (entry) => {
    if (!entry) return;
    const url = typeof entry === "string" ? entry.trim() : String(entry.url || "").trim();
    if (!/^https?:\/\//i.test(url) || seenUrls.has(url)) return;
    const rawType = typeof entry === "object" ? String(entry.type || "").toLowerCase() : "";
    const looksLikeVideo =
      rawType === "video" || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url);
    seenUrls.add(url);
    normalized.push({ url, type: looksLikeVideo ? "video" : "image" });
  };

  if (Array.isArray(item?.media_urls)) {
    item.media_urls.forEach(pushEntry);
  }
  fallbackItems.forEach(pushEntry);
  if (item?.[primaryUrlKey]) {
    pushEntry({ url: item[primaryUrlKey], type: "image" });
  }

  return {
    mediaItems: normalized.slice(0, maxItems),
    cleanText,
  };
}

export function extractBlogMedia(article) {
  return extractSectionMedia(article, {
    primaryUrlKey: "cover_image_url",
    textKey: "content",
    markerName: "__blog_media__",
    maxItems: 10,
  });
}

export function extractAccommodationMedia(item) {
  return extractSectionMedia(item, {
    primaryUrlKey: "image_url",
    textKey: "description",
    markerName: "__accom_media__",
    maxItems: 10,
  });
}

export function extractBusinessMedia(business) {
  let cleanDesc = String(business?.description || "");
  let fallbackContact = {};

  const stripContactTrailer = () => {
    const contactMatch = cleanDesc.match(/\n{1,2}__biz_contact__:(\{[^\n]*\})$/);
    if (!contactMatch) return false;
    cleanDesc = cleanDesc.slice(0, contactMatch.index).trimEnd();
    try {
      const parsed = JSON.parse(contactMatch[1]);
      if (parsed && typeof parsed === "object") fallbackContact = parsed;
    } catch {}
    return true;
  };

  stripContactTrailer();
  const base = extractSectionMedia(
    { ...business, description: cleanDesc },
    {
      primaryUrlKey: "image_url",
      textKey: "description",
      markerName: "__biz_media__",
      maxItems: 10,
    }
  );
  cleanDesc = base.cleanText;
  stripContactTrailer();

  return {
    mediaItems: base.mediaItems,
    cleanText: cleanDesc,
    contactPhone: String(business?.contact_phone || fallbackContact.phone || "").trim(),
    contactEmail: String(business?.contact_email || fallbackContact.email || "").trim(),
  };
}

export function normalizeExternalHttpUrl(raw) {
  const value = String(raw || "").trim();
  if (!value) return "";
  if (/^(javascript|data|vbscript|file|mailto|tel):/i.test(value)) {
    return null;
  }
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const parsed = new URL(withScheme);
    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      !parsed.hostname ||
      !parsed.hostname.includes(".")
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function buildJobStoredDescription(
  cleanDescription,
  { applyUrl = "", images = [], customJobType = "" } = {}
) {
  const base = String(cleanDescription || "").trim();
  const cleanUrl = normalizeExternalHttpUrl(applyUrl) || "";
  const cleanImgs = (Array.isArray(images) ? images : [])
    .filter((u) => typeof u === "string" && /^https?:\/\//i.test(u.trim()))
    .map((u) => u.trim())
    .slice(0, 3);
  const cleanCustomType = String(customJobType || "").trim().slice(0, 60);

  if (!cleanUrl && cleanImgs.length === 0 && !cleanCustomType) return base;
  const payload = {
    ...(cleanUrl ? { applyUrl: cleanUrl } : {}),
    ...(cleanImgs.length > 0 ? { images: cleanImgs } : {}),
    ...(cleanCustomType ? { customJobType: cleanCustomType } : {}),
  };
  return `${base}\n\n__job_ext__:${JSON.stringify(payload)}`;
}

export function extractJobExtras(job) {
  const rawDesc = String(job?.description || "");
  let cleanDescription = rawDesc;
  let fallback = {};

  const match = rawDesc.match(/\n{1,2}__job_ext__:(\{[^\n]*\})$/);
  if (match) {
    cleanDescription = rawDesc.slice(0, match.index).trimEnd();
    try {
      const parsed = JSON.parse(match[1]);
      if (parsed && typeof parsed === "object") fallback = parsed;
    } catch {}
  }

  const rawApplyUrl =
    String(job?.external_apply_url || fallback.applyUrl || "").trim();
  const normalizedApply = normalizeExternalHttpUrl(rawApplyUrl);
  const externalApplyUrl =
    typeof normalizedApply === "string" ? normalizedApply : "";

  let externalHost = "";
  if (externalApplyUrl) {
    try {
      externalHost = new URL(externalApplyUrl).hostname.replace(/^www\./i, "");
    } catch {}
  }

  const colImages = [
    ...(Array.isArray(job?.image_urls) ? job.image_urls : []),
    job?.image_url,
    ...(Array.isArray(fallback.images) ? fallback.images : []),
  ]
    .filter((u) => typeof u === "string" && /^https?:\/\//i.test(u.trim()))
    .map((u) => u.trim());

  const images = Array.from(new Set(colImages)).slice(0, 3);
  const customJobType = String(fallback.customJobType || "").trim();

  return {
    cleanDescription,
    externalApplyUrl,
    externalHost,
    images,
    primaryImageUrl: images[0] || "",
    isExternal: Boolean(externalApplyUrl),
    customJobType,
  };
}
