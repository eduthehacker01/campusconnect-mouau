"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdminPortal } from "@admin/components/AdminAuthGate";
import { ActivityTrendChart } from "@admin/components/ActivityTrendChart";
import { formatNaira } from "@/lib/utils/format";
import { AlertIcon, CheckCircleIcon, ShieldIcon } from "@/components/ui/Icons";

function StatCard({ label, value, tone = "default", subtext }) {
  const toneClasses = {
    default: "border-slate-200 bg-white text-slate-900",
    green: "border-emerald-200 bg-emerald-50/50 text-emerald-900",
    amber: "border-amber-200 bg-amber-50/70 text-amber-900",
    rose: "border-rose-200 bg-rose-50/70 text-rose-900",
  };

  return (
    <div className={`rounded-2xl border p-4 shadow-xs ${toneClasses[tone] || toneClasses.default}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        {label}
      </p>
      <p className="mt-1.5 text-2xl font-extrabold tabular-nums">
        {Number(value || 0).toLocaleString()}
      </p>
      {subtext && <p className="mt-1 text-[11px] text-slate-500">{subtext}</p>}
    </div>
  );
}

export function OverviewSection() {
  const { accessToken, roleMeta, provisionSource } = useAdminPortal();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState(null);

  const loadOverview = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/overview", {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.error || "Could not load platform overview metrics.");
        return;
      }
      setData(json);
    } catch {
      setError("Network error while fetching live overview metrics.");
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-white p-6 text-center">
        <AlertIcon className="mx-auto h-8 w-8 text-rose-600" />
        <p className="mt-2 text-sm font-bold text-slate-900">{error}</p>
        <button
          type="button"
          onClick={loadOverview}
          className="mt-4 rounded-xl bg-[#1D9D21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#177e1a]"
        >
          Retry
        </button>
      </div>
    );
  }

  const m = data?.metrics || {};
  const charts = data?.charts || {};
  const registrations = Array.isArray(data?.recentRegistrations) ? data.recentRegistrations : [];
  const actions = Array.isArray(data?.recentAdminActions) ? data.recentAdminActions : [];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#177e1a]">
              Live Database Overview
            </span>
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${roleMeta.badgeClass}`}>
              {roleMeta.label}
            </span>
          </div>
          <h1 className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">
            MOUAU Connect Governance Dashboard
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            {roleMeta.description}
            {provisionSource ? ` · Session verified via ${provisionSource.replace(/_/g, " ")}.` : ""}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadOverview}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Refresh Stats
          </button>
          <Link
            href="/admin-portal/ads"
            className="rounded-xl bg-[#1D9D21] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#177e1a]"
          >
            Manage Ads
          </Link>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Registered Users" value={m.totalUsers} tone="green" />
        <StatCard label="Active Users" value={m.activeUsers} />
        <StatCard label="Suspended Users (48h)" value={m.suspendedUsers} tone={m.suspendedUsers > 0 ? "amber" : "default"} />
        <StatCard label="Permanently Banned" value={m.bannedUsers} tone={m.bannedUsers > 0 ? "rose" : "default"} />

        <StatCard label="Pending Reports" value={m.pendingReports} tone={m.pendingReports > 0 ? "amber" : "default"} />
        <StatCard label="Resolved Reports" value={m.resolvedReports} />
        <StatCard label="Published Posts & Articles" value={m.publishedPosts} />
        <StatCard label="Total Events" value={m.totalEvents} />

        <StatCard
          label="Active Advertisements"
          value={m.activeAds}
          tone="green"
          subtext={`${Number(m.totalAdImpressions || 0).toLocaleString()} impressions · ${Number(m.totalAdClicks || 0).toLocaleString()} clicks`}
        />
        <StatCard
          label="Pending / Unpaid Ads"
          value={m.pendingAds}
          subtext={`Verified ad spend: ${formatNaira(m.totalAdRevenueNgn || 0)}`}
        />
        <StatCard label="Verification Requests" value={m.verificationRequests} tone={m.verificationRequests > 0 ? "amber" : "default"} />
        <StatCard label="Total Communities" value={m.totalCommunities} />
      </section>

      {/* Real Database Trend Charts */}
      <section className="grid gap-4 lg:grid-cols-2">
        <ActivityTrendChart
          title="User Registrations (Last 14 Days)"
          subtitle="Real signups from public.profiles"
          data={charts.userGrowth}
          barColorClass="bg-[#1D9D21]"
        />
        <ActivityTrendChart
          title="Reports Submitted (Last 14 Days)"
          subtitle="Safety & Dating reports over time"
          data={charts.reportsTrend}
          barColorClass="bg-amber-500"
        />
        <ActivityTrendChart
          title="Content & Events Publishing (Last 14 Days)"
          subtitle="Community posts, blog articles & events"
          data={charts.contentPublishing}
          barColorClass="bg-emerald-600"
        />
        <ActivityTrendChart
          title="Advertising Campaigns Created (Last 14 Days)"
          subtitle="Campaign submissions & launches"
          data={charts.adCampaignActivity}
          barColorClass="bg-slate-700"
        />
      </section>

      {/* Recent Registrations + Recent Admin Activity Logs */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Recent Registrations</h2>
              <p className="text-xs text-slate-500">Latest accounts from public.profiles</p>
            </div>
            <span className="text-xs font-medium text-slate-500">
              Showing latest {registrations.length}
            </span>
          </div>

          {registrations.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              No registered accounts found yet.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="pb-2 pr-3">User</th>
                    <th className="pb-2 pr-3">Role / Category</th>
                    <th className="pb-2 pr-3">Status</th>
                    <th className="pb-2 text-right">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {registrations.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-slate-900">{u.full_name}</p>
                        {u.username && (
                          <p className="text-[11px] text-slate-500">@{u.username}</p>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">{u.role}</td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            u.account_status === "banned"
                              ? "bg-rose-100 text-rose-700"
                              : u.account_status === "suspended"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {u.account_status}
                        </span>
                      </td>
                      <td className="py-2.5 text-right text-slate-500 tabular-nums">
                        {u.created_at
                          ? new Date(u.created_at).toLocaleDateString("en-NG", {
                              day: "numeric",
                              month: "short",
                            })
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Recent Administrative Actions</h2>
              <p className="text-xs text-slate-500">Append-only audit trail</p>
            </div>
            <ShieldIcon className="h-4 w-4 text-[#177e1a]" />
          </div>

          {actions.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              No administrative actions logged yet. Sensitive actions from Phases 3–8 will appear here.
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {actions.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{log.action}</span>
                    <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200">
                      {log.admin_role}
                    </span>
                  </div>
                  {log.reason && <p className="mt-1 text-slate-600">{log.reason}</p>}
                  <p className="mt-1 text-[10px] text-slate-400">
                    {log.target_type ? `${log.target_type} · ` : ""}
                    {log.created_at ? new Date(log.created_at).toLocaleString("en-NG") : ""}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
