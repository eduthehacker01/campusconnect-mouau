/**
 * Profanity & slur guardrails for user-facing names, usernames, and bios.
 * Shared across client forms (/signup, /dashboard/profile, /dating) and
 * Supabase/server helpers.
 */

const BLOCKED_TERMS = [
  "fuck",
  "fuk",
  "fck",
  "shit",
  "bitch",
  "asshole",
  "bastard",
  "dick",
  "cock",
  "pussy",
  "cunt",
  "whore",
  "slut",
  "motherfucker",
  "nigger",
  "nigga",
  "faggot",
  "retard",
  "porn",
  "ashawo",
  "olosho",
];

// Normalize common leetspeak/obfuscation without over-blocking normal names.
function normalizeForCheck(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[@4]/g, "a")
    .replace(/[3]/g, "e")
    .replace(/[1!]/g, "i")
    .replace(/[0]/g, "o")
    .replace(/[$5]/g, "s")
    .replace(/[7]/g, "t")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Returns true if the supplied text contains an obvious profanity or slur.
 */
export function containsProfanity(value) {
  const normalized = normalizeForCheck(value);
  if (!normalized) return false;

  const compact = normalized.replace(/\s+/g, "");
  return BLOCKED_TERMS.some((term) => {
    const wordRe = new RegExp(`\\b${term}s?\\b`, "i");
    if (wordRe.test(normalized)) return true;
    // Also catch concatenated username/handle obfuscation (e.g., "fuckboy123")
    if (term.length >= 4 && compact.includes(term)) return true;
    return false;
  });
}

/**
 * Returns a human-readable validation error string if blocked, or null when clean.
 */
export function validateCleanText(value, fieldLabel = "This field") {
  if (containsProfanity(value)) {
    return `${fieldLabel} contains inappropriate language. Please choose respectful wording.`;
  }
  return null;
}

/**
 * Validates an object of { fieldLabel: value } entries. Returns the first error or null.
 */
export function validateCleanFields(fields) {
  for (const [label, value] of Object.entries(fields || {})) {
    if (!value) continue;
    const err = validateCleanText(value, label);
    if (err) return err;
  }
  return null;
}
