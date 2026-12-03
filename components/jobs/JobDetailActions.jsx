"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  getJobApplicationState,
  submitJobApplication,
} from "@/lib/data/workflowsClient";
import { submitSafetyReport } from "@/lib/data/marketplaceClient";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { INPUT_CLASS } from "@/lib/utils/format";
import { ReportListingButton } from "@/components/ui/ReportListingButton";
import {
  AlertIcon,
  BriefcaseIcon,
  CheckCircleIcon,
  FlagIcon,
} from "@/components/ui/Icons";

export function JobDetailActions({ job }) {
  const { isAuthenticated, user, profile, openAuthPrompt, showToast } =
    useAuthGate();

  const [existingApp, setExistingApp] = useState(null);
  const [applyOpen, setApplyOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [portfolioUrl, setPortfolioUrl] = useState("");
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

  const handleOpenApply = () => {
    if (!isAuthenticated) {
      openAuthPrompt({
        title: `Apply for ${job.title}`,
        message:
          "Join MOUAU Connect to submit your application directly and track its status in your dashboard.",
        nextUrl: sanitizeNextUrl(jobHref, "/jobs"),
      });
      return;
    }
    setApplyOpen((v) => !v);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!user?.id) return;

    setSubmitting(true);
    const { application, error: appErr } = await submitJobApplication({
      userId: user.id,
      jobSlug: job.slug,
      jobTitle: job.title,
      employerName: job.employer_name,
      campusLocation: job.campus_location,
      applicantName:
        profile?.full_name || user?.user_metadata?.full_name || "MOUAU Member",
      applicantEmail: user.email || "",
      applicantPhone: phone,
      portfolioUrl,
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
    showToast("Application submitted! Track it in My Job Applications.");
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

  return (
    <div className="mt-5 space-y-2.5">
      {existingApp ? (
        <div className="space-y-2.5 rounded-xl border border-brand-500/30 bg-brand-600/10 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-brand-300">
            <CheckCircleIcon className="h-4 w-4 shrink-0" />
            <span>Application Submitted</span>
          </div>
          <p className="text-[11px] text-slate-300">
            Applied on{" "}
            {new Date(existingApp.created_at).toLocaleDateString("en-NG", {
              dateStyle: "medium",
            })}
            .
          </p>
          <Link
            href="/dashboard/applications"
            className="btn-secondary w-full py-2"
          >
            View in My Applications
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

      {applyOpen && !existingApp && (
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-xl border border-white/[0.1] bg-forest-950/90 p-4"
          noValidate
        >
          <p className="text-xs font-semibold text-white">Quick Application</p>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">
              Phone / WhatsApp (Optional)
            </label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. 0803 123 4567"
              className={`${INPUT_CLASS} py-2 text-xs`}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">
              Portfolio / LinkedIn / CV Link (Optional)
            </label>
            <input
              type="url"
              value={portfolioUrl}
              onChange={(e) => setPortfolioUrl(e.target.value)}
              placeholder="https://…"
              className={`${INPUT_CLASS} py-2 text-xs`}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">
              Why are you a great fit? <span className="text-rose-400">*</span>
            </label>
            <textarea
              rows={3}
              maxLength={800}
              value={coverNote}
              onChange={(e) => setCoverNote(e.target.value)}
              placeholder="Briefly share your relevant skills, department, or experience…"
              className={`${INPUT_CLASS} py-2 text-xs`}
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
