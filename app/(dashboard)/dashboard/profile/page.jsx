"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  STUDENT_STATUS_OPTIONS,
  PROFESSIONAL_ROLE_OPTIONS,
  ACADEMIC_LEVELS,
  USER_LOCATIONS,
  getStudentStatusMeta,
  resolveStudentStatus,
  resolveProfessionalRole,
  mapSignupLegacyCategory,
  buildAcademicPayload,
  splitProfessionalRole,
  resolveSubmittedProfessionalRole,
} from "@/lib/constants/accountCategories";
import { COLLEGES_MAP, COLLEGES } from "@/lib/constants/colleges";
import { normalizeUsername, validateUsername } from "@/lib/utils/auth";
import { validateCleanFields } from "@/lib/utils/profanity";
import {
  checkUsernameAvailability,
  uploadProfileImage,
  logAccountActivity,
} from "@/lib/data/profileClient";
import {
  saveProfileDefaultCv,
  clearProfileDefaultCv,
  getJobResumeSignedUrl,
} from "@/lib/data/workflowsClient";
import { INPUT_CLASS, initials } from "@/lib/utils/format";
import {
  AlertIcon,
  ArrowRightIcon,
  CloseIcon,
  PlusIcon,
  UploadIcon,
} from "@/components/ui/Icons";

const MOUAU_COLLEGES = COLLEGES.filter((c) => c !== "Umuahia Community");

