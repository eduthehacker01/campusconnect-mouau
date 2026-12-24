"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { clearAdminApiCache } from "@admin/components/AdminUiPrimitives";
import { ADMIN_ROLE_META, hasAdminPermission } from "@admin/constants/roles";
import { AdminLoginCard } from "@admin/components/AdminLoginCard";
import { ArrowLeftIcon, ShieldIcon } from "@/components/ui/Icons";

const AdminPortalContext = createContext(null);

export function useAdminPortal() {
  return useContext(AdminPortalContext);
}

const ADMIN_SESSION_CACHE_KEY = "mouau_admin_session_cache_v2";
const ADMIN_SESSION_CACHE_TTL_MS = 15 * 60 * 1000;

function readCachedAdminSession() {
  if (typeof window === "undefined") return null;
  for (const store of [window.localStorage, window.sessionStorage]) {
    try {
      const raw = store?.getItem(ADMIN_SESSION_CACHE_KEY);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!parsed?.authorized || !parsed?.accessToken || !parsed?.cachedAt) continue;
      if (Date.now() - Number(parsed.cachedAt) > ADMIN_SESSION_CACHE_TTL_MS) {
        store.removeItem(ADMIN_SESSION_CACHE_KEY);
        continue;
      }
      return parsed;
    } catch {
      // Ignore storage read errors.
    }
  }
  return null;
}

function writeCachedAdminSession(state) {
  if (typeof window === "undefined") return;
  for (const store of [window.localStorage, window.sessionStorage]) {
    try {
      if (!state?.authorized || !state?.accessToken) {
        store?.removeItem(ADMIN_SESSION_CACHE_KEY);
      } else {
        store?.setItem(
          ADMIN_SESSION_CACHE_KEY,
          JSON.stringify({ ...state, cachedAt: Date.now() })
        );
      }
    } catch {}
  }
}

