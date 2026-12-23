import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  DEFAULT_AD_SETTINGS,
  MAX_AD_TOTAL_MEDIA,
  MAX_AD_VIDEO_BYTES,
  MAX_AD_VIDEO_SECONDS,
  calculateCampaignCostNgn,
  isAdEligibleForDelivery,
  isAdVideoUrl,
  normalizeAdSettings,
  sanitizeDestinationUrl,
} from "@/lib/constants/advertising";

const MAX_CREATIVE_BYTES = 5 * 1024 * 1024; // 5MB
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"]);
const GUEST_LAUNCH_CAP_KEY = "mouau_launch_ad_last_shown_v1";

export async function fetchAdSettingsClient() {
  const supabase = getSupabaseBrowserClient();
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
}

export async function fetchMyAdCampaigns(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return [];
  try {
    const { data, error } = await supabase
      .from("advertisements")
      .select("*")
      .eq("advertiser_id", userId)
      .order("created_at", { ascending: false });
    if (error || !Array.isArray(data)) return [];
    return data;
  } catch {
    return [];
  }
}

export async function fetchActiveAdsForClient({ format = "standard", placement = null } = {}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return [];
  try {
    const nowIso = new Date().toISOString();
    let query = supabase
      .from("advertisements")
      .select("*")
      .in("status", ["active", "approved"])
      .not("payment_reference", "is", null)
      .lte("starts_at", nowIso)
      .gt("expires_at", nowIso)
      .order("created_at", { ascending: format === "fullscreen" })
      .limit(format === "fullscreen" ? 50 : 12);

    if (format === "fullscreen") {
      const { data, error } = await query;
      if (error || !Array.isArray(data)) return [];
      return data
        .filter(
          (ad) =>
            (ad.format === "fullscreen" ||
              (Array.isArray(ad.placements) && ad.placements.includes("launch"))) &&
            isAdEligibleForDelivery(ad)
        )
        .sort(
          (a, b) =>
            new Date(a.created_at || 0).getTime() -
            new Date(b.created_at || 0).getTime()
        );
    }

    query = query.eq("format", "standard");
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

export async function uploadAdCreative(userId, file, kind = "main") {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { url: null, error: "Storage service is not configured." };
  if (!userId || !file) return { url: null, error: "Select an image file to upload." };

  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return { url: null, error: "Please upload a JPG, PNG, or WebP image." };
  }
  if (file.size > MAX_CREATIVE_BYTES) {
    return { url: null, error: "Image must be 5MB or smaller." };
  }

  const ext = (file.name?.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `${userId}/${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;

  const { error } = await supabase.storage
    .from("ad-creatives")
    .upload(path, file, { cacheControl: "3600", upsert: false });

  if (error) {
    return { url: null, error: error.message || "Could not upload image." };
  }

  const { data } = supabase.storage.from("ad-creatives").getPublicUrl(path);
  return { url: data?.publicUrl || null, error: null };
}

export function getVideoDurationSeconds(file) {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !file) return resolve(0);
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const dur = Number(video.duration || 0);
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(dur) ? dur : 0);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    video.src = url;
  });
}

export async function uploadAdVideo(userId, file) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { url: null, error: "Storage service is not configured." };
  if (!userId || !file) return { url: null, error: "Select a video file to upload." };

  const mime = String(file.type || "").toLowerCase();
  const extRaw = (file.name?.split(".").pop() || "mp4").toLowerCase();
  if (!ALLOWED_VIDEO_TYPES.has(mime) && !["mp4", "webm", "mov", "m4v"].includes(extRaw)) {
    return { url: null, error: "Ad video must be MP4, WebM, or MOV." };
  }
  if (file.size > MAX_AD_VIDEO_BYTES) {
    return { url: null, error: "Ad video must be 10MB or smaller." };
  }

  const duration = await getVideoDurationSeconds(file);
  if (duration > MAX_AD_VIDEO_SECONDS + 0.5) {
    return {
      url: null,
      error: `Ad video must be ${MAX_AD_VIDEO_SECONDS} seconds or shorter (yours is ${Math.round(duration)}s).`,
    };
  }

  const ext = extRaw.replace(/[^a-z0-9]/g, "") || "mp4";
  const path = `${userId}/video-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const { error } = await supabase.storage
    .from("ad-creatives")
    .upload(path, file, { cacheControl: "3600", upsert: false });

  if (error) {
    return { url: null, error: error.message || "Could not upload ad video." };
  }

  const { data } = supabase.storage.from("ad-creatives").getPublicUrl(path);
  return { url: data?.publicUrl || null, error: null };
}

export async function saveAdCampaign({
  campaignId = null,
  userId,
  settings = DEFAULT_AD_SETTINGS,
  title,
  advertiserName,
  description,
  category,
  format,
  placements,
  targetLocations,
  targetAudience,
  ctaLabel,
  destinationUrl,
  contactInfo,
  imageUrl,
  logoUrl,
  supportingImages,
  durationDays,
  startsAt,
  agreedToTerms,
  status = "pending_payment",
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return { campaign: null, error: "Please log in to create a campaign." };

  const cleanTitle = String(title || "").trim();
  const cleanName = String(advertiserName || "").trim();
  const cleanDesc = String(description || "").trim();
  const cleanContact = String(contactInfo || "").trim();
  const safeDest = sanitizeDestinationUrl(destinationUrl);

  if (cleanTitle.length < 3) return { campaign: null, error: "Enter an advert title (at least 3 characters)." };
  if (cleanName.length < 2) return { campaign: null, error: "Enter your business or advertiser name." };
  if (cleanDesc.length < 10) return { campaign: null, error: "Write a short advert description (at least 10 characters)." };
  if (!cleanContact) return { campaign: null, error: "Add contact details or a destination link." };
  if (destinationUrl && !safeDest) return { campaign: null, error: "Enter a valid website link (https://...) or internal route." };
  const rawExtra = Array.isArray(supportingImages) ? supportingImages.filter(Boolean) : [];
  const allMedia = [imageUrl, ...rawExtra].filter(Boolean);
  const videoCount = allMedia.filter(isAdVideoUrl).length;
  const uniqueMedia = Array.from(new Set(allMedia)).slice(0, MAX_AD_TOTAL_MEDIA);

  if (uniqueMedia.length === 0) return { campaign: null, error: "Upload at least 1 advert image." };
  if (videoCount > 1) return { campaign: null, error: "You can upload at most 1 short video (with up to 2 photos)." };
  if (videoCount === 1 && uniqueMedia.length - videoCount > 2) {
    return { campaign: null, error: "With 1 video, you can attach at most 2 photos (3 items total)." };
  }
  const primaryImage = uniqueMedia.find((u) => !isAdVideoUrl(u)) || uniqueMedia[0];
  const secondaryMedia = uniqueMedia.filter((u) => u !== primaryImage);
  if (!agreedToTerms) return { campaign: null, error: "You must agree to the MOUAU Connect Advertising Guidelines." };

  const normSettings = normalizeAdSettings(settings);
  const days = Math.max(
    normSettings.min_duration_days,
    Math.min(normSettings.max_duration_days, Math.floor(Number(durationDays) || 1))
  );
  const startDate = startsAt ? new Date(startsAt) : new Date();
  const safeStart = Number.isNaN(startDate.getTime()) || startDate.getTime() < Date.now() - 300_000
    ? new Date()
    : startDate;
  const safeExpiry = new Date(safeStart.getTime() + days * 86_400_000);
  const totalNgn = calculateCampaignCostNgn(format, days, normSettings);

  const cleanPlacements =
    Array.isArray(placements) && placements.length > 0
      ? placements
      : ["homepage", "marketplace", "food", "services", "events", "explore", "launch"];
  const effectiveFormat =
    cleanPlacements.length === 1 && cleanPlacements[0] === "launch"
      ? "fullscreen"
      : format === "fullscreen" && !cleanPlacements.some((p) => p !== "launch")
      ? "fullscreen"
      : "standard";

  const row = {
    advertiser_id: userId,
    title: cleanTitle,
    advertiser_name: cleanName,
    description: cleanDesc,
    category: category || "General Business",
    format: effectiveFormat,
    placements: cleanPlacements,
    target_locations:
      Array.isArray(targetLocations) && targetLocations.length > 0
        ? targetLocations
        : ["All Locations"],
    target_audience: targetAudience || "All MOUAU Community",
    cta_label: ctaLabel || "Learn More",
    destination_url: safeDest,
    contact_info: cleanContact,
    image_url: primaryImage,
    logo_url: logoUrl || null,
    supporting_images: secondaryMedia,
    duration_days: days,
    starts_at: safeStart.toISOString(),
    expires_at: safeExpiry.toISOString(),
    amount_ngn: totalNgn,
    agreed_to_terms: true,
    status: status === "draft" ? "draft" : "pending_payment",
  };

  if (campaignId) {
    const { data, error } = await supabase
      .from("advertisements")
      .update(row)
      .eq("id", campaignId)
      .eq("advertiser_id", userId)
      .select("*")
      .single();
    if (error) return { campaign: null, error: error.message };
    return { campaign: data, error: null };
  }

  const { data, error } = await supabase
    .from("advertisements")
    .insert(row)
    .select("*")
    .single();
  if (error) return { campaign: null, error: error.message };
  return { campaign: data, error: null };
}

export async function toggleAdvertiserPause(campaignId, userId, nextStatus) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !campaignId) return { ok: false, error: "Not signed in." };
  const { data, error } = await supabase
    .from("advertisements")
    .update({ status: nextStatus })
    .eq("id", campaignId)
    .eq("advertiser_id", userId)
    .select("*")
    .single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, campaign: data };
}

