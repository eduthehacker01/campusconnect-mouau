export const MARKETPLACE_PRODUCT_CATEGORIES = [
  "Automobile",
  "Gadgets",
  "Electronics",
  "Home Furnitures",
  "Home Appliances",
  "Books",
  "Fashion",
  "Food",
  "Beauty",
  "Others",
];

export const MARKETPLACE_BROWSE_CATEGORIES = [
  "All",
  ...MARKETPLACE_PRODUCT_CATEGORIES,
];

const VEHICLE_TITLE_RE =
  /\b(mercedes(?:-benz)?|toyota|honda|lexus|hyundai|kia|nissan|ford|bmw|audi|volkswagen|vw|peugeot|range rover|land rover|camry|corolla|accord|civic|venza|highlander|sienna|elantra|sonata|suv|sedan|saloon|coupe|pickup|hilux|tricycle|keke|motorcycle|motorbike|car|cars)\b/i;

const AUTO_GADGET_TITLE_RE =
  /\b(dash\s?cam|car\s?charger|car\s?stereo|car\s?mount|phone\s?holder|car\s?holder|obd|tire|tyre|car\s?vacuum|car\s?mat|seat\s?cover|steering|windshield|headlight|wiper|jump\s?starter|fm\s?transmitter|car\s?audio|reverse\s?camera|gps\s?tracker|car\s?freshener|toy|diecast|key\s?chain|keychain)\b/i;

/**
 * Normalize legacy category labels (e.g. Furniture -> Home Furnitures, Other -> Others,
 * or cars previously filed under Electronics/Other -> Automobile).
 */
export function resolveMarketplaceCategory(itemOrCategory, title = "") {
  const raw =
    typeof itemOrCategory === "object" && itemOrCategory !== null
      ? itemOrCategory.category
      : itemOrCategory;
  const itemTitle =
    typeof itemOrCategory === "object" && itemOrCategory !== null
      ? itemOrCategory.title || ""
      : title || "";

  const normalized = String(raw || "").trim();
  const lower = normalized.toLowerCase();

  if (lower === "automobile" || lower === "automobiles" || lower === "car" || lower === "cars" || lower === "vehicle" || lower === "vehicles") {
    return "Automobile";
  }
  if (lower === "gadgets" || lower === "gadget" || lower === "automobile gadgets" || lower === "auto gadgets" || lower === "car accessories" || lower === "car gadgets") {
    return "Gadgets";
  }
  if (lower === "furniture" || lower === "furnitures" || lower === "home furniture" || lower === "home furnitures") {
    return "Home Furnitures";
  }
  if (lower === "home appliance" || lower === "home appliances" || lower === "appliances") {
    return "Home Appliances";
  }
  if (lower === "other" || lower === "others") {
    if (VEHICLE_TITLE_RE.test(itemTitle) && !AUTO_GADGET_TITLE_RE.test(itemTitle)) {
      return "Automobile";
    }
    return "Others";
  }

  // Re-map misfiled vehicles (e.g. Mercedes-Benz listed under Electronics before Automobile existed)
  if ((lower === "electronics" || lower === "") && VEHICLE_TITLE_RE.test(itemTitle) && !AUTO_GADGET_TITLE_RE.test(itemTitle)) {
    return "Automobile";
  }

  return normalized || "Others";
}

export const MAX_PRODUCT_IMAGES = 5;

export function isProductVideoUrl(url) {
  if (!url || typeof url !== "string") return false;
  return /#product-video$/i.test(url) || /\.(mp4|webm|mov|m4v)(\?|$|#)/i.test(url);
}

export function cleanProductMediaUrl(url) {
  if (!url || typeof url !== "string") return null;
  return url.replace(/#product-video$/i, "");
}

/**
 * Separates up to 5 photo URLs from an optional product video URL.
 * Supports dedicated `video_url` column as well as tagged fallback URLs inside `image_urls`.
 */
export function extractProductMedia(item) {
  const rawList = Array.isArray(item?.image_urls) ? item.image_urls.filter(Boolean) : [];
  const images = [];
  let fallbackVideo = null;

  for (const entry of rawList) {
    if (isProductVideoUrl(entry)) {
      if (!fallbackVideo) fallbackVideo = cleanProductMediaUrl(entry);
    } else if (images.length < MAX_PRODUCT_IMAGES) {
      images.push(entry);
    }
  }

  const videoUrl = cleanProductMediaUrl(item?.video_url) || fallbackVideo || null;

  return {
    images,
    videoUrl,
    coverImage: images[0] || null,
  };
}

export function matchesMarketplaceCategory(item, filterCategory) {
  if (!filterCategory || filterCategory === "All") return true;
  const resolved = resolveMarketplaceCategory(item);
  if (filterCategory === "Others") {
    return (
      resolved.toLowerCase() === "others" ||
      !MARKETPLACE_PRODUCT_CATEGORIES.some(
        (c) => c !== "Others" && c.toLowerCase() === resolved.toLowerCase()
      )
    );
  }
  return resolved.toLowerCase() === String(filterCategory).trim().toLowerCase();
}
