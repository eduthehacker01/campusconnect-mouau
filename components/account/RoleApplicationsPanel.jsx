"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  ACADEMIC_LEVELS,
  PROFESSIONAL_ROLE_OPTIONS,
  ROLE_APPLICATION_STATUS_META,
  STUDENT_STATUS_OPTIONS,
  USER_LOCATIONS,
  getProfessionalRoleMeta,
  getRoleApplicationStatus,
  getStudentStatusMeta,
  resolveProfessionalRole,
  resolveStudentStatus,
  splitProfessionalRole,
} from "@/lib/constants/accountCategories";
import { COLLEGES_MAP, COLLEGES } from "@/lib/constants/colleges";
import { INPUT_CLASS } from "@/lib/utils/format";
import {
  AlertIcon,
  CheckCircleIcon,
  ShieldIcon,
  UploadIcon,
} from "@/components/ui/Icons";

const MOUAU_COLLEGES = Array.isArray(COLLEGES) && COLLEGES.length ? COLLEGES : Object.keys(COLLEGES_MAP);
const ELIGIBLE_APPLICATION_ROLES = PROFESSIONAL_ROLE_OPTIONS.filter(
  (item) => item.supportsApplication
);

function compressImageFile(file, maxDim = 1200, quality = 0.84) {
  return new Promise((resolve) => {
    if (
      !file ||
      typeof window === "undefined" ||
      String(file.type || "").toLowerCase() === "application/pdf"
    ) {
      return resolve(file);
    }
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob) return resolve(file);
            const cleanBase = String(file.name || "doc").replace(/\.[^.]+$/, "");
            resolve(
              new File([blob], `${cleanBase}.jpg`, {
                type: "image/jpeg",
              })
            );
          },
          "image/jpeg",
          quality
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export function RoleApplicationsPanel() {
  const { session, profile, refreshProfile, showToast } = useAuthGate();

  const [applications, setApplications] = useState([]);
  const [serverProfile, setServerProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const effectiveProfile = serverProfile || profile;

  const currentStudentStatus = useMemo(
    () => resolveStudentStatus(effectiveProfile),
    [effectiveProfile]
  );
  const currentProfessionalRole = useMemo(
    () => resolveProfessionalRole(effectiveProfile),
    [effectiveProfile]
  );

  // Account Category / Role Display Update Form (non-privileged metadata only)
  const [editingMeta, setEditingMeta] = useState(false);
  const [savingMeta, setSavingMeta] = useState(false);
  const [metaError, setMetaError] = useState("");
  const [metaForm, setMetaForm] = useState({
    student_status: "MOUAU Student",
    professional_role: "General User",
    custom_professional_role: "",
    campus_location: USER_LOCATIONS[0],
    faculty: MOUAU_COLLEGES[0] || "COLPAS",
    department: COLLEGES_MAP[MOUAU_COLLEGES[0] || "COLPAS"]?.[0] || "",
    level: ACADEMIC_LEVELS[0],
  });

  // Role Verification Application Form
  const appFormRef = useRef(null);
  const [selectedRoleKey, setSelectedRoleKey] = useState("accommodation_agent");
  const [showAppForm, setShowAppForm] = useState(false);

  useEffect(() => {
    if (!showAppForm) return;
    const t = setTimeout(() => {
      appFormRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 50);
    return () => clearTimeout(t);
  }, [showAppForm, selectedRoleKey]);
  const [submittingApp, setSubmittingApp] = useState(false);
  const [appError, setAppError] = useState("");
  const [appForm, setAppForm] = useState({
    fullName: "",
    phoneNumber: "",
    agencyName: "",
    operatingLocation: USER_LOCATIONS[0],
    yearsExperience: "",
    description: "",
    authorizedConfirmed: false,
  });
  const [files, setFiles] = useState([]);

  const loadRoleState = useCallback(async () => {
    if (!session?.access_token) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetch("/api/roles/apply", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store",
      });
      const json = await res.json();
      if (res.ok) {
        if (json.profile) setServerProfile(json.profile);
        setApplications(Array.isArray(json.applications) ? json.applications : []);
      }
    } catch {}
    setLoading(false);
  }, [session?.access_token]);

  useEffect(() => {
    loadRoleState();
  }, [loadRoleState]);

  useEffect(() => {
    if (!effectiveProfile) return;
    const resolvedStatus = resolveStudentStatus(effectiveProfile);
    const resolvedRole = resolveProfessionalRole(effectiveProfile);
    const splitRole = splitProfessionalRole(resolvedRole);
    const collegeVal =
      effectiveProfile.faculty ||
      effectiveProfile.college ||
      MOUAU_COLLEGES[0] ||
      "COLPAS";

    setMetaForm({
      student_status: resolvedStatus,
      professional_role: splitRole.selected,
      custom_professional_role: splitRole.custom,
      campus_location: effectiveProfile.campus_location || USER_LOCATIONS[0],
      faculty: collegeVal,
      department:
        effectiveProfile.department || COLLEGES_MAP[collegeVal]?.[0] || "",
      level: effectiveProfile.level || ACADEMIC_LEVELS[0],
    });

    setAppForm((prev) => ({
      ...prev,
      fullName: prev.fullName || effectiveProfile.full_name || "",
      operatingLocation:
        prev.operatingLocation || effectiveProfile.campus_location || USER_LOCATIONS[0],
    }));

    // Auto-select role matching URL `?apply=` or user's unapproved role
    const applyParam =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("apply")
        : null;
    if (applyParam) {
      const targetMeta = getProfessionalRoleMeta(applyParam);
      if (targetMeta?.supportsApplication) {
        setSelectedRoleKey(targetMeta.key);
        setShowAppForm(true);
        return;
      }
    }

    const userRoleMeta = getProfessionalRoleMeta(resolvedRole);
    if (
      userRoleMeta?.supportsApplication &&
      getRoleApplicationStatus(effectiveProfile, userRoleMeta.key) === "not_applied"
    ) {
      setSelectedRoleKey(userRoleMeta.key);
    }
  }, [effectiveProfile]);

  const selectedRoleMeta = useMemo(
    () => getProfessionalRoleMeta(selectedRoleKey),
    [selectedRoleKey]
  );

  const selectedRoleStatus = getRoleApplicationStatus(
    effectiveProfile,
    selectedRoleKey
  );

  const studentMeta = getStudentStatusMeta(metaForm.student_status);

  const handleSaveMeta = async (e) => {
    e.preventDefault();
    if (!session?.access_token) return;
    setMetaError("");
    if (
      metaForm.professional_role === "Other" &&
      metaForm.custom_professional_role.trim().length < 2
    ) {
      return setMetaError(
        "Please enter your professional / business role (at least 2 characters)."
      );
    }
    setSavingMeta(true);

    try {
      const res = await fetch("/api/roles/apply", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          student_status: metaForm.student_status,
          professional_role: metaForm.professional_role,
          custom_professional_role: metaForm.custom_professional_role,
          campus_location: metaForm.campus_location,
          college: studentMeta.showAcademicFields ? metaForm.faculty : null,
          faculty: studentMeta.showAcademicFields ? metaForm.faculty : null,
          department: studentMeta.showAcademicFields ? metaForm.department : null,
          level: studentMeta.showAcademicFields ? metaForm.level : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMetaError(json.error || "Could not update category settings.");
      } else {
        setEditingMeta(false);
        await loadRoleState();
        await refreshProfile?.();
        showToast("Student & role preferences updated.");
      }
    } catch {
      setMetaError("Network error while saving profile category.");
    }
    setSavingMeta(false);
  };

  const handleFileChange = (e) => {
    const picked = Array.from(e.target.files || []).slice(0, 3);
    setFiles(picked);
  };

  const handleSubmitApplication = async (e) => {
    e.preventDefault();
    if (!session?.access_token) return;
    setAppError("");

    if (appForm.fullName.trim().length < 2) {
      return setAppError("Please enter your full name.");
    }
    if (appForm.phoneNumber.replace(/\D/g, "").length < 7) {
      return setAppError("Please enter a valid phone number.");
    }
    if (!appForm.operatingLocation.trim()) {
      return setAppError("Please provide your operating location.");
    }
    if (appForm.description.trim().length < 15) {
      return setAppError(
        "Describe your accommodation activities, business, or services (at least 15 characters)."
      );
    }
    if (selectedRoleMeta.requiresApproval) {
      if (!appForm.authorizedConfirmed) {
        return setAppError(
          "Please confirm that you are authorised to advertise the properties you submit."
        );
      }
      if (files.length === 0) {
        return setAppError(
          "Upload at least one supporting verification document (PDF, JPG, or PNG)."
        );
      }
    }

    setSubmittingApp(true);
    const controller =
      typeof AbortController !== "undefined" ? new AbortController() : null;
    const timeoutId = controller
      ? setTimeout(() => controller.abort(), 25000)
      : null;
    try {
      const processedFiles = await Promise.all(
        files.map((f) => compressImageFile(f, 1200, 0.84))
      );

      const fd = new FormData();
      fd.append("targetRole", selectedRoleMeta.key);
      fd.append("fullName", appForm.fullName.trim());
      fd.append("phoneNumber", appForm.phoneNumber.trim());
      fd.append("agencyName", appForm.agencyName.trim());
      fd.append("operatingLocation", appForm.operatingLocation.trim());
      fd.append("yearsExperience", appForm.yearsExperience.trim());
      fd.append("description", appForm.description.trim());
      fd.append("authorizedConfirmed", String(Boolean(appForm.authorizedConfirmed)));
      for (const f of processedFiles) {
        fd.append("documents", f);
      }

      const res = await fetch("/api/roles/apply", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        body: fd,
        ...(controller ? { signal: controller.signal } : {}),
      });
      const rawText = await res.text();
      let json = {};
      try {
        json = rawText ? JSON.parse(rawText) : {};
      } catch {
        json = {};
      }
      if (!res.ok) {
        setAppError(
          json.error ||
            (res.status === 413
              ? "Uploaded files are too large. Try smaller images or fewer files."
              : "Could not submit application. Please try again.")
        );
      } else {
        showToast(
          `${selectedRoleMeta.label} application submitted! Sent to Admin Portal for approval.`
        );
        setAppForm((prev) => ({
          ...prev,
          description: "",
          yearsExperience: "",
          agencyName: "",
          authorizedConfirmed: false,
        }));
        setFiles([]);
        setShowAppForm(false);
        setSubmittingApp(false);
        await Promise.all([loadRoleState(), refreshProfile?.()]);
        return;
      }
    } catch (err) {
      setAppError(
        err?.name === "AbortError"
          ? "Submission timed out. Check your connection and try again."
          : "Network error while submitting application."
      );
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      setSubmittingApp(false);
    }
  };

  return (
    <section id="roles" className="surface-panel w-full max-w-full overflow-hidden space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldIcon className="h-4 w-4 text-brand-400" />
            <h2 className="text-sm font-semibold text-white">
              Student Status, Professional Roles & Verification
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Manage your student category, view your verified roles, or apply for additional publishing permissions without creating another account.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditingMeta((v) => !v)}
          className="btn-secondary px-3 py-1.5 text-xs"
        >
          {editingMeta ? "Cancel Edit" : "Edit Status & Primary Role"}
        </button>
      </div>

      {/* Current Display Classification */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-white/[0.06] bg-forest-950/60 p-3.5">
          <p className="text-[11px] text-slate-400">Student Status</p>
          <p className="mt-1 text-sm font-semibold text-white">
            {currentStudentStatus}
          </p>
          {currentStudentStatus === "MOUAU Student" && effectiveProfile?.department && (
            <p className="mt-1 text-[11px] text-slate-400">
              {effectiveProfile.college || effectiveProfile.faculty} ·{" "}
              {effectiveProfile.department}
              {effectiveProfile.level ? ` (${effectiveProfile.level})` : ""}
            </p>
          )}
        </div>

        <div className="rounded-xl border border-white/[0.06] bg-forest-950/60 p-3.5">
          <p className="text-[11px] text-slate-400">Selected Primary Role</p>
          <p className="mt-1 text-sm font-semibold text-white">
            {currentProfessionalRole}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Selecting a role does not auto-grant accommodation or verified badges.
          </p>
        </div>
      </div>

      {/* Inline Editor for non-privileged student_status / primary role */}
      {editingMeta && (
        <form
          onSubmit={handleSaveMeta}
          className="space-y-3 rounded-xl border border-white/[0.08] bg-forest-950/80 p-4"
        >
          <p className="text-xs font-semibold text-white">
            Update Student & Professional Classification
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-300">
                I am a…
              </label>
              <select
                value={metaForm.student_status}
                onChange={(e) => {
                  const next = e.target.value;
                  const showAcad = getStudentStatusMeta(next).showAcademicFields;
                  const defaultCol = MOUAU_COLLEGES[0] || "COLPAS";
                  setMetaForm((p) => ({
                    ...p,
                    student_status: next,
                    faculty: showAcad ? p.faculty || defaultCol : "",
                    department: showAcad
                      ? p.department || COLLEGES_MAP[p.faculty || defaultCol]?.[0] || ""
                      : "",
                    level: showAcad ? p.level || ACADEMIC_LEVELS[0] : "",
                  }));
                }}
                className={INPUT_CLASS}
              >
                {STUDENT_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">
                Primary Role
              </label>
              <select
                value={metaForm.professional_role}
                onChange={(e) =>
                  setMetaForm((p) => ({
                    ...p,
                    professional_role: e.target.value,
                    custom_professional_role:
                      e.target.value === "Other" ? p.custom_professional_role : "",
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
              {metaForm.professional_role === "Other" && (
                <input
                  type="text"
                  maxLength={80}
                  value={metaForm.custom_professional_role}
                  onChange={(e) =>
                    setMetaForm((p) => ({
                      ...p,
                      custom_professional_role: e.target.value,
                    }))
                  }
                  placeholder="Type your profession or business *"
                  className={`${INPUT_CLASS} mt-2`}
                />
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-300">
                Location
              </label>
              <select
                value={metaForm.campus_location}
                onChange={(e) =>
                  setMetaForm((p) => ({ ...p, campus_location: e.target.value }))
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

            {studentMeta.showAcademicFields && (
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Level
                </label>
                <select
                  value={metaForm.level}
                  onChange={(e) =>
                    setMetaForm((p) => ({ ...p, level: e.target.value }))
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

          {studentMeta.showAcademicFields && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  College
                </label>
                <select
                  value={metaForm.faculty}
                  onChange={(e) => {
                    const col = e.target.value;
                    setMetaForm((p) => ({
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

              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Department
                </label>
                <select
                  value={metaForm.department}
                  onChange={(e) =>
                    setMetaForm((p) => ({ ...p, department: e.target.value }))
                  }
                  className={INPUT_CLASS}
                >
                  {(COLLEGES_MAP[metaForm.faculty] || []).map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {metaError && (
            <p className="text-xs font-medium text-rose-400">{metaError}</p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={savingMeta}
              className="btn-primary px-4 py-2 text-xs"
            >
              {savingMeta ? "Saving…" : "Save Category Details"}
            </button>
          </div>
        </form>
      )}

      {/* Role Verification Status Matrix */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-white">
            Role Permissions & Verification Statuses
          </p>
          <span className="text-[11px] text-slate-400">
            Accommodation requires Approved Agent or Property Owner status
          </span>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5 sm:grid-cols-2">
          {ELIGIBLE_APPLICATION_ROLES.map((roleOpt) => {
            const st = getRoleApplicationStatus(effectiveProfile, roleOpt.key);
            const meta =
              ROLE_APPLICATION_STATUS_META[st] ||
              ROLE_APPLICATION_STATUS_META.not_applied;

            return (
              <div
                key={roleOpt.key}
                className="flex min-w-0 flex-col justify-between gap-2.5 rounded-xl border border-white/[0.06] bg-forest-950/50 p-3.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold leading-snug text-white">
                    {roleOpt.label}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                    {roleOpt.requiresApproval
                      ? "Admin approval required to publish"
                      : "Optional verification badge"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${meta.badgeClass}`}
                  >
                    {meta.label}
                  </span>
                  {st !== "approved" && st !== "pending" && st !== "suspended" && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRoleKey(roleOpt.key);
                        setAppError("");
                        setShowAppForm(true);
                      }}
                      className="rounded-lg border border-brand-500/35 bg-brand-500/15 px-3 py-1 text-[11px] font-semibold text-brand-700 transition hover:bg-brand-500/25 dark:text-brand-300"
                    >
                      Apply
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Role Application Form Toggle & Submission */}
      {!showAppForm ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-white/[0.12] bg-white/[0.02] p-3.5">
          <p className="text-xs text-slate-300">
            Want to list lodges, register a property as a landlord, or verify another role?
          </p>
          <button
            type="button"
            onClick={() => {
              setAppError("");
              setShowAppForm(true);
            }}
            className="btn-primary px-3.5 py-1.5 text-xs"
          >
            Request Additional Role / Verification
          </button>
        </div>
      ) : (
        <form
          ref={appFormRef}
          onSubmit={handleSubmitApplication}
          className="min-w-0 w-full max-w-full space-y-3.5 rounded-xl border border-brand-500/25 bg-forest-950/75 p-3.5 sm:p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-white">
                Role & Verification Application
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Supporting documents are stored privately for administrator review only.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAppForm(false)}
              className="text-xs font-medium text-slate-400 hover:text-white"
            >
              Close
            </button>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-300">
              Role Applying For
            </label>
            <select
              value={selectedRoleKey}
              onChange={(e) => {
                setSelectedRoleKey(e.target.value);
                setAppError("");
              }}
              className={INPUT_CLASS}
            >
              {ELIGIBLE_APPLICATION_ROLES.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </select>
            {selectedRoleStatus === "suspended" && (
              <p className="mt-1 text-[11px] font-medium text-orange-400">
                This role is currently suspended for your account. Submit an appeal in the Appeals section below.
              </p>
            )}
            {selectedRoleStatus === "pending" && (
              <p className="mt-1 text-[11px] font-medium text-amber-400">
                You already have a pending application for {selectedRoleMeta.label}.
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-300">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={appForm.fullName}
                onChange={(e) =>
                  setAppForm((p) => ({ ...p, fullName: e.target.value }))
                }
                placeholder="Your full legal name"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">
                Phone Number *
              </label>
              <input
                type="tel"
                required
                value={appForm.phoneNumber}
                onChange={(e) =>
                  setAppForm((p) => ({ ...p, phoneNumber: e.target.value }))
                }
                placeholder="e.g. 08012345678"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-slate-300">
                {selectedRoleMeta.key === "property_owner"
                  ? "Property / Lodge Name (Optional)"
                  : "Agency / Business Name (Optional)"}
              </label>
              <input
                type="text"
                value={appForm.agencyName}
                onChange={(e) =>
                  setAppForm((p) => ({ ...p, agencyName: e.target.value }))
                }
                placeholder="Optional name"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">
                Operating Location *
              </label>
              <input
                type="text"
                required
                value={appForm.operatingLocation}
                onChange={(e) =>
                  setAppForm((p) => ({ ...p, operatingLocation: e.target.value }))
                }
                placeholder="e.g. Ndoro / Ahiaeke / Umudike"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">
                Years of Experience (Optional)
              </label>
              <input
                type="text"
                value={appForm.yearsExperience}
                onChange={(e) =>
                  setAppForm((p) => ({ ...p, yearsExperience: e.target.value }))
                }
                placeholder="e.g. 2 years"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {selectedRoleMeta.key === "property_owner"
                ? "Description of Property Ownership / Authority *"
                : "Short Description of Your Activities *"}
            </label>
            <textarea
              rows={3}
              required
              value={appForm.description}
              onChange={(e) =>
                setAppForm((p) => ({ ...p, description: e.target.value }))
              }
              placeholder={
                selectedRoleMeta.key === "property_owner"
                  ? "Describe the hostel/property you own and the authority proof you are uploading..."
                  : "Describe the lodges, locations, business, or services you operate around MOUAU & Umudike..."
              }
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-300">
              Supporting Verification Documents{" "}
              {selectedRoleMeta.requiresApproval ? "*" : "(Optional)"}{" "}
              <span className="text-slate-500">(up to 3 · JPG, PNG, WebP, or PDF)</span>
            </label>
            <label className="flex w-full max-w-full cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-xl border border-dashed border-white/[0.18] bg-white/[0.03] px-3.5 py-3 text-xs text-slate-300 transition hover:border-brand-500/45 hover:text-white">
              <UploadIcon className="h-4 w-4 shrink-0 text-brand-400" />
              <span className="min-w-0 break-words text-left">
                {files.length > 0
                  ? `${files.length} file${files.length > 1 ? "s" : ""} selected (${files.map((f) => f.name).join(", ")})`
                  : "Choose ID, ownership proof, or business documents"}
              </span>
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>

          {selectedRoleMeta.requiresApproval && (
            <label className="flex items-start gap-2.5 rounded-lg border border-white/[0.08] bg-white/[0.02] p-3 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={appForm.authorizedConfirmed}
                onChange={(e) =>
                  setAppForm((p) => ({
                    ...p,
                    authorizedConfirmed: e.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 accent-brand-600"
              />
              <span>
                I confirm that all information and documents submitted are genuine, and I am legally authorised to advertise any accommodation or property I publish on MOUAU Connect.
              </span>
            </label>
          )}

          {appError && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{appError}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAppForm(false)}
              className="btn-secondary px-3.5 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                submittingApp ||
                selectedRoleStatus === "pending" ||
                selectedRoleStatus === "suspended"
              }
              className="btn-primary px-4 py-2 text-xs"
            >
              {submittingApp ? "Submitting…" : "Submit Role Application"}
            </button>
          </div>
        </form>
      )}

      {/* Role Application History */}
      {!loading && applications.length > 0 && (
        <div className="space-y-2 border-t border-white/[0.06] pt-4">
          <p className="text-xs font-semibold text-white">
            Your Role Verification History
          </p>
          <div className="space-y-2">
            {applications
              .filter((a) => a.request_kind === "role_application" || a.target_role)
              .map((app) => {
                const rMeta = getProfessionalRoleMeta(app.target_role || app.category);
                const sKey =
                  app.status === "info_requested" ? "pending" : app.status || "pending";
                const sMeta =
                  ROLE_APPLICATION_STATUS_META[sKey] ||
                  ROLE_APPLICATION_STATUS_META.pending;
                return (
                  <div
                    key={app.id}
                    className="rounded-xl border border-white/[0.06] bg-forest-950/60 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-white">
                        {rMeta.label}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${sMeta.badgeClass}`}
                      >
                        {app.status === "info_requested"
                          ? "More Info Requested"
                          : sMeta.label}
                      </span>
                    </div>
                    {app.application_data?.operating_location && (
                      <p className="mt-1 text-[11px] text-slate-400">
                        Location: {app.application_data.operating_location}
                        {app.document_count > 0
                          ? ` · ${app.document_count} private document${app.document_count > 1 ? "s" : ""} attached`
                          : ""}
                      </p>
                    )}
                    {(app.reviewer_notes || app.suspension_reason) && (
                      <p className="mt-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-slate-300">
                        Admin note: {app.suspension_reason || app.reviewer_notes}
                      </p>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}
    </section>
  );
}
