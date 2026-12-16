"use client";

import { useState } from "react";
import { useAdminPortal } from "@admin/components/AdminAuthGate";
import {
  AdminEmptyState,
  AdminErrorCard,
  AdminLoadingSkeleton,
  AdminSectionHeader,
  AdminStatusBadge,
  useAdminApi,
} from "@admin/components/AdminUiPrimitives";

export function AppealsSection() {
  const { can } = useAdminPortal();
  const [statusFilter, setStatusFilter] = useState("all");
  const { data, loading, error, reload, mutate } = useAdminApi(
    `/api/admin/appeals?status=${encodeURIComponent(statusFilter)}`
  );

  const [selected, setSelected] = useState(null);
  const [action, setAction] = useState("approve");
  const [restorePenalty, setRestorePenalty] = useState(true);
  const [decisionNote, setDecisionNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");

  const isSuper = can("users:ban");
  const appeals = Array.isArray(data?.appeals) ? data.appeals : [];

  const handleSave = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setSubmitting(true);
    setFeedback("");
    const res = await mutate("/api/admin/appeals", {
      method: "PATCH",
      body: {
        appealId: selected.id,
        action,
        restorePenalty,
        decisionNote,
      },
    });
    setSubmitting(false);
    if (!res.ok) return setFeedback(res.error);
    setSelected(null);
    setDecisionNote("");
    await reload();
  };

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Fair Review & Restoration"
        title="Appeals Centre"
        description="Review user appeals for temporary suspensions, permanent bans (Super Admin restoration), content removals, and verification decisions."
      />

      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        {[
          { k: "all", l: "All Appeals" },
          { k: "pending", l: "Pending" },
          { k: "under_review", l: "Under Review" },
          { k: "approved", l: "Approved" },
          { k: "rejected", l: "Rejected" },
        ].map((s) => (
          <button
            key={s.k}
            type="button"
            onClick={() => setStatusFilter(s.k)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
              statusFilter === s.k
                ? "bg-[#1D9D21] text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {s.l}
          </button>
        ))}
      </div>

      {loading ? (
        <AdminLoadingSkeleton rows={4} />
      ) : error ? (
        <AdminErrorCard error={error} onRetry={() => reload()} />
      ) : appeals.length === 0 ? (
        <AdminEmptyState title="No appeals found" description="User moderation appeals submitted via Account Settings appear here." />
      ) : (
        <div className="space-y-3">
          {appeals.map((a) => (
            <div
              key={a.id}
              className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="min-w-0 flex-1 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold text-slate-900">
                    {a.appellant?.full_name || "MOUAU Member"}
                  </p>
                  <AdminStatusBadge status={a.status} />
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold uppercase">
                    {String(a.appeal_type || "").replace("_", " ")}
                  </span>
                </div>
                {a.original_reason && (
                  <p className="text-[11px] font-medium text-slate-600">
                    Original Decision / Ref: {a.original_reason}
                  </p>
                )}
                <p className="rounded-xl bg-slate-50 p-2.5 text-slate-800">{a.explanation}</p>
                {a.supporting_info && (
                  <p className="text-[11px] text-slate-500">Supporting: {a.supporting_info}</p>
                )}
                {a.decision_note && (
                  <p className="text-[11px] font-medium text-[#177e1a]">Decision: {a.decision_note}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelected(a);
                  setAction("approve");
                  setRestorePenalty(a.appeal_type !== "ban" || isSuper);
                  setDecisionNote(a.decision_note || "");
                  setFeedback("");
                }}
                className="rounded-xl bg-[#1D9D21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#177e1a]"
              >
                Decide
              </button>
            </div>
          ))}
        </div>
      )}

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelected(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <h2 className="text-base font-bold text-slate-900">
              Decide Appeal — {selected.appellant?.full_name || "Member"}
            </h2>
            <form onSubmit={handleSave} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Decision</label>
                <select
                  value={action}
                  onChange={(e) => setAction(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                >
                  <option value="under_review">Mark Under Review</option>
                  <option value="approve">Approve Appeal</option>
                  <option value="reject">Reject Appeal</option>
                </select>
              </div>

              {action === "approve" && ["suspension", "ban"].includes(selected.appeal_type) && (
                <label className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
                  <input
                    type="checkbox"
                    checked={restorePenalty}
                    disabled={selected.appeal_type === "ban" && !isSuper}
                    onChange={(e) => setRestorePenalty(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    {selected.appeal_type === "ban" && !isSuper
                      ? "Only Super Admins can automatically lift a permanent ban."
                      : `Automatically restore user account (${
                          selected.appeal_type === "suspension" ? "lift suspension" : "reverse ban"
                        }).`}
                  </span>
                </label>
              )}

              <div>
                <label className="mb-1 block font-semibold text-slate-700">Reason / Message to User</label>
                <textarea
                  rows={3}
                  value={decisionNote}
                  onChange={(e) => setDecisionNote(e.target.value)}
                  placeholder="Document decision reason (sent to appellant)…"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>

              {feedback && <p className="rounded-lg bg-rose-50 px-3 py-2 text-rose-700">{feedback}</p>}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#1D9D21] px-4 py-2 font-semibold text-white hover:bg-[#177e1a]"
                >
                  {submitting ? "Saving…" : "Save Decision"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
