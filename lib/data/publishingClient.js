import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { logAccountActivity } from "@/lib/data/profileClient";
import { canPublishAccommodation } from "@/lib/constants/accountCategories";
import { formatNairaText, slugify } from "@/lib/utils/format";
import { hasSensitiveLostFoundDetails } from "@/lib/utils/contentStatus";
import { uploadChatMedia } from "@/lib/data/chatMediaClient";
import { broadcastUserNotificationPing } from "@/lib/data/socialRealtime";

function makeSlug(title) {
  return `${slugify(title)}-${Date.now().toString(36).slice(-5)}`;
}

function parseEventDateTime(value) {
  const raw = String(value || "").trim();
  const lagosLocal = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)
    ? `${raw}:00+01:00`
    : raw;
  return new Date(lagosLocal);
}

function formatEventDateLabel(dateObj) {
  try {
    const datePart = dateObj.toLocaleDateString("en-NG", {
      timeZone: "Africa/Lagos",
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    const timePart = dateObj.toLocaleTimeString("en-NG", {
      timeZone: "Africa/Lagos",
      hour: "numeric",
      minute: "2-digit",
    });
    return `${datePart} · ${timePart}`;
  } catch {
    return dateObj.toISOString();
  }
}

function validateEventDetails({ title, category, startsAt, endsAt, venue, campusLocation, entryFee, description, registrationUrl }) {
  if (!String(title || "").trim() || String(title).trim().length < 3) return "Enter an event title with at least 3 characters.";
  if (!String(category || "").trim()) return "Select an event category.";
  if (!String(description || "").trim() || String(description).trim().length < 10) return "Add an event description with at least 10 characters.";
  if (!String(venue || "").trim()) return "Enter the event venue.";
  if (!String(campusLocation || "").trim()) return "Enter the town or general location.";
  const fee = String(entryFee || "Free").trim();
  if (!/^free(?:\b|\s*\()/i.test(fee)) {
    const amounts = fee.match(/[\d,]+(?:\.\d{1,2})?/g) || [];
    if (!amounts.length || !amounts.some((amount) => Number(amount.replaceAll(",", "")) > 0)) return "Enter a valid paid entry fee or choose Free.";
  }
  const start = parseEventDateTime(startsAt);
  if (!startsAt || Number.isNaN(start.getTime())) return "Enter a valid event start date and time.";
  if (start.getTime() < Date.now() - 60_000) return "Event date and time must be in the future.";
  if (endsAt) {
    const end = parseEventDateTime(endsAt);
    if (Number.isNaN(end.getTime())) return "Enter a valid event end date and time.";
    if (end <= start) return "Event end date and time must be after the start.";
  }
  if (registrationUrl) {
    try {
      const url = new URL(registrationUrl);
      if (!['https:', 'http:'].includes(url.protocol)) return "Enter a valid registration link.";
    } catch { return "Enter a valid registration link."; }
  }
  return null;
}

/* =========================== EVENTS =========================== */
const DETAIL_041_COLUMNS = [
  "ends_at",
  "directions",
  "registration_instructions",
  "registration_url",
];

const OPTIONAL_EVENT_COLUMNS = new Set([
  "media_urls",
  ...DETAIL_041_COLUMNS,
]);

async function runEventMutationWithColumnFallback(runQuery, initialPayload) {
  let payload = { ...initialPayload };
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const res = await runQuery(payload);
    if (!res.error) return res;
    const msg = String(res.error.message || "");
    const match =
      msg.match(/Could not find the ['"]([a-z0-9_]+)['"] column/i) ||
      msg.match(/column ['"]([a-z0-9_]+)['"]/i);
    const missingCol = match?.[1];

    if (missingCol && DETAIL_041_COLUMNS.includes(missingCol)) {
      const next = { ...payload };
      let removed = false;
      for (const col of DETAIL_041_COLUMNS) {
        if (Object.prototype.hasOwnProperty.call(next, col)) {
          delete next[col];
          removed = true;
        }
      }
      if (removed) {
        payload = next;
        continue;
      }
    }

    if (
      missingCol &&
      OPTIONAL_EVENT_COLUMNS.has(missingCol) &&
      Object.prototype.hasOwnProperty.call(payload, missingCol)
    ) {
      const next = { ...payload };
      delete next[missingCol];
      payload = next;
      continue;
    }

    if (res.error.code === "PGRST204" || /schema cache/i.test(msg)) {
      const next = { ...payload };
      let removedAny = false;
      for (const col of OPTIONAL_EVENT_COLUMNS) {
        if (Object.prototype.hasOwnProperty.call(next, col)) {
          delete next[col];
          removedAny = true;
        }
      }
      if (removedAny) {
        payload = next;
        continue;
      }
    }

    return res;
  }
  return runQuery(payload);
}

async function callEventManageApi(payload) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { handled: false };
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) return { handled: false };
    const res = await fetch("/api/events/manage", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (res.status === 503) {
      return { handled: false };
    }
    if (!res.ok) {
      return { handled: true, item: null, error: json.error || "Could not save event." };
    }
    return { handled: true, item: json.item || null, error: null };
  } catch {
    return { handled: false };
  }
}

export async function publishEventListing({
  userId,
  organiserName,
  title,
  category,
  startsAt,
  endsAt = "",
  dateLabel = "",
  venue,
  campusLocation,
  entryFee,
  description,
  directions = "",
  registrationInstructions = "",
  registrationUrl = "",
  flyerUrl = null,
  mediaItems = [],
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return { item: null, error: "Please log in to publish an event." };
  const rawStartsAt = String(startsAt || "").trim();
  const validationError = validateEventDetails({ title, category, startsAt, endsAt, venue, campusLocation, entryFee, description, registrationUrl });
  if (validationError) return { item: null, error: validationError };
  const parsedStart = parseEventDateTime(rawStartsAt);
  const parsedEnd = endsAt ? parseEventDateTime(endsAt) : null;

  const startsAtIso = parsedStart.toISOString();
  const resolvedDateLabel = formatEventDateLabel(parsedStart);

  const firstImage =
    flyerUrl ||
    mediaItems.find((m) => m?.type === "image" && m?.url)?.url ||
    null;

  const basePayload = {
    slug: makeSlug(title),
    organiser_id: userId,
    organiser_name: organiserName || "MOUAU Organiser",
    title: title.trim(),
    category,
    starts_at: startsAtIso,
    ends_at: parsedEnd?.toISOString() || null,
    date_label: resolvedDateLabel,
    venue: venue.trim(),
    campus_location: (campusLocation || "").trim() || "MOUAU, Umudike",
    entry_fee: entryFee.trim() || "Free",
    flyer_url: firstImage,
    description: description.trim(),
    directions: directions.trim() || null,
    registration_instructions: registrationInstructions.trim() || null,
    registration_url: registrationUrl.trim() || null,
    status: "published",
  };

  const fullPayload = {
    ...basePayload,
    media_urls: Array.isArray(mediaItems) ? mediaItems : [],
  };

  const apiRes = await callEventManageApi({
    action: "publish",
    payload: fullPayload,
  });
  if (apiRes.handled) {
    if (apiRes.error) return { item: null, error: apiRes.error };
    await logAccountActivity(userId, "event_published", `Published event "${title.trim()}"`);
    return { item: apiRes.item, error: null };
  }

  const { data, error } = await runEventMutationWithColumnFallback(
    (payload) => supabase.from("events").insert(payload).select().single(),
    fullPayload
  );

  if (error) return { item: null, error: error.message };
  await logAccountActivity(userId, "event_published", `Published event "${title.trim()}"`);
  return { item: data, error: null };
}

export async function fetchEventBySlugForEdit(slug, userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !slug || !userId) return null;
  const { data } = await supabase
    .from("events")
    .select("*")
    .eq("slug", slug)
    .eq("organiser_id", userId)
    .maybeSingle();
  return data || null;
}

export async function fetchPublishedEventsByUser(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return [];
  const { data } = await supabase
    .from("events")
    .select("*")
    .eq("organiser_id", userId)
    .order("starts_at", { ascending: true });
  return Array.isArray(data) ? data : [];
}

export async function updateEventListing({
  eventId,
  userId,
  title,
  category,
  startsAt,
  endsAt = "",
  dateLabel = "",
  venue,
  campusLocation,
  entryFee,
  description,
  directions = "",
  registrationInstructions = "",
  registrationUrl = "",
  flyerUrl = null,
  mediaItems = [],
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !eventId) {
    return { item: null, error: "Please log in to edit this event." };
  }
  const rawStartsAt = String(startsAt || "").trim();
  const validationError = validateEventDetails({ title, category, startsAt, endsAt, venue, campusLocation, entryFee, description, registrationUrl });
  if (validationError) return { item: null, error: validationError };
  const parsedStart = parseEventDateTime(rawStartsAt);
  const parsedEnd = endsAt ? parseEventDateTime(endsAt) : null;

  const startsAtIso = parsedStart.toISOString();
  const resolvedDateLabel = formatEventDateLabel(parsedStart);
  const firstImage =
    flyerUrl ||
    mediaItems.find((m) => m?.type === "image" && m?.url)?.url ||
    null;

  const basePayload = {
    title: title.trim(),
    category,
    starts_at: startsAtIso,
    ends_at: parsedEnd?.toISOString() || null,
    date_label: resolvedDateLabel,
    venue: venue.trim(),
    campus_location: (campusLocation || "").trim() || "MOUAU, Umudike",
    entry_fee: entryFee.trim() || "Free",
    flyer_url: firstImage,
    description: description.trim(),
    directions: directions.trim() || null,
    registration_instructions: registrationInstructions.trim() || null,
    registration_url: registrationUrl.trim() || null,
  };

  const fullPayload = {
    ...basePayload,
    media_urls: Array.isArray(mediaItems) ? mediaItems : [],
  };

  const apiRes = await callEventManageApi({
    action: "update",
    eventId,
    payload: fullPayload,
  });
  if (apiRes.handled) {
    if (apiRes.error) return { item: null, error: apiRes.error };
    await logAccountActivity(userId, "event_updated", `Updated event "${title.trim()}"`);
    return { item: apiRes.item, error: null };
  }

  const { data, error } = await runEventMutationWithColumnFallback(
    (payload) =>
      supabase
        .from("events")
        .update(payload)
        .eq("id", eventId)
        .eq("organiser_id", userId)
        .select()
        .single(),
    fullPayload
  );

  if (error) return { item: null, error: error.message };
  await logAccountActivity(userId, "event_updated", `Updated event "${title.trim()}"`);
  return { item: data, error: null };
}

export async function cancelEventListing(eventId, userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !eventId || !userId) return { error: "Please log in to cancel this event." };

  const apiRes = await callEventManageApi({ action: "cancel", eventId });
  if (apiRes.handled) return { error: apiRes.error };

  const { error } = await supabase
    .from("events")
    .update({ status: "cancelled" })
    .eq("id", eventId)
    .eq("organiser_id", userId)
    .eq("status", "published");
  return { error: error?.message || null };
}

export async function deleteEventListing(eventId, userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !eventId || !userId) return { error: "Invalid request." };

  const apiRes = await callEventManageApi({ action: "delete", eventId });
  if (apiRes.handled) return { error: apiRes.error };

  const { error } = await supabase
    .from("events")
    .delete()
    .eq("id", eventId)
    .eq("organiser_id", userId);
  return { error: error?.message || null };
}

/* =========================== SERVICES =========================== */
export async function publishServiceListing({
  userId,
  providerName,
  providerVerified = false,
  title,
  category,
  campusLocation,
  priceText,
  description,
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return { item: null, error: "Please log in to advertise a service." };
  if (title.trim().length < 3) return { item: null, error: "Service title must be at least 3 characters." };
  if (description.trim().length < 10) return { item: null, error: "Please describe your service." };

  const { data, error } = await supabase
    .from("services")
    .insert({
      slug: makeSlug(title),
      provider_id: userId,
      provider_name: providerName || "MOUAU Provider",
      provider_verified: Boolean(providerVerified),
      title: title.trim(),
      category,
      campus_location: campusLocation || "MOUAU, Umudike",
      price_text: formatNairaText(priceText, "Contact for quote"),
      description: description.trim(),
      status: "published",
    })
    .select()
    .single();

  if (error) return { item: null, error: error.message };
  await logAccountActivity(userId, "service_published", `Advertised service "${title.trim()}"`);
  return { item: data, error: null };
}

/* =========================== BUSINESSES =========================== */
export async function uploadBusinessImage(userId, file) {
  return uploadPublishImage("business-images", "biz", userId, file);
}

async function uploadSectionMedia(userId, file, { preferredBucket, prefix }) {
  if (!file) return { url: null, type: "image", error: "No file selected." };
  const isVideo =
    String(file.type || "").startsWith("video/") ||
    /\.(mp4|webm|mov|m4v)$/i.test(file.name || "");

  if (isVideo) {
    if (!["video/mp4", "video/webm", "video/quicktime"].includes(file.type) && !/\.(mp4|webm|mov|m4v)$/i.test(file.name || "")) {
      return { url: null, type: "video", error: "Please upload an MP4, WebM, or MOV video." };
    }
    const { url, error } = await uploadChatMedia(userId, file, {
      name: file.name,
      fallbackExt: "mp4",
    });
    return { url, type: "video", error };
  }

  const { url, error } = await uploadPublishImage(preferredBucket, prefix, userId, file);
  return { url, type: "image", error };
}

function normalizeSectionMediaItems(mediaItems = [], legacyImageUrl = null) {
  const list = [];
  const seen = new Set();
  let videoCount = 0;

  for (const item of Array.isArray(mediaItems) ? mediaItems : []) {
    if (list.length >= 10) break;
    const url = typeof item === "string" ? item.trim() : String(item?.url || "").trim();
    if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
    const type = item?.type === "video" || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url) ? "video" : "image";
    if (type === "video") {
      if (videoCount >= 2) continue;
      videoCount += 1;
    }
    seen.add(url);
    list.push({ url, type });
  }

  if (legacyImageUrl && typeof legacyImageUrl === "string" && /^https?:\/\//i.test(legacyImageUrl.trim())) {
    const clean = legacyImageUrl.trim();
    if (!seen.has(clean) && list.length < 10) {
      list.unshift({ url: clean, type: "image" });
    }
  }

  const firstImage = list.find((m) => m.type === "image")?.url || null;
  return { list, firstImage };
}

export async function uploadBusinessMedia(userId, file) {
  return uploadSectionMedia(userId, file, {
    preferredBucket: "business-images",
    prefix: "biz",
  });
}

export async function publishBusinessListing({
  userId,
  name,
  businessType,
  campusLocation,
  address,
  contactPhone = "",
  contactEmail = "",
  openingHours,
  priceRange,
  specialty,
  description,
  verified = false,
  imageUrl = null,
  mediaItems = [],
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return { item: null, error: "Please log in to list your business." };
  if (String(name || "").trim().length < 2) {
    return { item: null, error: "Business name must be at least 2 characters." };
  }
  if (!String(businessType || "").trim()) {
    return { item: null, error: "Select or enter a business category." };
  }
  if (String(address || "").trim().length < 3) {
    return { item: null, error: "Enter the business address or campus spot." };
  }
  const cleanPhone = String(contactPhone || "").trim();
  if (cleanPhone && cleanPhone.replace(/[^0-9+]/g, "").length < 7) {
    return { item: null, error: "Enter a valid business phone number or leave it blank." };
  }
  const cleanEmail = String(contactEmail || "").trim();
  if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { item: null, error: "Enter a valid business email address or leave it blank." };
  }
  if (String(description || "").trim().length < 10) {
    return { item: null, error: "Write a short description of your business (at least 10 characters)." };
  }

  const { list: normalizedMedia, firstImage } = normalizeSectionMediaItems(mediaItems, imageUrl);

  let payload = {
    slug: makeSlug(name),
    owner_id: userId,
    name: name.trim(),
    business_type: businessType.trim(),
    campus_location: (campusLocation || "MOUAU, Umudike").trim(),
    address: address.trim(),
    ...(cleanPhone ? { contact_phone: cleanPhone } : {}),
    ...(cleanEmail ? { contact_email: cleanEmail } : {}),
    opening_hours: String(openingHours || "").trim() || "Mon–Sat · 8:00 AM – 8:00 PM",
    price_range: String(priceRange || "").trim() || "Contact for prices",
    specialty: String(specialty || "").trim() || businessType.trim(),
    description: description.trim(),
    verified: Boolean(verified),
    status: "published",
    ...(firstImage ? { image_url: firstImage } : {}),
    ...(normalizedMedia.length > 0 ? { media_urls: normalizedMedia } : {}),
  };

  let data = null;
  let error = null;
  let packedContact = false;
  let packedMedia = false;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const res = await supabase.from("businesses").insert(payload).select().single();
    data = res.data;
    error = res.error;
    if (!error) break;

    const msg = String(error.message || "");
    const next = { ...payload };
    let changed = false;

    if (/contact_phone|contact_email/i.test(msg)) {
      if (Object.prototype.hasOwnProperty.call(next, "contact_phone")) {
        delete next.contact_phone;
        changed = true;
      }
      if (Object.prototype.hasOwnProperty.call(next, "contact_email")) {
        delete next.contact_email;
        changed = true;
      }
      if (!packedContact && (cleanPhone || cleanEmail)) {
        next.description = `${next.description}\n\n__biz_contact__:${JSON.stringify({
          ...(cleanPhone ? { phone: cleanPhone } : {}),
          ...(cleanEmail ? { email: cleanEmail } : {}),
        })}`;
        packedContact = true;
      }
    }

    if (/image_url|media_urls/i.test(msg)) {
      if (Object.prototype.hasOwnProperty.call(next, "image_url")) {
        delete next.image_url;
        changed = true;
      }
      if (Object.prototype.hasOwnProperty.call(next, "media_urls")) {
        delete next.media_urls;
        changed = true;
      }
      if (!packedMedia && normalizedMedia.length > 0) {
        next.description = `${next.description}\n\n__biz_media__:${JSON.stringify(normalizedMedia)}`;
        packedMedia = true;
      }
    }

    if (!changed) break;
    payload = next;
  }

  if (error) return { item: null, error: error.message };
  await logAccountActivity(userId, "business_published", `Listed business "${name.trim()}"`);
  return { item: data, error: null };
}

/* =========================== OPPORTUNITIES =========================== */
export async function uploadOpportunityImage(userId, file) {
  return uploadPublishImage("opportunity-images", "opp", userId, file);
}

export async function publishOpportunityListing({
  userId,
  posterName,
  title,
  opportunityType,
  sourceName,
  campusLocation = "MOUAU, Umudike",
  eligibility,
  benefitText,
  deadline,
  officialUrl,
  description,
  imageUrls = [],
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return { item: null, error: "Please log in to post an opportunity." };
  if (String(title || "").trim().length < 3) {
    return { item: null, error: "Opportunity title must be at least 3 characters." };
  }
  if (!String(opportunityType || "").trim()) {
    return { item: null, error: "Select or enter an opportunity type." };
  }
  if (String(sourceName || "").trim().length < 2) {
    return { item: null, error: "Enter the organisation or source name." };
  }
  const cleanLocation = String(campusLocation || "").trim() || "MOUAU, Umudike";
  if (String(benefitText || "").trim().length < 2) {
    return { item: null, error: "Enter the award, stipend, or benefit." };
  }
  if (String(deadline || "").trim().length < 2) {
    return { item: null, error: "Enter the deadline (or Ongoing)." };
  }
  if (String(eligibility || "").trim().length < 3) {
    return { item: null, error: "Enter who is eligible to apply." };
  }
  if (String(description || "").trim().length < 2) {
    return { item: null, error: "Please enter full details and how to apply." };
  }

  let normalizedUrl = String(officialUrl || "").trim();
  if (normalizedUrl && !/^https?:\/\//i.test(normalizedUrl)) {
    normalizedUrl = `https://${normalizedUrl}`;
  }
  if (normalizedUrl) {
    try {
      const parsed = new URL(normalizedUrl);
      if (!["http:", "https:"].includes(parsed.protocol)) throw new Error();
    } catch {
      return { item: null, error: "Enter a valid application link starting with https:// or http://." };
    }
  }

  const normalizedImages = (Array.isArray(imageUrls) ? imageUrls : [])
    .filter((u) => typeof u === "string" && /^https?:\/\//i.test(u.trim()))
    .map((u) => u.trim())
    .slice(0, 6);

  let payload = {
    slug: makeSlug(title),
    poster_id: userId,
    poster_name: String(posterName || "").trim() || "MOUAU Member",
    title: title.trim(),
    opportunity_type: opportunityType.trim(),
    source_name: sourceName.trim(),
    campus_location: cleanLocation,
    eligibility: eligibility.trim(),
    benefit_text: benefitText.trim(),
    deadline: deadline.trim(),
    official_url: normalizedUrl || "",
    description: description.trim(),
    status: "published",
    ...(normalizedImages.length > 0 ? { image_urls: normalizedImages } : {}),
  };

  let data = null;
  let error = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const res = await supabase.from("opportunities").insert(payload).select().single();
    data = res.data;
    error = res.error;
    if (!error) break;
    const msg = String(error.message || "");
    const next = { ...payload };
    let changed = false;
    if (/campus_location/i.test(msg) && Object.prototype.hasOwnProperty.call(next, "campus_location")) {
      delete next.campus_location;
      next.description = `${next.description}\n\n__opp_loc__:${cleanLocation}`;
      changed = true;
    }
    if (/image_urls/i.test(msg) && Object.prototype.hasOwnProperty.call(next, "image_urls")) {
      delete next.image_urls;
      if (normalizedImages.length > 0) {
        next.description = `${next.description}\n\n__opp_media__:${JSON.stringify(normalizedImages)}`;
      }
      changed = true;
    }
    if (!changed) break;
    payload = next;
  }

  if (error) return { item: null, error: error.message };
  await logAccountActivity(userId, "opportunity_published", `Posted opportunity "${title.trim()}"`);
  return { item: data, error: null };
}

/* =========================== BLOG ARTICLES =========================== */
export async function uploadBlogImage(userId, file) {
  return uploadPublishImage("blog-images", "blog", userId, file);
}

export async function uploadBlogMedia(userId, file) {
  return uploadSectionMedia(userId, file, {
    preferredBucket: "blog-images",
    prefix: "blog",
  });
}

export async function publishBlogArticle({
  userId,
  authorUsername,
  authorName,
  isVerifiedBlogger = false,
  title,
  category,
  excerpt,
  content,
  coverImageUrl = null,
  mediaItems = [],
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return { item: null, error: "Please log in to publish a blog article." };
  if (String(title || "").trim().length < 4) {
    return { item: null, error: "Article title must be at least 4 characters." };
  }
  if (!String(category || "").trim()) {
    return { item: null, error: "Select or enter an article category." };
  }
  const cleanContent = String(content || "").trim();
  if (cleanContent.length < 20) {
    return { item: null, error: "Write at least 20 characters for your blog article." };
  }

  const cleanExcerpt =
    String(excerpt || "").trim() ||
    `${cleanContent.replace(/\s+/g, " ").slice(0, 180)}${cleanContent.length > 180 ? "…" : ""}`;
  const words = cleanContent.split(/\s+/).filter(Boolean).length;
  const readTimeMins = Math.max(1, Math.round(words / 200));
  const safeUsername =
    String(authorUsername || "").trim() ||
    String(authorName || "writer")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "")
      .slice(0, 20) ||
    `user-${userId.slice(0, 6)}`;

  const { list: normalizedMedia, firstImage } = normalizeSectionMediaItems(mediaItems, coverImageUrl);

  const payload = {
    slug: makeSlug(title),
    author_id: userId,
    author_username: safeUsername,
    author_name: String(authorName || "").trim() || "MOUAU Writer",
    author_badge: isVerifiedBlogger ? "Verified Blogger" : "Campus Writer",
    title: title.trim(),
    category: category.trim(),
    excerpt: cleanExcerpt,
    content: cleanContent,
    read_time_mins: readTimeMins,
    status: "published",
    ...(firstImage ? { cover_image_url: firstImage } : {}),
    ...(normalizedMedia.length > 0 ? { media_urls: normalizedMedia } : {}),
  };

  let { data, error } = await supabase
    .from("blog_articles")
    .insert(payload)
    .select()
    .single();

  if (error && (firstImage || normalizedMedia.length > 0) && /cover_image_url|media_urls|column/i.test(error.message || "")) {
    const { media_urls: _omitMedia, cover_image_url: _omitCover, ...fallback } = payload;
    if (normalizedMedia.length > 0) {
      fallback.content = `${fallback.content}\n\n__blog_media__:${JSON.stringify(normalizedMedia)}`;
    }
    const retry = await supabase
      .from("blog_articles")
      .insert(fallback)
      .select()
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) return { item: null, error: error.message };

  if (typeof window !== "undefined") {
    fetch("/api/communities/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "new_blog_article",
        actorUserId: userId,
        articleId: data?.id,
        articleSlug: data?.slug,
        articleTitle: title.trim(),
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (Array.isArray(json?.recipientIds) && json.recipientIds.length > 0) {
          broadcastUserNotificationPing(json.recipientIds, { kind: "new_blog_article" });
        }
      })
      .catch(() => {});
  }

  await logAccountActivity(userId, "blog_published", `Published article "${title.trim()}"`);
  return { item: data, error: null };
}

/* =========================== ACCOMMODATION =========================== */
export async function uploadAccommodationMedia(userId, file) {
  return uploadSectionMedia(userId, file, {
    preferredBucket: "business-images",
    prefix: "accom",
  });
}

export async function publishAccommodationListing({
  userId,
  listerName,
  listerVerified = false,
  title,
  listingType,
  priceNgn,
  pricePeriod,
  campusLocation,
  area,
  description,
  mediaItems = [],
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return { item: null, error: "Please log in to post accommodation." };
  if (title.trim().length < 3) return { item: null, error: "Listing title must be at least 3 characters." };
  if (area.trim().length < 2) return { item: null, error: "Please specify the area (e.g. Ndoro, Ahiaeke, Umudike)." };
  if (description.trim().length < 10) return { item: null, error: "Please add a short description." };

  let { data: roleProfile, error: profErr } = await supabase
    .from("profiles")
    .select("id, is_admin, admin_role, approved_roles, role_statuses")
    .eq("id", userId)
    .maybeSingle();

  if (profErr) {
    const [baseProfRes, roleReqRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, is_admin, admin_role")
        .eq("id", userId)
        .maybeSingle(),
      supabase
        .from("verification_requests")
        .select("status, id_document_type, liveness_checks")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
    ]);

    const approvedRoles = [];
    const roleStatuses = {};
    for (const r of roleReqRes.data || []) {
      const lc = r?.liveness_checks && typeof r.liveness_checks === "object" ? r.liveness_checks : {};
      const rKey =
        lc.target_role ||
        (String(r?.id_document_type || "").startsWith("ROLE_APP:")
          ? String(r.id_document_type).slice("ROLE_APP:".length)
          : null);
      if (!rKey || roleStatuses[rKey]) continue;
      const st = String(lc.role_status || r.status || "").toLowerCase();
      roleStatuses[rKey] = st;
      if (st === "approved") approvedRoles.push(rKey);
    }

    roleProfile = baseProfRes.data
      ? { ...baseProfRes.data, approved_roles: approvedRoles, role_statuses: roleStatuses }
      : null;
    profErr = baseProfRes.error;
  }

  if (profErr || !canPublishAccommodation(roleProfile)) {
    return {
      item: null,
      error:
        "Only administrator-approved Accommodation Agents or Property Owners / Landlords can publish accommodation listings. Apply for role verification in My Account.",
    };
  }

  const { list: normalizedMedia } = normalizeSectionMediaList(mediaItems, null, 10);
  const storedDescription =
    normalizedMedia.length > 0
      ? `${description.trim()}\n\n__accom_media__:${JSON.stringify(normalizedMedia)}`
      : description.trim();

  const { data, error } = await supabase
    .from("accommodations")
    .insert({
      slug: makeSlug(title),
      lister_id: userId,
      lister_name: listerName || "MOUAU Lister",
      lister_verified: Boolean(listerVerified),
      title: title.trim(),
      listing_type: listingType,
      price_ngn: Number(priceNgn) || 0,
      price_period: pricePeriod.trim() || "per year",
      campus_location: campusLocation || "MOUAU, Umudike",
      area: area.trim(),
      description: storedDescription,
      status: "published",
    })
    .select()
    .single();

  if (error) return { item: null, error: error.message };
  await logAccountActivity(userId, "accommodation_published", `Posted accommodation "${title.trim()}"`);
  return { item: data, error: null };
}

async function uploadPublishImage(preferredBucket, prefix, userId, file) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !file) return { url: null, error: "Select a valid image." };
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return { url: null, error: "Please upload a JPG, PNG, or WebP photo." };
  }
  if (file.size > 5 * 1024 * 1024) {
    return { url: null, error: "Photo must be 5MB or smaller." };
  }
  const ext = (file.name?.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `${userId}/${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;

  const buckets = [...new Set([preferredBucket, "lost-found-images", "chat-media"])];
  let uploadedBucket = null;
  let lastError = null;
  for (const bucket of buckets) {
    const { error } = await supabase.storage.from(bucket).upload(path, file, { cacheControl: "3600", upsert: false });
    if (!error) {
      uploadedBucket = bucket;
      break;
    }
    lastError = error;
  }
  if (!uploadedBucket) return { url: null, error: lastError?.message || "Could not upload photo." };
  const { data } = supabase.storage.from(uploadedBucket).getPublicUrl(path);
  return { url: data?.publicUrl || null, error: null };
}

/* =========================== LOST & FOUND =========================== */
export async function uploadLostFoundImage(userId, file) {
  return uploadPublishImage("lost-found-images", "lf", userId, file);
}

export async function publishLostFoundListing({
  userId,
  itemStatus,
  title,
  campusLocation,
  areaDetail,
  description,
  contactInstructions,
  imageUrl = null,
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return { item: null, error: "Please log in to post a Lost & Found alert." };
  if (title.trim().length < 3) return { item: null, error: "Item title must be at least 3 characters." };
  if (areaDetail.trim().length < 2) return { item: null, error: "Please specify where the item was lost or found." };
  if (contactInstructions.trim().length < 5) {
    return { item: null, error: "Please provide safe contact or pickup instructions." };
  }
  if (hasSensitiveLostFoundDetails(title, areaDetail, description, contactInstructions)) {
    return {
      item: null,
      error: "Remove private contact details, ID or card numbers, passwords, and sensitive documents. Arrange a safe handover through in-app contact or an official collection point.",
    };
  }

  const payload = {
    slug: makeSlug(title),
    reporter_id: userId,
    item_status: itemStatus,
    title: title.trim(),
    campus_location: campusLocation || "MOUAU, Umudike",
    area_detail: areaDetail.trim(),
    reported_label: "Just reported",
    description: description.trim() || title.trim(),
    contact_instructions: contactInstructions.trim(),
    status: "published",
    ...(imageUrl ? { image_url: imageUrl } : {}),
  };

  let { data, error } = await supabase
    .from("lost_and_found_items")
    .insert(payload)
    .select()
    .single();

  if (error && imageUrl && /image_url|column/i.test(error.message || "")) {
    const { image_url: _omit, ...fallback } = payload;
    const retry = await supabase
      .from("lost_and_found_items")
      .insert(fallback)
      .select()
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) return { item: null, error: error.message };
  await logAccountActivity(userId, "lost_found_published", `Reported ${itemStatus}: "${title.trim()}"`);
  return { item: data, error: null };
}

/* =========================== NOTIFICATIONS =========================== */
export async function fetchNotifications(userId, limit = 15) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return { items: [], unreadCount: 0 };

  const [{ data: notifs }, { count: unreadMsgs }] = await Promise.all([
    supabase
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit),
    supabase
      .from("direct_messages")
      .select("*", { count: "exact", head: true })
      .eq("recipient_id", userId)
      .eq("is_read", false),
  ]);

  const list = Array.isArray(notifs) ? notifs : [];
  const unreadNotifs = list.filter((n) => !n.is_read).length;
  return {
    items: list,
    unreadCount: Math.max(unreadNotifs, unreadMsgs || 0),
    unreadMessages: unreadMsgs || 0,
  };
}

export async function markNotificationRead(id, userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !id || !userId) return;
  await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("id", id)
    .eq("user_id", userId);
}

export async function markAllNotificationsRead(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return;
  await Promise.all([
    supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", userId)
      .eq("is_read", false),
    supabase
      .from("direct_messages")
      .update({ is_read: true })
      .eq("recipient_id", userId)
      .eq("is_read", false),
  ]);
}
