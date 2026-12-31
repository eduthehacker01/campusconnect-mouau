export const CANONICAL_SITE_URL = "https://www.mouauconnect.com";
export const CANONICAL_SITE_HOST = "www.mouauconnect.com";
export const SITE_NAME = "MOUAU Connect";
export const SUPPORT_EMAIL = "support@mouauconnect.com";

export function getSiteUrl() {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL || "").trim().replace(/\/+$/, "");
  if (!raw || /campusconnect-mouau\.vercel\.app/i.test(raw)) {
    return CANONICAL_SITE_URL;
  }
  return raw;
}

export function getSiteHost() {
  try {
    return new URL(getSiteUrl()).host;
  } catch {
    return CANONICAL_SITE_HOST;
  }
}
