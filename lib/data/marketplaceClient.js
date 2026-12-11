import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { logAccountActivity, uploadProfileImage } from "@/lib/data/profileClient";
import { uploadChatMedia } from "@/lib/data/chatMediaClient";
import { MAX_PRODUCT_IMAGES, cleanProductMediaUrl } from "@/lib/constants/marketplace";
import { slugify } from "@/lib/utils/format";

const ALLOWED_VIDEO_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-m4v",
];
const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // 25MB

async function uploadMarketplaceVideo(userId, file) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !file) {
    return { url: null, error: "Invalid video upload request." };
  }
  const mimeOk =
    ALLOWED_VIDEO_TYPES.includes(file.type) ||
    /\.(mp4|webm|mov|m4v)$/i.test(file.name || "");
  if (!mimeOk) {
    return { url: null, error: "Product video must be MP4, WebM, or MOV." };
  }
  if (file.size > MAX_VIDEO_BYTES) {
    return { url: null, error: "Product video must be smaller than 25MB." };
  }

  const ext = (file.name.split(".").pop() || "mp4")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const filePath = `${userId}/video-${unique}.${ext || "mp4"}`;

  const { error: uploadError } = await supabase.storage
    .from("marketplace")
    .upload(filePath, file, {
      cacheControl: "31536000",
      upsert: false,
      contentType: file.type || "video/mp4",
    });

  if (!uploadError) {
    const { data } = supabase.storage.from("marketplace").getPublicUrl(filePath);
    if (data?.publicUrl) return { url: data.publicUrl, error: null };
  }

  // Fallback to chat-media bucket if marketplace bucket rejects video mime types
  return uploadChatMedia(userId, file, {
    name: file.name,
    fallbackExt: ext || "mp4",
  });
}

async function resolveMediaPayload({
  userId,
  imageFile = null,
  imageFiles = [],
  existingImageUrls = [],
  videoFile = null,
  existingVideoUrl = null,
  onProgress,
}) {
  const retainedImages = (Array.isArray(existingImageUrls) ? existingImageUrls : [])
    .filter(Boolean)
    .slice(0, MAX_PRODUCT_IMAGES);

  const pendingFiles = [
    ...(Array.isArray(imageFiles) ? imageFiles.filter(Boolean) : []),
    ...(imageFile ? [imageFile] : []),
  ].slice(0, Math.max(0, MAX_PRODUCT_IMAGES - retainedImages.length));

  const uploadedImages = [];
  for (let i = 0; i < pendingFiles.length; i++) {
    const file = pendingFiles[i];
    onProgress?.(`Uploading photo ${i + 1} of ${pendingFiles.length}…`);
    const { url, error } = await uploadProfileImage(userId, file, "marketplace");
    if (error) return { imageUrls: null, videoUrl: null, error };
    if (url) uploadedImages.push(url);
  }

  const finalImageUrls = [...retainedImages, ...uploadedImages].slice(0, MAX_PRODUCT_IMAGES);

  let finalVideoUrl = cleanProductMediaUrl(existingVideoUrl) || null;
  if (videoFile) {
    onProgress?.("Uploading product video…");
    const { url: vidUrl, error: vidErr } = await uploadMarketplaceVideo(userId, videoFile);
    if (vidErr) return { imageUrls: null, videoUrl: null, error: vidErr };
    if (vidUrl) finalVideoUrl = cleanProductMediaUrl(vidUrl);
  }

  return { imageUrls: finalImageUrls, videoUrl: finalVideoUrl, error: null };
}

function isMissingVideoColumnError(err) {
  return /video_url|PGRST204|42703|column.*does not exist/i.test(err?.message || "");
}