export async function deleteDraftAdCampaign(campaignId, userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !campaignId) return { ok: false, error: "Not signed in." };
  const { error } = await supabase
    .from("advertisements")
    .delete()
    .eq("id", campaignId)
    .eq("advertiser_id", userId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

let adPaystackPromise = null;
function loadAdPaystackScript() {
  if (typeof window === "undefined") return Promise.reject(new Error("Browser required."));
  if (window.PaystackPop) return Promise.resolve();
  if (!adPaystackPromise) {
    adPaystackPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://js.paystack.co/v1/inline.js";
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => {
        adPaystackPromise = null;
        reject(new Error("Could not load Paystack checkout. Check your connection."));
      };
      document.body.appendChild(s);
    });
  }
  return adPaystackPromise;
}

export async function verifyAdCampaignPayment(reference, adId) {
  const supabase = getSupabaseBrowserClient();
  const { data } = (await supabase?.auth.getSession()) || {};
  const token = data?.session?.access_token;
  if (!token) return { ok: false, error: "Please log in again." };

  try {
    const res = await fetch("/api/ads/verify", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ reference, adId }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: json.error || "Payment verification failed." };
    if (
      typeof window !== "undefined" &&
      json.campaign &&
      ["active", "approved"].includes(json.campaign.status)
    ) {
      try {
        window.localStorage.setItem(
          "mouau_just_published_ad_v1",
          JSON.stringify({
            id: json.campaign.id,
            campaign: json.campaign,
            publishedAt: Date.now(),
          })
        );
        window.dispatchEvent(new Event("mouau-ad-published"));
      } catch {}
    }
    return { ok: true, campaign: json.campaign };
  } catch {
    return { ok: false, error: "Network error while verifying payment." };
  }
}

