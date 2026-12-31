"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  getApplicationStatusMeta,
  getJobApplicationState,
  submitJobApplication,
} from "@/lib/data/workflowsClient";
import { submitSafetyReport } from "@/lib/data/marketplaceClient";
import { SaveJobButton } from "@/components/jobs/SaveJobButton";
import { Badge } from "@/components/ui/Badge";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { INPUT_CLASS } from "@/lib/utils/format";
import { ReportListingButton } from "@/components/ui/ReportListingButton";
import {
  AlertIcon,
  BriefcaseIcon,
  CheckCircleIcon,
  CloseIcon,
  ExternalLinkIcon,
  FlagIcon,
  UploadIcon,
} from "@/components/ui/Icons";

export function JobDetailActions({
  job,
  externalApplyUrl = "",
  externalHost = "",
  isClosedOrExpired = false,
  closedReason = "",
}) {
  const searchParams = useSearchParams();
  const { isAuthenticated, user, profile, openAuthPrompt, showToast } =
    useAuthGate();

  const [existingApp, setExistingApp] = useState(null);
  const [applyOpen, setApplyOpen] = useState(
    !isClosedOrExpired && searchParams?.get("apply") === "1"
  );
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [portfolioUrl, setPortfolioUrl] = useState("");
  const [cvFile, setCvFile] = useState(null);
  const [useSavedCv, setUseSavedCv] = useState(true);
  const [coverNote, setCoverNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [reporting, setReporting] = useState(false);

  const jobHref = `/jobs/${job.slug}`;

  useEffect(() => {
    let mounted = true;
    if (!user?.id || !job?.slug) {
      setExistingApp(null);
      return;
    }
    getJobApplicationState(user.id, job.slug).then((app) => {
      if (mounted) setExistingApp(app);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id, job?.slug]);

  useEffect(() => {
    if (user?.email && !email) {
      setEmail(user.email);
    }
  }, [user?.email, email]);

  useEffect(() => {
    if (profile?.phone && !phone) {
      setPhone(profile.phone);
    }
  }, [profile?.phone, phone]);

  const handleOpenApply = () => {
    if (isClosedOrExpired) return;
    if (!isAuthenticated) {
      openAuthPrompt({
        title: `Apply for ${job.title}`,
        message:
          "Join MOUAU Connect to submit your application directly and track its status in your dashboard.",
        nextUrl: sanitizeNextUrl(`${jobHref}?apply=1`, "/jobs"),
      });
      return;
    }
    setApplyOpen((v) => !v);
    setError("");
  };

  const handleCvPick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const extOk = /\.(pdf|doc|docx|png|jpg|jpeg|webp)$/i.test(file.name || "");
    const mimeOk = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "image/png",
      "image/jpeg",
      "image/webp",
    ].includes(file.type);

    if (!extOk && !mimeOk) {
      setError("CV / Resume must be a PDF, DOC, DOCX, JPG, or PNG file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("CV / Resume file must be smaller than 5MB.");
      return;
    }
    setCvFile(file);
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (isClosedOrExpired) {
      setError("This job is closed and is no longer accepting applications.");
      return;
    }
    if (!user?.id) return;

    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Please enter a valid Gmail or email address to receive status updates.");
      return;
    }

    setSubmitting(true);
    const { application, email: emailResult, error: appErr } = await submitJobApplication({
      userId: user.id,
      jobSlug: job.slug,
      jobTitle: job.title,
      employerName: job.employer_name,
      campusLocation: job.campus_location,
      applicantName:
        profile?.full_name || user?.user_metadata?.full_name || "MOUAU Member",
      applicantEmail: cleanEmail,
      applicantPhone: phone,
      portfolioUrl,
      cvFile,
      savedCvPath:
        !cvFile && useSavedCv && profile?.default_cv_path
          ? profile.default_cv_path
          : null,
      coverNote,
    });
    setSubmitting(false);

    if (appErr) {
      setError(appErr);
      return;
    }

    setExistingApp(application);
    setApplyOpen(false);
    setCoverNote("");
    setCvFile(null);
    showToast(
      emailResult?.sent
        ? `Application submitted! Confirmation sent to ${cleanEmail}.`
        : "Application submitted! Track updates in My Job Applications."
    );
  };

  const handleReport = async () => {
    if (!isAuthenticated) {
      openAuthPrompt({
        title: "Report Job Listing",
        message:
          "Log in or create a free account to report suspicious job postings to our Trust & Safety team.",
        nextUrl: sanitizeNextUrl(jobHref, "/jobs"),
      });
      return;
    }
    setReporting(true);
    const { error: repErr } = await submitSafetyReport({
      userId: user.id,
      targetType: "job",
      targetId: job.slug || job.id,
      reason: "Suspicious or fraudulent job listing",
    });
    setReporting(false);
    showToast(repErr || "Safety report submitted. Thank you.");
  };

  const statusMeta = existingApp ? getApplicationStatusMeta(existingApp.status) : null;
  const isOwnListing = Boolean(user?.id && job?.employer_id && user.id === job.employer_id);

  return (
    <div className="mt-5 space-y-2.5">
      {existingApp ? (
        <div className="space-y-3 rounded-xl border border-brand-500/30 bg-brand-600/10 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-brand-300">
              <CheckCircleIcon className="h-4 w-4 shrink-0" />
              <span>Application Submitted</span>
            </div>
            {statusMeta && <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>}
          </div>

          <p className="text-[11px] text-slate-300">
            Applied on{" "}
            {new Date(existingApp.created_at).toLocaleDateString("en-NG", {
              dateStyle: "medium",
            })}
            .
          </p>

          {existingApp.employer_note && (
            <div className="rounded-lg border border-white/[0.08] bg-forest-950/75 p-2.5 text-xs text-slate-200">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-brand-400">
                Employer Update
              </p>
              <p className="mt-1 leading-relaxed">{existingApp.employer_note}</p>
            </div>
          )}

          <Link
            href={`/dashboard/applications?app=${existingApp.id}`}
            className="btn-secondary w-full py-2"
          >
            View in My Applications
          </Link>
        </div>
      ) : isClosedOrExpired ? (
        <div className="space-y-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-rose-300">
            <AlertIcon className="h-4 w-4 shrink-0" />
            <span>Applications Closed</span>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-300">
            {closedReason ||
              "This listing is no longer accepting new applications."}
          </p>
          <Link href="/jobs" className="btn-secondary w-full py-2">
            Browse Open Jobs
          </Link>
        </div>
      ) : externalApplyUrl ? (
        <div className="space-y-2.5">
          <a
            href={externalApplyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary inline-flex w-full items-center justify-center gap-2 py-2.5 text-sm"
          >
            <span>Apply via External Link</span>
            <ExternalLinkIcon className="h-4 w-4" />
          </a>
          <p className="text-[11px] leading-relaxed text-slate-400">
            {externalHost
              ? `Opens ${externalHost} in a new tab. Hiring is managed externally, not by MOUAU Connect.`
              : "Opens the external application site in a new tab."}
          </p>
          {isOwnListing && (
            <Link href="/dashboard/jobs" className="btn-secondary w-full py-2">
              Manage in My Job Posts
            </Link>
          )}
        </div>
      ) : isOwnListing ? (
        <div className="space-y-2.5 rounded-xl border border-brand-500/25 bg-brand-600/10 p-4">
          <p className="text-xs font-semibold text-white">You posted this job</p>
          <p className="text-[11px] text-slate-300">
            Manage edits, close/reopen status, and review applicants from My Job Posts.
          </p>
          <Link href="/dashboard/jobs" className="btn-primary w-full py-2.5">
            Manage in My Job Posts
          </Link>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleOpenApply}
          className="btn-primary w-full py-2.5 text-sm"
        >
          <BriefcaseIcon className="h-4 w-4" />
          <span>{applyOpen ? "Close Application Form" : "Apply via MOUAU Connect"}</span>
        </button>
      )}

      {applyOpen && !externalApplyUrl && !existingApp && !isClosedOrExpired && !isOwnListing && (
        <form
          onSubmit={handleSubmit}
          className="pop-in space-y-3 rounded-xl border border-white/[0.1] bg-forest-950/90 p-4"
          noValidate
        >
          <p className="text-xs font-semibold text-white">Quick Application</p>
          <div>
            <label htmlFor="app-email" className="mb-1 block text-[11px] text-slate-400">
              Email / Gmail for Updates <span className="text-rose-400">*</span>
            </label>
            <input
              id="app-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="e.g. yourname@gmail.com"
              className={`${INPUT_CLASS} py-2 text-xs`}
            />
            <p className="mt-1 text-[10px] text-slate-500">
              You&apos;ll receive in-app and email updates here if shortlisted, selected/hired, or not selected.
            </p>
          </div>
          <div>
            <label htmlFor="app-phone" className="mb-1 block text-[11px] text-slate-400">
              Phone / WhatsApp (Optional)
            </label>
            <input
              id="app-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. 0803 123 4567"
              className={`${INPUT_CLASS} py-2 text-xs`}
            />
          </div>
          <div>
            <label htmlFor="app-portfolio" className="mb-1 block text-[11px] text-slate-400">
              Portfolio / LinkedIn / Drive Link (Optional)
            </label>
            <input
              id="app-portfolio"
              type="url"
              value={portfolioUrl}
              onChange={(e) => setPortfolioUrl(e.target.value)}
              placeholder="https://…"
              className={`${INPUT_CLASS} py-2 text-xs`}
            />
          </div>

          <div>
            <p className="mb-1 text-[11px] text-slate-400">
              Attach CV / Resume (Optional · PDF, DOC, DOCX, Image · max 5MB)
            </p>
            {profile?.default_cv_path && !cvFile && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-brand-500/30 bg-brand-600/10 px-3 py-2 text-xs">
                <label className="flex min-w-0 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={useSavedCv}
                    onChange={(e) => setUseSavedCv(e.target.checked)}
                    className="h-3.5 w-3.5 shrink-0 rounded border-white/20 bg-forest-950 text-brand-600"
                  />
                  <span className="truncate font-medium text-brand-200">
                    1-Click Saved CV: {profile.default_cv_name || "Saved Resume"}
                  </span>
                </label>
                <span className="shrink-0 text-[10px] font-semibold text-brand-300">
                  {useSavedCv ? "Attached" : "Off"}
                </span>
              </div>
            )}
            {cvFile ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-brand-500/30 bg-brand-600/10 px-3 py-2 text-xs">
                <span className="truncate font-medium text-brand-200">
                  {cvFile.name}
                </span>
                <button
                  type="button"
                  onClick={() => setCvFile(null)}
                  aria-label="Remove CV file"
                  className="shrink-0 rounded p-0.5 text-slate-300 hover:text-white"
                >
                  <CloseIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-white/15 bg-white/[0.03] px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-brand-500/50 hover:text-white">
                <UploadIcon className="h-3.5 w-3.5 text-brand-400" />
                <span>
                  {profile?.default_cv_path
                    ? "Or upload a different CV"
                    : "Upload CV / Document"}
                </span>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png,image/webp"
                  onChange={handleCvPick}
                  className="sr-only"
                />
              </label>
            )}
            {!profile?.default_cv_path && (
              <p className="mt-1 text-[10px] text-slate-400">
                Tip: Save a default CV in{" "}
                <Link href="/dashboard/profile" className="text-brand-400 hover:underline">
                  My Profile
                </Link>{" "}
                for 1-click applications.
              </p>
            )}
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="app-covernote" className="block text-[11px] text-slate-400">
                Why are you a great fit? <span className="text-rose-400">*</span>
              </label>
              <span className="text-[10px] tabular-nums text-slate-500">
                {coverNote.length}/800
              </span>
            </div>
            <textarea
              id="app-covernote"
              rows={4}
              maxLength={800}
              value={coverNote}
              onChange={(e) => setCoverNote(e.target.value)}
              placeholder="Briefly share your relevant skills, department, or experience…"
              className={`${INPUT_CLASS} min-h-[115px] resize-y py-2 text-xs leading-relaxed`}
            />
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
            >
              <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary w-full"
          >
            {submitting ? "Submitting…" : "Submit Application"}
          </button>
        </form>
      )}

      <SaveJobButton item={job} variant="button" />

      {isAuthenticated ? (
        <button
          type="button"
          onClick={handleReport}
          disabled={reporting}
          className="btn-danger w-full"
        >
          <FlagIcon className="h-3.5 w-3.5" />
          <span>{reporting ? "Reporting…" : "Report Listing"}</span>
        </button>
      ) : (
        <ReportListingButton
          targetType="job"
          targetId={job.slug || job.id}
          targetTitle={job.title}
          label="Report Listing"
        />
      )}
    </div>
  );
}
