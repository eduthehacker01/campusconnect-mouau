"use client";

import Link from "next/link";
import { useAdminPortal } from "@admin/components/AdminAuthGate";
import { ActivityTrendChart } from "@admin/components/ActivityTrendChart";
import {
  AdminErrorCard,
  AdminLoadingSkeleton,
  AdminSectionHeader,
  AdminStatusBadge,
  useAdminApi,
} from "@admin/components/AdminUiPrimitives";
import { formatNaira } from "@/lib/utils/format";
import { AlertIcon, CheckCircleIcon, ShieldIcon } from "@/components/ui/Icons";

function StatCard({ label, value, tone = "default", subtext, href }) {
  const toneClasses = {
    default: "border-slate-200 bg-white text-slate-900",
    green: "border-emerald-200 bg-emerald-50/50 text-emerald-900",
    amber: "border-amber-200 bg-amber-50/70 text-amber-900",
    rose: "border-rose-200 bg-rose-50/70 text-rose-900",
  };

  const card = (
    <div
      className={`rounded-2xl border p-4 shadow-xs transition ${
        href ? "hover:border-[#1D9D21]/40" : ""
      } ${toneClasses[tone] || toneClasses.default}`}
    >
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        {label}
      </p>
      <p className="mt-1.5 text-2xl font-extrabold tabular-nums">
        {Number(value || 0).toLocaleString()}
      </p>
      {subtext && <p className="mt-1 text-[11px] text-slate-500">{subtext}</p>}
    </div>
  );

  return href ? <Link href={href}>{card}</Link> : card;
}

