"use client";

import {
  getApplicationStatusMeta,
  normalizeApplicationStatus,
} from "@/lib/data/workflowsClient";

const STAGE_DOT_COLORS = {
  submitted: "bg-brand-500 border-brand-400",
  under_review: "bg-sky-400 border-sky-300",
  shortlisted: "bg-emerald-400 border-emerald-300",
  selected: "bg-gold-400 border-gold-300",
  not_selected: "bg-rose-400 border-rose-300",
  withdrawn: "bg-slate-400 border-slate-300",
};

/**
 * Renders the factual chronological status & message history for a job application.
 * Never marks future stages as completed; ends at Not Selected or Withdrawn when applicable.
 */
export function ApplicationTimeline({
  events = [],
  currentStatus = "submitted",
  createdAt = null,
  employerName = "Employer",
  compact = false,
}) {
  const normalizedCurrent = normalizeApplicationStatus(currentStatus);

  // Fallback to factual submitted entry if history rows haven't loaded or predate migration 029
  const items =
    Array.isArray(events) && events.length > 0
      ? events
      : [
          {
            id: "initial-submitted",
            from_status: null,
            to_status: "submitted",
            actor_role: "applicant",
            message: null,
            created_at: createdAt,
          },
          ...(normalizedCurrent !== "submitted"
            ? [
                {
                  id: "current-status",
                  from_status: "submitted",
                  to_status: normalizedCurrent,
                  actor_role: normalizedCurrent === "withdrawn" ? "applicant" : "employer",
                  message: null,
                  created_at: null,
                },
              ]
            : []),
        ];

  return (
    <div className={compact ? "space-y-2" : "space-y-2.5"}>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        Application History
      </p>
      <ol className="relative space-y-2.5 border-l border-white/[0.1] pl-4">
        {items.map((ev, idx) => {
          const toKey = normalizeApplicationStatus(ev.to_status);
          const fromKey = ev.from_status
            ? normalizeApplicationStatus(ev.from_status)
            : null;
          const isMessageOnly = Boolean(fromKey && fromKey === toKey && ev.message);
          const meta = getApplicationStatusMeta(toKey);
          const isLatest = idx === items.length - 1;
          const dotClass =
            STAGE_DOT_COLORS[toKey] || "bg-brand-500 border-brand-400";

          const heading = isMessageOnly
            ? `Message from ${employerName}`
            : toKey === "submitted" && !fromKey
            ? "Application Submitted"
            : meta.label;

          return (
            <li key={ev.id || idx} className="relative">
              <span
                className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border ${dotClass} ${
                  isLatest ? "ring-2 ring-white/15" : "opacity-80"
                }`}
              />
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                <p
                  className={`text-xs font-medium ${
                    isLatest ? "text-white" : "text-slate-300"
                  }`}
                >
                  {heading}
                </p>
                {ev.created_at && (
                  <span className="text-[10px] text-slate-500">
                    {new Date(ev.created_at).toLocaleString("en-NG", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </span>
                )}
              </div>
              {ev.message && (
                <p className="mt-1 whitespace-pre-line rounded-md border border-brand-500/20 bg-brand-500/10 px-2.5 py-1.5 text-xs leading-relaxed text-slate-200">
                  {ev.message}
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
