"use client";

import { useState } from "react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { INPUT_CLASS } from "@/lib/utils/format";
import {
  AlertIcon,
  ArrowLeftIcon,
  CheckCircleIcon,
} from "@/components/ui/Icons";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const clean = email.trim().toLowerCase();
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setError("Please enter a valid registered email address.");
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError("Password recovery service is not configured.");
      return;
    }

    setLoading(true);
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const { error: resetErr } = await supabase.auth.resetPasswordForEmail(clean, {
      redirectTo: `${origin}/reset-password`,
    });
    setLoading(false);

    if (resetErr) {
      setError(resetErr.message);
      return;
    }
    setSent(true);
  };

  return (
    <div>
      <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
        Reset Your Password
      </h1>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
        Enter the email address associated with your MOUAU Connect account and
        we&apos;ll send a secure recovery link.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        <div>
          <label
            htmlFor="reset-email"
            className="mb-1.5 block text-xs font-medium text-slate-300"
          >
            Registered Email Address
          </label>
          <input
            id="reset-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="e.g. you@example.com"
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

        {sent && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-lg border border-brand-500/30 bg-brand-600/15 px-3.5 py-2.5 text-xs font-medium text-brand-300"
          >
            <CheckCircleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Password recovery link sent. Check your inbox (and spam folder)
              and click the link to choose a new password.
            </span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="btn-primary w-full py-2.5 text-sm"
        >
          {loading ? "Sending recovery link…" : "Send Recovery Link"}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-slate-400">
        Remembered your password?{" "}
        <Link
          href="/login"
          className="inline-flex items-center gap-1 font-semibold text-brand-400 transition hover:text-brand-300 hover:underline"
        >
          <ArrowLeftIcon className="h-3 w-3" />
          <span>Back to Log In</span>
        </Link>
      </p>
    </div>
  );
}
