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
