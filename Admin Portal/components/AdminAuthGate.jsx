"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { ADMIN_ROLE_META, hasAdminPermission } from "@admin/constants/roles";
import { AdminLoginCard } from "@admin/components/AdminLoginCard";
import { ArrowLeftIcon, ShieldIcon } from "@/components/ui/Icons";

const AdminPortalContext = createContext(null);

export function useAdminPortal() {
  return useContext(AdminPortalContext);
}

export function AdminAuthGate({ children }) {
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

  const verifyAdminSession = useCallback(async (explicitSession = null) => {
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

    setChecking(true);
    const current =
      explicitSession || (await supabase.auth.getSession()).data?.session || null;

    if (!current?.access_token) {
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

    try {
      const res = await fetch("/api/admin/session", {
        headers: { Authorization: `Bearer ${current.access_token}` },
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));

      if (res.ok && json?.authorized) {
        setSessionState({
          authenticated: true,
          authorized: true,
          role: json.role,
          permissions: Array.isArray(json.permissions) ? json.permissions : [],
          provisionSource: json.provisionSource || null,
          admin: json.admin || null,
          accessToken: current.access_token,
          error: "",
        });
      } else {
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
      setSessionState((prev) => ({
        ...prev,
        authenticated: true,
        authorized: false,
        error: "Unable to verify administrator session. Check your connection.",
      }));
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    verifyAdminSession();
    if (!supabase) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      verifyAdminSession(nextSession);
    });
    return () => subscription?.unsubscribe();
  }, [verifyAdminSession]);

  const handleSignOut = async () => {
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
            You are not authorised to access the Admin Portal.
          </h1>
          <p className="text-xs leading-relaxed text-slate-600">
            {sessionState.error &&
            sessionState.error !== "You are not authorised to access the Admin Portal."
              ? sessionState.error
              : "This restricted area is limited to explicitly authorised administrators."}
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D9D21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#177e1a]"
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
    can: (perm) => hasAdminPermission(sessionState.role, perm),
    signOut: handleSignOut,
    refreshSession: () => verifyAdminSession(),
  };

  return (
    <AdminPortalContext.Provider value={ctxValue}>
      {children}
    </AdminPortalContext.Provider>
  );
}
