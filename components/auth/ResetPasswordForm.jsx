"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { evaluatePasswordStrength, sanitizeNextUrl } from "@/lib/utils/auth";
import { logAccountActivity } from "@/lib/data/profileClient";
import { INPUT_CLASS } from "@/lib/utils/format";
import { AlertIcon, CheckCircleIcon } from "@/components/ui/Icons";

export function ResetPasswordForm() {
  const router = useRouter();
  const { showToast } = useAuthGate();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [ready, setReady] = useState(false);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [tokenError, setTokenError] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setReady(true);
      return;
    }

    let mounted = true;
    const init = async () => {
      const params = new URLSearchParams(window.location.search);
      const urlErr = params.get("error_description") || params.get("error");
      if (urlErr) {
        if (!mounted) return;
        setTokenError(decodeURIComponent(urlErr));
        setHasRecoverySession(false);
        setReady(true);
        return;
      }

      const code = params.get("code");
      if (code) {
        const { error: exchangeErr } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeErr && mounted) {
          setTokenError(
            exchangeErr.message || "This recovery link is invalid or has expired."
          );
        }
      }
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      setHasRecoverySession(Boolean(data?.session));
      setReady(true);
    };
    init();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === "PASSWORD_RECOVERY" || session) {
        setHasRecoverySession(true);
        setReady(true);
      }
    });

    return () => {
      mounted = false;
      subscription?.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!strength.meetsMinimum) {
      return setError(
        "Password must be at least 8 characters and include both letters and numbers."
      );
    }
    if (password !== confirmPassword) {
      return setError("Passwords do not match.");
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return setError("Authentication service is not configured.");
    }

    setLoading(true);
    const { data, error: updateErr } = await supabase.auth.updateUser({
      password,
    });
    setLoading(false);

    if (updateErr) {
      return setError(updateErr.message);
    }

    if (data?.user?.id) {
      await logAccountActivity(
        data.user.id,
        "password_reset",
        "Reset account password via recovery link"
      );
    }

    const nextParam =
      typeof window !== "undefined"
        ? sanitizeNextUrl(new URLSearchParams(window.location.search).get("next"), "/dashboard")
        : "/dashboard";
    setDone(true);
    showToast(
      nextParam.startsWith("/admin-portal")
        ? "Password updated! Redirecting to Admin Portal…"
        : "Password updated! Redirecting to your dashboard…"
    );
    setTimeout(() => router.push(nextParam), 1500);
  };

  if (!ready) {
    return (
      <div className="py-6 text-center text-xs text-slate-400">
        Verifying your password recovery link…
      </div>
    );
  }

  if (done) {
    return (
      <div className="space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-brand-500/35 bg-brand-600/15 text-brand-400">
          <CheckCircleIcon className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-white">
          Password Updated
        </h1>
        <p className="text-xs text-slate-400">
          Your password has been updated securely. Taking you to your dashboard…
        </p>
        <Link href="/dashboard" className="btn-primary inline-flex">
          Go to Dashboard
        </Link>
      </div>
    );
  }

  if (!hasRecoverySession) {
    return (
      <div className="space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-400">
          <AlertIcon className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-white">
          Recovery Link Expired or Invalid
        </h1>
        <p className="text-xs leading-relaxed text-slate-400">
          {tokenError ||
            "This password reset link is no longer valid or has already been used. Request a fresh recovery link below."}
        </p>
        <Link href="/forgot-password" className="btn-primary inline-flex">
          Request New Recovery Link
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
        Choose a New Password
      </h1>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
        Enter a strong new password for your MOUAU Connect account.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        <div>
          <label
            htmlFor="new-password"
            className="mb-1.5 block text-xs font-medium text-slate-300"
          >
            New Password
          </label>
          <div className="relative">
            <input
              id="new-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min. 8 characters with letters & numbers"
              className={`${INPUT_CLASS} pr-16`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
          <div className="mt-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">Strength:</span>
              <span className="font-medium text-slate-200">{strength.label}</span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className={`h-full transition-all ${strength.color}`}
                style={{ width: `${strength.score}%` }}
              />
            </div>
          </div>
        </div>

        <div>
          <label
            htmlFor="confirm-new-password"
            className="mb-1.5 block text-xs font-medium text-slate-300"
          >
            Confirm New Password
          </label>
          <input
            id="confirm-new-password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter new password"
            className={INPUT_CLASS}
          />
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-300"
          >
            <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="btn-primary w-full py-2.5 text-sm"
        >
          {loading ? "Updating password…" : "Update Password"}
        </button>
      </form>
    </div>
  );
}
