import { getServiceClient } from "@/lib/server/datingPayments";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const SAFE_PROFILE_SELECT = [
  "id",
  "username",
  "full_name",
  "email",
  "role",
  "account_category",
  "account_status",
  "campus_location",
  "college",
  "faculty",
  "department",
  "level",
  "bio",
  "interests",
  "avatar_url",
  "cover_url",
  "kyc_status",
  "is_verified_blogger",
  "is_popular_blogger",
  "created_at",
  "is_public",
  "privacy_settings",
  "student_status",
  "professional_role",
  "approved_roles",
].join(", ");

const VALID_USERNAME_RE = /^[a-z0-9][a-z0-9._-]{1,39}$/i;

function sanitizeLocation(loc) {
  if (!loc || typeof loc !== "string") return loc || null;
  if (/82\s*bus\s*stop\s*&\s*ndoro/i.test(loc)) return "Ndoro, Umudike";
  if (/82\s*bus\s*stop/i.test(loc)) {
    return loc.replace(/82\s*bus\s*stop/gi, "Ndoro").trim();
  }
  return loc;
}

export function isActiveNonBotProfile(row) {
  if (!row || !row.id) return false;
  const status = String(row.account_status || "active").toLowerCase();
  if (status !== "active") return false;
  if (!row.username || !VALID_USERNAME_RE.test(String(row.username))) {
    return false;
  }
  const email = String(row.email || "").toLowerCase();
  if (email.endsWith("@demo.mouauconnect.test")) return false;
  return true;
}

/**
 * Projects a raw `profiles` row into the public-safe shape used across directories,
 * search results, and profile detail views while respecting `privacy_settings`.
 */
export function sanitizePublicProfile(row) {
  if (!isActiveNonBotProfile(row)) return null;
  const privacy =
    row.privacy_settings && typeof row.privacy_settings === "object"
      ? row.privacy_settings
      : {};
  const showLocation = privacy.show_location !== false;
  const showAcademic = privacy.show_academic_info !== false;
  const showInterests = privacy.show_interests !== false;
  const category = row.account_category || row.role || "MOUAU Student";

  return {
    id: row.id,
    username: row.username,
    full_name: row.full_name || `@${row.username}`,
    account_category: category,
    role: category,
    campus_location: showLocation ? sanitizeLocation(row.campus_location) : null,
    college: showAcademic ? row.college || null : null,
    faculty: showAcademic ? row.faculty || null : null,
    department: showAcademic ? row.department || null : null,
    level: showAcademic ? row.level || null : null,
    bio: row.bio || "",
    interests:
      showInterests && Array.isArray(row.interests) ? row.interests : [],
    avatar_url: row.avatar_url || null,
    cover_url: row.cover_url || null,
    is_verified: row.kyc_status === "approved" || Boolean(row.is_verified),
    is_verified_blogger: Boolean(row.is_verified_blogger),
    is_popular_blogger: Boolean(row.is_popular_blogger),
    created_at: row.created_at || null,
    student_status: row.student_status || null,
    professional_role: row.professional_role || null,
    approved_roles: Array.isArray(row.approved_roles) ? row.approved_roles : [],
    is_public: row.is_public !== false,
    is_sample: false,
  };
}

/**
 * Looks up any active profile (public or private) by username safely on the server.
 * Used for `/people/[username]` links from search, Marketplace, Services, Bloggers, and Chat.
 */
export async function findProfileByUsernameServer(username) {
  const clean = String(username || "").trim().replace(/^@+/, "").toLowerCase();
  if (!clean || !VALID_USERNAME_RE.test(clean)) return null;

  const service = getServiceClient();
  if (service) {
    try {
      const { data, error } = await service
        .from("profiles")
        .select(SAFE_PROFILE_SELECT)
        .ilike("username", clean)
        .maybeSingle();
      if (!error && data) {
        return sanitizePublicProfile(data);
      }
    } catch {
      // Fall through to anon RPC/view lookup
    }
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) return null;

  try {
    const { data: rpcData, error: rpcErr } = await supabase.rpc(
      "get_discoverable_profile_by_username",
      { target_username: clean }
    );
    if (!rpcErr && rpcData) {
      const row = Array.isArray(rpcData) ? rpcData[0] : rpcData;
      const sanitized = row ? sanitizePublicProfile(row) : null;
      if (sanitized) return sanitized;
    }
  } catch {
    // RPC may not be migrated yet; fall back to public_profiles
  }

  try {
    const { data, error } = await supabase
      .from("public_profiles")
      .select("*")
      .ilike("username", clean)
      .maybeSingle();
    if (!error && data) return { ...data, is_public: data.is_public !== false };
  } catch {
    // Ignore fallback failure
  }

  return null;
}

