export const SELLER_STAR_MILESTONES = [20, 40, 60, 80, 100];

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isRealUserUuid(id) {
  return typeof id === "string" && UUID_RE.test(id);
}

/**
 * Computes canonical key so all products from the same seller share reviews.
 */
export function getSellerKey(item) {
  if (!item) return "";
  if (item.seller_id) return String(item.seller_id);
  if (item.seller_username) {
    return `handle:${String(item.seller_username).trim().toLowerCase()}`;
  }
  return `name:${String(item.seller_name || "mouau-seller").trim().toLowerCase()}`;
}

/**
 * Computes the matching seller_key for a person profile (`/people/[username]`).
 */
export function getSellerKeyForPerson(person) {
  if (!person) return "";
  if (isRealUserUuid(person.id)) return String(person.id);
  if (person.username) {
    return `handle:${String(person.username).trim().toLowerCase()}`;
  }
  return `name:${String(person.full_name || "mouau-seller").trim().toLowerCase()}`;
}

/**
 * Converts a seller's total review count into milestone stars:
 * 20+ -> 1 star, 40+ -> 2 stars, 60+ -> 3 stars, 80+ -> 4 stars, 100+ -> 5 stars.
 */
export function getSellerStarTier(reviewCount) {
  const count = Math.max(0, Math.floor(Number(reviewCount) || 0));
  let stars = 0;
  for (const milestone of SELLER_STAR_MILESTONES) {
    if (count >= milestone) stars += 1;
  }
  const nextMilestone = SELLER_STAR_MILESTONES.find((m) => count < m) ?? null;
  return {
    count,
    stars,
    nextMilestone,
    remainingForNext: nextMilestone ? nextMilestone - count : 0,
  };
}

/**
 * Computes consistent seller review stats directly from database review rows.
 */
export function computeSellerReviewSummary(reviews = []) {
  const rows = Array.isArray(reviews) ? reviews : [];
  const count = rows.length;
  const rated = rows.filter((r) => {
    const num = Number(r?.rating);
    return Number.isFinite(num) && num >= 1 && num <= 5;
  });

  const averageRating =
    rated.length > 0
      ? Number(
          (
            rated.reduce((sum, r) => sum + Number(r.rating), 0) / rated.length
          ).toFixed(1)
        )
      : null;

  const stars =
    averageRating !== null
      ? Math.round(averageRating)
      : getSellerStarTier(count).stars;

  return {
    count,
    ratedCount: rated.length,
    averageRating,
    stars,
  };
}
