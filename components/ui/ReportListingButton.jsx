"use client";

import { useState, useEffect } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { FlagIcon, CloseIcon } from "@/components/ui/Icons";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { INPUT_CLASS } from "@/lib/utils/format";

const REPORT_REASONS = [
  "Suspected Scam / Fraud",
  "Inaccurate or Misleading Info",
  "Duplicate Listing",
  "Inappropriate Content",
  "Item Already Sold / Unavailable",
  "Other",
];

export function ReportListingButton({
  targetType,
  targetId,
  targetTitle,
  reportedUserId = null,
  className = "btn-danger w-full",
  label = "Report Listing",
  dialogTitle = "Report This Listing",
  reasons = REPORT_REASONS,
  iconOnly = false,
}) {
  const { showToast } = useAuthGate();
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(0);
  const [reason, setReason] = useState(reasons[0] || REPORT_REASONS[0]);
  const [details, setDetails] = useState("");
  const [website, setWebsite] = useState(""); // Honeypot field for spam bots
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const handleOpen = () => {
    setError("");
    setDetails("");
    setWebsite("");
    setReason(reasons[0] || REPORT_REASONS[0]);
    setOpenedAt(Date.now());
    setOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const supabase = getSupabaseBrowserClient();
      const { data: sessData } = (await supabase?.auth.getSession()) || {};
      const token = sessData?.session?.access_token || "";
      const headers = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch("/api/reports", {
        method: "POST",
        headers,
        body: JSON.stringify({
          targetType,
          targetId,
          targetTitle,
          reportedUserId,
          reason,
          details,
          website,
          openedAt,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not submit report. Please try again.");
        setSubmitting(false);
        return;
      }

      setSubmitting(false);
      setOpen(false);
      showToast(
        data.message || "Safety report submitted. Thank you for helping keep MOUAU Connect safe."
      );
    } catch {
      setSubmitting(false);
      setError("Network error while submitting report. Please try again.");
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        aria-label={label}
        title={label}
        className={className}
      >
        <FlagIcon className="h-3.5 w-3.5 shrink-0" />
        {!iconOnly && <span>{label}</span>}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center overflow-y-auto bg-forest-950/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-listing-title"
          onClick={() => setOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="pop-in max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/[0.12] bg-forest-900 p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-300">
                  Trust &amp; Safety
                </span>
                <h2
                  id="report-listing-title"
                  className="mt-2 text-lg font-bold text-white"
                >
                  {dialogTitle}
                </h2>
                <p className="mt-1 line-clamp-1 text-xs text-slate-400">
                  {targetTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close report dialog"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              {/* Hidden honeypot input — real users never see or fill this */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="report-website">Website</label>
                <input
                  id="report-website"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>

              <div>
                <label
                  htmlFor="report-reason"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  Reason for reporting
                </label>
                <select
                  id="report-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {reasons.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="report-details"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  Additional details (optional)
                </label>
                <textarea
                  id="report-details"
                  rows={3}
                  maxLength={500}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Share brief context to help our moderation team review this listing…"
                  className={INPUT_CLASS}
                />
                <p className="mt-1 text-right text-[11px] text-slate-500">
                  {details.length}/500
                </p>
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
                >
                  {error}
                </p>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="btn-secondary flex-1"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-danger flex-1 font-semibold"
                >
                  {submitting ? "Submitting…" : "Submit Report"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