/**
 * Searches active profiles (including private profiles matched explicitly by name or @username)
 * only when a non-empty search query (`>= 2` characters) is provided.
 */
export async function searchActiveProfilesServer(query, limit = 20) {
  const clean = String(query || "").trim().replace(/^@+/, "");
  const safe = clean.replace(/[%_,]/g, "");
  if (safe.length < 2) return [];

  const cappedLimit = Math.min(Math.max(Number(limit) || 20, 1), 30);
  const pattern = `%${safe}%`;

  const service = getServiceClient();
  if (service) {
    try {
      const { data, error } = await service
        .from("profiles")
        .select(SAFE_PROFILE_SELECT)
        .or(
          `username.ilike.${pattern},full_name.ilike.${pattern},department.ilike.${pattern},college.ilike.${pattern}`
        )
        .limit(cappedLimit * 2);

      if (!error && Array.isArray(data) && data.length > 0) {
        const lowerTerm = safe.toLowerCase();
        return data
          .map(sanitizePublicProfile)
          .filter(Boolean)
          .filter((p) => {
            if (p.is_public) return true;
            // Private accounts only match explicit name or @username searches
            return (
              String(p.full_name || "").toLowerCase().includes(lowerTerm) ||
              String(p.username || "").toLowerCase().includes(lowerTerm)
            );
          })
          .slice(0, cappedLimit);
      }

      if (safe.length >= 3) {
        const prefix = `${safe.slice(0, 3)}%`;
        const { data: broader } = await service
          .from("profiles")
          .select(SAFE_PROFILE_SELECT)
          .or(`username.ilike.${prefix},full_name.ilike.${prefix}`)
          .limit(cappedLimit);
        if (Array.isArray(broader)) {
          return broader
            .map(sanitizePublicProfile)
            .filter(Boolean)
            .slice(0, cappedLimit);
        }
      }
      return [];
    } catch {
      // Fall through to anon RPC/view fallback
    }
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) return [];

  try {
    const { data: rpcData, error: rpcErr } = await supabase.rpc(
      "search_discoverable_profiles",
      { search_term: safe, result_limit: cappedLimit }
    );
    if (!rpcErr && Array.isArray(rpcData)) {
      return rpcData.map(sanitizePublicProfile).filter(Boolean);
    }
  } catch {
    // Fall through to public_profiles
  }

  try {
    const { data } = await supabase
      .from("public_profiles")
      .select("*")
      .or(`username.ilike.${pattern},full_name.ilike.${pattern}`)
      .limit(cappedLimit);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

/**
 * Resolves minimal public-safe identity info for lists of user IDs or usernames
 * across both public and active private profiles.
 */
export async function findProfilesByIdsOrUsernamesServer({
  ids = [],
  usernames = [],
} = {}) {
  const cleanIds = [...new Set((ids || []).filter(Boolean))].slice(0, 50);
  const cleanUsernames = [
    ...new Set(
      (usernames || [])
        .map((u) => String(u || "").trim().replace(/^@+/, "").toLowerCase())
        .filter((u) => u && VALID_USERNAME_RE.test(u))
    ),
  ].slice(0, 50);

  if (cleanIds.length === 0 && cleanUsernames.length === 0) return [];

  const service = getServiceClient();
  if (service) {
    try {
      const results = [];
      if (cleanIds.length > 0) {
        const { data } = await service
          .from("profiles")
          .select(SAFE_PROFILE_SELECT)
          .in("id", cleanIds);
        if (Array.isArray(data)) results.push(...data);
      }
      if (cleanUsernames.length > 0) {
        const orFilter = cleanUsernames.map((u) => `username.ilike.${u}`).join(",");
        const { data } = await service
          .from("profiles")
          .select(SAFE_PROFILE_SELECT)
          .or(orFilter);
        if (Array.isArray(data)) results.push(...data);
      }
      const seen = new Set();
      return results
        .map(sanitizePublicProfile)
        .filter((p) => {
          if (!p || seen.has(p.id)) return false;
          seen.add(p.id);
          return true;
        });
    } catch {
      // Fall through to anon client fallback
    }
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) return [];

  try {
    const out = [];
    for (const u of cleanUsernames) {
      const prof = await findProfileByUsernameServer(u);
      if (prof) out.push(prof);
    }
    if (cleanIds.length > 0) {
      const { data } = await supabase
        .from("public_profiles")
        .select("*")
        .in("id", cleanIds);
      if (Array.isArray(data)) out.push(...data);
    }
    return out;
  } catch {
    return [];
  }
}