export async function startAdCampaignCheckout({ userId, email, campaign }) {
  const publicKey = process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY;
  if (!publicKey) {
    return {
      ok: false,
      error: "Payments are not switched on yet. Please contact support or try again later.",
    };
  }
  if (!userId || !email || !campaign?.id) {
    return { ok: false, error: "Sign in with a verified email address to complete payment." };
  }

  try {
    await loadAdPaystackScript();
  } catch (e) {
    return { ok: false, error: e.message };
  }

  const amountKobo = Math.max(100, Number(campaign.amount_ngn || 1000)) * 100;

  return new Promise((resolve) => {
    const reference = `MCAD-${campaign.id.slice(0, 8)}-${Date.now()}`;
    let completed = false;
    const handler = window.PaystackPop.setup({
      key: publicKey,
      email,
      amount: amountKobo,
      currency: "NGN",
      ref: reference,
      metadata: {
        user_id: userId,
        ad_id: campaign.id,
        product: "mouau-connect-advertising",
      },
      callback: function (response) {
        completed = true;
        verifyAdCampaignPayment(response.reference, campaign.id).then(resolve);
      },
      onClose: function () {
        if (!completed) resolve({ ok: false, cancelled: true });
      },
    });
    handler.openIframe();
  });
}

export async function checkLaunchAdFrequencyAllowed(userId, frequencyHours = 24) {
  const capMs = Math.max(1, Number(frequencyHours || 24)) * 3_600_000;
  const now = Date.now();

  if (typeof window !== "undefined") {
    try {
      const storageKey = userId ? `${GUEST_LAUNCH_CAP_KEY}:${userId}` : GUEST_LAUNCH_CAP_KEY;
      const lastLocal = Number(window.localStorage.getItem(storageKey) || 0);
      if (Number.isFinite(lastLocal) && now - lastLocal < capMs) {
        return false;
      }
    } catch {}
  }

  if (userId) {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      try {
        const { data } = await supabase
          .from("ad_launch_views")
          .select("last_shown_at")
          .eq("user_id", userId)
          .maybeSingle();
        if (data?.last_shown_at) {
          const shownMs = new Date(data.last_shown_at).getTime();
          if (Number.isFinite(shownMs) && now - shownMs < capMs) {
            return false;
          }
        }
      } catch {}
    }
  }

  return true;
}

export async function recordLaunchAdShown(userId, adId) {
  const nowIso = new Date().toISOString();
  if (typeof window !== "undefined") {
    try {
      const storageKey = userId ? `${GUEST_LAUNCH_CAP_KEY}:${userId}` : GUEST_LAUNCH_CAP_KEY;
      window.localStorage.setItem(storageKey, String(Date.now()));
    } catch {}
  }
  if (userId) {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      try {
        await supabase.from("ad_launch_views").upsert(
          {
            user_id: userId,
            last_ad_id: adId || null,
            last_shown_at: nowIso,
          },
          { onConflict: "user_id" }
        );
      } catch {}
    }
  }
}

export async function trackAdMetric(adId, eventType, placement = "homepage") {
  if (!adId || typeof window === "undefined") return;
  try {
    const payload = JSON.stringify({ adId, eventType, placement });
    const supabase = getSupabaseBrowserClient();
    const { data } = (await supabase?.auth.getSession()) || {};
    const token = data?.session?.access_token;

    if (!token && typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const sent = navigator.sendBeacon(
        "/api/ads/track",
        new Blob([payload], { type: "application/json" })
      );
      if (sent) return;
    }

    await fetch("/api/ads/track", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: payload,
      keepalive: true,
    });
  } catch {}
}
