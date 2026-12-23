"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { validateCleanFields } from "@/lib/utils/profanity";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { COLLEGES_MAP, COLLEGES } from "@/lib/constants/colleges";
import {
  STUDENT_STATUS_OPTIONS,
  PROFESSIONAL_ROLE_OPTIONS,
  ACADEMIC_LEVELS,
  USER_LOCATIONS,
  getStudentStatusMeta,
  getProfessionalRoleMeta,
  mapSignupLegacyCategory,
  buildAcademicPayload,
  resolveSubmittedProfessionalRole,
} from "@/lib/constants/accountCategories";
import {
  sanitizeNextUrl,
  normalizeUsername,
  validateUsername,
} from "@/lib/utils/auth";
import {
  checkUsernameAvailability,
  logAccountActivity,
} from "@/lib/data/profileClient";
import { INPUT_CLASS } from "@/lib/utils/format";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import {
  AlertIcon,
  ArrowRightIcon,
  CheckCircleIcon,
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
    studentStatus: "MOUAU Student",
    professionalRole: "General User",
    customProfessionalRole: "",
    location: USER_LOCATIONS[0],
    faculty: MOUAU_COLLEGES[0] || "COLPAS",
    department: COLLEGES_MAP[MOUAU_COLLEGES[0] || "COLPAS"]?.[0] || "",
    level: ACADEMIC_LEVELS[0],
  });

  const [usernameTouched, setUsernameTouched] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState("idle");
  const [usernameHint, setUsernameHint] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [verificationSent, setVerificationSent] = useState(false);
  const [resending, setResending] = useState(false);

  const studentMeta = useMemo(
    () => getStudentStatusMeta(form.studentStatus),
    [form.studentStatus]
  );
  const roleMeta = useMemo(
    () => getProfessionalRoleMeta(form.professionalRole),
    [form.professionalRole]
  );

  const handleNameChange = (e) => {
    const val = e.target.value;
    setForm((prev) => {
      const next = { ...prev, fullName: val };
      if (!usernameTouched) {
        next.username = normalizeUsername(val).slice(0, 18);
      }
      return next;
    });
    if (!usernameTouched) {
      setUsernameStatus("idle");
      setUsernameHint("");
    }
  };

  const handleUsernameChange = (e) => {
    setUsernameTouched(true);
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
    setUsernameHint("Checking…");
    const { available } = await checkUsernameAvailability(check.value);
    if (available) {
      setUsernameStatus("available");
      setUsernameHint(`@${check.value} is available`);
    } else {
      setUsernameStatus("taken");
      setUsernameHint("This username is already taken.");
    }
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
        emailRedirectTo: `${origin}/auth/callback?type=signup&next=${encodeURIComponent(safeNext)}`,
      },
    });
    setResending(false);
    if (resendErr) setError(resendErr.message);
    else showToast("Verification email resent! Check your inbox.");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const fullName = form.fullName.trim();
    const email = form.email.trim().toLowerCase();
    const usernameCheck = validateUsername(form.username);

    if (fullName.length < 2) {
      return setError("Please enter your name.");
    }
    if (!usernameCheck.valid) {
      setUsernameStatus("invalid");
      setUsernameHint(usernameCheck.error);
      return setError(usernameCheck.error);
    }
    const cleanErr = validateCleanFields({
      "Full name": fullName,
      Username: usernameCheck.value,
    });
    if (cleanErr) {
      return setError(cleanErr);
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return setError("Please enter a valid email address.");
    }
    if (!form.password || form.password.length < 6) {
      return setError("Password must be at least 6 characters.");
    }
    if (form.confirmPassword !== form.password) {
      return setError("Passwords do not match.");
    }
    if (!form.studentStatus) {
      return setError("Select whether you are a MOUAU Student or Non-Student.");
    }
    if (!form.professionalRole) {
      return setError("Select your Professional / Business role.");
    }
    if (
      form.professionalRole === "Other" &&
      form.customProfessionalRole.trim().length < 2
    ) {
      return setError(
        "Please type your professional / business role (at least 2 characters)."
      );
    }
    if (!form.location) {
      return setError("Select your location.");
    }
    if (studentMeta.showAcademicFields) {
      if (!form.faculty) return setError("Select your college.");
      if (!form.department) return setError("Select your department.");
      if (studentMeta.showLevelField && !form.level) {
        return setError("Select your level.");
      }
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return setError("Authentication service is not configured.");
    }

    setLoading(true);

    const { available } = await checkUsernameAvailability(usernameCheck.value);
    if (!available) {
      setLoading(false);
      setUsernameStatus("taken");
      setUsernameHint("This username is already taken.");
      return setError("That username is taken — try adding a number to it.");
    }

    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const academicPayload = buildAcademicPayload(form.studentStatus, {
      college: form.faculty,
      faculty: form.faculty,
      department: form.department,
      level: studentMeta.showLevelField ? form.level : null,
    });
    const submittedProfessionalRole = resolveSubmittedProfessionalRole(
      form.professionalRole,
      form.customProfessionalRole
    );
    const legacyCategory = mapSignupLegacyCategory(
      form.studentStatus,
      submittedProfessionalRole
    );

    const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
      email,
      password: form.password,
      options: {
        emailRedirectTo: `${origin}/auth/callback?type=signup&next=${encodeURIComponent(safeNext)}`,
        data: {
          full_name: fullName,
          username: usernameCheck.value,
          student_status: form.studentStatus,
          professional_role: submittedProfessionalRole,
          account_category: legacyCategory,
          role: legacyCategory,
          campus_location: form.location,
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

    // Supabase returns a 200 with an empty identities array (and sends NO email)
    // when someone tries to sign up with an already-registered email address.
    if (
      createdUser &&
      Array.isArray(createdUser.identities) &&
      createdUser.identities.length === 0
    ) {
      setLoading(false);
      return setError(
        "An account with this email already exists. Please log in instead, or use Forgot Password to reset it."
      );
    }

    if (createdUser && activeSession) {
      const baseProfileRow = {
        id: createdUser.id,
        full_name: fullName,
        email,
        username: usernameCheck.value,
        role: legacyCategory,
        account_category: legacyCategory,
        campus_location: form.location,
        is_public: true,
        ...academicPayload,
      };
      const upRes = await supabase.from("profiles").upsert(
        {
          ...baseProfileRow,
          student_status: form.studentStatus,
          professional_role: submittedProfessionalRole,
        },
        { onConflict: "id" }
      );
      if (upRes.error) {
        await supabase.from("profiles").upsert(baseProfileRow, { onConflict: "id" });
      }

      await logAccountActivity(
        createdUser.id,
        "account_created",
        `Registered as ${form.studentStatus} (${submittedProfessionalRole})`
      );
      await refreshProfile();
      setLoading(false);
      showToast("Welcome to MOUAU Connect!");
      if (roleMeta.requiresApproval && safeNext === "/dashboard") {
        router.push(`/dashboard/account?apply=${roleMeta.key}#roles`);
      } else {
        router.push(safeNext);
      }
      return;
    }

    setLoading(false);
    setVerificationSent(true);
    showToast("Account created! Check your email to finish.");
  };

  if (verificationSent) {
    const cleanEmail = form.email.trim().toLowerCase();
    const isGmail = cleanEmail.endsWith("@gmail.com");
    return (
      <div className="space-y-5 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-brand-500/35 bg-brand-600/15 text-brand-400">
          <CheckCircleIcon className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">
            Verify Your Email
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            We sent a verification link to{" "}
            <strong className="text-white">{cleanEmail}</strong>.{" "}
            <strong className="font-bold text-white">
              Open your inbox or your Spam folder
            </strong>{" "}
            and tap the link to verify your account.
          </p>
        </div>
        {error && (
          <p role="alert" className="text-xs text-rose-300">
            {error}
          </p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          {isGmail && (
            <a
              href="https://mail.google.com"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary flex-1"
            >
              Open Gmail
            </a>
          )}
          <button
            type="button"
            onClick={handleResendVerification}
            disabled={resending}
            className={isGmail ? "btn-secondary flex-1" : "btn-primary flex-1"}
          >
            {resending ? "Resending…" : "Resend Link"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
        Create Free Account
      </h1>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
        Join MOUAU Connect in seconds — fill in your details below.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="signup-name" className="mb-1 block text-xs font-medium text-slate-300">
              Full Name
            </label>
            <input
              id="signup-name"
              name="fullName"
              type="text"
              autoComplete="name"
              value={form.fullName}
              onChange={handleNameChange}
              placeholder="e.g. Chinedu Okafor"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="signup-username" className="mb-1 block text-xs font-medium text-slate-300">
              Username
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                @
              </span>
              <input
                id="signup-username"
                name="username"
                type="text"
                autoComplete="username"
                value={form.username}
                onChange={handleUsernameChange}
                onBlur={handleUsernameBlur}
                placeholder="e.g. chinedu_okafor"
                className={`${INPUT_CLASS} pl-7`}
              />
            </div>
            {usernameHint && (
              <p
                className={`mt-1 text-[11px] ${
                  usernameStatus === "available"
                    ? "text-brand-400"
                    : usernameStatus === "taken" || usernameStatus === "invalid"
                    ? "text-rose-400"
                    : "text-slate-400"
                }`}
              >
                {usernameHint}
              </p>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="signup-email" className="mb-1 block text-xs font-medium text-slate-300">
            Email Address
          </label>
          <input
            id="signup-email"
            name="email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
            placeholder="you@gmail.com"
            className={INPUT_CLASS}
          />
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="signup-password" className="mb-1 block text-xs font-medium text-slate-300">
              Password <span className="text-slate-500">(min 6 chars)</span>
            </label>
            <div className="relative">
              <input
                id="signup-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={form.password}
                onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                placeholder="Create a password"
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

          <div>
            <label htmlFor="signup-confirm-password" className="mb-1 block text-xs font-medium text-slate-300">
              Confirm Password
            </label>
            <div className="relative">
              <input
                id="signup-confirm-password"
                name="confirmPassword"
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                value={form.confirmPassword}
                onChange={(e) =>
                  setForm((p) => ({ ...p, confirmPassword: e.target.value }))
                }
                placeholder="Re-enter password"
                className={`${INPUT_CLASS} pr-16`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:text-white"
              >
                {showConfirmPassword ? "Hide" : "Show"}
              </button>
            </div>
            {form.confirmPassword && form.confirmPassword !== form.password && (
              <p className="mt-1 text-[11px] text-rose-400">
                Passwords do not match.
              </p>
            )}
          </div>
        </div>

        {/* Required Student / Campus Details */}
        <div className="space-y-3.5 rounded-xl border border-white/[0.08] bg-forest-950/60 p-4">
          <p className="text-xs font-semibold text-white">
            Student / Campus Details
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="signup-student-status" className="mb-1 block text-xs text-slate-300">
                I am a…
              </label>
              <select
                id="signup-student-status"
                required
                value={form.studentStatus}
                onChange={(e) => {
                  const nextStatus = e.target.value;
                  const showAcad = getStudentStatusMeta(nextStatus).showAcademicFields;
                  const defaultCollege = MOUAU_COLLEGES[0] || "COLPAS";
                  setForm((p) => ({
                    ...p,
                    studentStatus: nextStatus,
                    faculty: showAcad ? p.faculty || defaultCollege : "",
                    department: showAcad
                      ? p.department || COLLEGES_MAP[p.faculty || defaultCollege]?.[0] || ""
                      : "",
                    level: showAcad ? p.level || ACADEMIC_LEVELS[0] : "",
                  }));
                }}
                className={INPUT_CLASS}
              >
                {STUDENT_STATUS_OPTIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="signup-location" className="mb-1 block text-xs text-slate-300">
                Location
              </label>
              <select
                id="signup-location"
                required
                value={form.location}
                onChange={(e) =>
                  setForm((p) => ({ ...p, location: e.target.value }))
                }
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

          <p className="text-[11px] leading-relaxed text-slate-400">
            {studentMeta.description}
          </p>

          {studentMeta.showAcademicFields && (
            <div className="space-y-3">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="signup-college" className="mb-1 block text-xs text-slate-300">
                    College
                  </label>
                  <select
                    id="signup-college"
                    required
                    value={form.faculty}
                    onChange={(e) => {
                      const col = e.target.value;
                      setForm((p) => ({
                        ...p,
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

                {studentMeta.showLevelField && (
                  <div>
                    <label htmlFor="signup-level" className="mb-1 block text-xs text-slate-300">
                      Level
                    </label>
                    <select
                      id="signup-level"
                      required
                      value={form.level}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, level: e.target.value }))
                      }
                      className={INPUT_CLASS}
                    >
                      {ACADEMIC_LEVELS.map((lv) => (
                        <option key={lv} value={lv}>
                          {lv}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="signup-department" className="mb-1 block text-xs text-slate-300">
                  Department
                </label>
                <select
                  id="signup-department"
                  required
                  value={form.department}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, department: e.target.value }))
                  }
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
          )}
        </div>

        {/* Professional / Business Details */}
        <div className="space-y-3.5 rounded-xl border border-white/[0.08] bg-forest-950/60 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-white">
                Professional / Business Details
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                Tell us what best describes you on MOUAU Connect. You can request additional roles later.
              </p>
            </div>
          </div>

          <div>
            <label htmlFor="signup-professional-role" className="mb-1 block text-xs text-slate-300">
              Primary Role
            </label>
            <select
              id="signup-professional-role"
              required
              value={form.professionalRole}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  professionalRole: e.target.value,
                  customProfessionalRole:
                    e.target.value === "Other" ? p.customProfessionalRole : "",
                }))
              }
              className={INPUT_CLASS}
            >
              {PROFESSIONAL_ROLE_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            {form.professionalRole === "Other" && (
              <input
                id="signup-custom-professional-role"
                type="text"
                maxLength={80}
                required
                value={form.customProfessionalRole}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    customProfessionalRole: e.target.value,
                  }))
                }
                placeholder="Type your profession or business (e.g. Photographer, Tailor, Fashion Vendor) *"
                className={`${INPUT_CLASS} mt-2`}
              />
            )}
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              {roleMeta.description}
            </p>
          </div>

          {roleMeta.requiresApproval && (
            <div className="rounded-lg border border-brand-500/25 bg-brand-500/10 px-3.5 py-2.5 text-[11px] leading-relaxed text-brand-300">
              <strong className="font-semibold text-white">{roleMeta.label}:</strong>{" "}
              Verification in Account Settings and admin approval are required before publishing accommodation listings.
            </div>
          )}

          {!roleMeta.requiresApproval && roleMeta.supportsApplication && (
            <div className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-300">
              You can verify your <strong className="text-white">{roleMeta.label}</strong> badge or request extra roles anytime from Account Settings.
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300"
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
          <span>{loading ? "Creating account…" : "Create Account"}</span>
          {!loading && <ArrowRightIcon className="h-4 w-4" />}
        </button>
      </form>

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-white/[0.08]" />
        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
          or
        </span>
        <div className="h-px flex-1 bg-white/[0.08]" />
      </div>

      <GoogleAuthButton nextUrl={safeNext} label="Continue with Google" />

      <p className="mt-5 text-center text-xs text-slate-400">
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
