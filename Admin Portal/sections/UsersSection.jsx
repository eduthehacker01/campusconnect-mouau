"use client";

import { useMemo, useRef, useState } from "react";
import { useAdminPortal } from "@admin/components/AdminAuthGate";
import {
  AdminEmptyState,
  AdminErrorCard,
  AdminLoadingSkeleton,
  AdminSectionHeader,
  AdminStatusBadge,
  useAdminApi,
} from "@admin/components/AdminUiPrimitives";
import { MODERATION_REASONS } from "@admin/constants/contentRegistry";
import { SearchIcon } from "@/components/ui/Icons";

export function UsersSection({ defaultStatusFilter = "all" }) {
  const { accessToken, can } = useAdminPortal();
  const [statusFilter, setStatusFilter] = useState(defaultStatusFilter);
  const [sortBy, setSortBy] = useState("newest");
  const [accountType, setAccountType] = useState("all");
  const [search, setSearch] = useState("");
  const [queryTerm, setQueryTerm] = useState("");

  // Fetch the full list once so switching sort, real/demo, status, and search is instant (< 5ms)
  const { data, loading, error, reload, mutate } = useAdminApi("/api/admin/users");

  const [selectedUserId, setSelectedUserId] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [detailError, setDetailError] = useState("");
  const detailCacheRef = useRef(new Map());
  const activeInspectIdRef = useRef(null);

  const [actionType, setActionType] = useState("warn");
  const [actionReason, setActionReason] = useState(MODERATION_REASONS[0]);
  const [actionNotes, setActionNotes] = useState("");
  const [durationHours, setDurationHours] = useState(48);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const allUsers = Array.isArray(data?.users) ? data.users : [];

  const openInspector = async (uOrId, forceRefresh = false) => {
    const rowUser =
      typeof uOrId === "object" && uOrId !== null
        ? uOrId
        : allUsers.find((item) => item.id === uOrId) || null;
    const uid = typeof uOrId === "string" ? uOrId : rowUser?.id;
    if (!uid) return;

    activeInspectIdRef.current = uid;
    setSelectedUserId(uid);
    setDetailError("");
    setFeedback({ type: "", text: "" });
    setDeleteConfirm("");
    setActionNotes("");
    setDurationHours(data?.defaultSuspensionHours || 48);

    const cached = !forceRefresh ? detailCacheRef.current.get(uid) : null;
    if (cached) {
      setDetailData(cached);
      setDetailLoading(false);
    } else if (rowUser) {
      setDetailData({
        ok: true,
        user: rowUser,
        warnings: [],
        reports: [],
        moderationHistory: [],
        verificationRequests: [],
        appeals: [],
        publishedContent: {
          posts: [],
          marketplace: [],
          events: [],
          jobs: [],
          ads: [],
        },
        isPartial: true,
      });
      setDetailLoading(true);
    } else {
      setDetailData(null);
      setDetailLoading(true);
    }

    try {
      const res = await fetch(`/api/admin/users?userId=${encodeURIComponent(uid)}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      });
      const json = await res.json().catch(() => null);
      if (activeInspectIdRef.current !== uid) return;
      if (res.ok && json?.ok) {
        detailCacheRef.current.set(uid, json);
        setDetailData(json);
        setDurationHours(data?.defaultSuspensionHours || 48);
      } else if (!rowUser && !cached) {
        setDetailError(json?.error || "Could not load user record.");
      }
    } catch {
      if (activeInspectIdRef.current === uid && !rowUser && !cached) {
        setDetailError("Network error while loading user record.");
      }
    } finally {
      if (activeInspectIdRef.current === uid) {
        setDetailLoading(false);
      }
    }
  };

  const handleAction = async (e) => {
    e.preventDefault();
    if (!selectedUserId) return;
    setSubmitting(true);
    setFeedback({ type: "", text: "" });
    const res = await mutate("/api/admin/users", {
      method: "PATCH",
      body: {
        userId: selectedUserId,
        action: actionType,
        reason: actionReason,
        notes: actionNotes,
        durationHours,
        confirmation: deleteConfirm,
      },
    });
    setSubmitting(false);
    if (!res.ok) {
      return setFeedback({ type: "error", text: res.error });
    }
    setFeedback({ type: "ok", text: res.data?.message || "Action completed." });
    setDeleteConfirm("");
    await Promise.all([reload(), openInspector(selectedUserId, true)]);
  };
  const users = useMemo(() => {
    const q = (search || queryTerm).trim().toLowerCase();
    const isDemoEmail = (email) => {
      const e = (email || "").toLowerCase();
      return e.endsWith("@demo.mouauconnect.test") || e.includes("@example.");
    };

    const filtered = allUsers.filter((u) => {
      const status = (u.account_status || "active").toLowerCase();
      if (statusFilter !== "all" && status !== statusFilter) return false;
      if (accountType === "real" && isDemoEmail(u.email)) return false;
      if (accountType === "demo" && !isDemoEmail(u.email)) return false;
      if (q) {
        const hay = `${u.full_name || ""} ${u.username || ""} ${u.email || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortBy === "oldest") {
        return Date.parse(a.created_at || 0) - Date.parse(b.created_at || 0);
      }
      if (sortBy === "alpha_asc") {
        return (a.full_name || a.email || "").localeCompare(b.full_name || b.email || "");
      }
      if (sortBy === "alpha_desc") {
        return (b.full_name || b.email || "").localeCompare(a.full_name || a.email || "");
      }
      return Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0);
    });
    return sorted;
  }, [allUsers, statusFilter, accountType, search, queryTerm, sortBy]);

  const totalCount = users.length;
  const canModerate = can("users:warn_suspend");
  const isSuper = can("users:ban");

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="User Governance"
        title={
          statusFilter === "active"
            ? "Active Users"
            : statusFilter === "suspended"
            ? "Suspended Accounts"
            : statusFilter === "banned"
            ? "Permanently Banned Users"
            : "All Registered Users"
        }
        description="Inspect profiles, warnings, reports received, published content, and apply server-enforced suspensions, bans, or deletions."
      />

      {/* Search & Filter Controls */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setQueryTerm(search.trim());
            }}
            className="flex flex-1 flex-wrap items-center gap-2 min-w-[240px]"
          >
            <div className="relative flex-1 min-w-[200px]">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, @username, or email…"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-[#1D9D21] focus:bg-white"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[#1D9D21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#177e1a]"
            >
              Search
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {[
              { k: "all", l: "All" },
              { k: "active", l: "Active" },
              { k: "suspended", l: "Suspended" },
              { k: "banned", l: "Banned" },
            ].map((t) => (
              <button
                key={t.k}
                type="button"
                onClick={() => setStatusFilter(t.k)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  statusFilter === t.k
                    ? "bg-[#1D9D21] text-white"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {t.l}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="admin-users-sort" className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Sort
            </label>
            <select
              id="admin-users-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-[#1D9D21] focus:bg-white"
            >
              <option value="newest">Account Created: Newest First</option>
              <option value="oldest">Account Created: Oldest First</option>
              <option value="alpha_asc">Alphabetical: A → Z</option>
              <option value="alpha_desc">Alphabetical: Z → A</option>
            </select>

            <label htmlFor="admin-users-type" className="ml-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Accounts
            </label>
            <select
              id="admin-users-type"
              value={accountType}
              onChange={(e) => setAccountType(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-[#1D9D21] focus:bg-white"
            >
              <option value="all">All Accounts</option>
              <option value="real">Real Users Only</option>
              <option value="demo">Demo / Bot Accounts</option>
            </select>
          </div>

          <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-[#1D9D21] ring-1 ring-inset ring-emerald-200">
            {loading ? "Counting…" : `${totalCount} matching ${totalCount === 1 ? "person" : "people"}`}
          </span>
        </div>
      </div>

      {loading ? (
        <AdminLoadingSkeleton rows={6} />
      ) : error ? (
        <AdminErrorCard error={error} onRetry={() => reload()} />
      ) : users.length === 0 ? (
        <AdminEmptyState title="No matching user accounts" description="Try clearing the search query or changing status filter." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role / Category</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Reports</th>
                <th className="px-4 py-3">Verified</th>
                <th className="px-4 py-3">Joined</th>
                <th className="px-4 py-3 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/80">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{u.full_name || "MOUAU Member"}</p>
                    <p className="text-[11px] text-slate-500">
                      {u.username ? `@${u.username} · ` : ""}
                      {u.email || u.id.slice(0, 8)}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {u.admin_role ? (
                      <AdminStatusBadge status={u.admin_role} />
                    ) : (
                      u.account_category || u.role || "Member"
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <AdminStatusBadge status={u.account_status} />
                  </td>
                  <td className="px-4 py-3">
                    {u.qualifyingReports > 0 ? (
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          u.reportSeverity?.tone === "rose"
                            ? "bg-rose-600 text-white"
                            : u.reportSeverity?.tone === "orange"
                            ? "bg-orange-100 text-orange-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {u.qualifyingReports} qualifying
                      </span>
                    ) : (
                      <span className="text-slate-400">0</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <AdminStatusBadge status={u.kyc_status || "unverified"} />
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {u.created_at ? (
                      <div>
                        <div>{new Date(u.created_at).toLocaleDateString()}</div>
                        <div className="text-[11px] text-slate-400">
                          {new Date(u.created_at).toLocaleTimeString(undefined, {
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </div>
                      </div>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openInspector(u)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* User Inspector & Enforcement Modal */}
      {selectedUserId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            activeInspectIdRef.current = null;
            setSelectedUserId(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6"
          >
            {detailError && !detailData ? (
              <div className="space-y-3 py-6 text-center text-xs">
                <p className="font-medium text-rose-600">{detailError}</p>
                <button
                  type="button"
                  onClick={() => openInspector(selectedUserId, true)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Retry
                </button>
              </div>
            ) : !detailData ? (
              <p className="py-8 text-center text-xs text-slate-500">Loading user record…</p>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-slate-900">
                        {detailData.user.full_name}
                      </h2>
                      <AdminStatusBadge status={detailData.user.account_status} />
                      <AdminStatusBadge status={detailData.user.kyc_status || "unverified"} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      @{detailData.user.username || "none"} · {detailData.user.email || "No email"} · ID: {detailData.user.id}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      activeInspectIdRef.current = null;
                      setSelectedUserId(null);
                    }}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Close
                  </button>
                </div>

                {/* User Details & Counts */}
                <div className="grid gap-3 sm:grid-cols-4 text-xs">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Registered</p>
                    <p className="mt-1 font-semibold text-slate-900">
                      {detailData.user.created_at
                        ? new Date(detailData.user.created_at).toLocaleString(undefined, {
                            year: "numeric",
                            month: "numeric",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })
                        : "—"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Qualifying Reports</p>
                    <p className="mt-1 font-semibold text-slate-900">
                      {detailData.user.qualifyingReports ?? 0}
                      {detailData.user.reportSeverity?.label
                        ? ` (${detailData.user.reportSeverity.label})`
                        : ""}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Warnings Received</p>
                    <p className="mt-1 font-semibold text-slate-900">
                      {detailData.isPartial && detailLoading ? "…" : detailData.warnings.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Published Items</p>
                    <p className="mt-1 font-semibold text-slate-900">
                      {detailData.isPartial && detailLoading
                        ? "…"
                        : detailData.publishedContent.posts.length +
                          detailData.publishedContent.marketplace.length +
                          detailData.publishedContent.events.length +
                          detailData.publishedContent.jobs.length}
                    </p>
                  </div>
                </div>

                {detailData.user.account_status === "suspended" && detailData.user.suspended_until && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <p className="font-bold">Temporary Suspension Active</p>
                    <p>Reason: {detailData.user.suspension_reason || "—"}</p>
                    <p>Expires: {new Date(detailData.user.suspended_until).toLocaleString()}</p>
                  </div>
                )}

                {detailData.user.account_status === "banned" && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
                    <p className="font-bold">Permanently Banned</p>
                    <p>Reason: {detailData.user.ban_reason || "—"}</p>
                    {detailData.user.banned_at && (
                      <p>Banned At: {new Date(detailData.user.banned_at).toLocaleString()}</p>
                    )}
                  </div>
                )}

                {/* Quick 1-Click Verification Control */}
                {canModerate && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                    <div>
                      {Array.isArray(detailData.user.approved_roles) &&
                        detailData.user.approved_roles.length > 0 && (
                          <p className="mb-1.5 text-[11px] text-emerald-900">
                            <span className="font-bold uppercase tracking-wider">Verified For: </span>
                            <span className="font-medium">
                              {detailData.user.approved_roles
                                .map((r) => String(r).replace(/_/g, " "))
                                .join(", ")}
                            </span>
                          </p>
                        )}
                      <p className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                        Verification Badge
                      </p>
                      <p className="mt-0.5 text-xs text-emerald-800">
                        Current badge status:{" "}
                        <span className="font-semibold">
                          {detailData.user.kyc_status === "approved"
                            ? "Granted"
                            : detailData.user.kyc_status || "Not Granted"}
                        </span>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {detailData.user.kyc_status !== "approved" ? (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={async () => {
                            setSubmitting(true);
                            setFeedback({ type: "", text: "" });
                            const res = await mutate("/api/admin/users", {
                              method: "PATCH",
                              body: {
                                userId: selectedUserId,
                                action: "verify_user",
                                reason: "Verification Badge granted from Admin Portal",
                              },
                            });
                            setSubmitting(false);
                            if (!res.ok) return setFeedback({ type: "error", text: res.error });
                            setFeedback({ type: "ok", text: res.data?.message || "Verification badge granted." });
                            await Promise.all([reload(), openInspector(selectedUserId, true)]);
                          }}
                          className="rounded-xl bg-[#1D9D21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#177e1a] disabled:opacity-60"
                        >
                          {submitting ? "Updating…" : "Grant Verification Badge"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={async () => {
                            setSubmitting(true);
                            setFeedback({ type: "", text: "" });
                            const res = await mutate("/api/admin/users", {
                              method: "PATCH",
                              body: {
                                userId: selectedUserId,
                                action: "unverify_user",
                                reason: "Verification Badge removed from Admin Portal",
                              },
                            });
                            setSubmitting(false);
                            if (!res.ok) return setFeedback({ type: "error", text: res.error });
                            setFeedback({ type: "ok", text: res.data?.message || "Verification badge removed." });
                            await Promise.all([reload(), openInspector(selectedUserId, true)]);
                          }}
                          className="rounded-xl border border-rose-300 bg-white px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                        >
                          {submitting ? "Updating…" : "Remove Verification Badge"}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Enforcement Action Form (Moderators & Super Admins) */}
                {canModerate && (
                  <form onSubmit={handleAction} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Enforcement Actions
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">Action</label>
                        <select
                          value={actionType}
                          onChange={(e) => setActionType(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                        >
                          <option value="warn">Issue Warning</option>
                          <option value="suspend">Temporary Suspend (48h default)</option>
                          {detailData.user.account_status === "suspended" && (
                            <option value="lift_suspension">Lift Suspension Early</option>
                          )}
                          {isSuper && <option value="ban">Permanent Ban (Super Admin)</option>}
                          {isSuper && detailData.user.account_status === "banned" && (
                            <option value="restore_ban">Restore Banned Account (Super Admin)</option>
                          )}
                          {isSuper && <option value="delete_account">Permanently Delete Account (Super Admin)</option>}
                        </select>
                      </div>

                      {actionType === "suspend" && (
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Suspension Hours
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={720}
                            value={durationHours}
                            onChange={(e) => setDurationHours(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                          />
                        </div>
                      )}

                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">Reason</label>
                        <select
                          value={actionReason}
                          onChange={(e) => setActionReason(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                        >
                          {MODERATION_REASONS.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Explanation / Audit Reason {actionType === "delete_account" ? "(Required)" : "(Optional)"}
                      </label>
                      <input
                        type="text"
                        maxLength={500}
                        value={actionNotes}
                        onChange={(e) => setActionNotes(e.target.value)}
                        placeholder="Provide explanation for logs and user notification…"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                      />
                    </div>

                    {actionType === "delete_account" && (
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-rose-700">
                          Type DELETE to confirm permanent account deletion (preserves payment &amp; audit evidence):
                        </label>
                        <input
                          type="text"
                          value={deleteConfirm}
                          onChange={(e) => setDeleteConfirm(e.target.value)}
                          placeholder="DELETE"
                          className="w-full rounded-xl border border-rose-300 bg-white px-3 py-2 text-xs text-slate-900"
                        />
                      </div>
                    )}

                    {feedback.text && (
                      <div
                        className={`rounded-xl px-3 py-2 text-xs font-medium ${
                          feedback.type === "error"
                            ? "bg-rose-50 text-rose-700"
                            : "bg-emerald-50 text-emerald-800"
                        }`}
                      >
                        {feedback.text}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className={`rounded-xl px-4 py-2 text-xs font-semibold text-white ${
                        actionType === "ban" || actionType === "delete_account"
                          ? "bg-rose-600 hover:bg-rose-700"
                          : "bg-[#1D9D21] hover:bg-[#177e1a]"
                      }`}
                    >
                      {submitting ? "Processing…" : "Confirm Action"}
                    </button>
                  </form>
                )}

                {/* History lists */}
                <div className="grid gap-4 sm:grid-cols-2 text-xs">
                  <div className="rounded-xl border border-slate-200 p-3">
                    <p className="font-bold text-slate-900">Warnings History ({detailData.warnings.length})</p>
                    <div className="mt-2 max-h-40 space-y-2 overflow-y-auto">
                      {detailData.isPartial && detailLoading ? (
                        <p className="text-slate-400">Syncing history…</p>
                      ) : detailData.warnings.length === 0 ? (
                        <p className="text-slate-400">No warnings recorded.</p>
                      ) : (
                        detailData.warnings.map((w) => (
                          <div key={w.id} className="rounded-lg bg-slate-50 p-2">
                            <p className="font-semibold text-slate-800">{w.reason}</p>
                            {w.notes && <p className="text-slate-500">{w.notes}</p>}
                            <p className="text-[10px] text-slate-400">{new Date(w.created_at).toLocaleString()}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3">
                    <p className="font-bold text-slate-900">Moderation Log ({detailData.moderationHistory.length})</p>
                    <div className="mt-2 max-h-40 space-y-2 overflow-y-auto">
                      {detailData.isPartial && detailLoading ? (
                        <p className="text-slate-400">Syncing history…</p>
                      ) : detailData.moderationHistory.length === 0 ? (
                        <p className="text-slate-400">No admin actions against this account.</p>
                      ) : (
                        detailData.moderationHistory.map((h) => (
                          <div key={h.id} className="rounded-lg bg-slate-50 p-2">
                            <p className="font-semibold text-slate-800">{h.action.replace(/_/g, " ")}</p>
                            {h.reason && <p className="text-slate-500">{h.reason}</p>}
                            <p className="text-[10px] text-slate-400">{new Date(h.created_at).toLocaleString()}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
