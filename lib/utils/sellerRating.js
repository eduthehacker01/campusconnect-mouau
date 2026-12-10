export const SELLER_STAR_MILESTONES = [30, 60, 90, 120, 150];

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
 * 30+ -> 1 star, 60+ -> 2 stars, 90+ -> 3 stars, 120+ -> 4 stars, 150+ -> 5 stars.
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
