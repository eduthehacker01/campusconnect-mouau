"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { INPUT_CLASS } from "@/lib/utils/format";
import { AlertIcon, ArrowRightIcon, CheckCircleIcon } from "@/components/ui/Icons";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast, refreshProfile } = useAuthGate();

  const rawNext = searchParams.get("next");
  const safeNext = sanitizeNextUrl(rawNext, "/dashboard");
  const justVerified = searchParams.get("verified") === "1";

  const [emailInput, setEmailInput] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState(false);
  const [error, setError] = useState("");

  const handleResendVerification = async () => {
    const supabase = getSupabaseBrowserClient();
    const cleanEmail = emailInput.trim().toLowerCase();
    if (!supabase || !cleanEmail) return;

    setResending(true);
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const { error: resendErr } = await supabase.auth.resend({
      type: "signup",
      email: cleanEmail,
      options: {
        emailRedirectTo: `${origin}/auth/callback?type=signup&next=${encodeURIComponent(safeNext)}`,
      },
    });
    setResending(false);
    if (resendErr) {
      setError(resendErr.message);
    } else {
      showToast("Verification email sent! Please check your inbox.");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setUnverifiedEmail(false);

    const trimmed = emailInput.trim().toLowerCase();
    if (!trimmed || !trimmed.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!password || password.length < 6) {
      setError("Please enter your password.");
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError("Authentication service is not configured.");
      return;
    }

    setLoading(true);
    let { error: signInErr } = await supabase.auth.signInWithPassword({
      email: trimmed,
      password,
    });
    if (signInErr && /504|502|503|timeout|gateway/i.test(signInErr.message || "")) {
      await new Promise((r) => setTimeout(r, 1000));
      const retry = await supabase.auth.signInWithPassword({
        email: trimmed,
        password,
      });
      signInErr = retry.error;
    }
    setLoading(false);

    if (signInErr) {
      const msg = signInErr.message || "Unable to sign in.";
      if (/email not confirmed/i.test(msg)) {
        setUnverifiedEmail(true);
        setError("Your email address has not been verified yet. Check your inbox or resend the verification link below.");
      } else if (/invalid login credentials/i.test(msg)) {
        setError("Incorrect email or password. Please try again.");
      } else if (/504|502|503|timeout|gateway/i.test(msg)) {
        setError("The sign-in server took too long to respond. Please tap Log In again.");
      } else {
        setError(msg);
      }
      return;
    }

    refreshProfile().catch(() => {});
    showToast("Welcome back to MOUAU Connect!");
    router.push(safeNext);
  };

  return (
    <div>
      <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
        Log in to MOUAU Connect
      </h1>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
        Sign in with your email to access MOUAU Connect.
      </p>

      {justVerified && (
        <div
          role="status"
          className="mt-4 flex items-center gap-2 rounded-lg border border-brand-500/35 bg-brand-600/15 px-3.5 py-2.5 text-xs font-medium text-brand-300"
        >
          <CheckCircleIcon className="h-4 w-4 shrink-0" />
          <span>Account verified! Log in below to continue.</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <div>
          <label
            htmlFor="login-email"
            className="mb-1.5 block text-xs font-medium text-slate-300"
          >
            Email Address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            value={emailInput}
            onChange={(e) => setEmailInput(e.target.value)}
            placeholder="e.g. you@example.com"
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="login-password"
              className="text-xs font-medium text-slate-300"
            >
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-brand-400 transition hover:text-brand-300 hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className={`${INPUT_CLASS} pr-16`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:text-white"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="space-y-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-300"
          >
            <div className="flex items-start gap-2">
              <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
            {unverifiedEmail && (
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={resending}
                className="btn-secondary mt-1 py-1.5 text-[11px]"
              >
                {resending ? "Sending…" : "Resend Verification Email"}
              </button>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="btn-primary w-full py-2.5 text-sm"
        >
          <span>{loading ? "Signing in…" : "Log In"}</span>
          {!loading && <ArrowRightIcon className="h-4 w-4" />}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-slate-400">
        Don&apos;t have an account yet?{" "}
        <Link
          href={`/signup?next=${encodeURIComponent(safeNext)}`}
          className="font-semibold text-brand-400 transition hover:text-brand-300 hover:underline"
        >
          Create Free Account
        </Link>
      </p>

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-white/[0.08]" />
        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
          or
        </span>
        <div className="h-px flex-1 bg-white/[0.08]" />
      </div>

      <GoogleAuthButton nextUrl={safeNext} label="Continue with Google" />
    </div>
  );
}
