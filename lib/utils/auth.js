const USERNAME_REGEX = /^[a-z0-9_]{3,24}$/;

const RESERVED_USERNAMES = new Set([
  "admin",
  "administrator",
  "support",
  "help",
  "mouau",
  "mouauconnect",
  "login",
  "signup",
  "register",
  "logout",
  "dashboard",
  "account",
  "profile",
  "settings",
  "api",
  "auth",
  "search",
  "marketplace",
  "jobs",
  "events",
  "people",
  "communities",
  "services",
  "accommodation",
  "opportunities",
  "bloggers",
]);

/**
 * Ensures any redirect URL is strictly an internal relative path
 * (blocks protocol-relative //, http://, javascript:, etc.).
 */
export function sanitizeNextUrl(nextUrl, fallback = "/") {
  if (!nextUrl || typeof nextUrl !== "string") return fallback;
  const trimmed = nextUrl.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  if (/^\/(login|signup|forgot-password|reset-password|auth\/callback)/i.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

export function normalizeUsername(raw = "") {
  return String(raw)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_]/g, "");
}

export function validateUsername(raw = "") {
  const clean = normalizeUsername(raw);
  if (!clean) return { valid: false, error: "Username is required." };
  if (clean.length < 3 || clean.length > 24) {
    return { valid: false, error: "Username must be between 3 and 24 characters." };
  }
  if (!USERNAME_REGEX.test(clean)) {
    return {
      valid: false,
      error: "Use only lowercase letters, numbers, and underscores.",
    };
  }
  if (RESERVED_USERNAMES.has(clean)) {
    return { valid: false, error: "That username is reserved. Please choose another." };
  }
  return { valid: true, value: clean, error: "" };
}

export function evaluatePasswordStrength(password = "") {
  if (!password) {
    return {
      score: 0,
      meetsMinimum: false,
      label: "Enter a password",
      color: "bg-white/10",
    };
  }
  let checks = 0;
  if (password.length >= 8) checks++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) checks++;
  if (/[0-9]/.test(password)) checks++;
  if (/[^A-Za-z0-9]/.test(password)) checks++;

  const meetsMinimum =
    password.length >= 8 && /[A-Za-z]/.test(password) && /[0-9]/.test(password);

  if (checks <= 1 || password.length < 8) {
    return { score: 25, meetsMinimum, label: "Weak", color: "bg-rose-500" };
  }
  if (checks === 2) {
    return { score: 55, meetsMinimum, label: "Fair", color: "bg-amber-400" };
  }
  if (checks === 3) {
    return { score: 80, meetsMinimum, label: "Good", color: "bg-emerald-400" };
  }
  return { score: 100, meetsMinimum, label: "Strong", color: "bg-brand-500" };
}

export function calculateProfileCompletion(profile, user) {
  const items = [
    {
      key: "email_verified",
      label: "Verify your email address",
      done: Boolean(user?.email_confirmed_at),
      href: "/dashboard/account",
    },
    {
      key: "full_name",
      label: "Add your full name",
      done: Boolean(profile?.full_name?.trim()),
      href: "/dashboard/profile",
    },
    {
      key: "username",
      label: "Choose a unique username",
      done: Boolean(profile?.username?.trim()),
      href: "/dashboard/profile",
    },
    {
      key: "bio",
      label: "Write a short biography",
      done: Boolean(profile?.bio?.trim() && profile.bio.trim().length >= 15),
      href: "/dashboard/profile",
    },
    {
      key: "avatar",
      label: "Upload a profile picture",
      done: Boolean(profile?.avatar_url),
      href: "/dashboard/profile",
    },
    {
      key: "cover",
      label: "Add a profile cover image",
      done: Boolean(profile?.cover_url),
      href: "/dashboard/profile",
    },
    {
      key: "interests",
      label: "Add at least 2 interests",
      done: Array.isArray(profile?.interests) && profile.interests.length >= 2,
      href: "/dashboard/profile",
    },
  ];

  const completed = items.filter((i) => i.done).length;
  const percent = Math.round((completed / items.length) * 100);
  return { percent, completed, total: items.length, items };
}

export function formatMemberSince(dateStr) {
  if (!dateStr) return "Recently joined";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "Recently joined";
  return d.toLocaleDateString("en-NG", {
    month: "long",
    year: "numeric",
  });
}
