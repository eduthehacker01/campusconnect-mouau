/**
 * Content quality & lifecycle helpers for MOUAU Connect public pages.
 */

export function isDeadlineExpired(deadlineText) {
  if (!deadlineText || typeof deadlineText !== "string") return false;
  const cleaned = deadlineText.trim();
  if (/open|rolling|ongoing|tba/i.test(cleaned)) return false;

  const parsed = Date.parse(cleaned);
  if (Number.isNaN(parsed)) return false;

  // Treat a date-only deadline as valid through the end of that day
  const deadlineEnd = new Date(parsed);
  deadlineEnd.setHours(23, 59, 59, 999);
  return deadlineEnd.getTime() < Date.now();
}

export function isDeadlineClosingSoon(deadlineText, days = 7) {
  if (!deadlineText || typeof deadlineText !== "string") return false;
  const cleaned = deadlineText.trim();
  if (/open|rolling|ongoing|tba/i.test(cleaned)) return false;
  const parsed = Date.parse(cleaned);
  if (Number.isNaN(parsed)) return false;
  const deadline = new Date(parsed);
  if (!/\d{1,2}:\d{2}/.test(cleaned)) deadline.setHours(23, 59, 59, 999);
  const remaining = deadline.getTime() - Date.now();
  return remaining >= 0 && remaining <= days * 24 * 60 * 60 * 1000;
}

export function isEventPast(startsAt) {
  if (!startsAt) return false;
  const parsed = Date.parse(startsAt);
  if (Number.isNaN(parsed)) return false;
  return parsed < Date.now();
}

export function tagSampleItems(items = []) {
  return items.map((item) => ({ ...item, is_sample: true }));
}

export function isCleanPublicText(text = "") {
  if (!text) return true;
  // Filter obvious placeholder spam or profane test strings from public directories
  const lower = String(text).toLowerCase();
  if (/\bbundas?\b/i.test(lower)) return false;
  if (/^(test|asdf|huii|neww{4,}|qwer)$/i.test(lower.trim())) return false;
  return true;
}

export function hasSensitiveLostFoundDetails(...values) {
  const text = values.filter(Boolean).join(" ");
  if (!text) return false;
  return (
    /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(text) ||
    /(?:\+?234|0)[\s().-]*(?:\d[\s().-]*){9,10}/.test(text) ||
    /\b(?:matric(?:ulation)?|student\s*id|card\s*number|account\s*number|bvn|nin|passport)(?:\s*(?:no\.?|number|#|:))?\s*[:#-]?\s*[A-Z0-9/-]{6,}\b/i.test(text) ||
    /\b(?:password|passcode|security\s*code|pin)\s*(?:is|:|=)?\s*[A-Z0-9]{4,}\b/i.test(text) ||
    /\b\d{8,}\b/.test(text)
  );
}
