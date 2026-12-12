"use client";

import { useState } from "react";
import { JOB_TYPES } from "@/lib/data/workflowsClient";
import { USER_LOCATIONS } from "@/lib/constants/accountCategories";
import { INPUT_CLASS } from "@/lib/utils/format";
import { Badge } from "@/components/ui/Badge";
import {
  AlertIcon,
  BuildingIcon,
  CheckCircleIcon,
  ClockIcon,
  EyeIcon,
  MapPinIcon,
} from "@/components/ui/Icons";

const LOCATION_OPTIONS = [...USER_LOCATIONS, "Other"];

function formatFutureDate(daysAhead) {
  const d = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function JobFormWithPreview({
  mode = "create", // "create" | "edit"
  initialValues = {},
  employerVerified = false,
  submitting = false,
  serverError = "",
  onSubmit,
  onCancel,
}) {
  const initialLoc = initialValues.campusLocation || USER_LOCATIONS[0];
  const hasPresetLoc = USER_LOCATIONS.includes(initialLoc);

  const initialUnpaid = /^unpaid\s*\/\s*volunteer$/i.test(
    String(initialValues.salaryText || "").trim()
  );

  const [form, setForm] = useState({
    title: initialValues.title || "",
    employerName: initialValues.employerName || "",
    jobType: initialValues.jobType || JOB_TYPES[0],
    campusLocation: hasPresetLoc ? initialLoc : "Other",
    customLocation: hasPresetLoc ? "" : initialLoc,
    workHours: initialValues.workHours || "Flexible student shifts",
    salaryText: initialUnpaid ? "" : initialValues.salaryText || "",
    isUnpaid: initialUnpaid,
    deadline: initialValues.deadline || "",
    description: initialValues.description || "",
    requirementsText: initialValues.requirementsText || "",
    applicationInstructions: initialValues.applicationInstructions || "",
  });

  const resolvedSalaryText = form.isUnpaid
    ? "Unpaid / Volunteer"
    : form.salaryText.trim();

  const [previewMode, setPreviewMode] = useState(false);
  const [localError, setLocalError] = useState("");

  const resolvedLocation =
    form.campusLocation === "Other"
      ? form.customLocation.trim()
      : form.campusLocation;

  const parsedRequirements = String(form.requirementsText || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const validateBeforePreviewOrSubmit = () => {
    setLocalError("");
    if (form.title.trim().length < 3) {
      setLocalError("Job title must be at least 3 characters.");
      return false;
    }
    if (form.employerName.trim().length < 2) {
      setLocalError("Please enter the employer or business name.");
      return false;
    }
    if (form.campusLocation === "Other" && form.customLocation.trim().length < 2) {
      setLocalError("Please enter the job location.");
      return false;
    }
    if (!form.isUnpaid && form.salaryText.trim().length < 2) {
      setLocalError(
        "Please enter a pay/stipend range in Naira (e.g. ₦30,000 - ₦50,000/month) or check Unpaid / Volunteer."
      );
      return false;
    }
    if (form.description.trim().length < 15) {
      setLocalError("Please provide a role description (at least 15 characters).");
      return false;
    }
    return true;
  };

  const handleTogglePreview = () => {
    if (!previewMode && !validateBeforePreviewOrSubmit()) return;
    setPreviewMode((prev) => !prev);
  };

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    if (!validateBeforePreviewOrSubmit()) return;

    await onSubmit({
      ...form,
      salaryText: resolvedSalaryText,
      campusLocation: resolvedLocation || USER_LOCATIONS[0],
    });
  };

  const activeError = localError || serverError;

  return (
    <div className="surface-panel space-y-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <h2 className="text-sm font-semibold text-white sm:text-base">
            {mode === "edit" ? "Edit Job Listing" : "Publish a Job Opportunity"}
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            {previewMode
              ? "Review how candidates will see your listing before publishing."
              : "Fill in clear role details so MOUAU students and graduates can apply smoothly."}
          </p>
        </div>

        <button
          type="button"
          onClick={handleTogglePreview}
          className="btn-secondary px-3.5 py-2"
        >
          <EyeIcon className="h-3.5 w-3.5 text-brand-400" />
          <span>{previewMode ? "Back to Edit" : "Preview Listing"}</span>
        </button>
      </div>

      {previewMode ? (
        <div className="space-y-5">
          {/* Card Preview */}
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
              Jobs Feed Card Preview
            </p>
            <article className="surface-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge variant="brand">{form.jobType}</Badge>
                <span className="text-[11px] font-medium text-slate-400">
                  Deadline:{" "}
                  <span className="text-slate-200">
                    {form.deadline.trim() || "Open until filled"}
                  </span>
                </span>
              </div>
              <h3 className="mt-3 text-[15px] font-semibold text-white">
                {form.title.trim()}
              </h3>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-300">
                <BuildingIcon className="h-3.5 w-3.5 text-slate-500" />
                <span>{form.employerName.trim()}</span>
                {employerVerified && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-400">
                    <CheckCircleIcon className="h-3.5 w-3.5" />
                    Verified
                  </span>
                )}
              </p>
              <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-400">
                {form.description.trim()}
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-xs">
                <div className="flex flex-wrap items-center gap-3 text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <MapPinIcon className="h-3.5 w-3.5 text-slate-500" />
                    {resolvedLocation || USER_LOCATIONS[0]}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ClockIcon className="h-3.5 w-3.5 text-slate-500" />
                    {form.workHours.trim() || "Flexible"}
                  </span>
                </div>
                <p className="font-semibold text-brand-300">
                  {form.salaryText.trim() || "Negotiable"}
                </p>
              </div>
            </article>
          </div>

          {/* Full Detail Preview */}
          <div className="space-y-4 rounded-2xl border border-white/[0.08] bg-forest-950/75 p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Full Detail Preview
            </p>
            <div>
              <h3 className="text-lg font-bold text-white">{form.title.trim()}</h3>
              <p className="mt-1 text-xs text-slate-300">
                {form.employerName.trim()} · {resolvedLocation || USER_LOCATIONS[0]}
              </p>
            </div>
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-300">
              {form.description.trim()}
            </p>
            {parsedRequirements.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-brand-400">
                  Requirements
                </h4>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-slate-300">
                  {parsedRequirements.map((req, idx) => (
                    <li key={`${idx}-${req}`}>{req}</li>
                  ))}
                </ul>
              </div>
            )}
            {form.applicationInstructions.trim() && (
              <div className="rounded-xl border border-brand-700/50 bg-brand-950/60 p-3 text-xs text-slate-300">
                <p className="font-semibold text-brand-300">Application Instructions</p>
                <p className="mt-1">{form.applicationInstructions.trim()}</p>
              </div>
            )}
          </div>

          {activeError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
            >
              <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{activeError}</span>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 border-t border-white/[0.08] pt-4">
            <button
              type="button"
              onClick={() => setPreviewMode(false)}
              className="btn-secondary"
            >
              Edit Details
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="btn-primary px-6"
            >
              {submitting
                ? mode === "edit"
                  ? "Saving…"
                  : "Publishing…"
                : mode === "edit"
                ? "Save Changes"
                : "Publish Job"}
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="job-title" className="mb-1.5 block text-xs font-medium text-slate-300">
                Job Title <span className="text-rose-400">*</span>
              </label>
              <input
                id="job-title"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Part-Time Graphics Designer"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="job-employer" className="mb-1.5 block text-xs font-medium text-slate-300">
                Employer / Business Name <span className="text-rose-400">*</span>
              </label>
              <input
                id="job-employer"
                value={form.employerName}
                onChange={(e) =>
                  setForm((p) => ({ ...p, employerName: e.target.value }))
                }
                placeholder="e.g. Umudike Print Studio"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="job-type" className="mb-1.5 block text-xs font-medium text-slate-300">
                Job Type
              </label>
              <select
                id="job-type"
                value={form.jobType}
                onChange={(e) =>
                  setForm((p) => ({ ...p, jobType: e.target.value }))
                }
                className={INPUT_CLASS}
              >
                {JOB_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="job-loc" className="mb-1.5 block text-xs font-medium text-slate-300">
                Location
              </label>
              <select
                id="job-loc"
                value={form.campusLocation}
                onChange={(e) =>
                  setForm((p) => ({ ...p, campusLocation: e.target.value }))
                }
                className={INPUT_CLASS}
              >
                {LOCATION_OPTIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
              {form.campusLocation === "Other" && (
                <input
                  value={form.customLocation}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, customLocation: e.target.value }))
                  }
                  placeholder="Enter location (e.g. Umuahia)"
                  className={`${INPUT_CLASS} mt-2`}
                />
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="job-salary" className="block text-xs font-medium text-slate-300">
                  Pay / Stipend (₦) <span className="text-rose-400">*</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-300">
                  <input
                    type="checkbox"
                    checked={Boolean(form.isUnpaid)}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        isUnpaid: e.target.checked,
                        salaryText: e.target.checked ? "" : p.salaryText,
                      }))
                    }
                    className="h-3.5 w-3.5 rounded border-white/20 bg-forest-950 text-brand-600 focus:ring-brand-500"
                  />
                  <span>Unpaid / Volunteer</span>
                </label>
              </div>
              <input
                id="job-salary"
                disabled={Boolean(form.isUnpaid)}
                value={form.isUnpaid ? "Unpaid / Volunteer" : form.salaryText}
                onChange={(e) =>
                  setForm((p) => ({ ...p, salaryText: e.target.value }))
                }
                placeholder="e.g. ₦30,000 - ₦50,000 / month"
                className={`${INPUT_CLASS} disabled:opacity-60`}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="job-hours" className="mb-1.5 block text-xs font-medium text-slate-300">
                Work Hours
              </label>
              <input
                id="job-hours"
                value={form.workHours}
                onChange={(e) =>
                  setForm((p) => ({ ...p, workHours: e.target.value }))
                }
                placeholder="e.g. 15 hrs/week (Flexible)"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="job-deadline" className="mb-1.5 block text-xs font-medium text-slate-300">
                Application Deadline
              </label>
              <input
                id="job-deadline"
                value={form.deadline}
                onChange={(e) =>
                  setForm((p) => ({ ...p, deadline: e.target.value }))
                }
                placeholder="e.g. 30 Jan 2027 or Open until filled"
                className={INPUT_CLASS}
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {[
                  { label: "Open until filled", val: "Open until filled" },
                  { label: "+14 Days", val: formatFutureDate(14) },
                  { label: "+30 Days", val: formatFutureDate(30) },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      setForm((p) => ({ ...p, deadline: preset.val }))
                    }
                    className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-0.5 text-[10px] font-medium text-slate-400 transition hover:border-white/20 hover:text-white"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor="job-desc" className="block text-xs font-medium text-slate-300">
                Role Description <span className="text-rose-400">*</span>
              </label>
              <span className="text-[11px] tabular-nums text-slate-500">
                {form.description.length}/1200
              </span>
            </div>
            <textarea
              id="job-desc"
              rows={4}
              maxLength={1200}
              value={form.description}
              onChange={(e) =>
                setForm((p) => ({ ...p, description: e.target.value }))
              }
              placeholder="Describe the responsibilities, ideal candidate, and how applicants will work…"
              className={`${INPUT_CLASS} min-h-[125px] resize-y leading-relaxed`}
            />
          </div>

          <div>
            <label htmlFor="job-reqs" className="mb-1.5 block text-xs font-medium text-slate-300">
              Key Requirements (one per line, optional)
            </label>
            <textarea
              id="job-reqs"
              rows={3}
              value={form.requirementsText}
              onChange={(e) =>
                setForm((p) => ({ ...p, requirementsText: e.target.value }))
              }
              placeholder={"Good communication skills\nAvailable 3 days a week around MOUAU"}
              className={`${INPUT_CLASS} min-h-[90px] resize-y leading-relaxed`}
            />
          </div>

          <div>
            <label htmlFor="job-inst" className="mb-1.5 block text-xs font-medium text-slate-300">
              Application Instructions (Optional)
            </label>
            <input
              id="job-inst"
              value={form.applicationInstructions}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  applicationInstructions: e.target.value,
                }))
              }
              placeholder="e.g. Apply via MOUAU Connect with your CV or portfolio link"
              className={INPUT_CLASS}
            />
          </div>

          {activeError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
            >
              <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{activeError}</span>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 border-t border-white/[0.06] pt-4">
            <button type="button" onClick={onCancel} className="btn-secondary">
              Cancel
            </button>
            <button
              type="button"
              onClick={handleTogglePreview}
              className="btn-secondary"
            >
              <EyeIcon className="h-3.5 w-3.5 text-brand-400" />
              <span>Preview Listing</span>
            </button>
            <button type="submit" disabled={submitting} className="btn-primary px-6">
              {submitting
                ? mode === "edit"
                  ? "Saving…"
                  : "Publishing…"
                : mode === "edit"
                ? "Save Changes"
                : "Publish Job"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
