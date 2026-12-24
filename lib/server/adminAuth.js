import crypto from "crypto";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { getServiceClient } from "@/lib/server/datingPayments";

// Short-lived per-instance cache (15s) to avoid repeating auth.getUser + profiles
// round-trips across parallel /api/admin/* calls on page load.
const ADMIN_AUTH_CACHE_TTL_MS = 15 * 1000;
const adminUserCache = new Map();
const adminContextCache = new Map();

function hashToken(token) {
  return crypto.createHash("sha256").update(String(token || "")).digest("hex");
}

export const ADMIN_ROLES = {
  SUPER_ADMIN: "super_admin",
  MODERATOR: "moderator",
  SUPPORT_ADMIN: "support_admin",
};

const VALID_ADMIN_ROLES = new Set(Object.values(ADMIN_ROLES));

function parseCsvSet(value) {
  return new Set(
    String(value || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

/**
 * Verifies the Bearer token from a request against Supabase Auth.
 */
export async function requireAuthenticatedUser(request) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return { error: "Please log in first.", status: 401 };
  }

  const tokenKey = hashToken(token);
  const cachedUser = adminUserCache.get(tokenKey);
  if (cachedUser && cachedUser.exp > Date.now()) {
    return { user: cachedUser.user, token };
  }

  const client = getServiceClient() || getSupabaseServerClient();
  if (!client) {
    return { error: "Authentication service is not configured.", status: 503 };
  }

  const { data: userData, error: userErr } = await client.auth.getUser(token);
  if (userErr || !userData?.user) {
    adminUserCache.delete(tokenKey);
    return { error: "Your session has expired. Please log in again.", status: 401 };
  }

  if (adminUserCache.size > 200) adminUserCache.clear();
  adminUserCache.set(tokenKey, {
    user: userData.user,
    exp: Date.now() + ADMIN_AUTH_CACHE_TTL_MS,
  });

  return { user: userData.user, token };
}

/**
 * Resolves the caller's Admin Portal role without automatically promoting
 * legacy `is_admin = true` accounts to Super Admin.
 *
 * Super Admin privileges are granted ONLY when:
 *   1. User ID is explicitly listed in `SUPER_ADMIN_USER_IDS`, OR
 *   2. `profiles.admin_role = 'super_admin'` was explicitly provisioned on an active account.
 */
export async function resolveAdminContext(user) {
  const empty = {
    isAdmin: false,
    role: null,
    profile: null,
    blockedStatus: null,
    provisionSource: null,
  };

  if (!user?.id) return empty;

  const cachedCtx = adminContextCache.get(user.id);
  if (cachedCtx && cachedCtx.exp > Date.now()) {
    return cachedCtx.ctx;
  }

  const service = getServiceClient();
  const client = service || getSupabaseServerClient();
  if (!client) return empty;

  let profile = null;
  try {
    const { data, error } = await client
      .from("profiles")
      .select("id, full_name, username, avatar_url, email, is_admin, admin_role, account_status, suspended_until")
      .eq("id", user.id)
      .maybeSingle();

    if (!error && data) {
      profile = data;
    } else if (error) {
      // Safe fallback if migration 052 columns do not exist in DB yet
      const legacy = await client
        .from("profiles")
        .select("id, full_name, username, avatar_url, email, is_admin")
        .eq("id", user.id)
        .maybeSingle();
      if (!legacy.error && legacy.data) {
        profile = legacy.data;
      }
    }
  } catch {
    profile = null;
  }

  // Enforce suspension, permanent ban, and soft/hard deletion even for previously privileged users
  const rawStatus = profile?.account_status || "active";
  if (rawStatus === "banned" || rawStatus === "deleted") {
    return { ...empty, profile, blockedStatus: rawStatus };
  }
  if (rawStatus === "suspended") {
    const expMs = profile?.suspended_until ? new Date(profile.suspended_until).getTime() : 0;
    if (!Number.isFinite(expMs) || expMs > Date.now()) {
      return { ...empty, profile, blockedStatus: "suspended" };
    }
    // Automatically restore expired temporary suspension when service client is available
    if (service) {
      try {
        await service
          .from("profiles")
          .update({
            account_status: "active",
            suspended_until: null,
            suspension_reason: null,
          })
          .eq("id", user.id)
          .eq("account_status", "suspended");
        profile = { ...profile, account_status: "active", suspended_until: null };
      } catch {}
    }
  }

  const cacheAdmin = (ctx) => {
    if (ctx.isAdmin) {
      if (adminContextCache.size > 200) adminContextCache.clear();
      adminContextCache.set(user.id, {
        ctx,
        exp: Date.now() + ADMIN_AUTH_CACHE_TTL_MS,
      });
    }
    return ctx;
  };

  const superEnvIds = parseCsvSet(process.env.SUPER_ADMIN_USER_IDS);
  if (superEnvIds.has(String(user.id).toLowerCase())) {
    return cacheAdmin({
      isAdmin: true,
      role: ADMIN_ROLES.SUPER_ADMIN,
      profile,
      blockedStatus: null,
      provisionSource: "super_admin_env",
    });
  }

  if (profile?.admin_role && VALID_ADMIN_ROLES.has(profile.admin_role)) {
    return cacheAdmin({
      isAdmin: true,
      role: profile.admin_role,
      profile,
      blockedStatus: null,
      provisionSource: "profile_admin_role",
    });
  }

  // Legacy admin accounts (`is_admin = true` / `ADMIN_USER_IDS` / `ADMIN_EMAILS`) receive
  // Moderator access by default, never automatic Super Admin elevation.
  const envIds = parseCsvSet(process.env.ADMIN_USER_IDS);
  const envEmails = parseCsvSet(process.env.ADMIN_EMAILS);
  const hasLegacyGrant =
    envIds.has(String(user.id).toLowerCase()) ||
    (user.email && envEmails.has(String(user.email).toLowerCase())) ||
    profile?.is_admin === true;

  if (hasLegacyGrant) {
    return cacheAdmin({
      isAdmin: true,
      role: ADMIN_ROLES.MODERATOR,
      profile,
      blockedStatus: null,
      provisionSource: profile?.is_admin ? "legacy_is_admin" : "legacy_env",
    });
  }

  return { ...empty, profile };
}

export async function checkUserIsAdmin(user) {
  const ctx = await resolveAdminContext(user);
  return ctx.isAdmin;
}

export async function requireAdminRole(
  request,
  allowedRoles = [ADMIN_ROLES.SUPER_ADMIN, ADMIN_ROLES.MODERATOR, ADMIN_ROLES.SUPPORT_ADMIN]
) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.error) return auth;

  const ctx = await resolveAdminContext(auth.user);
  if (ctx.blockedStatus) {
    return {
      error: `Account is currently ${ctx.blockedStatus}. Administrator access denied.`,
      status: 403,
    };
  }

  if (!ctx.isAdmin || !ctx.role) {
    return { error: "Administrator access required.", status: 403 };
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !allowedRoles.includes(ctx.role)) {
    return {
      error: "You do not have permission for this administrative action.",
      status: 403,
    };
  }

  const service = getServiceClient();
  if (!service) {
    return { error: "Server administration client is not configured.", status: 503 };
  }

  return {
    user: auth.user,
    profile: ctx.profile,
    role: ctx.role,
    provisionSource: ctx.provisionSource,
    service,
  };
}

export async function requirePlatformAdmin(request) {
  return requireAdminRole(request, [
    ADMIN_ROLES.SUPER_ADMIN,
    ADMIN_ROLES.MODERATOR,
    ADMIN_ROLES.SUPPORT_ADMIN,
  ]);
}