export async function publishProductListing({
  userId,
  sellerName,
  sellerUsername,
  sellerVerified = false,
  title,
  category,
  condition,
  priceNgn,
  campusLocation,
  description,
  imageFile = null,
  imageFiles = [],
  videoFile = null,
  status = "published",
  onProgress,
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) {
    return { item: null, error: "Please log in to publish a product." };
  }

  const cleanTitle = title.trim();
  const cleanDesc = description.trim();
  const rawPrice = String(priceNgn ?? "").trim();
  const numericPrice = Number(rawPrice);

  if (cleanTitle.length < 3) {
    return { item: null, error: "Product title must be at least 3 characters." };
  }
  if (!rawPrice || Number.isNaN(numericPrice) || numericPrice < 0) {
    return { item: null, error: "Please enter a valid price in Naira." };
  }
  if (cleanDesc.length < 10) {
    return { item: null, error: "Please add a short description (at least 10 characters)." };
  }

  const { imageUrls, videoUrl, error: mediaErr } = await resolveMediaPayload({
    userId,
    imageFile,
    imageFiles,
    videoFile,
    onProgress,
  });
  if (mediaErr) return { item: null, error: mediaErr };

  onProgress?.(status === "draft" ? "Saving draft…" : "Publishing listing…");
  const uniqueSlug = `${slugify(cleanTitle)}-${Date.now().toString(36).slice(-5)}`;

  const baseRow = {
    slug: uniqueSlug,
    seller_id: userId,
    seller_name: sellerName || "MOUAU Seller",
    seller_username: sellerUsername || null,
    seller_verified: Boolean(sellerVerified),
    title: cleanTitle,
    category,
    condition,
    price_ngn: numericPrice,
    campus_location: campusLocation || "MOUAU, Umudike",
    description: cleanDesc,
    image_urls: imageUrls,
    status: status === "draft" ? "draft" : "published",
  };

  let { data, error } = await supabase
    .from("marketplace_listings")
    .insert(videoUrl ? { ...baseRow, video_url: videoUrl } : baseRow)
    .select()
    .single();

  if (error && videoUrl && isMissingVideoColumnError(error)) {
    const fallbackImages = [...imageUrls, `${videoUrl}#product-video`];
    const retry = await supabase
      .from("marketplace_listings")
      .insert({ ...baseRow, image_urls: fallbackImages })
      .select()
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) return { item: null, error: error.message };

  await logAccountActivity(
    userId,
    "product_published",
    `Listed "${cleanTitle}" in Marketplace`
  );
  return { item: data, error: null };
}

export async function fetchOwnProducts(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return [];
  const { data, error } = await supabase
    .from("marketplace_listings")
    .select("*")
    .eq("seller_id", userId)
    .order("created_at", { ascending: false });
  return error || !Array.isArray(data) ? [] : data;
}

export async function updateProductListing({
  listingId,
  userId,
  title,
  category,
  condition,
  priceNgn,
  campusLocation,
  description,
  imageFile = null,
  imageFiles = [],
  existingImageUrls = [],
  videoFile = null,
  existingVideoUrl = null,
  status = null,
  onProgress,
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !listingId || !userId) {
    return { item: null, error: "Invalid listing update request." };
  }

  const cleanTitle = title.trim();
  const cleanDesc = description.trim();
  const rawPrice = String(priceNgn ?? "").trim();
  const numericPrice = Number(rawPrice);

  if (cleanTitle.length < 3) {
    return { item: null, error: "Product title must be at least 3 characters." };
  }
  if (!rawPrice || Number.isNaN(numericPrice) || numericPrice < 0) {
    return { item: null, error: "Please enter a valid price in Naira." };
  }
  if (cleanDesc.length < 10) {
    return {
      item: null,
      error: "Please add a short description (at least 10 characters).",
    };
  }

  const { imageUrls, videoUrl, error: mediaErr } = await resolveMediaPayload({
    userId,
    imageFile,
    imageFiles,
    existingImageUrls,
    videoFile,
    existingVideoUrl,
    onProgress,
  });
  if (mediaErr) return { item: null, error: mediaErr };

  onProgress?.("Saving changes…");

  const baseUpdate = {
    title: cleanTitle,
    category,
    condition,
    price_ngn: numericPrice,
    campus_location: campusLocation || "MOUAU, Umudike",
    description: cleanDesc,
    image_urls: imageUrls,
    ...(status ? { status } : {}),
  };

  let { data, error } = await supabase
    .from("marketplace_listings")
    .update({ ...baseUpdate, video_url: videoUrl || null })
    .eq("id", listingId)
    .eq("seller_id", userId)
    .select()
    .single();

  if (error && isMissingVideoColumnError(error)) {
    const fallbackImages = videoUrl
      ? [...imageUrls, `${videoUrl}#product-video`]
      : imageUrls;
    const retry = await supabase
      .from("marketplace_listings")
      .update({ ...baseUpdate, image_urls: fallbackImages })
      .eq("id", listingId)
      .eq("seller_id", userId)
      .select()
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) return { item: null, error: error.message };

  await logAccountActivity(
    userId,
    "product_updated",
    `Updated Marketplace listing "${cleanTitle}"`
  );
  return { item: data, error: null };
}