export function OverviewSection() {
  const { roleMeta, provisionSource, can } = useAdminPortal();
  const { data, loading, error, reload } = useAdminApi("/api/admin/overview");

  if (loading) return <AdminLoadingSkeleton rows={6} />;
  if (error) return <AdminErrorCard error={error} onRetry={() => reload()} />;

  const m = data?.metrics || {};
  const charts = data?.charts || {};
  const criticalReportUsers = Array.isArray(data?.criticalReportUsers) ? data.criticalReportUsers : [];
  const registrations = Array.isArray(data?.recentRegistrations) ? data.recentRegistrations : [];
  const latestReports = Array.isArray(data?.latestReports) ? data.latestReports : [];
  const recentSuspensions = Array.isArray(data?.recentSuspensions) ? data.recentSuspensions : [];
  const recentRemovals = Array.isArray(data?.recentContentRemovals) ? data.recentContentRemovals : [];
  const recentAds = Array.isArray(data?.recentAds) ? data.recentAds : [];
  const actions = Array.isArray(data?.recentAdminActions) ? data.recentAdminActions : [];

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Live Platform Telemetry"
        title="MOUAU Connect Governance Dashboard"
        description={`${roleMeta.description}${
          provisionSource ? ` Verified via ${provisionSource.replace(/_/g, " ")}.` : ""
        }`}
        actions={
          <>
            <button
              type="button"
              onClick={() => reload()}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Refresh Stats
            </button>
            <Link
              href="/admin-portal/reports"
              className="rounded-xl bg-[#1D9D21] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#177e1a]"
            >
              Open Reports Centre
            </Link>
          </>
        }
      />

      {/* Critical 10+ Reports Dashboard Alert */}
      {criticalReportUsers.length > 0 && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-300 bg-rose-50 p-4 shadow-xs sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white">
                <AlertIcon className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-rose-950">
                  Critical Moderation Alert: {criticalReportUsers.length} Account(s) Reached{" "}
                  {data?.thresholds?.critical || 10}+ Qualifying Reports
                </h2>
                <p className="mt-0.5 text-xs text-rose-800">
                  Automatic penalties are disabled. An authorised moderator or Super Admin must inspect the grouped evidence before suspending or banning.
                </p>
              </div>
            </div>
            <Link
              href="/admin-portal/reports"
              className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
            >
              Investigate Now
            </Link>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {criticalReportUsers.slice(0, 6).map((item) => (
              <Link
                key={item.userId}
                href={`/admin-portal/reports?reportedUserId=${item.userId}`}
                className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs hover:border-rose-400"
              >
                <div className="min-w-0">
                  <p className="truncate font-bold text-slate-900">
                    {item.user?.full_name || item.userId.slice(0, 8)}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {item.user?.username ? `@${item.user.username}` : item.user?.email || "Review grouped reports"}
                  </p>
                </div>
                <span className="shrink-0 rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">
                  {item.qualifyingCount} reports
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Primary KPI Grid */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Users" value={m.totalUsers} tone="green" href="/admin-portal/users" />
        <StatCard label="Active Users" value={m.activeUsers} href="/admin-portal/users-active" />
        <StatCard
          label="Suspended Accounts"
          value={m.suspendedUsers}
          tone={m.suspendedUsers > 0 ? "amber" : "default"}
          href="/admin-portal/users-suspended"
        />
        <StatCard
          label="Permanently Banned"
          value={m.bannedUsers}
          tone={m.bannedUsers > 0 ? "rose" : "default"}
          href="/admin-portal/users-banned"
        />

        <StatCard
          label="Pending Reports"
          value={m.pendingReports}
          tone={m.pendingReports > 0 ? "amber" : "default"}
          href="/admin-portal/reports"
        />
        <StatCard label="Reports Under Review" value={m.underReviewReports} href="/admin-portal/reports" />
        <StatCard label="Resolved Reports" value={m.resolvedReports} href="/admin-portal/reports" />
        <StatCard label="Published Posts & Articles" value={m.publishedPosts} href="/admin-portal/content" />

        <StatCard label="Total Events" value={m.totalEvents} href="/admin-portal/events" />
        <StatCard label="Upcoming Events" value={m.upcomingEvents} href="/admin-portal/events" />
        <StatCard label="Past Events" value={m.pastEvents} href="/admin-portal/events" />
        <StatCard
          label="Verification Requests"
          value={m.verificationRequests}
          tone={m.verificationRequests > 0 ? "amber" : "default"}
          href="/admin-portal/verification"
        />
        <StatCard
          label="Role Applications"
          value={m.roleVerificationRequests}
          tone={m.roleVerificationRequests > 0 ? "amber" : "default"}
          subtext="Accommodation Agents, Owners & Roles"
          href="/admin-portal/role-verification"
        />

        <StatCard
          label="Active Advertisements"
          value={m.activeAds}
          tone="green"
          subtext={`${Number(m.totalAdImpressions || 0).toLocaleString()} impressions · ${Number(m.totalAdClicks || 0).toLocaleString()} clicks`}
          href="/admin-portal/ads"
        />
        <StatCard
          label="Pending Advertisements"
          value={m.pendingAds}
          subtext={`Verified Ad Revenue: ${formatNaira(m.totalAdRevenueNgn || 0)}`}
          href="/admin-portal/ads"
        />
        <StatCard label="Total Communities" value={m.totalCommunities} href="/admin-portal/communities" />
        <StatCard label="Total Businesses" value={m.totalBusinesses} href="/admin-portal/businesses" />
      </section>

      {/* Real-Data Charts */}
      <section className="grid gap-4 lg:grid-cols-2">
        <ActivityTrendChart
          title="Daily User Registrations"
          subtitle="New profiles registered across MOUAU Connect (14 days)"
          series={charts.userGrowth || []}
          color="#1D9D21"
        />
        <ActivityTrendChart
          title="Monthly User Growth"
          subtitle="Registered accounts per month over the last 6 months"
          series={charts.monthlyUsers || []}
          color="#0284c7"
        />
        <ActivityTrendChart
          title="Reports & Safety Alerts Trend"
          subtitle="Reports and dating reports submitted over 14 days"
          series={charts.reportsTrend || []}
          color="#d97706"
        />
        <ActivityTrendChart
          title="Content Publication Trends"
          subtitle="Community posts, blog articles & events over 14 days"
          series={charts.contentPublishing || []}
          color="#15803d"
        />
        <ActivityTrendChart
          title="Advertisement Campaigns"
          subtitle="Campaign creations over the past 14 days"
          series={charts.adCampaignActivity || []}
          color="#7c3aed"
        />
      </section>

      {/* Recent Activity Feeds */}
      <section className="grid gap-6 lg:grid-cols-2">
        {/* Recent Registrations */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">New Registrations</h2>
              <p className="text-[11px] text-slate-500">Latest real accounts from profiles</p>
            </div>
            <Link href="/admin-portal/users" className="text-xs font-semibold text-[#177e1a] hover:underline">
              All Users →
            </Link>
          </div>
          {registrations.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">No registrations yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {registrations.map((u) => (
                <div key={u.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{u.full_name}</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {u.username ? `@${u.username} · ` : ""}
                      {u.role} · {new Date(u.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {u.kyc_status === "approved" && (
                      <CheckCircleIcon className="h-3.5 w-3.5 text-[#1D9D21]" />
                    )}
                    <AdminStatusBadge status={u.account_status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Latest Reports */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Latest Reports</h2>
              <p className="text-[11px] text-slate-500">Incoming complaints across MOUAU Connect</p>
            </div>
            <Link href="/admin-portal/reports" className="text-xs font-semibold text-[#177e1a] hover:underline">
              Reports Centre →
            </Link>
          </div>
          {latestReports.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">No reports submitted yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {latestReports.map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">
                      {r.reason} — {r.target_title || r.target_type}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {r.target_type} · {new Date(r.created_at).toLocaleString()}
                    </p>
                  </div>
                  <AdminStatusBadge status={r.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Suspensions & Bans */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Recent Suspensions &amp; Bans</h2>
              <p className="text-[11px] text-slate-500">Accounts currently under enforcement</p>
            </div>
            <Link href="/admin-portal/users-suspended" className="text-xs font-semibold text-[#177e1a] hover:underline">
              Manage →
            </Link>
          </div>
          {recentSuspensions.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">No active suspensions or bans.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentSuspensions.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">
                      {s.full_name} {s.username ? `(@${s.username})` : ""}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {s.suspension_reason || s.ban_reason || "Moderation action"}
                    </p>
                  </div>
                  <AdminStatusBadge status={s.account_status} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Content Removals */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Recent Content Removals</h2>
              <p className="text-[11px] text-slate-500">Latest reversible archive actions</p>
            </div>
            {can("archive:moderate") && (
              <Link href="/admin-portal/archive" className="text-xs font-semibold text-[#177e1a] hover:underline">
                Archive →
              </Link>
            )}
          </div>
          {recentRemovals.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">No content moderation archive records yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentRemovals.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">
                      {c.title_preview || c.target_table}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {c.target_table} · {c.reason}
                    </p>
                  </div>
                  <AdminStatusBadge status={c.moderation_action} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Advertisements */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Recent Advertisements</h2>
              <p className="text-[11px] text-slate-500">Standard &amp; Full-Screen campaigns</p>
            </div>
            {can("ads:moderate") && (
              <Link href="/admin-portal/ads" className="text-xs font-semibold text-[#177e1a] hover:underline">
                All Ads →
              </Link>
            )}
          </div>
          {recentAds.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">No ad campaigns found.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentAds.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{a.title}</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {a.advertiser_name} · {formatNaira(a.amount_ngn)} · {a.format}
                    </p>
                  </div>
                  <AdminStatusBadge status={a.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Administrator Actions */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Recent Administrator Actions</h2>
              <p className="text-[11px] text-slate-500">Immutable admin audit log</p>
            </div>
            {can("logs:read") && (
              <Link href="/admin-portal/logs" className="text-xs font-semibold text-[#177e1a] hover:underline">
                Audit Logs →
              </Link>
            )}
          </div>
          {actions.length === 0 ? (
            <div className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
              <ShieldIcon className="mb-1 h-4 w-4 text-[#1D9D21]" />
              Actions performed in the Admin Portal are logged automatically here.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {actions.map((act) => (
                <div key={act.id} className="py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {String(act.action || "").replace(/_/g, " ")}
                    </span>
                    <span className="text-[10px] font-semibold uppercase text-[#177e1a]">
                      {act.admin_role}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                    {act.reason || `${act.target_type || ""} ${act.target_id || ""}`} ·{" "}
                    {new Date(act.created_at).toLocaleString()}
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
