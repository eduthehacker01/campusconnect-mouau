"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { ADMIN_ROLE_META, hasAdminPermission } from "@admin/constants/roles";
import { AlertIcon, ArrowLeftIcon, LockIcon, ShieldIcon } from "@/components/ui/Icons";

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

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [loginError, setLoginError] = useState("");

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
          error: json?.error || "Administrator access required.",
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

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return setLoginError("Authentication service unavailable.");
    }
    if (!email.trim() || !password) {
      return setLoginError("Enter your administrator email and password.");
    }
    setSigningIn(true);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setSigningIn(false);
    if (error) {
      return setLoginError(error.message || "Invalid sign-in credentials.");
    }
    await verifyAdminSession(data?.session || null);
  };

  const handleSignOut = async () => {
    const supabase = getSupabaseBrowserClient();
    await supabase?.auth.signOut();
    setPassword("");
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
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f4f8f5] px-4 py-10 text-slate-900">
        <div className="w-full max-w-md space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <img
                src="/icons/mouau-logo.png"
                alt="MOUAU Connect"
                className="h-9 w-9 object-contain"
              />
              <div>
                <p className="text-sm font-bold tracking-tight text-slate-900">
                  MOUAU Connect
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#177e1a]">
                  Admin Portal
                </p>
              </div>
            </div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
            >
              <ArrowLeftIcon className="h-3.5 w-3.5" />
              <span>Main Site</span>
            </Link>
          </div>

          <div className="border-t border-slate-100 pt-5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#1D9D21]/25 bg-[#eefbf0] px-2.5 py-1 text-[11px] font-semibold text-[#136316]">
              <LockIcon className="h-3.5 w-3.5" />
              <span>Restricted Platform Governance</span>
            </div>
            <h1 className="mt-3 text-xl font-bold text-slate-900">
              Administrator Sign In
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Sign in with an authorised MOUAU Connect administrator account
              (Super Admin, Moderator, or Support Admin).
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@mouauconnect.com"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#1D9D21] focus:ring-2 focus:ring-[#1D9D21]/15"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#1D9D21] focus:ring-2 focus:ring-[#1D9D21]/15"
              />
            </div>

            {loginError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700"
              >
                <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={signingIn}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1D9D21] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#177e1a] disabled:opacity-60"
            >
              {signingIn ? "Signing in…" : "Sign In to Admin Portal"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!sessionState.authorized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f8f5] px-4 text-slate-900">
        <div className="w-full max-w-md space-y-4 rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <ShieldIcon className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">
            403 — Administrator Access Required
          </h1>
          <p className="text-xs leading-relaxed text-slate-600">
            {sessionState.error ||
              "Your account does not hold an authorised Admin Portal role (Super Admin, Moderator, or Support Admin)."}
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
              Sign Out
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