export default function DashboardProfilePage() {
  const { user, profile, refreshProfile, showToast } = useAuthGate();
  const [cvBusy, setCvBusy] = useState(false);

  const handleSavedCvUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !user?.id) return;
    setCvBusy(true);
    const { error: cvErr } = await saveProfileDefaultCv(user.id, file);
    setCvBusy(false);
    if (cvErr) {
      showToast(cvErr, "error");
      return;
    }
    await refreshProfile();
    showToast("Saved CV updated! You can now 1-click apply on Jobs.");
  };

  const handleOpenSavedCv = async () => {
    if (!profile?.default_cv_path) return;
    const { url, error: urlErr } = await getJobResumeSignedUrl({
      cv_path: profile.default_cv_path,
    });
    if (urlErr || !url) {
      showToast(urlErr || "Unable to open saved CV.", "error");
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleRemoveSavedCv = async () => {
    if (!user?.id) return;
    setCvBusy(true);
    const { error: rmErr } = await clearProfileDefaultCv(user.id);
    setCvBusy(false);
    if (rmErr) {
      showToast(rmErr, "error");
      return;
    }
    await refreshProfile();
    showToast("Saved CV removed.");
  };

  const [form, setForm] = useState({
    full_name: "",
    username: "",
    student_status: "MOUAU Student",
    professional_role: "General User",
    custom_professional_role: "",
    campus_location: USER_LOCATIONS[0],
    bio: "",
    faculty: MOUAU_COLLEGES[0] || "COLPAS",
    department: COLLEGES_MAP[MOUAU_COLLEGES[0] || "COLPAS"]?.[0] || "",
    level: ACADEMIC_LEVELS[0],
    interests: [],
  });
  const [interestInput, setInterestInput] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!profile && !user) return;
    const studentStatus = resolveStudentStatus(profile || user?.user_metadata);
    const professionalRole = resolveProfessionalRole(profile || user?.user_metadata);
    const splitRole = splitProfessionalRole(professionalRole);
    const fac =
      profile?.faculty ||
      profile?.college ||
      MOUAU_COLLEGES[0] ||
      "COLPAS";
    setForm({
      full_name: profile?.full_name || user?.user_metadata?.full_name || "",
      username: profile?.username || user?.user_metadata?.username || "",
      student_status: studentStatus,
      professional_role: splitRole.selected,
      custom_professional_role: splitRole.custom,
      campus_location: profile?.campus_location || USER_LOCATIONS[0],
      bio: profile?.bio || "",
      faculty: MOUAU_COLLEGES.includes(fac) ? fac : MOUAU_COLLEGES[0],
      department:
        profile?.department ||
        COLLEGES_MAP[MOUAU_COLLEGES.includes(fac) ? fac : MOUAU_COLLEGES[0]]?.[0] ||
        "",
      level: profile?.level || ACADEMIC_LEVELS[0],
      interests: Array.isArray(profile?.interests) ? profile.interests : [],
    });
    setAvatarUrl(profile?.avatar_url || "");
    setCoverUrl(profile?.cover_url || "");
  }, [profile, user]);

  const studentMeta = useMemo(
    () => getStudentStatusMeta(form.student_status),
    [form.student_status]
  );

  const handleImageUpload = async (file, type) => {
    if (!file || !user?.id) return;
    setError("");
    const isAvatar = type === "avatar";
    const previousUrl = isAvatar ? avatarUrl : coverUrl;
    const localPreview =
      typeof URL !== "undefined" ? URL.createObjectURL(file) : "";

    if (localPreview) {
      if (isAvatar) setAvatarUrl(localPreview);
      else setCoverUrl(localPreview);
    }
    if (isAvatar) setUploadingAvatar(true);
    else setUploadingCover(true);

    try {
      const { url, error: upErr } = await uploadProfileImage(
        user.id,
        file,
        isAvatar ? "avatars" : "covers"
      );

      if (upErr || !url) {
        if (isAvatar) setAvatarUrl(previousUrl);
        else setCoverUrl(previousUrl);
        setError(upErr || "Could not upload image.");
        return;
      }

      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        if (isAvatar) setAvatarUrl(previousUrl);
        else setCoverUrl(previousUrl);
        setError("Storage database connection unavailable.");
        return;
      }

      const field = isAvatar ? "avatar_url" : "cover_url";
      const { error: dbErr } = await supabase
        .from("profiles")
        .update({ [field]: url, updated_at: new Date().toISOString() })
        .eq("id", user.id);

      if (dbErr) {
        if (isAvatar) setAvatarUrl(previousUrl);
        else setCoverUrl(previousUrl);
        setError(dbErr.message);
        return;
      }

      if (isAvatar) setAvatarUrl(url);
      else setCoverUrl(url);
      showToast(isAvatar ? "Profile picture updated." : "Cover image updated.");

      void logAccountActivity(
        user.id,
        isAvatar ? "avatar_updated" : "cover_updated",
        isAvatar ? "Updated profile picture" : "Updated profile cover image"
      );
      void refreshProfile();
    } catch (err) {
      if (isAvatar) setAvatarUrl(previousUrl);
      else setCoverUrl(previousUrl);
      setError(err?.message || "Could not upload image.");
    } finally {
      if (isAvatar) setUploadingAvatar(false);
      else setUploadingCover(false);
      if (localPreview) URL.revokeObjectURL(localPreview);
    }
  };

  const addInterest = () => {
    const clean = interestInput.trim().replace(/^#/, "");
    if (!clean) return;
    if (form.interests.length >= 10) {
      setError("You can add up to 10 interests.");
      return;
    }
    if (!form.interests.some((i) => i.toLowerCase() === clean.toLowerCase())) {
      setForm((prev) => ({ ...prev, interests: [...prev.interests, clean] }));
    }
    setInterestInput("");
    setError("");
  };

  const removeInterest = (tag) => {
    setForm((prev) => ({
      ...prev,
      interests: prev.interests.filter((t) => t !== tag),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    if (!user?.id) return;

    const cleanName = form.full_name.trim();
    const usernameCheck = validateUsername(form.username);
    if (cleanName.length < 2) {
      return setError("Full name must be at least 2 characters.");
    }
    if (!usernameCheck.valid) {
      return setError(usernameCheck.error);
    }

    if (
      form.professional_role === "Other" &&
      form.custom_professional_role.trim().length < 2
    ) {
      return setError(
        "Please enter your professional / business role (at least 2 characters)."
      );
    }

    const cleanErr = validateCleanFields({
      "Display name": cleanName,
      Username: usernameCheck.value,
      Bio: form.bio,
    });
    if (cleanErr) {
      return setError(cleanErr);
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) return setError("Database service is not configured.");

    setSaving(true);
    const currentUsername = normalizeUsername(
      profile?.username || user?.user_metadata?.username || ""
    );
    const usernameChanged = Boolean(
      currentUsername && currentUsername !== usernameCheck.value
    );

    if (usernameChanged) {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        if (token) {
          const renameRes = await fetch("/api/profile/rename-username", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              username: usernameCheck.value,
              full_name: cleanName,
            }),
          });
          if (!renameRes.ok && renameRes.status !== 503) {
            const renameJson = await renameRes.json().catch(() => ({}));
            setSaving(false);
            return setError(
              renameJson?.error || "Could not update username cleanly."
            );
          }
        }
      } catch {
        // Fall through to standard availability check + upsert
      }
    }

    const { available } = await checkUsernameAvailability(
      usernameCheck.value,
      user.id
    );
    if (!available) {
      setSaving(false);
      return setError("That username is already taken. Please choose another.");
    }

    const academicFields = buildAcademicPayload(form.student_status, {
      college: form.faculty,
      faculty: form.faculty,
      department: form.department,
      level: studentMeta.showLevelField ? form.level : null,
    });
    const submittedRole = resolveSubmittedProfessionalRole(
      form.professional_role,
      form.custom_professional_role
    );
    const legacyCategory = mapSignupLegacyCategory(
      form.student_status,
      submittedRole
    );

    const baseProfilePatch = {
      id: user.id,
      full_name: cleanName,
      email: user.email,
      username: usernameCheck.value,
      role: legacyCategory,
      account_category: legacyCategory,
      campus_location: form.campus_location,
      bio: form.bio.trim(),
      interests: form.interests,
      ...academicFields,
    };

    let { error: saveErr } = await supabase.from("profiles").upsert(
      {
        ...baseProfilePatch,
        student_status: form.student_status,
        professional_role: submittedRole,
      },
      { onConflict: "id" }
    );

    if (saveErr && /student_status|professional_role|schema cache/i.test(saveErr.message || "")) {
      const retry = await supabase
        .from("profiles")
        .upsert(baseProfilePatch, { onConflict: "id" });
      saveErr = retry.error;
    }

    setSaving(false);
    if (saveErr) {
      return setError(saveErr.message);
    }

    await logAccountActivity(
      user.id,
      "profile_updated",
      "Updated public profile information"
    );
    await refreshProfile();
    showToast("Profile saved successfully.");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
            Public Identity
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
            My Profile
          </h1>
        </div>
        {form.username && (
          <Link
            href={`/people/${normalizeUsername(form.username)}`}
            className="btn-secondary"
          >
            <span>View Public Profile</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      {/* Cover Image & Avatar Editor */}
      <section className="surface-panel overflow-hidden">
        <div className="relative h-24 bg-gradient-to-r from-brand-950 via-forest-800 to-forest-900 sm:h-32">
          {coverUrl && (
            <img
              src={coverUrl}
              alt="Profile cover"
              className="h-full w-full object-cover object-center"
            />
          )}
          <label className="btn-secondary absolute bottom-2.5 right-3 cursor-pointer bg-forest-950/85 py-1.5 backdrop-blur-sm">
            <UploadIcon className="h-3.5 w-3.5" />
            <span>{uploadingCover ? "Uploading…" : "Change Cover"}</span>
            <input
              type="file"
              accept="image/*"
              disabled={uploadingCover}
              onChange={(e) => {
                const picked = e.target.files?.[0];
                e.target.value = "";
                handleImageUpload(picked, "cover");
              }}
              className="sr-only"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4 px-6 pb-5 pt-0">
          <div className="flex items-end gap-4">
            <div className="relative z-10 -mt-9">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={form.full_name || "Profile avatar"}
                  className="h-20 w-20 rounded-2xl border-4 border-forest-900 bg-forest-900 object-cover"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-forest-900 bg-brand-600/25 text-xl font-bold text-brand-300">
                  {initials(form.full_name || "MC")}
                </div>
              )}
            </div>
            <div className="pt-2.5">
              <p className="text-base font-semibold text-white">
                {form.full_name || "Your Name"}
              </p>
              <p className="text-xs text-slate-400">
                @{normalizeUsername(form.username) || "username"} ·{" "}
                {form.student_status} · {form.professional_role}
              </p>
            </div>
          </div>

          <label className="btn-secondary cursor-pointer py-2">
            <UploadIcon className="h-3.5 w-3.5" />
            <span>{uploadingAvatar ? "Uploading…" : "Upload Photo"}</span>
            <input
              type="file"
              accept="image/*"
              disabled={uploadingAvatar}
              onChange={(e) => {
                const picked = e.target.files?.[0];
                e.target.value = "";
                handleImageUpload(picked, "avatar");
              }}
              className="sr-only"
            />
          </label>
        </div>
      </section>

      {/* Profile Details Form */}
      <form onSubmit={handleSave} className="surface-panel space-y-5 p-6" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="prof-name"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Full Name
            </label>
            <input
              id="prof-name"
              value={form.full_name}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, full_name: e.target.value }))
              }
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label
              htmlFor="prof-username"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Username
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                @
              </span>
              <input
                id="prof-username"
                value={form.username}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    username: normalizeUsername(e.target.value),
                  }))
                }
                className={`${INPUT_CLASS} pl-7`}
              />
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="prof-student-status"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Student Status (I am a…)
            </label>
            <select
              id="prof-student-status"
              value={form.student_status}
              onChange={(e) => {
                const nextStatus = e.target.value;
                const showAcad = getStudentStatusMeta(nextStatus).showAcademicFields;
                const defaultCol = MOUAU_COLLEGES[0] || "COLPAS";
                setForm((prev) => ({
                  ...prev,
                  student_status: nextStatus,
                  faculty: showAcad ? prev.faculty || defaultCol : "",
                  department: showAcad
                    ? prev.department || COLLEGES_MAP[prev.faculty || defaultCol]?.[0] || ""
                    : "",
                  level: showAcad ? prev.level || ACADEMIC_LEVELS[0] : "",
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
            <label
              htmlFor="prof-professional-role"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Professional / Business Role
            </label>
            <select
              id="prof-professional-role"
              value={form.professional_role}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  professional_role: e.target.value,
                  custom_professional_role:
                    e.target.value === "Other" ? prev.custom_professional_role : "",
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
            {form.professional_role === "Other" && (
              <input
                type="text"
                maxLength={80}
                value={form.custom_professional_role}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    custom_professional_role: e.target.value,
                  }))
                }
                placeholder="Type your profession or business *"
                className={`${INPUT_CLASS} mt-2`}
              />
            )}
            <p className="mt-1 text-[10px] text-slate-400">
              Need publishing verification?{" "}
              <Link href="/dashboard/account#roles" className="text-brand-400 hover:underline">
                Apply in Account Settings
              </Link>
              .
            </p>
          </div>

          <div>
            <label
              htmlFor="prof-location"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Location
            </label>
            <select
              id="prof-location"
              value={form.campus_location}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  campus_location: e.target.value,
                }))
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

        {/* Conditional Academic Info */}
        {studentMeta.showAcademicFields && (
          <div className="space-y-3 rounded-xl border border-white/[0.08] bg-forest-950/60 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-400">
              MOUAU Academic Affiliation
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="prof-faculty"
                  className="mb-1.5 block text-xs font-medium text-slate-300"
                >
                  College / Faculty
                </label>
                <select
                  id="prof-faculty"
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
                  htmlFor="prof-dept"
                  className="mb-1.5 block text-xs font-medium text-slate-300"
                >
                  Department
                </label>
                <select
                  id="prof-dept"
                  value={form.department}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, department: e.target.value }))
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

            {studentMeta.showLevelField && (
              <div>
                <label
                  htmlFor="prof-level"
                  className="mb-1.5 block text-xs font-medium text-slate-300"
                >
                  Academic Level
                </label>
                <select
                  id="prof-level"
                  value={form.level}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, level: e.target.value }))
                  }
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

        {/* Biography */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="prof-bio"
              className="text-xs font-medium text-slate-300"
            >
              Biography
            </label>
            <span className="text-[11px] text-slate-500">
              {form.bio.length}/300
            </span>
          </div>
          <textarea
            id="prof-bio"
            rows={3}
            maxLength={300}
            value={form.bio}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, bio: e.target.value }))
            }
            placeholder="Share your skills, business, studies, or what you're looking to connect on around MOUAU & Umudike…"
            className={INPUT_CLASS}
          />
        </div>

        {/* Interests Tag Editor */}
        <div>
          <label
            htmlFor="prof-interest"
            className="mb-1.5 block text-xs font-medium text-slate-300"
          >
            Interests & Skills (up to 10)
          </label>
          <div className="flex gap-2">
            <input
              id="prof-interest"
              value={interestInput}
              onChange={(e) => setInterestInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addInterest();
                }
              }}
              placeholder="e.g. Tech, Photography, AgriTech, Tailoring"
              className={INPUT_CLASS}
            />
            <button
              type="button"
              onClick={addInterest}
              className="btn-secondary shrink-0"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
          </div>
          {form.interests.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {form.interests.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1.5 rounded-md border border-brand-500/30 bg-brand-600/15 px-2.5 py-1 text-xs font-medium text-brand-300"
                >
                  <span>#{tag}</span>
                  <button
                    type="button"
                    onClick={() => removeInterest(tag)}
                    aria-label={`Remove ${tag}`}
                    className="text-brand-300/70 hover:text-white"
                  >
                    <CloseIcon className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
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

        <div className="flex justify-end border-t border-white/[0.06] pt-4">
          <button
            type="submit"
            disabled={saving}
            className="btn-primary px-6 py-2.5 text-sm"
          >
            {saving ? "Saving changes…" : "Save Profile Changes"}
          </button>
        </div>
      </form>

      {/* Saved Default CV for 1-Click Job Applications */}
      <section className="surface-panel space-y-3 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Jobs &amp; SIWES
            </p>
            <h2 className="mt-0.5 text-base font-bold text-white">
              Saved CV (1-Click Apply)
            </h2>
            <p className="mt-1 text-xs text-gray-200">
              Upload your CV once (PDF, DOC, DOCX, or image · max 5MB) and attach
              it in one click whenever you apply for jobs on MOUAU Connect.
            </p>
          </div>
          <label className="btn-primary cursor-pointer px-4 py-2 text-xs">
            <UploadIcon className="h-3.5 w-3.5" />
            <span>
              {cvBusy
                ? "Uploading…"
                : profile?.default_cv_path
                ? "Replace Saved CV"
                : "Upload Default CV"}
            </span>
            <input
              type="file"
              disabled={cvBusy}
              accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png,image/webp"
              onChange={handleSavedCvUpload}
              className="sr-only"
            />
          </label>
        </div>

        {profile?.default_cv_path ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-500/25 bg-brand-600/10 px-4 py-3 text-xs">
            <div className="min-w-0">
              <p className="truncate font-semibold text-white">
                {profile.default_cv_name || "Saved Resume"}
              </p>
              <p className="text-[11px] text-brand-300">
                Stored privately · ready for 1-click job applications
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleOpenSavedCv}
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                View CV ↗
              </button>
              <button
                type="button"
                disabled={cvBusy}
                onClick={handleRemoveSavedCv}
                className="btn-danger px-3 py-1.5 text-xs"
              >
                Remove
              </button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-400">
            No saved CV uploaded yet.
          </p>
        )}
      </section>
    </div>
  );
}
