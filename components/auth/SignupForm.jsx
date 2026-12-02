"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { COLLEGES_MAP, COLLEGES } from "@/lib/constants/colleges";
import {
  ACCOUNT_CATEGORIES,
  ACADEMIC_LEVELS,
  USER_LOCATIONS,
  getCategoryMeta,
} from "@/lib/constants/accountCategories";
import {
  sanitizeNextUrl,
  normalizeUsername,
  validateUsername,
  evaluatePasswordStrength,
} from "@/lib/utils/auth";
import {
  checkUsernameAvailability,
  uploadProfileImage,
  logAccountActivity,
} from "@/lib/data/profileClient";
import { INPUT_CLASS } from "@/lib/utils/format";
import {
  AlertIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  UploadIcon,
} from "@/components/ui/Icons";

const MOUAU_COLLEGES = COLLEGES.filter((c) => c !== "Umuahia Community");

export function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast, refreshProfile } = useAuthGate();

  const rawNext = searchParams.get("next");
  const safeNext = sanitizeNextUrl(rawNext, "/dashboard");

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    username: "",
    password: "",
    confirmPassword: "",
    accountCategory: "MOUAU Student",
    location: USER_LOCATIONS[0],
    bio: "",
    faculty: MOUAU_COLLEGES[0] || "COLPAS",
    department: COLLEGES_MAP[MOUAU_COLLEGES[0] || "COLPAS"]?.[0] || "",
    level: ACADEMIC_LEVELS[0],
    agreedTerms: true,
  });

  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [usernameStatus, setUsernameStatus] = useState("idle"); // idle | checking | available | taken | invalid
  const [usernameHint, setUsernameHint] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [verificationSent, setVerificationSent] = useState(false);
  const [resending, setResending] = useState(false);

  const categoryMeta = useMemo(
    () => getCategoryMeta(form.accountCategory),
    [form.accountCategory]
  );

  const passwordStrength = useMemo(
    () => evaluatePasswordStrength(form.password),
    [form.password]
  );

  const update = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleUsernameChange = (e) => {
    const cleaned = normalizeUsername(e.target.value);
    setForm((prev) => ({ ...prev, username: cleaned }));
    setUsernameStatus("idle");
    setUsernameHint("");
  };

  const handleUsernameBlur = async () => {
    if (!form.username) {
      setUsernameStatus("idle");
      setUsernameHint("");
      return;
    }
    const check = validateUsername(form.username);
    if (!check.valid) {
      setUsernameStatus("invalid");
      setUsernameHint(check.error);
      return;
    }
    setUsernameStatus("checking");
    setUsernameHint("Checking availability…");
    const { available } = await checkUsernameAvailability(check.value);
    if (available) {
      setUsernameStatus("available");
      setUsernameHint(`@${check.value} is available`);
    } else {
      setUsernameStatus("taken");
      setUsernameHint("This username is already taken.");
    }
  };

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Profile picture must be a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setError("Profile picture must be smaller than 3MB.");
      return;
    }
    setAvatarFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      setAvatarPreview(reader.result);
      setError("");
    };
    reader.readAsDataURL(file);
  };

  const handleResendVerification = async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setResending(true);
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const { error: resendErr } = await supabase.auth.resend({
      type: "signup",
      email: form.email.trim().toLowerCase(),
      options: {
        emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(safeNext)}`,
      },
    });
    setResending(false);
    if (resendErr) {
      setError(resendErr.message);
    } else {
      showToast("Verification email resent! Check your inbox.");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const fullName = form.fullName.trim();
    const email = form.email.trim().toLowerCase();
    const usernameCheck = validateUsername(form.username);

    if (fullName.length < 2) {
      return setError("Please enter your full name.");
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return setError("Please enter a valid email address.");
    }
    if (!usernameCheck.valid) {
      setUsernameStatus("invalid");
      setUsernameHint(usernameCheck.error);
      return setError(usernameCheck.error);
    }
    if (!passwordStrength.meetsMinimum) {
      return setError(
        "Password must be at least 8 characters and include both letters and numbers."
      );
    }
    if (form.password !== form.confirmPassword) {
      return setError("Passwords do not match.");
    }
    if (!form.agreedTerms) {
      return setError("Please agree to the MOUAU Connect community guidelines.");
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return setError("Authentication service is not configured.");
    }

    setLoading(true);

    // Final unique username check before calling Supabase Auth
    const { available } = await checkUsernameAvailability(usernameCheck.value);
    if (!available) {
      setLoading(false);
      setUsernameStatus("taken");
      setUsernameHint("This username is already taken.");
      return setError("That username is already taken. Please choose another.");
    }

    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const academicPayload = categoryMeta.showAcademicFields
      ? {
          college: form.faculty,
          faculty: form.faculty,
          department: form.department,
          level: categoryMeta.showLevelField ? form.level : null,
        }
      : {
          college: null,
          faculty: null,
          department: null,
          level: null,
        };

    const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
      email,
      password: form.password,
      options: {
        emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(safeNext)}`,
        data: {
          full_name: fullName,
          username: usernameCheck.value,
          account_category: form.accountCategory,
          role: form.accountCategory,
          campus_location: form.location,
          bio: form.bio.trim(),
          ...academicPayload,
        },
      },
    });

    if (signUpErr) {
      setLoading(false);
      return setError(signUpErr.message);
    }

    const createdUser = signUpData?.user;
    const activeSession = signUpData?.session;

    // If Supabase issued an immediate session (e.g. email confirmation auto-disabled),
    // upsert profile + optional avatar right away and redirect.
    if (createdUser && activeSession) {
      let avatarUrl = null;
      if (avatarFile) {
        const uploaded = await uploadProfileImage(createdUser.id, avatarFile, "avatars");
        if (uploaded.url) avatarUrl = uploaded.url;
      }

      await supabase.from("profiles").upsert(
        {
          id: createdUser.id,
          full_name: fullName,
          email,
          username: usernameCheck.value,
          role: form.accountCategory,
          account_category: form.accountCategory,
          campus_location: form.location,
          bio: form.bio.trim(),
          avatar_url: avatarUrl,
          is_public: true,
          ...academicPayload,
        },
        { onConflict: "id" }
      );

      await logAccountActivity(
        createdUser.id,
        "account_created",
        `Registered as ${form.accountCategory}`
      );
      await refreshProfile();
      setLoading(false);
      showToast("Welcome to MOUAU Connect! Your account is ready.");
      router.push(safeNext);
      return;
    }

    // Standard Supabase email verification flow
    setLoading(false);
    setVerificationSent(true);
    showToast("Account created! Please verify your email address.");
  };

  if (verificationSent) {
    return (
      <div className="space-y-5 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-brand-500/35 bg-brand-600/15 text-brand-400">
          <CheckCircleIcon className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
            Verify Your Email Address
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
            We sent a verification link to{" "}
            <strong className="font-semibold text-white">
              {form.email.trim().toLowerCase()}
            </strong>
            . Click the link in your inbox (or spam folder) to activate your
            MOUAU Connect account.
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-forest-950/70 p-4 text-left text-xs text-slate-400">
          <p className="font-medium text-slate-200">Account summary</p>
          <p className="mt-1">
            Name: <span className="text-slate-300">{form.fullName.trim()}</span>
          </p>
          <p>
            Username:{" "}
            <span className="text-brand-400">@{normalizeUsername(form.username)}</span>
          </p>
          <p>
            Category: <span className="text-slate-300">{form.accountCategory}</span>
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-left text-xs font-medium text-rose-300"
          >
            <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={handleResendVerification}
            disabled={resending}
            className="btn-secondary flex-1"
          >
            {resending ? "Resending…" : "Resend Verification Email"}
          </button>
          <Link
            href={`/login?next=${encodeURIComponent(safeNext)}`}
            className="btn-primary flex-1"
          >
            Continue to Log In
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
        Create Your Free Account
      </h1>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
        Open to MOUAU students, graduates, Umudike residents, local businesses,
        employers, and service providers.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        {/* Full Name & Username */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="signup-fullname"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Full Name <span className="text-rose-400">*</span>
            </label>
            <input
              id="signup-fullname"
              name="fullName"
              value={form.fullName}
              onChange={update}
              autoComplete="name"
              placeholder="e.g. Tobechi Okafor"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label
              htmlFor="signup-username"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Username <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                @
              </span>
              <input
                id="signup-username"
                name="username"
                value={form.username}
                onChange={handleUsernameChange}
                onBlur={handleUsernameBlur}
                autoComplete="username"
                placeholder="tobechi_mouau"
                className={`${INPUT_CLASS} pl-7`}
              />
            </div>
            {usernameHint && (
              <p
                className={`mt-1 text-[11px] ${
                  usernameStatus === "available"
                    ? "text-brand-400"
                    : usernameStatus === "checking"
                    ? "text-slate-400"
                    : "text-rose-400"
                }`}
              >
                {usernameHint}
              </p>
            )}
          </div>
        </div>

        {/* Email */}
        <div>
          <label
            htmlFor="signup-email"
            className="mb-1.5 block text-xs font-medium text-slate-300"
          >
            Email Address <span className="text-rose-400">*</span>
          </label>
          <input
            id="signup-email"
            name="email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={update}
            placeholder="e.g. you@example.com"
            className={INPUT_CLASS}
          />
        </div>

        {/* Account Category & Location */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="signup-category"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Account Type <span className="text-rose-400">*</span>
            </label>
            <select
              id="signup-category"
              name="accountCategory"
              value={form.accountCategory}
              onChange={update}
              className={INPUT_CLASS}
            >
              {ACCOUNT_CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-slate-400">
              {categoryMeta.description}
            </p>
          </div>

          <div>
            <label
              htmlFor="signup-location"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Location <span className="text-rose-400">*</span>
            </label>
            <select
              id="signup-location"
              name="location"
              value={form.location}
              onChange={update}
              className={INPUT_CLASS}
            >
              {USER_LOCATIONS.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Conditional Academic Fields (ONLY for MOUAU Students / Graduates) */}
        {categoryMeta.showAcademicFields && (
          <div className="space-y-3 rounded-xl border border-white/[0.08] bg-forest-950/60 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-400">
              Academic Affiliation (Optional)
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="signup-faculty"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  College / Faculty
                </label>
                <select
                  id="signup-faculty"
                  name="faculty"
                  value={form.faculty}
                  onChange={(e) => {
                    const col = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      faculty: col,
                      department: COLLEGES_MAP[col]?.[0] || "",
                    }));
                  }}
                  className={INPUT_CLASS}
                >
                  {MOUAU_COLLEGES.map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="signup-department"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  Department
                </label>
                <select
                  id="signup-department"
                  name="department"
                  value={form.department}
                  onChange={update}
                  className={INPUT_CLASS}
                >
                  {(COLLEGES_MAP[form.faculty] || []).map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {categoryMeta.showLevelField && (
              <div>
                <label
                  htmlFor="signup-level"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  Academic Level
                </label>
                <select
                  id="signup-level"
                  name="level"
                  value={form.level}
                  onChange={update}
                  className={INPUT_CLASS}
                >
                  {ACADEMIC_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {/* Password & Confirm Password */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="signup-password"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Password <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <input
                id="signup-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={form.password}
                onChange={update}
                placeholder="Min. 8 chars + number"
                className={`${INPUT_CLASS} pr-14`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="signup-confirm-password"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Confirm Password <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <input
                id="signup-confirm-password"
                name="confirmPassword"
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                value={form.confirmPassword}
                onChange={update}
                placeholder="Re-enter password"
                className={`${INPUT_CLASS} pr-14`}
              />
              <button
                type="button"
                onClick={() => setShowConfirm((s) => !s)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
              >
                {showConfirm ? "Hide" : "Show"}
              </button>
            </div>
          </div>
        </div>

        {/* Password strength bar */}
        <div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">
              Password strength (min. 8 characters with letters & numbers):
            </span>
            <span className="font-medium text-slate-200">
              {passwordStrength.label}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className={`h-full transition-all ${passwordStrength.color}`}
              style={{ width: `${passwordStrength.score}%` }}
            />
          </div>
        </div>

        {/* Optional Profile Picture & Short Bio */}
        <details className="rounded-xl border border-white/[0.08] bg-forest-950/50 p-3.5">
          <summary className="cursor-pointer text-xs font-medium text-slate-300 hover:text-white">
            Optional profile details (photo & short bio)
          </summary>
          <div className="mt-3 space-y-3">
            <div className="flex items-center gap-3">
              {avatarPreview ? (
                <img
                  src={avatarPreview}
                  alt="Avatar preview"
                  className="h-12 w-12 rounded-xl border border-white/15 object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-dashed border-white/15 bg-white/[0.03] text-slate-400">
                  <UploadIcon className="h-4 w-4" />
                </div>
              )}
              <label className="btn-secondary cursor-pointer py-1.5 text-xs">
                <span>{avatarFile ? "Change Photo" : "Upload Photo"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarChange}
                  className="sr-only"
                />
              </label>
              <span className="text-[11px] text-slate-500">JPG, PNG, WebP · max 3MB</span>
            </div>

            <div>
              <label
                htmlFor="signup-bio"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Short Bio
              </label>
              <textarea
                id="signup-bio"
                name="bio"
                rows={2}
                maxLength={240}
                value={form.bio}
                onChange={update}
                placeholder="Tell the MOUAU & Umudike community a little about yourself…"
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </details>

        <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-400">
          <input
            type="checkbox"
            checked={form.agreedTerms}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, agreedTerms: e.target.checked }))
            }
            className="mt-0.5 h-4 w-4 rounded accent-brand-600"
          />
          <span>
            I agree to the{" "}
            <strong className="font-medium text-slate-200">
              MOUAU Connect Community Guidelines
            </strong>{" "}
            (honest listings, respectful interactions, and community safety).
          </span>
        </label>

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
          <span>{loading ? "Creating account…" : "Create Free Account"}</span>
          {!loading && <ArrowRightIcon className="h-4 w-4" />}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-slate-400">
        Already have an account?{" "}
        <Link
          href={`/login?next=${encodeURIComponent(safeNext)}`}
          className="font-semibold text-brand-400 transition hover:text-brand-300 hover:underline"
        >
          Log In
        </Link>
      </p>
    </div>
  );
}
