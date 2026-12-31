"use client";

import { useMemo, useState } from "react";
import {
  AdminEmptyState,
  AdminErrorCard,
  AdminLoadingSkeleton,
  AdminSectionHeader,
  AdminStatusBadge,
  useAdminApi,
} from "@admin/components/AdminUiPrimitives";
import { useAdminPortal } from "@admin/components/AdminAuthGate";
import { PROFESSIONAL_ROLE_OPTIONS } from "@/lib/constants/accountCategories";

const ROLE_OPTIONS = PROFESSIONAL_ROLE_OPTIONS.filter((r) => r.supportsApplication);

export function RoleVerificationSection() {
  const { can } = useAdminPortal();
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("pending");
  const [searchQuery, setSearchQuery] = useState("");
  const [noteById, setNoteById] = useState({});
  const [grantBadgeById, setGrantBadgeById] = useState({});
  const [busyId, setBusyId] = useState("");
  const [feedback, setFeedback] = useState("");
  const [actionError, setActionError] = useState("");

  const apiUrl = useMemo(() => {
    const params = new URLSearchParams();
    if (roleFilter !== "all") params.set("role", roleFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (searchQuery.trim()) params.set("search", searchQuery.trim());
    return `/api/admin/role-applications?${params.toString()}`;
  }, [roleFilter, statusFilter, searchQuery]);

  const { data, loading, error, reload, mutate } = useAdminApi(apiUrl);

  const canManage = Boolean(data?.canManage ?? can("roles:verify_manage"));
  const applications = Array.isArray(data?.applications) ? data.applications : [];
  const history = Array.isArray(data?.history) ? data.history : [];

  const handleAction = async (app, action) => {
    setFeedback("");
    setActionError("");
    const notes = (noteById[app.id] || "").trim();
    if ((action === "reject" || action === "suspend" || action === "request_info") && notes.length < 4) {
      setActionError("Please enter a clear reason or instructions (minimum 4 characters) before proceeding.");
      return;
    }

    const grantVerificationBadge = Boolean(grantBadgeById[app.id]);
    setBusyId(`${app.id}:${action}`);
    const res = await mutate("/api/admin/role-applications", {
      method: "PATCH",
      body: {
        requestId: app.id,
        userId: app.user_id,
        targetRole: app.target_role,
        action,
        notes,
        grantVerificationBadge,
      },
    });
    setBusyId("");

    if (!res.ok) {
      setActionError(res.error || "Could not update role application.");
      return;
    }

    setFeedback(`Updated ${app.role_label} application status (${action.replace(/_/g, " ")}).`);
    setNoteById((prev) => ({ ...prev, [app.id]: "" }));
    setGrantBadgeById((prev) => ({ ...prev, [app.id]: false }));
    await reload();
  };

  const headerBlock = (
    <AdminSectionHeader
      eyebrow="Role & Permission Control"
      title="Role & Verification Management"
      description="Review Accommodation Agent, Property Owner / Landlord, Business Owner, Service Provider, Employer, and Blogger applications. Only Super Admins or explicitly authorised admins can approve, reject, suspend, or restore role privileges."
      actions={
        <button
          type="button"
          onClick={() => reload()}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Refresh
        </button>
      }
    />
  );

  if (loading && !data) {
    return (
      <div className="space-y-5">
        {headerBlock}
        <AdminLoadingSkeleton rows={6} />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="space-y-5">
        {headerBlock}
        <AdminErrorCard error={error} onRetry={reload} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {headerBlock}

      {!canManage && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <strong>Restricted Access:</strong> You are viewing this queue in read-only mode. Only Super Admins or administrators explicitly granted <code className="font-mono">roles:verify_manage</code> can approve, reject, suspend, or restore role permissions.
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-4">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
            Search Applicant, Agency, Location, or Role
          </label>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Name, @username, email, hostel/agency, location…"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-[#1D9D21] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
            Filter by Role
          </label>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-[#1D9D21] focus:bg-white focus:outline-none"
          >
            <option value="all">All Roles</option>
            {ROLE_OPTIONS.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
            Filter by Status
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-[#1D9D21] focus:bg-white focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending Review</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="suspended">Suspended</option>
            <option value="info_requested">More Info Requested</option>
          </select>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      {actionError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
          {actionError}
        </div>
      )}

      {/* Applications Queue */}
      {applications.length === 0 ? (
        <AdminEmptyState
          title="No role applications match these filters"
          description="Submitted Accommodation Agent, Property Owner, Business, Service, Employer, and Blogger verification requests appear here."
        />
      ) : (
        <div className="space-y-4">
          {applications.map((app) => {
            const appData = app.application_data || {};
            const applicant = app.applicant || {};
            const approvedList = Array.isArray(applicant.approved_roles)
              ? applicant.approved_roles
              : [];
            const isRoleCurrentlyApproved = approvedList.includes(app.target_role);
            const currentRoleState =
              applicant.role_statuses?.[app.target_role] || app.status;

            return (
              <div
                key={app.id}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-bold text-slate-900">
                        {applicant.full_name || appData.full_name || "Applicant"}
                      </h2>
                      <span className="text-xs text-slate-500">
                        @{applicant.username || "unknown"}
                      </span>
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                        Verify for: {app.role_label}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                          applicant.kyc_status === "approved"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : "border-slate-200 bg-slate-50 text-slate-500"
                        }`}
                      >
                        {applicant.kyc_status === "approved"
                          ? "Verification Badge: Granted"
                          : "Verification Badge: Not Granted"}
                      </span>
                      <AdminStatusBadge status={currentRoleState} />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {applicant.email || "No email"} · Student Status:{" "}
                      <strong className="text-slate-700">
                        {applicant.student_status || "Unknown"}
                      </strong>{" "}
                      · Submitted {new Date(app.created_at).toLocaleString()}
                    </p>
                  </div>

                  {approvedList.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {approvedList.map((rKey) => (
                        <span
                          key={rKey}
                          className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-700"
                        >
                          Active: {rKey.replace(/_/g, " ")}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Applicant Metadata */}
                <div className="grid gap-2.5 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs sm:grid-cols-4">
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-slate-400">
                      Contact Phone
                    </p>
                    <p className="mt-0.5 font-medium text-slate-800">
                      {appData.phone_number || "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-slate-400">
                      Agency / Property
                    </p>
                    <p className="mt-0.5 font-medium text-slate-800">
                      {appData.agency_name || "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-slate-400">
                      Operating Location
                    </p>
                    <p className="mt-0.5 font-medium text-slate-800">
                      {appData.operating_location || "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-slate-400">
                      Experience / Declaration
                    </p>
                    <p className="mt-0.5 font-medium text-slate-800">
                      {appData.years_experience || "N/A"} ·{" "}
                      {appData.authorized_confirmed ? "Authorised ✓" : "Declared"}
                    </p>
                  </div>
                </div>

                <div className="text-xs leading-relaxed text-slate-700">
                  <span className="font-semibold text-slate-900">Activities / Proof Summary: </span>
                  {appData.description || app.supporting_info || "—"}
                </div>

                {(app.reviewer_notes || app.suspension_reason) && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                    <strong>Recorded Decision / Suspension Reason:</strong>{" "}
                    {app.suspension_reason || app.reviewer_notes}
                  </div>
                )}

                {/* Private Supporting Documents (Signed URLs only for authorised admins) */}
                {Array.isArray(app.signed_docs) && app.signed_docs.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-600">
                      Private Supporting Documents (Expires in 15 mins):
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {app.signed_docs.map((doc, idx) => (
                        <a
                          key={doc.path}
                          href={doc.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#177e1a] hover:bg-emerald-50"
                        >
                          <span>
                            {doc.isPdf ? "View PDF" : "View Document"} #{idx + 1} ↗
                          </span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Administrative Actions */}
                {canManage && (
                  <div className="space-y-2.5 border-t border-slate-100 pt-3">
                    {!isRoleCurrentlyApproved &&
                      currentRoleState !== "suspended" &&
                      applicant.kyc_status !== "approved" && (
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                          <input
                            type="checkbox"
                            checked={Boolean(grantBadgeById[app.id])}
                            onChange={(e) =>
                              setGrantBadgeById((prev) => ({
                                ...prev,
                                [app.id]: e.target.checked,
                              }))
                            }
                            className="h-3.5 w-3.5 rounded border-slate-300 text-[#1D9D21] focus:ring-[#1D9D21]"
                          />
                          <span>
                            Also grant <strong>Verification Badge</strong> (optional — leave unchecked to verify for {app.role_label} only)
                          </span>
                        </label>
                      )}
                    <input
                      type="text"
                      value={noteById[app.id] || ""}
                      onChange={(e) =>
                        setNoteById((prev) => ({
                          ...prev,
                          [app.id]: e.target.value,
                        }))
                      }
                      placeholder="Decision notes / rejection or suspension reason…"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-[#1D9D21] focus:bg-white focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-2">
                      {!isRoleCurrentlyApproved && currentRoleState !== "suspended" && (
                        <button
                          type="button"
                          disabled={Boolean(busyId)}
                          onClick={() => handleAction(app, "approve")}
                          className="rounded-xl bg-[#1D9D21] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#177e1a] disabled:opacity-50"
                        >
                          {busyId === `${app.id}:approve`
                            ? "Approving…"
                            : grantBadgeById[app.id]
                            ? `Verify for ${app.role_label} + Badge`
                            : `Verify for ${app.role_label} Only`}
                        </button>
                      )}

                      {currentRoleState === "suspended" && (
                        <button
                          type="button"
                          disabled={Boolean(busyId)}
                          onClick={() => handleAction(app, "restore")}
                          className="rounded-xl bg-[#1D9D21] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#177e1a] disabled:opacity-50"
                        >
                          {busyId === `${app.id}:restore` ? "Restoring…" : "Restore Suspended Role"}
                        </button>
                      )}

                      {isRoleCurrentlyApproved && (
                        <button
                          type="button"
                          disabled={Boolean(busyId)}
                          onClick={() => handleAction(app, "suspend")}
                          className="rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-1.5 text-xs font-semibold text-orange-800 hover:bg-orange-100 disabled:opacity-50"
                        >
                          {busyId === `${app.id}:suspend` ? "Suspending…" : "Suspend Role"}
                        </button>
                      )}

                      {!isRoleCurrentlyApproved && currentRoleState !== "suspended" && (
                        <>
                          <button
                            type="button"
                            disabled={Boolean(busyId)}
                            onClick={() => handleAction(app, "request_info")}
                            className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                          >
                            Request More Info
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busyId)}
                            onClick={() => handleAction(app, "reject")}
                            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                          >
                            {busyId === `${app.id}:reject` ? "Rejecting…" : "Reject Application"}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Role Audit History */}
      {history.length > 0 && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900">
            Recent Role Verification Activity History
          </h2>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">When</th>
                  <th className="px-3 py-2">Action</th>
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2">Admin Role</th>
                  <th className="px-3 py-2">Reason / Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.slice(0, 20).map((log) => (
                  <tr key={log.id}>
                    <td className="px-3 py-2 whitespace-nowrap text-slate-500">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="px-3 py-2 font-semibold text-slate-900">
                      {String(log.action || "").replace(/_/g, " ")}
                    </td>
                    <td className="px-3 py-2 text-slate-700">
                      {log.metadata?.role_label || log.metadata?.target_role || "—"}
                    </td>
                    <td className="px-3 py-2 uppercase text-[10px] font-semibold text-slate-600">
                      {log.admin_role}
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {log.reason || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
