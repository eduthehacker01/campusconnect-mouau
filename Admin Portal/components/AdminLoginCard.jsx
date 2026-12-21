"use client";

import { useState } from "react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  AlertIcon,
  ArrowLeftIcon,
  CheckCircleIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
} from "@/components/ui/Icons";

export function AdminLoginCard({ onAuthenticated }) {
  const [mode, setMode] = useState("login"); // "login" | "forgot"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [resetSent, setResetSent] = useState(false);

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
    try {
      let authRes = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      const errMsg = String(authRes?.error?.message || "");
      const isTransientGateway =
        authRes?.error &&
        (/50[234]|timeout|failed to fetch|retry/i.test(errMsg) ||
          [502, 503, 504].includes(Number(authRes.error.status)));

      if (isTransientGateway) {
        await new Promise((r) => setTimeout(r, 900));
        authRes = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
      }

      if (authRes?.error) {
        const finalMsg = String(authRes.error.message || "");
        if (
          /50[234]|timeout|failed to fetch/i.test(finalMsg) ||
          [502, 503, 504].includes(Number(authRes.error.status))
        ) {
          return setLoginError(
            "Authentication server timed out (HTTP 504). Wait a few seconds and click Sign In again."
          );
        }
        return setLoginError(finalMsg || "Invalid sign-in credentials.");
      }

      await onAuthenticated?.(authRes?.data?.session || null);
    } catch {
      setLoginError(
        "Unable to reach authentication server right now. Please try again in a few seconds."
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleResetRequest = async (e) => {
    e.preventDefault();
    setLoginError("");
    setResetSent(false);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return setLoginError("Enter a valid administrator email address.");
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return setLoginError("Password recovery service unavailable.");
    }
    setSigningIn(true);
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: `${origin}/reset-password?next=${encodeURIComponent("/admin-portal")}`,
    });
    setSigningIn(false);
    if (error) {
      return setLoginError(error.message || "Unable to send recovery email.");
    }
    setResetSent(true);
  };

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
            {mode === "forgot" ? "Reset Administrator Password" : "Administrator Sign In"}
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            {mode === "forgot"
              ? "Enter your administrator email address and we will send a secure Supabase password recovery link."
              : "Sign in with an authorised administrator account (Super Admin, Moderator, or Support Admin). Public registration is disabled."}
          </p>
        </div>

        {mode === "forgot" ? (
          <form onSubmit={handleResetRequest} className="space-y-4">
            <div>
              <label
                htmlFor="admin-reset-email"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Administrator Email Address
              </label>
              <input
                id="admin-reset-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@gmail.com"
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

            {resetSent && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800"
              >
                <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  If that email is registered, a secure password recovery link has been sent. Check your inbox and return to the Admin Portal after setting a new password.
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={signingIn}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1D9D21] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#177e1a] disabled:opacity-60"
            >
              {signingIn ? "Sending…" : "Send Recovery Link"}
            </button>

            <button
              type="button"
              onClick={() => {
                setMode("login");
                setLoginError("");
                setResetSent(false);
              }}
              className="w-full text-center text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              ← Back to Administrator Sign In
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor="admin-login-email"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Email Address
              </label>
              <input
                id="admin-login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@gmail.com"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#1D9D21] focus:ring-2 focus:ring-[#1D9D21]/15"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="admin-login-password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMode("forgot");
                    setLoginError("");
                    setResetSent(false);
                  }}
                  className="text-xs font-semibold text-[#177e1a] hover:underline"
                >
                  Forgot Password?
                </button>
              </div>
              <div className="relative">
                <input
                  id="admin-login-password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-3.5 pr-11 text-sm text-slate-900 outline-none transition focus:border-[#1D9D21] focus:ring-2 focus:ring-[#1D9D21]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                >
                  {showPassword ? (
                    <EyeOffIcon className="h-4 w-4" />
                  ) : (
                    <EyeIcon className="h-4 w-4" />
                  )}
                </button>
              </div>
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
              {signingIn ? "Signing in…" : "Sign In"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