export function AdminAuthGate({ children }) {
  const authGate = useAuthGate();
  const sharedSession = authGate?.session || null;
  const [checking, setChecking] = useState(true);
  const [sessionState, setSessionState] = useState({
    authenticated: false,
    authorized: false,
    role: null,
    permissions: [],
    provisionSource: null,
    admin: null,
    accessToken: "",
    error: "",
  });

  const verifyAdminSession = useCallback(async (explicitSession = undefined, { silent = false } = {}) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setSessionState((prev) => ({
        ...prev,
        authenticated: false,
        authorized: false,
        error: "Authentication service is not configured.",
      }));
      setChecking(false);
      return;
    }

    if (!silent) setChecking(true);
    let current = explicitSession !== undefined ? explicitSession : null;
    if (explicitSession === undefined) {
      if (sharedSession?.access_token) {
        current = sharedSession;
      } else if (authGate?.sessionChecked && !sharedSession) {
        current = null;
      } else {
        try {
          const sessionRes = await Promise.race([
            supabase.auth.getSession(),
            new Promise((resolve) =>
              setTimeout(() => resolve({ data: { session: null } }), 10000)
            ),
          ]);
          current = sessionRes?.data?.session || null;
        } catch {
          current = null;
        }
      }
    }

    if (!current?.access_token) {
      writeCachedAdminSession(null);
      setSessionState({
        authenticated: false,
        authorized: false,
        role: null,
        permissions: [],
        provisionSource: null,
        admin: null,
        accessToken: "",
        error: "",
      });
      setChecking(false);
      return;
    }

    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timeoutId = controller
      ? setTimeout(() => controller.abort(), 20000)
      : null;

    try {
      let res;
      try {
        res = await fetch("/api/admin/session", {
          headers: { Authorization: `Bearer ${current.access_token}` },
          cache: "no-store",
          ...(controller ? { signal: controller.signal } : {}),
        });
      } catch (firstErr) {
        if (firstErr?.name === "AbortError") throw firstErr;
        // Brief retry once on transient network hiccup
        await new Promise((r) => setTimeout(r, 700));
        res = await fetch("/api/admin/session", {
          headers: { Authorization: `Bearer ${current.access_token}` },
          cache: "no-store",
          ...(controller ? { signal: controller.signal } : {}),
        });
      }
      const json = await res.json().catch(() => ({}));

      if (res.ok && json?.authorized) {
        const nextState = {
          authenticated: true,
          authorized: true,
          role: json.role,
          permissions: Array.isArray(json.permissions) ? json.permissions : [],
          provisionSource: json.provisionSource || null,
          admin: json.admin || null,
          accessToken: current.access_token,
          error: "",
        };
        writeCachedAdminSession(nextState);
        setSessionState(nextState);
      } else {
        writeCachedAdminSession(null);
        setSessionState({
          authenticated: res.status !== 401,
          authorized: false,
          role: null,
          permissions: [],
          provisionSource: null,
          admin: null,
          accessToken: "",
          error:
            res.status === 403
              ? "You are not authorised to access the Admin Portal."
              : json?.error || "Your session has expired. Please sign in again.",
        });
      }
    } catch {
      if (!silent) {
        setSessionState((prev) => ({
          ...prev,
          authenticated: true,
          authorized: false,
          error: "Unable to verify administrator session. Check your connection and retry.",
        }));
      }
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      setChecking(false);
    }
  }, [sharedSession]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    const cached = readCachedAdminSession();
    const sameUser =
      !sharedSession?.user?.id ||
      !cached?.admin?.id ||
      cached.admin.id === sharedSession.user.id;

    if (cached && sameUser) {
      setSessionState(
        sharedSession?.access_token
          ? { ...cached, accessToken: sharedSession.access_token }
          : cached
      );
      setChecking(false);
      verifyAdminSession(sharedSession || undefined, { silent: true });
    } else {
      verifyAdminSession(sharedSession || undefined);
    }
    if (!supabase) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === "INITIAL_SESSION") return;
      verifyAdminSession(nextSession, { silent: Boolean(readCachedAdminSession()) });
    });
    return () => subscription?.unsubscribe();
  }, [verifyAdminSession, sharedSession]);

  const handleSignOut = async () => {
    writeCachedAdminSession(null);
    clearAdminApiCache();
    const supabase = getSupabaseBrowserClient();
    await supabase?.auth.signOut();
    await verifyAdminSession(null);
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f8f5] px-4 text-slate-900">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#1D9D21] border-t-transparent" />
          <p className="mt-4 text-sm font-semibold text-slate-800">
            Verifying Administrator Credentials
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Checking server-side role authorization…
          </p>
        </div>
      </div>
    );
  }

  if (!sessionState.authenticated) {
    return <AdminLoginCard onAuthenticated={(s) => verifyAdminSession(s)} />;
  }

  if (!sessionState.authorized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f8f5] px-4 text-slate-900">
        <div className="w-full max-w-md space-y-4 rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <ShieldIcon className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">
            {sessionState.error === "You are not authorised to access the Admin Portal." ||
            !sessionState.error
              ? "You are not authorised to access the Admin Portal."
              : "Unable to verify Admin Portal session"}
          </h1>
          <p className="text-xs leading-relaxed text-slate-600">
            {sessionState.error &&
            sessionState.error !== "You are not authorised to access the Admin Portal."
              ? sessionState.error
              : "This restricted area is limited to explicitly authorised administrators."}
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            {sessionState.error !== "You are not authorised to access the Admin Portal." && (
              <button
                type="button"
                onClick={() => verifyAdminSession()}
                className="rounded-xl bg-[#1D9D21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#177e1a]"
              >
                Retry
              </button>
            )}
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeftIcon className="h-3.5 w-3.5" />
              <span>Return to MOUAU Connect</span>
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Sign Out &amp; Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const ctxValue = {
    ...sessionState,
    roleMeta: ADMIN_ROLE_META[sessionState.role] || ADMIN_ROLE_META.support_admin,
    can: (perm) =>
      hasAdminPermission(sessionState.role, perm) ||
      Boolean(sessionState.admin?.admin_permissions?.[perm]) ||
      (perm === "roles:verify_manage" &&
        sessionState.admin?.admin_permissions?.roles_verify_manage === true),
    signOut: handleSignOut,
    refreshSession: () => verifyAdminSession(),
  };

  return (
    <AdminPortalContext.Provider value={ctxValue}>
      {children}
    </AdminPortalContext.Provider>
  );
}
