"use client";

import { useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { sanitizeNextUrl } from "@/lib/utils/auth";

export function GoogleAuthButton({ nextUrl = "/dashboard", label = "Continue with Google" }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleGoogle = async () => {
    setError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError("Authentication service is not configured.");
      return;
    }

    setLoading(true);
    const safeNext = sanitizeNextUrl(nextUrl, "/dashboard");
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    // Pre-check whether Google provider is enabled in Supabase so users never
    // get bounced to Supabase's raw {"code":400,"msg":"Unsupported provider"} JSON page.
    if (supabaseUrl && supabaseAnonKey) {
      try {
        const res = await fetch(`${supabaseUrl}/auth/v1/settings`, {
          headers: { apikey: supabaseAnonKey },
        });
        if (res.ok) {
          const settings = await res.json().catch(() => null);
          if (settings?.external && settings.external.google === false) {
            setLoading(false);
            setError(
              "Google sign-in is not turned on yet in Supabase (Authentication → Providers → Google). Please use email below for now."
            );
            return;
          }
        }
      } catch {
        // Proceed to standard OAuth flow if settings check is blocked offline
      }
    }

    try {
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem("mouau_oauth_next", safeNext);
      }
    } catch {}

    const { data, error: oauthErr } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${origin}/auth/callback`,
        queryParams: {
          prompt: "select_account",
        },
      },
    });

    if (oauthErr) {
      setLoading(false);
      setError(
        /provider is not enabled|unsupported provider/i.test(oauthErr.message || "")
          ? "Google sign-in is not enabled yet in Supabase (Authentication → Providers → Google)."
          : oauthErr.message || "Could not start Google sign-in."
      );
      return;
    }

    if (data?.url && typeof window !== "undefined") {
      window.location.assign(data.url);
    }
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handleGoogle}
        disabled={loading}
        className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-white/[0.14] bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-100 active:scale-[0.99] disabled:opacity-60"
      >
        {loading ? (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="h-5 w-5 animate-spin text-slate-700"
            aria-hidden="true"
          >
            <circle
              cx="12"
              cy="12"
              r="9"
              stroke="currentColor"
              strokeWidth="2.5"
              className="opacity-25"
            />
            <path
              fill="currentColor"
              d="M12 3a9 9 0 0 1 9 9h-2.5A6.5 6.5 0 0 0 12 5.5V3z"
            />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
            />
            <path
              fill="#34A853"
              d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
            />
            <path
              fill="#EA4335"
              d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
            />
          </svg>
        )}
        <span>{label}</span>
      </button>
      {error && (
        <p role="alert" className="text-center text-xs text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}
