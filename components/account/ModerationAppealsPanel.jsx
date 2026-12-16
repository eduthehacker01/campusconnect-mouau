"use client";

import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { INPUT_CLASS } from "@/lib/utils/format";
import { AlertIcon, CheckCircleIcon, ShieldIcon } from "@/components/ui/Icons";

const APPEAL_TYPES = [
  { value: "suspension", label: "Account Suspension (48h)" },
  { value: "ban", label: "Permanent Ban" },
  { value: "content_removal", label: "Removed / Unpublished Content" },
  { value: "verification", label: "Verification Decision" },
];

export function ModerationAppealsPanel({ onStatusSynced }) {
  const [loading, setLoading] = useState(true);
  const [statusInfo, setStatusInfo] = useState(null);
  const [appeals, setAppeals] = useState([]);

  const [appealType, setAppealType] = useState("content_removal");
  const [originalReason, setOriginalReason] = useState("");
  const [explanation, setExplanation] = useState("");
  const [supportingInfo, setSupportingInfo] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const loadData = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return setLoading(false);
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) return setLoading(false);

    try {
      const [statusRes, appealsRes] = await Promise.all([
        fetch("/api/account/status", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }),
        fetch("/api/account/appeals", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }),
      ]);
      const sJson = await statusRes.json().catch(() => null);
      const aJson = await appealsRes.json().catch(() => null);
      if (sJson?.ok) {
        setStatusInfo(sJson);
        if (sJson.account_status === "suspended") setAppealType("suspension");
        else if (sJson.account_status === "banned") setAppealType("ban");
        onStatusSynced?.(sJson);
      }
      if (Array.isArray(aJson?.appeals)) {
        setAppeals(aJson.appeals);
      }
    } finally {
      setLoading(false);
    }
  }, [onStatusSynced]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    const supabase = getSupabaseBrowserClient();
    const { data } = (await supabase?.auth.getSession()) || {};
    const token = data?.session?.access_token;
    if (!token) {
      return setError("Please sign in again to submit an appeal.");
    }
    if (explanation.trim().length < 10) {
      return setError("Please enter at least 10 characters explaining your appeal.");
    }

    setSubmitting(true);
    const res = await fetch("/api/account/appeals", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        appealType,
        originalReason: originalReason.trim(),
        explanation: explanation.trim(),
        supportingInfo: supportingInfo.trim(),
      }),
    });
    const json = await res.json().catch(() => ({}));
    setSubmitting(false);

    if (!res.ok) {
      return setError(json?.error || "Could not submit appeal.");
    }

    setExplanation("");
    setOriginalReason("");
    setSupportingInfo("");
    setSuccessMsg("Your appeal has been submitted to the moderation team for review.");
    await loadData();
  };

  if (loading) {
    return (
      <section className="surface-panel p-5">
        <p className="text-xs text-slate-400">Checking account standing &amp; appeals…</p>
      </section>
    );
  }

  const acctStatus = statusInfo?.account_status || "active";
  const warnings = statusInfo?.warnings || [];

  return (
    <section className="surface-panel space-y-5 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">
            Account Standing &amp; Appeals Centre
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            View warnings or enforcement notices and appeal suspensions, bans, content removals, or verification decisions.
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
            acctStatus === "active"
              ? "border-brand-500/30 bg-brand-500/10 text-brand-300"
              : acctStatus === "suspended"
              ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
              : "border-rose-500/30 bg-rose-500/10 text-rose-300"
          }`}
        >
          <ShieldIcon className="h-3 w-3" />
          {acctStatus}
        </span>
      </div>

      {acctStatus === "suspended" && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          <p className="font-semibold">Temporary Suspension Active</p>
          {statusInfo?.suspension_reason && <p className="mt-1">Reason: {statusInfo.suspension_reason}</p>}
          {statusInfo?.suspended_until && (
            <p className="mt-1 text-[11px] text-amber-300">
              Expires automatically: {new Date(statusInfo.suspended_until).toLocaleString()}
            </p>
          )}
        </div>
      )}

      {acctStatus === "banned" && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200">
          <p className="font-semibold">Account Permanently Banned</p>
          {statusInfo?.ban_reason && <p className="mt-1">Reason: {statusInfo.ban_reason}</p>}
        </div>
      )}

      {warnings.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-200">Recent Warnings ({warnings.length})</p>
          <div className="space-y-1.5">
            {warnings.slice(0, 3).map((w) => (
              <div key={w.id} className="rounded-xl border border-white/[0.06] bg-forest-950/60 p-3 text-xs">
                <p className="font-semibold text-amber-300">{w.reason}</p>
                {w.notes && <p className="mt-0.5 text-slate-400">{w.notes}</p>}
                <p className="mt-1 text-[10px] text-slate-500">{new Date(w.created_at).toLocaleString()}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3 border-t border-white/[0.06] pt-4">
        <p className="text-xs font-semibold text-slate-200">Submit a Moderation Appeal</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-slate-300">Appeal Category</label>
            <select
              value={appealType}
              onChange={(e) => setAppealType(e.target.value)}
              className={INPUT_CLASS}
            >
              {APPEAL_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">Decision / Item Reference (optional)</label>
            <input
              type="text"
              maxLength={250}
              value={originalReason}
              onChange={(e) => setOriginalReason(e.target.value)}
              placeholder="e.g. Post title or suspension notice"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs text-slate-300">Why should this decision be reviewed?</label>
          <textarea
            rows={3}
            maxLength={2000}
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            placeholder="Provide clear context and explanation for the moderation team…"
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs text-slate-300">Supporting Details (optional)</label>
          <input
            type="text"
            maxLength={1000}
            value={supportingInfo}
            onChange={(e) => setSupportingInfo(e.target.value)}
            placeholder="Extra context, receipt ID, or clarification"
            className={INPUT_CLASS}
          />
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {successMsg && (
          <div className="flex items-start gap-2 rounded-lg border border-brand-500/25 bg-brand-500/10 px-3 py-2 text-xs text-brand-300">
            <CheckCircleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button type="submit" disabled={submitting} className="btn-secondary">
            {submitting ? "Submitting…" : "Submit Appeal"}
          </button>
        </div>
      </form>

      {appeals.length > 0 && (
        <div className="space-y-2 border-t border-white/[0.06] pt-4">
          <p className="text-xs font-semibold text-slate-200">Your Appeals ({appeals.length})</p>
          <div className="space-y-2">
            {appeals.map((a) => (
              <div key={a.id} className="rounded-xl border border-white/[0.06] bg-forest-950/60 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold capitalize text-white">
                    {String(a.appeal_type || "").replace("_", " ")} Appeal
                  </span>
                  <span className="rounded-md bg-white/[0.08] px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-300">
                    {a.status}
                  </span>
                </div>
                <p className="mt-1 text-slate-300">{a.explanation}</p>
                {a.decision_note && (
                  <p className="mt-1 text-[11px] text-brand-300">
                    Moderator note: {a.decision_note}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
