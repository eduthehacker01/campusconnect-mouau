"use client";

import { useEffect, useState } from "react";
import { CloseIcon } from "@/components/ui/Icons";
import { INPUT_CLASS } from "@/lib/utils/format";

const REPORT_REASONS = [
  {
    id: "Harassment or bullying",
    title: "Harassment or bullying",
    desc: "Unwanted messages, insults, or repeated intimidation.",
  },
  {
    id: "Fake profile or impersonation",
    title: "Fake profile or impersonation",
    desc: "Pretending to be someone else or using stolen photos.",
  },
  {
    id: "Scam, fraud, or spam",
    title: "Scam, fraud, or spam",
    desc: "Requesting money, phishing links, or deceptive offers.",
  },
  {
    id: "Inappropriate or explicit content",
    title: "Inappropriate or explicit content",
    desc: "Sending unsolicited sexual, graphic, or offensive media.",
  },
  {
    id: "Hate speech or threats",
    title: "Hate speech or threats",
    desc: "Violent threats, discrimination, or dangerous conduct.",
  },
  {
    id: "Other",
    title: "Other",
    desc: "Something else that violates MOUAU Connect safety rules.",
  },
];

/**
 * Facebook-style Report User modal requiring the reporter to pick a reason
 * (and explain if "Other" is selected) before submitting.
 */
export function ReportUserModal({
  targetName,
  onClose,
  onSubmit,
}) {
  const [selectedReason, setSelectedReason] = useState("");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!selectedReason) {
      setError("Please select a reason for reporting this person.");
      return;
    }
    const cleanDetails = details.trim();
    if (selectedReason === "Other" && cleanDetails.length < 5) {
      setError("Please briefly explain why you are reporting this user.");
      return;
    }

    setSubmitting(true);
    const formattedReason = cleanDetails
      ? `${selectedReason}: ${cleanDetails}`
      : selectedReason;
    const res = await onSubmit({
      reason: selectedReason,
      details: cleanDetails,
      formattedReason,
    });
    setSubmitting(false);

    if (res?.error) {
      setError(res.error);
      return;
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Report ${targetName}`}
      onClick={onClose}
      className="fixed inset-0 z-[105] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="pop-in w-full max-w-md overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0b140c] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3.5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-rose-400">
              Trust &amp; Safety
            </p>
            <h2 className="mt-0.5 text-sm font-bold text-white">
              Report {targetName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition hover:bg-white/[0.08] hover:text-white"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-4">
          <p className="text-xs leading-relaxed text-slate-300">
            Select a reason why you&apos;re reporting {targetName}. Your report is
            kept confidential.
          </p>

          <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
            {REPORT_REASONS.map((item) => {
              const active = selectedReason === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedReason(item.id);
                    setError("");
                  }}
                  className={`flex w-full items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
                    active
                      ? "border-rose-400/60 bg-rose-500/15 text-white"
                      : "border-white/[0.08] bg-forest-950/70 text-slate-200 hover:border-white/20"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold">{item.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {item.desc}
                    </p>
                  </div>
                  <span
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      active
                        ? "border-rose-400 bg-rose-500"
                        : "border-white/25"
                    }`}
                  >
                    {active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                  </span>
                </button>
              );
            })}
          </div>

          <div>
            <label
              htmlFor="report-details-input"
              className="mb-1.5 block text-[11px] font-medium text-slate-300"
            >
              Additional details {selectedReason === "Other" ? "(Required)" : "(Optional)"}
            </label>
            <textarea
              id="report-details-input"
              rows={2}
              maxLength={400}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Tell our safety team what happened…"
              className={INPUT_CLASS}
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-rose-300">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-white/[0.08] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedReason}
              className="btn-danger px-4 py-2 text-xs disabled:opacity-45"
            >
              {submitting ? "Submitting…" : "Submit Report"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
