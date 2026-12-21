"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { normalizeUsername, sanitizeNextUrl } from "@/lib/utils/auth";
import {
  resolveStudentStatus,
  resolveProfessionalRole,
  mapSignupLegacyCategory,
  buildAcademicPayload,
} from "@/lib/constants/accountCategories";
import { AlertIcon, CheckCircleIcon } from "@/components/ui/Icons";

async function ensureProfileForOAuthUser(supabase, user) {
  if (!supabase || !user?.id) return;

  const { data: existing } = await supabase
    .from("profiles")
    .select("id, username, full_name, avatar_url")
    .eq("id", user.id)
    .maybeSingle();

  if (existing?.username) return;

  const meta = user.user_metadata || {};
  const fullName =
    meta.full_name ||
    meta.name ||
    user.email?.split("@")[0] ||
    "MOUAU Member";
  const avatarUrl = existing?.avatar_url || meta.avatar_url || meta.picture || null;

  const baseRaw =
    meta.username ||
    (user.email ? user.email.split("@")[0] : "") ||
    fullName;
  let base = normalizeUsername(baseRaw).slice(0, 18);
  if (base.length < 3) base = `mouau${Math.floor(100 + Math.random() * 900)}`;

  // Check if base username is available; if taken, append random 3 digits
  let chosen = base;
  const { data: taken } = await supabase
    .from("public_profiles")
    .select("id")
    .ilike("username", chosen)
    .maybeSingle();
  if (taken && taken.id !== user.id) {
    chosen = `${base.slice(0, 15)}${Math.floor(100 + Math.random() * 900)}`;
  }

  const studentStatus = resolveStudentStatus(meta);
  const professionalRole = resolveProfessionalRole(meta);
  const legacyCategory = mapSignupLegacyCategory(studentStatus, professionalRole);
  const academicPayload = buildAcademicPayload(studentStatus, meta);

  const baseCallbackRow = {
    id: user.id,
    full_name: existing?.full_name || fullName,
    email: user.email || null,
    username: chosen,
    role: legacyCategory,
    account_category: legacyCategory,
    campus_location: meta.campus_location || "MOUAU, Umudike",
    ...academicPayload,
    avatar_url: avatarUrl,
    is_public: true,
  };
  const cbRes = await supabase.from("profiles").upsert(
    {
      ...baseCallbackRow,
      student_status: studentStatus,
      professional_role: professionalRole,
    },
    { onConflict: "id" }
  );
  if (cbRes.error) {
    await supabase.from("profiles").upsert(baseCallbackRow, { onConflict: "id" });
  }
}

export default function AuthCallbackPage() {
  const router = useRouter();
  const { refreshProfile, showToast } = useAuthGate();
  const [status, setStatus] = useState("verifying"); // verifying | success | error
  const [isEmailVerification, setIsEmailVerification] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [nextPath, setNextPath] = useState("/dashboard");
  const [message, setMessage] = useState("Verifying your account…");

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
        const hashParams = new URLSearchParams(
          window.location.hash.startsWith("#") ? window.location.hash.slice(1) : ""
        );
        const code = params.get("code");
        const tokenHash = params.get("token_hash");
        const flowType = params.get("type") || hashParams.get("type") || "";
        const errorDesc =
          params.get("error_description") ||
          params.get("error") ||
          hashParams.get("error_description") ||
          hashParams.get("error");
        let storedNext = null;
        try {
          storedNext = window.sessionStorage.getItem("mouau_oauth_next");
          window.sessionStorage.removeItem("mouau_oauth_next");
        } catch {}
        const safeNext = sanitizeNextUrl(params.get("next") || storedNext, "/dashboard");
        if (mounted) setNextPath(safeNext);

        const emailVerifyFlow =
          flowType === "signup" || flowType === "email" || Boolean(tokenHash);
        if (mounted && emailVerifyFlow) {
          setIsEmailVerification(true);
        }

        if (errorDesc) {
          if (!mounted) return;
          setStatus("error");
          setMessage(decodeURIComponent(errorDesc));
          return;
        }

        // Handle Supabase email OTP / token_hash verification links directly
        if (tokenHash && flowType) {
          const { error: otpErr } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: flowType,
          });
          if (otpErr) {
            if (!mounted) return;
            setStatus("error");
            setMessage(otpErr.message || "Verification link is invalid or expired.");
            return;
          }
        }

        // detectSessionInUrl: true may already exchange the PKCE code on init;
        // check existing session first to avoid a duplicate-exchange error.
        let { data } = await supabase.auth.getSession();

        if (!data?.session && code) {
          const { error: exchangeErr } = await supabase.auth.exchangeCodeForSession(code);
          const recheck = await supabase.auth.getSession();
          data = recheck.data;
          if (exchangeErr && !data?.session) {
            if (!mounted) return;
            // On mobile, tapping the Gmail link often opens an in-app browser without
            // the original PKCE code_verifier, even though Supabase already verified the email.
            if (
              emailVerifyFlow &&
              /code verifier|pkce|non-empty/i.test(exchangeErr.message || "")
            ) {
              setHasSession(false);
              setStatus("success");
              setMessage("Your email has been verified! You can now log in to your account.");
              showToast("Account verified!");
              return;
            }
            setStatus("error");
            setMessage(exchangeErr.message || "Verification link is invalid or expired.");
            return;
          }
        }

        if (!mounted) return;

        if (data?.session?.user) {
          await ensureProfileForOAuthUser(supabase, data.session.user);
          await refreshProfile();
          setHasSession(true);
          setStatus("success");
          if (emailVerifyFlow) {
            setMessage("Your account is verified and ready! Taking you to your dashboard…");
            showToast("Account verified! Welcome to MOUAU Connect.");
            setTimeout(() => router.replace(safeNext), 1800);
          } else {
            setMessage("You're signed in! Taking you in now…");
            showToast("Welcome to MOUAU Connect!");
            setTimeout(() => router.replace(safeNext), 400);
          }
        } else {
          setHasSession(false);
          setStatus("success");
          setIsEmailVerification(true);
          setMessage("Your email has been verified! You can now log in to your account.");
          showToast("Account verified!");
        }
      } catch (err) {
        if (!mounted) return;
        setStatus("error");
        setMessage(err?.message || "Something went wrong while verifying your account.");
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
          <h1 className="text-lg font-bold text-white">
            {isEmailVerification ? "Verifying Your Account…" : "Signing You In…"}
          </h1>
          <p className="text-xs text-slate-400">{message}</p>
        </>
      )}

      {status === "success" && (
        <>
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-brand-500/40 bg-brand-600/15 text-brand-400">
            <CheckCircleIcon className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-white">
            {isEmailVerification ? "Account Verified!" : "Welcome to MOUAU Connect"}
          </h1>
          <p className="text-xs leading-relaxed text-slate-300">{message}</p>
          <div className="flex justify-center gap-2 pt-2">
            {hasSession ? (
              <Link href={nextPath} className="btn-primary px-6">
                Continue to Dashboard
              </Link>
            ) : (
              <Link href="/login?verified=1" className="btn-primary px-6">
                Log In Now
              </Link>
            )}
          </div>
        </>
      )}

      {status === "error" && (
        <>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-400">
            <AlertIcon className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-white">
            {isEmailVerification ? "Verification Failed" : "Sign-In Failed"}
          </h1>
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