export async function updateProductStatus(listingId, userId, status) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !listingId || !userId) return { error: "Invalid request." };
  const { error } = await supabase
    .from("marketplace_listings")
    .update({ status })
    .eq("id", listingId)
    .eq("seller_id", userId);
  return { error: error?.message || null };
}

export async function deleteProductListing(listingId, userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !listingId || !userId) return { error: "Invalid request." };
  const { error } = await supabase
    .from("marketplace_listings")
    .delete()
    .eq("id", listingId)
    .eq("seller_id", userId);
  return { error: error?.message || null };
}

/* =========================== SAVED / WISHLIST =========================== */
const SAVED_CACHE_TTL_MS = 60 * 1000;
const savedKeysCache = new Map();
const savedKeysInFlight = new Map();

function makeSavedKey(itemType, itemSlug) {
  return `${itemType}:${itemSlug}`;
}

async function fetchSavedKeySet(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return new Set();

  const cached = savedKeysCache.get(userId);
  if (cached && Date.now() - cached.fetchedAt < SAVED_CACHE_TTL_MS) {
    return cached.keys;
  }

  if (savedKeysInFlight.has(userId)) {
    return savedKeysInFlight.get(userId);
  }

  const promise = (async () => {
    try {
      const { data, error } = await supabase
        .from("saved_items")
        .select("item_type, item_slug")
        .eq("user_id", userId);
      const keySet = new Set();
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          if (row?.item_type && row?.item_slug) {
            keySet.add(makeSavedKey(row.item_type, row.item_slug));
          }
        }
      }
      savedKeysCache.set(userId, { keys: keySet, fetchedAt: Date.now() });
      return keySet;
    } catch {
      return new Set();
    } finally {
      savedKeysInFlight.delete(userId);
    }
  })();

  savedKeysInFlight.set(userId, promise);
  return promise;
}

export async function getSavedItemState(userId, itemType, itemSlug) {
  if (!userId || !itemSlug) return false;
  const keySet = await fetchSavedKeySet(userId);
  return keySet.has(makeSavedKey(itemType, itemSlug));
}

export async function toggleSavedItem({
  userId,
  itemType = "product",
  itemSlug,
  itemTitle,
  itemPriceText = "",
  itemHref,
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !itemSlug) {
    return { saved: false, error: "Please log in to save items." };
  }

  const { data: existing } = await supabase
    .from("saved_items")
    .select("id")
    .eq("user_id", userId)
    .eq("item_type", itemType)
    .eq("item_slug", itemSlug)
    .maybeSingle();

  const cacheEntry = savedKeysCache.get(userId);
  const key = makeSavedKey(itemType, itemSlug);

  if (existing) {
    const { error } = await supabase
      .from("saved_items")
      .delete()
      .eq("id", existing.id);
    if (error) return { saved: true, error: error.message };
    cacheEntry?.keys.delete(key);
    return { saved: false, error: null };
  }

  const { error } = await supabase.from("saved_items").insert({
    user_id: userId,
    item_type: itemType,
    item_slug: itemSlug,
    item_title: itemTitle,
    item_price_text: itemPriceText,
    item_href: itemHref,
  });
  if (error) return { saved: false, error: error.message };
  cacheEntry?.keys.add(key);
  return { saved: true, error: null };
}

