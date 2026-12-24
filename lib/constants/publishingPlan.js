export const FREE_PROMO_MONTHS = 1;
export const PROMO_START_ISO = "2026-12-09T00:00:00Z";
export const PROMO_END_ISO = "2027-01-09T00:00:00Z";

// Event and accommodation publishing are completely free; flip to true later if enabling paid listings.
export const IS_EVENT_PUBLISHING_PAID = false;
export const IS_ACCOMMODATION_PUBLISHING_PAID = false;
export const EVENT_PUBLISH_FEE_NGN = 1000;
export const ACCOMMODATION_PUBLISH_FEE_NGN = 1000;

export function getPublishingPlanStatus(nowMs = Date.now()) {
  const endMs = new Date(PROMO_END_ISO).getTime();
  const isFreePromoActive = nowMs < endMs;
  const msLeft = Math.max(0, endMs - nowMs);
  const daysRemaining = Math.max(0, Math.ceil(msLeft / (1000 * 60 * 60 * 24)));
  return {
    freeMonths: FREE_PROMO_MONTHS,
    isFreePromoActive,
    daysRemaining,
    promoEndDateLabel: "Jan 9, 2027",
  };
}
