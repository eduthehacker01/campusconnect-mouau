"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { AlertIcon, CheckCircleIcon } from "@/components/ui/Icons";

export default function AuthCallbackPage() {
  const router = useRouter();
  const { refreshProfile, showToast } = useAuthGate();
  const [status, setStatus] = useState("verifying"); // verifying | success | error
  const [message, setMessage] = useState("Completing authentication and verifying your session…");

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setStatus("error");
      setMessage("Authentication service is not configured.");
      return;
    }

    let mounted = true;
    const finish = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const code = params.get("code");
        const errorDesc = params.get("error_description") || params.get("error");
        const safeNext = sanitizeNextUrl(params.get("next"), "/dashboard");

        if (errorDesc) {
          if (!mounted) return;
          setStatus("error");
          setMessage(decodeURIComponent(errorDesc));
          return;
        }

        if (code) {
          const { error: exchangeErr } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeErr) {
            if (!mounted) return;
            setStatus("error");
            setMessage(exchangeErr.message || "Verification link is invalid or expired.");
            return;
          }
        }

        const { data } = await supabase.auth.getSession();
        if (!mounted) return;

        if (data?.session?.user) {
          await refreshProfile();
          setStatus("success");
          setMessage("Your email is verified and your account is active.");
          showToast("Email verified! Welcome to MOUAU Connect.");
          setTimeout(() => router.replace(safeNext), 900);
        } else {
          setStatus("success");
          setMessage("Email verified. You can now log in to your account.");
        }
      } catch (err) {
        if (!mounted) return;
        setStatus("error");
        setMessage(err?.message || "Something went wrong while verifying your link.");
      }
    };

    finish();
    return () => {
      mounted = false;
    };
  }, [router, refreshProfile, showToast]);

  return (
    <div className="space-y-4 py-4 text-center">
      {status === "verifying" && (
        <>
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
          <h1 className="text-lg font-bold text-white">Verifying Account…</h1>
          <p className="text-xs text-slate-400">{message}</p>
        </>
      )}

      {status === "success" && (
        <>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-brand-500/35 bg-brand-600/15 text-brand-400">
            <CheckCircleIcon className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-white">Email Verified</h1>
          <p className="text-xs text-slate-300">{message}</p>
          <div className="pt-2">
            <Link href="/dashboard" className="btn-primary">
              Continue to Dashboard
            </Link>
          </div>
        </>
      )}

      {status === "error" && (
        <>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-400">
            <AlertIcon className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-white">Verification Failed</h1>
          <p className="text-xs text-slate-400">{message}</p>
          <div className="flex justify-center gap-2 pt-2">
            <Link href="/login" className="btn-primary">
              Go to Log In
            </Link>
            <Link href="/" className="btn-secondary">
              Back Home
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