export async function fetchProductsBySlugs(slugs = []) {
  const supabase = getSupabaseBrowserClient();
  const cleanSlugs = [...new Set((slugs || []).filter(Boolean))];
  if (!supabase || cleanSlugs.length === 0) return [];
  const { data, error } = await supabase
    .from("marketplace_listings")
    .select("id, slug, title, price_ngn, condition, campus_location, image_urls, video_url, status, category")
    .in("slug", cleanSlugs);
  return error || !Array.isArray(data) ? [] : data;
}

export async function fetchSavedItems(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return [];
  const { data, error } = await supabase
    .from("saved_items")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  return error || !Array.isArray(data) ? [] : data;
}

/* =========================== SAFETY REPORTS =========================== */
export async function submitSafetyReport({
  userId,
  targetType = "marketplace",
  targetId,
  reason,
  details = "",
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) {
    return { error: "Please log in to submit a safety report." };
  }
  const { error } = await supabase.from("reports").insert({
    reporter_id: userId,
    target_type: targetType,
    target_id: String(targetId),
    reason,
    details: details.trim() || null,
  });
  if (error) return { error: error.message };
  return { error: null };
}

/* =========================== SELLER REVIEWS =========================== */
export async function fetchSellerReviews(sellerKey) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !sellerKey) return { reviews: [], count: 0 };
  const { data, error } = await supabase
    .from("seller_reviews")
    .select("*")
    .eq("seller_key", sellerKey)
    .order("updated_at", { ascending: false });

  if (error || !Array.isArray(data)) {
    return { reviews: [], count: 0 };
  }
  return { reviews: data, count: data.length };
}

export async function submitSellerReview({
  sellerKey,
  sellerId = null,
  sellerName,
  listingSlug = null,
  reviewerId,
  reviewerName,
  comment,
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !reviewerId) {
    return { error: "Please log in to leave a review." };
  }
  if (!sellerKey) {
    return { error: "Seller reference is missing." };
  }
  if (sellerId && sellerId === reviewerId) {
    return { error: "You cannot review your own seller account." };
  }

  const cleanComment = (comment || "").trim();
  if (cleanComment.length < 3) {
    return { error: "Please write at least 3 characters for your review." };
  }
  if (cleanComment.length > 500) {
    return { error: "Review must be 500 characters or less." };
  }

  const { error } = await supabase.from("seller_reviews").upsert(
    {
      seller_key: sellerKey,
      seller_id: sellerId || null,
      seller_name: sellerName || "MOUAU Seller",
      reviewer_id: reviewerId,
      reviewer_name: reviewerName || "MOUAU Buyer",
      listing_slug: listingSlug || null,
      comment: cleanComment,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "seller_key,reviewer_id" }
  );

  if (error) {
    if (/42P01|PGRST205|does not exist/i.test(error.message || "")) {
      return {
        error:
          "Seller reviews table is not active yet. Run migration 024_marketplace_seller_reviews.sql in Supabase first.",
      };
    }
    return { error: error.message };
  }

  await logAccountActivity(
    reviewerId,
    "seller_reviewed",
    `Reviewed seller ${sellerName || "in Marketplace"}`
  );
  return { error: null };
}

export async function deleteSellerReview(reviewId, reviewerId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !reviewId || !reviewerId) {
    return { error: "Invalid review request." };
  }
  const { error } = await supabase
    .from("seller_reviews")
    .delete()
    .eq("id", reviewId)
    .eq("reviewer_id", reviewerId);
  return { error: error?.message || null };
}
