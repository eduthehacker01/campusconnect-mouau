"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAdminPortal } from "@admin/components/AdminAuthGate";
import {
  AdminEmptyState,
  AdminErrorCard,
  AdminLoadingSkeleton,
  AdminSectionHeader,
  AdminStatusBadge,
  useAdminApi,
} from "@admin/components/AdminUiPrimitives";
import { AlertIcon } from "@/components/ui/Icons";

export function ReportsSection() {
  const searchParams = useSearchParams();
  const initialReportedUser = searchParams.get("reportedUserId") || "";
  const { can } = useAdminPortal();
  const [statusFilter, setStatusFilter] = useState("all");
  const [targetFilter, setTargetFilter] = useState("all");
  const [reportedUserFilter, setReportedUserFilter] = useState(initialReportedUser);

  const apiUrl = `/api/admin/reports?status=${encodeURIComponent(statusFilter)}&targetType=${encodeURIComponent(
    targetFilter
  )}&reportedUserId=${encodeURIComponent(reportedUserFilter)}`;
  const { data, loading, error, reload, mutate } = useAdminApi(apiUrl);

  const [activeReport, setActiveReport] = useState(null);
  const [nextStatus, setNextStatus] = useState("under_review");
  const [assignedTo, setAssignedTo] = useState("");
  const [internalNotes, setInternalNotes] = useState("");
  const [decisionNote, setDecisionNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const openReport = (r) => {
    setActiveReport(r);
    setNextStatus(r.status || "pending");
    setAssignedTo(r.assigned_to || "");
    setInternalNotes(r.internal_notes || "");
    setDecisionNote(r.decision_note || "");
    setSaveError("");
  };

  const handleSaveReport = async (e) => {
    e.preventDefault();
    if (!activeReport) return;
    setSaving(true);
    setSaveError("");
    const res = await mutate("/api/admin/reports", {
      method: "PATCH",
      body: {
        reportId: activeReport.id,
        sourceTable: activeReport.sourceTable,
        status: nextStatus,
        assignedTo: assignedTo || null,
        internalNotes,
        decisionNote,
      },
    });
    setSaving(false);
    if (!res.ok) return setSaveError(res.error);
    setActiveReport(null);
    await reload();
  };

  const reports = Array.isArray(data?.reports) ? data.reports : [];
  const thresholdAccounts = Array.isArray(data?.thresholdAccounts) ? data.thresholdAccounts : [];
  const fraudAlerts = Array.isArray(data?.fraudAlerts) ? data.fraudAlerts : [];
  const admins = Array.isArray(data?.admins) ? data.admins : [];
  const canResolve = can("reports:moderate");

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Moderation Centre & 10-Report Alert Engine"
        title="Reports & Complaints"
        description={`Deduplicated reports across all MOUAU Connect sections & Dating. Thresholds: ${
          data?.thresholds?.elevated || 4
        } Elevated · ${data?.thresholds?.high || 7} High-Priority · ${
          data?.thresholds?.critical || 10
        }+ Critical Alert (human review required — no auto-ban).`}
      />

      {/* Threshold Accounts Watchlist */}
      {thresholdAccounts.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertIcon className="h-4 w-4 text-rose-600" />
              <p className="text-xs font-bold text-slate-900">
                Flagged Accounts by Qualifying Report Threshold ({thresholdAccounts.length})
              </p>
            </div>
            {reportedUserFilter && (
              <button
                type="button"
                onClick={() => setReportedUserFilter("")}
                className="text-xs font-semibold text-[#177e1a] hover:underline"
              >
                Show All Accounts
              </button>
            )}
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {thresholdAccounts.map((acc) => (
              <button
                key={acc.userId}
                type="button"
                onClick={() => setReportedUserFilter(acc.userId)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  reportedUserFilter === acc.userId
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                }`}
              >
                <span>{acc.user?.full_name || acc.userId.slice(0, 8)}</span>
                <AdminStatusBadge status={acc.severity?.tier} />
                <span className="font-extrabold">{acc.qualifyingCount}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Marketplace Suspicious Activity & Fraud Detection Alerts (Human Review Only) */}
      {fraudAlerts.length > 0 && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertIcon className="h-4 w-4 text-rose-600" />
              <p className="text-xs font-bold text-slate-900">
                Marketplace Suspicious Activity &amp; Fraud Signals ({fraudAlerts.length})
              </p>
            </div>
            <span className="text-[11px] font-medium text-slate-500">
              Automated flags require admin verification — never auto-banned
            </span>
          </div>

          <div className="mt-3 grid gap-2.5 md:grid-cols-2">
            {fraudAlerts.slice(0, 10).map((alert) => (
              <div
                key={alert.sellerId}
                className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold text-slate-900">
                        {alert.sellerName}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {alert.username ? `@${alert.username}` : alert.sellerId.slice(0, 8)} ·{" "}
                        {alert.activeListingCount} active listings ·{" "}
                        {alert.distinctReporters} distinct report(s)
                      </p>
                    </div>
                    <AdminStatusBadge status={alert.topSeverity} />
                  </div>

                  <ul className="space-y-1 pt-1 text-[11px] text-slate-700">
                    {alert.signals.map((sig) => (
                      <li key={sig.code} className="rounded-lg bg-slate-50 px-2.5 py-1.5">
                        <span className="font-semibold text-slate-900">{sig.label}:</span>{" "}
                        {sig.detail}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
                  <button
                    type="button"
                    onClick={() => setReportedUserFilter(alert.sellerId)}
                    className="rounded-lg bg-[#1D9D21] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#177e1a]"
                  >
                    View Reports
                  </button>
                  <Link
                    href={`/admin-portal/users?q=${encodeURIComponent(alert.username || alert.email || alert.sellerId)}`}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Inspect Account
                  </Link>
                  {alert.sampleListings?.[0]?.slug && (
                    <Link
                      href={`/marketplace/${alert.sampleListings[0].slug}`}
                      target="_blank"
                      className="text-[11px] font-semibold text-[#177e1a] hover:underline"
                    >
                      Open Listing →
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap gap-1.5">
          {[
            { k: "all", l: "All Statuses" },
            { k: "pending", l: "Pending" },
            { k: "under_review", l: "Under Review" },
            { k: "escalated", l: "Escalated" },
            { k: "resolved", l: "Resolved" },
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

        <select
          value={targetFilter}
          onChange={(e) => setTargetFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
        >
          <option value="all">All Categories</option>
          <option value="user">User Accounts</option>
          <option value="dating_profile">Dating Profiles</option>
          <option value="marketplace">Marketplace</option>
          <option value="community_post">Community Posts</option>
          <option value="community_comment">Comments</option>
          <option value="community">Communities</option>
          <option value="event">Events</option>
          <option value="job">Jobs</option>
          <option value="service">Services</option>
          <option value="accommodation">Accommodation</option>
          <option value="opportunity">Opportunities</option>
          <option value="blog">Blog Articles</option>
          <option value="lost-and-found">Lost &amp; Found</option>
          <option value="business">Food &amp; Businesses</option>
          <option value="advertisement">Advertisements</option>
        </select>
      </div>

      {loading ? (
        <AdminLoadingSkeleton rows={6} />
      ) : error ? (
        <AdminErrorCard error={error} onRetry={() => reload()} />
      ) : reports.length === 0 ? (
        <AdminEmptyState title="No reports match your filters" description="All filtered reports have been cleared." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Report</th>
                <th className="px-4 py-3">Reporter</th>
                <th className="px-4 py-3">Reported User</th>
                <th className="px-4 py-3">Category / Target</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Submitted</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reports.map((r) => (
                <tr key={`${r.sourceTable}-${r.id}`} className="hover:bg-slate-50/80">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{r.reason}</p>
                    <p className="max-w-xs truncate text-[11px] text-slate-500">
                      {r.details || r.target_title || r.id.slice(0, 8)}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {r.reporter?.full_name || (r.is_guest_report ? "Guest Visitor" : r.reporter_id?.slice(0, 8) || "Guest")}
                  </td>
                  <td className="px-4 py-3">
                    {r.reportedUser || r.reported_user_id ? (
                      <div>
                        <p className="font-semibold text-slate-900">
                          {r.reportedUser?.full_name || r.reported_user_id?.slice(0, 8)}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {r.qualifyingCount} qualifying ({r.severity?.tier})
                        </p>
                      </div>
                    ) : (
                      <span className="text-slate-400">Unlinked target</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-medium capitalize text-slate-800">
                      {String(r.target_type).replace(/_/g, " ")}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <AdminStatusBadge status={r.status} />
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {new Date(r.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openReport(r)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      Investigate
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Report Investigation Modal */}
      {activeReport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveReport(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Report ID: {activeReport.id} ({activeReport.sourceTable})
                </p>
                <h2 className="mt-1 text-lg font-bold text-slate-900">{activeReport.reason}</h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveReport(null)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                Close
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="font-bold text-slate-700">Reporting User</p>
                  <p className="mt-1 text-slate-900">
                    {activeReport.reporter
                      ? `${activeReport.reporter.full_name} (@${activeReport.reporter.username || "none"})`
                      : "Guest submission"}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="font-bold text-slate-700">Reported Account / Target</p>
                  <p className="mt-1 text-slate-900">
                    {activeReport.reportedUser
                      ? `${activeReport.reportedUser.full_name} (${activeReport.qualifyingCount} qualifying reports)`
                      : `${activeReport.target_type} · ${activeReport.target_title || activeReport.target_id}`}
                  </p>
                  {activeReport.reported_user_id && (
                    <Link
                      href={`/admin-portal/users?search=${encodeURIComponent(
                        activeReport.reportedUser?.username || activeReport.reported_user_id
                      )}`}
                      className="mt-1 inline-block font-semibold text-[#177e1a] hover:underline"
                    >
                      Inspect User Account →
                    </Link>
                  )}
                </div>
              </div>

              {activeReport.details && (
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="font-bold text-slate-700">Complaint Description</p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-800">{activeReport.details}</p>
                </div>
              )}

              <form onSubmit={handleSaveReport} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">Status</label>
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                    >
                      <option value="pending">Pending</option>
                      <option value="under_review">Under Review</option>
                      <option value="escalated">Escalated</option>
                      {canResolve && <option value="resolved">Resolved</option>}
                      {canResolve && <option value="rejected">Rejected / Invalid</option>}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">Assign To</label>
                    <select
                      value={assignedTo}
                      onChange={(e) => setAssignedTo(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                    >
                      <option value="">Unassigned</option>
                      {admins.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.full_name} ({a.admin_role || "moderator"})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">Internal Notes</label>
                  <textarea
                    rows={2}
                    value={internalNotes}
                    onChange={(e) => setInternalNotes(e.target.value)}
                    placeholder="Private moderator investigation notes…"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">Decision / Resolution Explanation</label>
                  <input
                    type="text"
                    value={decisionNote}
                    onChange={(e) => setDecisionNote(e.target.value)}
                    placeholder="Document investigation findings and decision…"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                  />
                </div>

                {saveError && (
                  <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                    {saveError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#1D9D21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#177e1a]"
                >
                  {saving ? "Saving…" : "Save Report Decision"}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
