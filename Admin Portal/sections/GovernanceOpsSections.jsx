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
import { ActivityTrendChart } from "@admin/components/ActivityTrendChart";
import { formatNaira } from "@/lib/utils/format";
import { CheckCircleIcon, SearchIcon } from "@/components/ui/Icons";

export function NotificationsSection() {
  const { data, loading, error, reload, mutate } = useAdminApi("/api/admin/notifications");
  const notifications = Array.isArray(data?.notifications) ? data.notifications : [];

  const handleMarkRead = async (id) => {
    await mutate("/api/admin/notifications", { method: "PATCH", body: { notificationId: id, isRead: true } });
    await reload();
  };

  const handleMarkAll = async () => {
    await mutate("/api/admin/notifications", { method: "PATCH", body: { markAllRead: true } });
    await reload();
  };

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Operations Inbox"
        title="Admin Notifications"
        description="Alerts for new reports, 10-report threshold escalations, appeals, verification requests, and critical platform events."
        actions={
          <button
            type="button"
            onClick={handleMarkAll}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Mark All Read
          </button>
        }
      />

      {loading ? (
        <AdminLoadingSkeleton rows={5} />
      ) : error ? (
        <AdminErrorCard error={error} onRetry={() => reload()} />
      ) : notifications.length === 0 ? (
        <AdminEmptyState title="No admin alerts" description="All platform alerts have been cleared." />
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 shadow-xs ${
                n.is_read ? "border-slate-200 bg-white" : "border-emerald-300 bg-emerald-50/40"
              }`}
            >
              <div className="min-w-0 flex-1 space-y-1 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <AdminStatusBadge status={n.severity || "info"} />
                  <p className="font-bold text-slate-900">{n.title}</p>
                </div>
                {n.body && <p className="text-slate-600">{n.body}</p>}
                <p className="text-[11px] text-slate-400">
                  {new Date(n.created_at).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {n.href && (
                  <Link
                    href={n.href}
                    className="rounded-xl bg-[#1D9D21] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#177e1a]"
                  >
                    Open
                  </Link>
                )}
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => handleMarkRead(n.id)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ActivityLogsSection() {
  const [filterAction, setFilterAction] = useState("");
  const [applied, setApplied] = useState("");
  const { data, loading, error, reload } = useAdminApi(
    `/api/admin/logs?action=${encodeURIComponent(applied)}`
  );
  const logs = Array.isArray(data?.logs) ? data.logs : [];

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Append-Only Audit Trail"
        title="Administrator Activity Logs"
        description="Immutable historical log of every warning, suspension, ban, account deletion, content action, report resolution, ad change, verification, appeal, role change, and setting update."
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setApplied(filterAction.trim());
        }}
        className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <input
          type="text"
          value={filterAction}
          onChange={(e) => setFilterAction(e.target.value)}
          placeholder="Filter by action (e.g. user_suspended, report_resolved, settings)…"
          className="flex-1 min-w-[200px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
        />
        <button
          type="submit"
          className="rounded-xl bg-[#1D9D21] px-4 py-2 text-xs font-semibold text-white"
        >
          Filter
        </button>
      </form>

      {loading ? (
        <AdminLoadingSkeleton rows={6} />
      ) : error ? (
        <AdminErrorCard error={error} onRetry={() => reload()} />
      ) : logs.length === 0 ? (
        <AdminEmptyState title="No audit logs yet" description="Actions recorded in the Admin Portal appear here immutably." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Administrator</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                    {new Date(l.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">
                      {l.admin?.full_name || l.admin_id?.slice(0, 8) || "System"}
                    </p>
                    <p className="text-[10px] font-bold uppercase text-[#177e1a]">{l.admin_role}</p>
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {String(l.action || "").replace(/_/g, " ")}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                    {l.target_type || "—"} {l.target_id ? `· ${l.target_id}` : ""}
                  </td>
                  <td className="px-4 py-3 text-slate-700">{l.reason || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function GlobalSearchSection() {
  const sp = useSearchParams();
  const initialQ = sp.get("q") || "";
  const [input, setInput] = useState(initialQ);
  const [queryTerm, setQueryTerm] = useState(initialQ);
  const [activeGroup, setActiveGroup] = useState("all");
  const { data, loading, error, reload } = useAdminApi(
    `/api/admin/search?q=${encodeURIComponent(queryTerm)}`
  );

  useEffect(() => {
    setInput(initialQ);
    setQueryTerm(initialQ);
    setActiveGroup("all");
  }, [initialQ]);

  useEffect(() => {
    const trimmed = input.trim();
    const t = setTimeout(() => {
      if (trimmed.length >= 2) {
        setQueryTerm(trimmed);
      } else if (trimmed.length === 0 && queryTerm !== "") {
        setQueryTerm("");
      }
    }, 280);
    return () => clearTimeout(t);
  }, [input, queryTerm]);

  const results = useMemo(
    () => (Array.isArray(data?.results) ? data.results : []),
    [data]
  );

  const groupCounts = useMemo(() => {
    const map = new Map();
    for (const r of results) {
      map.set(r.group, (map.get(r.group) || 0) + 1);
    }
    return Array.from(map.entries());
  }, [results]);

  const visibleResults = useMemo(() => {
    if (activeGroup === "all") return results;
    return results.filter((r) => r.group === activeGroup);
  }, [results, activeGroup]);

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Cross-Platform Lookup"
        title="Global Administrative Search"
        description="Search everything in the Admin Portal: users, matric numbers, verification requests, reports, appeals, events, ads, payments, listings, jobs, dating, services, accommodation, blogs, lost & found, businesses, logs, and pages."
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setActiveGroup("all");
          setQueryTerm(input.trim());
        }}
        className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row"
      >
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Search anything (name, @username, email, matric no, payment ref, title, UUID)…"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-[#1D9D21] focus:bg-white"
          />
        </div>
        <button
          type="submit"
          className="rounded-xl bg-[#1D9D21] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#177e1a]"
        >
          Search
        </button>
      </form>

      {groupCounts.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setActiveGroup("all")}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
              activeGroup === "all"
                ? "bg-[#1D9D21] text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            All ({results.length})
          </button>
          {groupCounts.map(([group, count]) => (
            <button
              key={group}
              type="button"
              onClick={() => setActiveGroup(group)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                activeGroup === group
                  ? "bg-[#1D9D21] text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {group} ({count})
            </button>
          ))}
        </div>
      )}

      {!queryTerm || queryTerm.length < 2 ? (
        <AdminEmptyState
          title="Enter a search query"
          description="Type at least 2 characters to search users, verifications, reports, ads, payments, content, and Admin Portal pages."
        />
      ) : loading ? (
        <AdminLoadingSkeleton rows={5} />
      ) : error ? (
        <AdminErrorCard error={error} onRetry={() => reload()} />
      ) : visibleResults.length === 0 ? (
        <AdminEmptyState title="No matching records found" description={`No platform records matched "${queryTerm}".`} />
      ) : (
        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-xs">
          {visibleResults.map((r, idx) => (
            <Link
              key={`${r.group}-${r.id}-${idx}`}
              href={r.href}
              className="flex items-center justify-between gap-4 p-4 text-xs hover:bg-slate-50"
            >
              <div className="min-w-0">
                <span className="inline-block rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase text-[#177e1a]">
                  {r.group}
                </span>
                <p className="mt-1 truncate font-bold text-slate-900">{r.title}</p>
                <p className="truncate text-slate-500">{r.subtitle}</p>
              </div>
              <span className="shrink-0 font-semibold text-[#177e1a]">Open →</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function ContentArchiveSection() {
  const { data, loading, error, reload, mutate } = useAdminApi("/api/admin/archive");
  const [restoringId, setRestoringId] = useState("");
  const entries = Array.isArray(data?.entries) ? data.entries : [];

  const handleRestore = async (entry) => {
    setRestoringId(entry.id);
    await mutate("/api/admin/archive", {
      method: "PATCH",
      body: {
        archiveId: entry.id,
        targetTable: entry.target_table,
        targetId: entry.target_id,
        reason: "Restored from Content Archive",
      },
    });
    setRestoringId("");
    await reload();
  };

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Reversible Moderation"
        title="Content Archive & Recovery"
        description="Inspect removed, unpublished, or archived items across all modules and restore mistaken removals cleanly."
      />

      {loading ? (
        <AdminLoadingSkeleton rows={5} />
      ) : error ? (
        <AdminErrorCard error={error} onRetry={() => reload()} />
      ) : entries.length === 0 ? (
        <AdminEmptyState title="Archive is empty" description="Archived and soft-removed content records will appear here." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Table</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Recovery</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {e.title_preview || e.target_id}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{e.target_table}</td>
                  <td className="px-4 py-3">
                    <AdminStatusBadge status={e.restored_at ? "resolved" : e.moderation_action} />
                  </td>
                  <td className="px-4 py-3 text-slate-600">{e.reason}</td>
                  <td className="px-4 py-3 text-slate-500">
                    {new Date(e.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {e.restored_at ? (
                      <span className="text-[11px] font-semibold text-emerald-700">Restored</span>
                    ) : (
                      <button
                        type="button"
                        disabled={restoringId === e.id}
                        onClick={() => handleRestore(e)}
                        className="rounded-lg bg-[#1D9D21] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#177e1a]"
                      >
                        {restoringId === e.id ? "Restoring…" : "Restore"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function PlatformHealthSection() {
  const { data, loading, error, reload } = useAdminApi("/api/admin/health");

  if (loading) return <AdminLoadingSkeleton rows={5} />;
  if (error) return <AdminErrorCard error={error} onRetry={() => reload()} />;

  const services = Array.isArray(data?.services) ? data.services : [];
  const failedJobs = Array.isArray(data?.failedJobs) ? data.failedJobs : [];
  const criticalAlerts = Array.isArray(data?.unreadCriticalAlerts) ? data.unreadCriticalAlerts : [];

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Infrastructure Diagnostics"
        title="Platform Health"
        description="Live status checks for Supabase connectivity, Auth, Storage, Paystack readiness, background deliveries, and critical alerts (secrets are never displayed)."
        actions={
          <button
            type="button"
            onClick={() => reload()}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700"
          >
            Re-check Health
          </button>
        }
      />

      <div className="grid gap-4 md:grid-cols-2">
        {services.map((svc) => (
          <div
            key={svc.name}
            className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs text-xs"
          >
            <div>
              <p className="text-sm font-bold text-slate-900">{svc.name}</p>
              <p className="mt-1 text-slate-600">{svc.detail}</p>
            </div>
            <AdminStatusBadge status={svc.healthy ? "healthy" : "warning"} />
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs text-xs">
          <h2 className="text-sm font-bold text-slate-900">
            Failed Background Email Jobs ({failedJobs.length})
          </h2>
          {failedJobs.length === 0 ? (
            <p className="mt-3 flex items-center gap-1.5 text-emerald-700">
              <CheckCircleIcon className="h-4 w-4" />
              No failed background email deliveries recorded.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {failedJobs.map((j) => (
                <div key={j.id} className="rounded-xl border border-rose-200 bg-rose-50/60 p-3">
                  <p className="font-semibold text-slate-900">{j.subject}</p>
                  <p className="text-rose-700">{j.error_message || "Delivery error"}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs text-xs">
          <h2 className="text-sm font-bold text-slate-900">
            Unread Critical Admin Alerts ({criticalAlerts.length})
          </h2>
          {criticalAlerts.length === 0 ? (
            <p className="mt-3 flex items-center gap-1.5 text-emerald-700">
              <CheckCircleIcon className="h-4 w-4" />
              No unread critical alerts.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {criticalAlerts.map((c) => (
                <div key={c.id} className="rounded-xl border border-rose-200 bg-rose-50/60 p-3">
                  <p className="font-semibold text-rose-900">{c.title}</p>
                  <p className="text-[11px] text-rose-700">{new Date(c.created_at).toLocaleString()}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function SystemSettingsSection() {
  const { data, loading, error, reload, mutate } = useAdminApi("/api/admin/settings");
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  useEffect(() => {
    if (!data?.platformSettings) return;
    setForm({
      default_suspension_hours: data.platformSettings.default_suspension_hours ?? 48,
      elevated_report_threshold: data.platformSettings.elevated_report_threshold ?? 4,
      high_priority_report_threshold: data.platformSettings.high_priority_report_threshold ?? 7,
      critical_report_threshold: data.platformSettings.critical_report_threshold ?? 10,
      auto_flag_on_critical_reports: data.platformSettings.auto_flag_on_critical_reports !== false,
      require_deletion_reason: data.platformSettings.require_deletion_reason !== false,
      appeals_enabled: data.platformSettings.appeals_enabled !== false,
      verification_auto_notify: data.platformSettings.verification_auto_notify !== false,
      standard_daily_price_ngn: data.adSettings?.standard_daily_price_ngn ?? 1000,
      fullscreen_daily_price_ngn: data.adSettings?.standard_daily_price_ngn ?? 1000,
      min_duration_days: data.adSettings?.min_duration_days ?? 1,
      max_duration_days: data.adSettings?.max_duration_days ?? 30,
      launch_frequency_hours: data.adSettings?.launch_frequency_hours ?? 24,
      launch_countdown_seconds: data.adSettings?.launch_countdown_seconds ?? 5,
    });
  }, [data]);

  if (loading || !form) return <AdminLoadingSkeleton rows={6} />;
  if (error) return <AdminErrorCard error={error} onRetry={() => reload()} />;

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: "", text: "" });
    const res = await mutate("/api/admin/settings", { method: "PATCH", body: form });
    setSaving(false);
    if (!res.ok) return setFeedback({ type: "error", text: res.error });
    setFeedback({ type: "ok", text: "System settings saved and logged to Activity Logs." });
    await reload();
  };

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Super Admin Configuration"
        title="Global System Settings"
        description="Centralized moderation thresholds, temporary suspension duration, and Super-Admin-configurable advertising prices. All changes are audited."
      />

      <form onSubmit={handleSave} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 text-xs">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Moderation &amp; Safety Thresholds</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Default Suspension (Hours)</span>
              <input
                type="number"
                min={1}
                max={720}
                value={form.default_suspension_hours}
                onChange={(e) => setForm({ ...form, default_suspension_hours: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Elevated Report Threshold</span>
              <input
                type="number"
                min={2}
                value={form.elevated_report_threshold}
                onChange={(e) => setForm({ ...form, elevated_report_threshold: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700">High-Priority Threshold</span>
              <input
                type="number"
                min={3}
                value={form.high_priority_report_threshold}
                onChange={(e) => setForm({ ...form, high_priority_report_threshold: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Critical Alert Threshold</span>
              <input
                type="number"
                min={5}
                value={form.critical_report_threshold}
                onChange={(e) => setForm({ ...form, critical_report_threshold: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </label>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-5">
          <h2 className="text-sm font-bold text-slate-900">Advertising Pricing &amp; Duration Rules</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Unified Advert Price / 24h (₦)</span>
              <input
                type="number"
                min={100}
                value={form.standard_daily_price_ngn}
                onChange={(e) =>
                  setForm({
                    ...form,
                    standard_daily_price_ngn: e.target.value,
                    fullscreen_daily_price_ngn: e.target.value,
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Max Campaign Days</span>
              <input
                type="number"
                min={1}
                max={90}
                value={form.max_duration_days}
                onChange={(e) => setForm({ ...form, max_duration_days: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </label>
          </div>
        </div>

        <div className="grid gap-3 border-t border-slate-200 pt-5 sm:grid-cols-2">
          {[
            { k: "auto_flag_on_critical_reports", l: "Auto-flag accounts when critical report threshold is reached" },
            { k: "require_deletion_reason", l: "Require mandatory reason for permanent account deletion" },
            { k: "appeals_enabled", l: "Allow users to submit moderation & verification appeals" },
            { k: "verification_auto_notify", l: "Send automatic notification on verification decisions" },
          ].map((chk) => (
            <label key={chk.k} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <input
                type="checkbox"
                checked={Boolean(form[chk.k])}
                onChange={(e) => setForm({ ...form, [chk.k]: e.target.checked })}
              />
              <span className="font-medium text-slate-800">{chk.l}</span>
            </label>
          ))}
        </div>

        {feedback.text && (
          <div
            className={`rounded-xl px-3.5 py-2.5 font-semibold ${
              feedback.type === "error" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-800"
            }`}
          >
            {feedback.text}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-[#1D9D21] px-5 py-2.5 font-semibold text-white hover:bg-[#177e1a]"
        >
          {saving ? "Saving…" : "Save Global Settings"}
        </button>
      </form>
    </div>
  );
}

function formatMonthLabel(monthKey) {
  if (!monthKey || monthKey === "all") return "All Months";
  const [y, m] = monthKey.split("-").map(Number);
  if (!y || !m) return monthKey;
  return new Date(y, m - 1, 1).toLocaleDateString("en-NG", {
    month: "long",
    year: "numeric",
  });
}

export function PaymentsLedgerSection() {
  const { data, loading, error, reload } = useAdminApi("/api/admin/payments");
  const [selectedMonth, setSelectedMonth] = useState("all");

  const payments = Array.isArray(data?.payments) ? data.payments : [];
  const counts = data?.counts || {};

  const monthOptions = useMemo(() => {
    const keys = new Set();
    if (data?.currentMonthKey) keys.add(data.currentMonthKey);
    for (const p of payments) {
      if (p.monthKey) keys.add(p.monthKey);
    }
    return Array.from(keys).sort((a, b) => b.localeCompare(a));
  }, [payments, data?.currentMonthKey]);

  const filteredPayments = useMemo(() => {
    if (selectedMonth === "all") return payments;
    return payments.filter((p) => p.monthKey === selectedMonth);
  }, [payments, selectedMonth]);

  const filteredTotalNgn = useMemo(
    () => filteredPayments.reduce((sum, p) => sum + Number(p.amountNgn || 0), 0),
    [filteredPayments]
  );

  const selectedMonthLabel = formatMonthLabel(selectedMonth);

  if (loading) return <AdminLoadingSkeleton rows={6} />;
  if (error) return <AdminErrorCard error={error} onRetry={() => reload()} />;

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Monetisation Audit"
        title="Verified Paystack Payment Ledger"
        description={`Real verified payments recorded across Advertising (${counts.ads || 0}), Marketplace (${
          counts.marketplace || 0
        }), Dating (${counts.dating || 0}), and Publish Passes (${counts.passes || 0}). Total recorded: ${formatNaira(
          data?.totalRevenueNgn || 0
        )}.`}
      />

      {payments.length === 0 ? (
        <AdminEmptyState title="No payment records yet" description="Server-verified Paystack transactions appear here." />
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="payments-month-filter" className="font-semibold text-slate-700">
                Month-End Period:
              </label>
              <select
                id="payments-month-filter"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#1D9D21]"
              >
                <option value="all">All Months ({payments.length})</option>
                {monthOptions.map((mk) => (
                  <option key={mk} value={mk}>
                    {formatMonthLabel(mk)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-slate-600">
              {data?.currentMonthKey && (
                <span>
                  This Month ({formatMonthLabel(data.currentMonthKey)}):{" "}
                  <strong className="font-bold text-slate-900">
                    {formatNaira(data.currentMonthRevenueNgn || 0)}
                  </strong>
                </span>
              )}
              <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-bold text-[#177e1a]">
                Total ({selectedMonthLabel}): {formatNaira(filteredTotalNgn)}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Stream</th>
                  <th className="px-4 py-3">Paid By</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPayments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No payments recorded for {selectedMonthLabel}.
                    </td>
                  </tr>
                ) : (
                  filteredPayments.map((p, i) => (
                    <tr key={`${p.id}-${i}`}>
                      <td className="px-4 py-3 font-semibold text-slate-900">{p.stream}</td>
                      <td className="px-4 py-3" title={p.reference ? `Ref: ${p.reference}` : undefined}>
                        <span className="font-semibold text-slate-900">{p.userName || "Unknown User"}</span>
                        {p.userUsername && p.userName !== `@${p.userUsername}` && (
                          <span className="ml-1.5 text-[11px] text-slate-500">@{p.userUsername}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-bold tabular-nums text-[#177e1a]">
                        {formatNaira(p.amountNgn)}
                      </td>
                      <td className="px-4 py-3">
                        <AdminStatusBadge status={p.status} />
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {p.createdAt ? new Date(p.createdAt).toLocaleString() : "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot className="border-t-2 border-slate-200 bg-slate-50">
                <tr>
                  <td colSpan={2} className="px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                    Total Amount Paid
                    <span className="ml-2 font-medium normal-case tracking-normal text-slate-500">
                      ({selectedMonthLabel} · {filteredPayments.length}{" "}
                      {filteredPayments.length === 1 ? "payment" : "payments"})
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-sm font-extrabold tabular-nums text-[#177e1a]">
                    {formatNaira(filteredTotalNgn)}
                  </td>
                  <td colSpan={2} className="px-4 py-3.5 text-right text-[11px] font-semibold text-slate-500">
                    {selectedMonth === "all"
                      ? "All recorded payments"
                      : `Month-end total (${selectedMonthLabel})`}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function AnalyticsSection() {
  const { data, loading, error, reload } = useAdminApi("/api/admin/overview");
  if (loading) return <AdminLoadingSkeleton rows={5} />;
  if (error) return <AdminErrorCard error={error} onRetry={() => reload()} />;

  const m = data?.metrics || {};
  const charts = data?.charts || {};

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Platform Analytics"
        title="Growth, Activity & Revenue Analytics"
        description="Real database telemetry covering user growth, daily/monthly trends, moderation reports, content output, and verified ad performance."
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-slate-500">Total Users</p>
          <p className="mt-1 text-2xl font-extrabold">{Number(m.totalUsers || 0).toLocaleString()}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-slate-500">Published Posts &amp; Blogs</p>
          <p className="mt-1 text-2xl font-extrabold">{Number(m.publishedPosts || 0).toLocaleString()}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-slate-500">Ad Impressions / Clicks</p>
          <p className="mt-1 text-2xl font-extrabold">
            {Number(m.totalAdImpressions || 0).toLocaleString()} / {Number(m.totalAdClicks || 0).toLocaleString()}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-slate-500">Verified Ad Revenue</p>
          <p className="mt-1 text-2xl font-extrabold text-[#177e1a]">{formatNaira(m.totalAdRevenueNgn || 0)}</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ActivityTrendChart title="Daily Registrations (14d)" subtitle="New user signups" series={charts.userGrowth || []} color="#1D9D21" />
        <ActivityTrendChart title="Monthly User Growth (6m)" subtitle="Long-term account growth" series={charts.monthlyUsers || []} color="#0284c7" />
        <ActivityTrendChart title="Reports Trend (14d)" subtitle="Reports & dating safety reports" series={charts.reportsTrend || []} color="#d97706" />
        <ActivityTrendChart title="Content Publishing (14d)" subtitle="Posts, blogs & events" series={charts.contentPublishing || []} color="#15803d" />
      </div>
    </div>
  );
}
