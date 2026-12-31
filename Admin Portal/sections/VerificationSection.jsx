"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AdminEmptyState,
  AdminErrorCard,
  AdminLoadingSkeleton,
  AdminSectionHeader,
  AdminStatusBadge,
  useAdminApi,
} from "@admin/components/AdminUiPrimitives";
import { SearchIcon } from "@/components/ui/Icons";

export function VerificationSection() {
  const sp = useSearchParams();
  const initialSearch = sp.get("search") || "";
  const [statusFilter, setStatusFilter] = useState("pending");
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const { data, loading, error, reload, mutate } = useAdminApi(
    `/api/admin/verification?status=${encodeURIComponent(statusFilter)}`
  );

  useEffect(() => {
    setSearchQuery(initialSearch);
  }, [initialSearch]);

  const [selected, setSelected] = useState(null);
  const [action, setAction] = useState("approve");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");

  const requests = useMemo(
    () => (Array.isArray(data?.requests) ? data.requests : []),
    [data]
  );

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return requests;
    return requests.filter((r) => {
      const haystack = [
        r.id,
        r.user_id,
        r.category,
        r.applicant_type,
        r.id_document_type,
        r.supporting_info,
        r.reviewer_notes,
        r.status,
        r.applicant?.full_name,
        r.applicant?.username,
        r.applicant?.email,
        r.applicant?.matric_number,
        r.applicant?.department,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [requests, searchQuery]);

  const handleDecision = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setSubmitting(true);
    setFeedback("");
    const res = await mutate("/api/admin/verification", {
      method: "PATCH",
      body: { requestId: selected.id, action, notes },
    });
    setSubmitting(false);
    if (!res.ok) return setFeedback(res.error);
    setSelected(null);
    setNotes("");
    await reload();
  };

  const selectedHasBadge = selected?.applicant?.kyc_status === "approved";

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Identity & Badge Review"
        title="Verification Management"
        description="Approve, reject, request additional details, or revoke Student, Graduate, Business, Service Provider, and Blogger identity verifications."
        actions={
          <Link
            href="/admin-portal/role-verification"
            className="rounded-xl bg-[#1D9D21] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#177e1a]"
          >
            Role &amp; Agent Applications →
          </Link>
        }
      />

      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search requests by name, @username, email, matric number, category, ID type, or note…"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-[#1D9D21] focus:bg-white"
            />
          </div>
          <span className="shrink-0 self-start rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-[#177e1a] sm:self-auto">
            {filteredRequests.length} matching {filteredRequests.length === 1 ? "request" : "requests"}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { k: "all", l: "All Requests" },
            { k: "pending", l: "Pending" },
            { k: "under_review", l: "Under Review" },
            { k: "info_requested", l: "Info Requested" },
            { k: "approved", l: "Approved" },
            { k: "rejected", l: "Rejected" },
            { k: "revoked", l: "Revoked" },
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
      </div>

      {loading ? (
        <AdminLoadingSkeleton rows={5} />
      ) : error ? (
        <AdminErrorCard error={error} onRetry={() => reload()} />
      ) : filteredRequests.length === 0 ? (
        <AdminEmptyState
          title="No verification requests"
          description={
            searchQuery.trim()
              ? `No verification requests matched "${searchQuery.trim()}".`
              : "No submissions match the selected status."
          }
        />
      ) : (
        <div className="space-y-3">
          {filteredRequests.map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="min-w-0 flex-1 space-y-1 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold text-slate-900">
                    {r.applicant?.full_name || "MOUAU Applicant"}
                  </p>
                  <AdminStatusBadge status={r.status} />
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                    Applied for: {r.category}
                  </span>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                      r.applicant?.kyc_status === "approved"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-slate-200 bg-slate-50 text-slate-500"
                    }`}
                  >
                    {r.applicant?.kyc_status === "approved"
                      ? "Verification Badge: Granted"
                      : "Verification Badge: Not Granted"}
                  </span>
                  {r.applicant_type && (
                    <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                      {r.applicant_type === "student" ? "Student" : "Non-Student"}
                    </span>
                  )}
                  {r.id_document_type && (
                    <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                      {r.id_document_type}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  @{r.applicant?.username || "none"} · {r.applicant?.email || r.user_id}
                  {r.applicant?.matric_number ? ` · Matric: ${r.applicant.matric_number}` : ""}
                </p>
                <p className="rounded-xl bg-slate-50 p-2.5 text-slate-700">{r.supporting_info}</p>
                {(r.id_document_signed_url ||
                  r.liveness_nod_signed_url ||
                  r.liveness_mouth_signed_url ||
                  r.liveness_smile_signed_url ||
                  r.face_photo_signed_url) && (
                  <div className="grid gap-2.5 pt-1 sm:grid-cols-2 lg:grid-cols-4">
                    {r.id_document_signed_url && (
                      <a
                        href={r.id_document_signed_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group block overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                      >
                        <p className="border-b border-slate-200 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
                          {r.id_document_type || "ID Document"}
                        </p>
                        <img
                          src={r.id_document_signed_url}
                          alt={r.id_document_type || "ID document"}
                          className="h-36 w-full object-cover transition group-hover:scale-[1.02]"
                        />
                      </a>
                    )}
                    {r.liveness_nod_signed_url && (
                      <a
                        href={r.liveness_nod_signed_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group block overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                      >
                        <p className="border-b border-slate-200 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
                          Face 1: Nod Head
                        </p>
                        <img
                          src={r.liveness_nod_signed_url}
                          alt="Face liveness nod"
                          className="h-36 w-full object-cover transition group-hover:scale-[1.02]"
                        />
                      </a>
                    )}
                    {r.liveness_mouth_signed_url && (
                      <a
                        href={r.liveness_mouth_signed_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group block overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                      >
                        <p className="border-b border-slate-200 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
                          Face 2: Open Mouth
                        </p>
                        <img
                          src={r.liveness_mouth_signed_url}
                          alt="Face liveness open mouth"
                          className="h-36 w-full object-cover transition group-hover:scale-[1.02]"
                        />
                      </a>
                    )}
                    {(r.liveness_smile_signed_url || r.face_photo_signed_url) && (
                      <a
                        href={r.liveness_smile_signed_url || r.face_photo_signed_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group block overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                      >
                        <p className="border-b border-slate-200 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
                          {r.liveness_smile_signed_url ? "Face 3: Smile" : "Live Face Selfie"}
                        </p>
                        <img
                          src={r.liveness_smile_signed_url || r.face_photo_signed_url}
                          alt="Face liveness smile"
                          className="h-36 w-full object-cover transition group-hover:scale-[1.02]"
                        />
                      </a>
                    )}
                  </div>
                )}
                {r.reviewer_notes && (
                  <p className="text-[11px] font-medium text-[#177e1a]">Reviewer note: {r.reviewer_notes}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelected(r);
                  const hasBadge = r.applicant?.kyc_status === "approved";
                  setAction(
                    r.status === "approved"
                      ? hasBadge
                        ? "revoke_badge"
                        : "grant_badge"
                      : "approve_category"
                  );
                  setNotes(r.reviewer_notes || "");
                  setFeedback("");
                }}
                className="rounded-xl bg-[#1D9D21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#177e1a]"
              >
                Review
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
              Review Verification — {selected.applicant?.full_name || selected.category}
            </h2>
            <form onSubmit={handleDecision} className="mt-4 space-y-3 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
                <p>
                  <strong>Verify for:</strong> {selected.category}
                </p>
                <p className="mt-0.5">
                  <strong>Verification Badge:</strong>{" "}
                  {selectedHasBadge ? (
                    <span className="font-semibold text-[#177e1a]">Granted</span>
                  ) : (
                    <span className="text-slate-500">Not Granted</span>
                  )}
                </p>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Decision</label>
                <select
                  value={action}
                  onChange={(e) => setAction(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900"
                >
                  <option value="approve_category">
                    Verify for {selected.category} (No Verification Badge)
                  </option>
                  <option value="approve_with_badge">
                    Verify for {selected.category} + Grant Verification Badge
                  </option>
                  {selected.status === "approved" && !selectedHasBadge && (
                    <option value="grant_badge">
                      Grant Verification Badge Only
                    </option>
                  )}
                  {selectedHasBadge && (
                    <option value="revoke_badge">
                      Remove Verification Badge Only (Keep {selected.category})
                    </option>
                  )}
                  <option value="under_review">Mark Under Review</option>
                  <option value="request_info">Request More Information</option>
                  <option value="reject">Reject Verification</option>
                  <option value="revoke">Revoke All Verification</option>
                </select>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  Verifying for {selected.category} approves them without granting the sitewide Verification Badge unless you explicitly pick{" "}
                  <strong>+ Grant Verification Badge</strong>.
                </p>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Reviewer Notes {action === "revoke" || action === "reject" ? "(Required)" : "(Optional)"}
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Provide feedback or justification sent to user…"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              {feedback && <p className="rounded-lg bg-rose-50 px-3 py-2 text-rose-700">{feedback}</p>}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#1D9D21] px-4 py-2 font-semibold text-white hover:bg-[#177e1a]"
                >
                  {submitting ? "Saving…" : "Submit Decision"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
