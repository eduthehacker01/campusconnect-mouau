import { getSupabaseServerClient } from "@/lib/supabase/server";
import { getServiceClient } from "@/lib/server/datingPayments";

function parseCsvSet(value) {
  return new Set(
    String(value || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

/**
 * Verifies the Bearer token from a request and checks whether the caller is an authorized
 * platform administrator via `profiles.is_admin`, `ADMIN_USER_IDS`, or `ADMIN_EMAILS`.
 */
export async function requireAuthenticatedUser(request) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return { error: "Please log in first.", status: 401 };
  }

  const anon = getSupabaseServerClient();
  if (!anon) {
    return { error: "Authentication service is not configured.", status: 503 };
  }

  const { data: userData, error: userErr } = await anon.auth.getUser(token);
  if (userErr || !userData?.user) {
    return { error: "Your session has expired. Please log in again.", status: 401 };
  }

  return { user: userData.user, token };
}

export async function checkUserIsAdmin(user) {
  if (!user?.id) return false;

  const envIds = parseCsvSet(process.env.ADMIN_USER_IDS);
  if (envIds.has(String(user.id).toLowerCase())) return true;

  const envEmails = parseCsvSet(process.env.ADMIN_EMAILS);
  if (user.email && envEmails.has(String(user.email).toLowerCase())) return true;

  const service = getServiceClient();
  const client = service || getSupabaseServerClient();
  if (!client) return false;

  try {
    const { data, error } = await client
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .maybeSingle();
    if (error || !data) return false;
    return data.is_admin === true;
  } catch {
    return false;
  }
}

export async function requirePlatformAdmin(request) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.error) return auth;

  const isAdmin = await checkUserIsAdmin(auth.user);
  if (!isAdmin) {
    return { error: "Administrator access required.", status: 403 };
  }

  const service = getServiceClient();
  if (!service) {
    return { error: "Server administration client is not configured.", status: 503 };
  }

  return { user: auth.user, service };
}
