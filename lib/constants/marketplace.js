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
