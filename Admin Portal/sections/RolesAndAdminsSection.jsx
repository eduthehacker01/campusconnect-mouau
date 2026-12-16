"use client";

import { useState } from "react";
import {
  AdminErrorCard,
  AdminLoadingSkeleton,
  AdminSectionHeader,
  AdminStatusBadge,
  useAdminApi,
} from "@admin/components/AdminUiPrimitives";

export function RolesAndAdminsSection({ showMatrixFocus = false }) {
  const { data, loading, error, reload, mutate } = useAdminApi("/api/admin/roles");
  const [identifier, setIdentifier] = useState("");
  const [role, setRole] = useState("moderator");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  if (loading) return <AdminLoadingSkeleton rows={5} />;
  if (error) return <AdminErrorCard error={error} onRetry={() => reload()} />;

  const admins = Array.isArray(data?.admins) ? data.admins : [];
  const roleMeta = data?.roleMeta || {};
  const rolePermissions = data?.rolePermissions || {};

  const handleAssign = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: "", text: "" });
    const res = await mutate("/api/admin/roles", {
      method: "PATCH",
      body: { identifier, role, reason },
    });
    setSaving(false);
    if (!res.ok) return setFeedback({ type: "error", text: res.error });
    setIdentifier("");
    setReason("");
    setFeedback({ type: "ok", text: res.data?.message || "Administrator role updated." });
    await reload();
  };

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Super Admin Access Control"
        title={showMatrixFocus ? "Roles & Permissions Matrix" : "Admin Users & Provisioning"}
        description="Assign, change, or revoke Super Admin, Moderator, and Support Admin access. The last active Super Admin is protected from accidental demotion or removal."
      />

      {/* Provision / Update Form */}
      <form
        onSubmit={handleAssign}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
          Assign or Modify Administrator Role
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            type="text"
            required
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="User email, @username, or UUID"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
          >
            <option value="super_admin">Super Admin</option>
            <option value="moderator">Moderator</option>
            <option value="support_admin">Support Admin</option>
            <option value="revoke">Revoke Admin Access</option>
          </select>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Audit reason (optional)"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
          />
        </div>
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
          disabled={saving}
          className="rounded-xl bg-[#1D9D21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#177e1a]"
        >
          {saving ? "Saving…" : "Update Administrator Role"}
        </button>
      </form>

      {/* Active Admin Accounts */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
          <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Administrator</th>
              <th className="px-4 py-3">Assigned Role</th>
              <th className="px-4 py-3">Account Status</th>
              <th className="px-4 py-3">User ID</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {admins.map((a) => (
              <tr key={a.id}>
                <td className="px-4 py-3">
                  <p className="font-semibold text-slate-900">{a.full_name || "Admin"}</p>
                  <p className="text-[11px] text-slate-500">
                    {a.username ? `@${a.username} · ` : ""}
                    {a.email || "—"}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <AdminStatusBadge status={a.admin_role || (a.is_admin ? "moderator" : "none")} />
                </td>
                <td className="px-4 py-3">
                  <AdminStatusBadge status={a.account_status || "active"} />
                </td>
                <td className="px-4 py-3 font-mono text-[11px] text-slate-500">{a.id}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Permissions Breakdown */}
      <div className="grid gap-4 md:grid-cols-3">
        {Object.entries(roleMeta).map(([key, meta]) => (
          <div key={key} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs text-xs">
            <p className="text-sm font-bold text-slate-900">{meta.label}</p>
            <p className="mt-1 text-slate-600">{meta.description}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {(rolePermissions[key] || []).map((perm) => (
                <span
                  key={perm}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] text-slate-700"
                >
                  {perm === "*" ? "ALL PERMISSIONS (*)" : perm}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
