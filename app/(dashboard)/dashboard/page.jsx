"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  calculateProfileCompletion,
  formatMemberSince,
} from "@/lib/utils/auth";
import {
  fetchAccountActivities,
  fetchDashboardSummaryCounts,
  logAccountActivity,
} from "@/lib/data/profileClient";
import {
  AlertIcon,
  ArrowRightIcon,
  BellIcon,
  BookmarkIcon,
  CheckCircleIcon,
  ClockIcon,
  EyeIcon,
  LockIcon,
  ShoppingBagIcon,
} from "@/components/ui/Icons";

export default function DashboardOverviewPage() {
  const { user, profile, isEmailVerified, refreshProfile, showToast } =
    useAuthGate();
  const [activities, setActivities] = useState([]);
  const [loadingActivities, setLoadingActivities] = useState(true);
  const [savingVisibility, setSavingVisibility] = useState(false);
  const [summary, setSummary] = useState({
    savedCount: 0,
    listingsCount: 0,
    unreadNotifications: 0,
  });

  const isPublicProfile = profile?.is_public !== false;

  const handleToggleVisibility = async (nextPublic) => {
    if (!user?.id || savingVisibility || nextPublic === isPublicProfile) return;

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      showToast("Unable to update visibility right now.");
      return;
    }

    setSavingVisibility(true);
    let updated = false;
    let errorMsg = "";

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (token) {
        const res = await fetch("/api/profile/visibility", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ is_public: nextPublic }),
        });
        if (res.ok) {
          updated = true;
        } else {
          const json = await res.json().catch(() => ({}));
          errorMsg = json?.error || "";
        }
      }
    } catch {
      // Fall back to direct owner-scoped update
    }

    if (!updated) {
      const { error } = await supabase
        .from("profiles")
        .update({ is_public: nextPublic })
        .eq("id", user.id);
      if (error) {
        setSavingVisibility(false);
        showToast(errorMsg || error.message || "Could not update profile visibility.");
        return;
      }
      await logAccountActivity(
        user.id,
        "preferences_updated",
        `Set profile visibility to ${nextPublic ? "Public" : "Private"}`,
        { is_public: nextPublic }
      );
    }

    await refreshProfile();
    setSavingVisibility(false);
    showToast(
      nextPublic
        ? "Profile is now Public — you appear in Explore People."
        : "Profile is now Private — hidden from People list unless searched or linked from your posts."
    );
  };

  useEffect(() => {
    let mounted = true;
    if (!user?.id) return;
    Promise.all([
      fetchAccountActivities(user.id, 5),
      fetchDashboardSummaryCounts(user.id),
    ]).then(([rows, counts]) => {
      if (!mounted) return;
      setActivities(rows);
      setSummary(counts);
      setLoadingActivities(false);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const displayName =
    profile?.full_name || user?.user_metadata?.full_name || "MOUAU Member";
  const accountCategory =
    profile?.account_category ||
    profile?.role ||
    user?.user_metadata?.account_category ||
    "Community Member";
  const username = profile?.username || user?.user_metadata?.username;

  const completion = calculateProfileCompletion(profile, user);
  const memberSince = formatMemberSince(profile?.created_at || user?.created_at);

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-forest-900/90 p-6 sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_70%_at_0%_0%,rgba(29,157,33,0.14),transparent)]"
        />
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Account Overview
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
              Welcome back, {displayName.split(" ")[0]}
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
              Manage your MOUAU Connect identity, public profile visibility, and
              account security from one place.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/dashboard/profile" className="btn-primary">
              Edit Profile
            </Link>
            {username && (
              <Link href={`/people/${username}`} className="btn-secondary">
                {isPublicProfile ? "View Public Profile" : "View Profile"}
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Email Verification Alert if Unverified */}
      {!isEmailVerified && (
        <div
          role="note"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] p-4"
        >
          <div className="flex items-start gap-2.5 text-xs text-slate-200">
            <AlertIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <p>
              <strong className="font-semibold text-amber-300">
                Verify your email address:
              </strong>{" "}
              Confirm your email in{" "}
              <Link
                href="/dashboard/account"
                className="font-semibold text-white underline"
              >
                Account Settings
              </Link>{" "}
              to secure your account and unlock upcoming community features.
            </p>
          </div>
          <Link href="/dashboard/account" className="btn-secondary py-1.5">
            Verify Now
          </Link>
        </div>
      )}

      {/* Account Stats Grid */}
      <section className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="surface-panel p-4">
          <p className="text-[11px] font-medium text-slate-400">
            Profile Completion
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-white">
            {completion.percent}%
          </p>
          <p className="mt-1 text-[11px] text-brand-400">
            {completion.completed} of {completion.total} steps done
          </p>
        </div>

        <div className="surface-panel p-4">
          <p className="text-[11px] font-medium text-slate-400">Account Type</p>
          <p className="mt-1.5 truncate text-sm font-semibold text-white">
            {accountCategory}
          </p>
          <p className="mt-1.5 text-[11px] text-slate-400">
            {profile?.campus_location || "MOUAU, Umudike"}
          </p>
        </div>

        <div className="surface-panel p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-slate-400">
              Profile Visibility
            </p>
            {savingVisibility && (
              <span className="text-[10px] font-medium text-brand-400">
                Saving…
              </span>
            )}
          </div>
          <div
            role="group"
            aria-label="Profile visibility"
            className="mt-2 grid grid-cols-2 gap-1 rounded-xl border border-white/[0.09] bg-forest-950/70 p-1"
          >
            <button
              type="button"
              disabled={savingVisibility}
              aria-pressed={isPublicProfile}
              onClick={() => handleToggleVisibility(true)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${
                isPublicProfile
                  ? "bg-brand-600 text-white shadow-sm ring-1 ring-inset ring-white/15"
                  : "text-slate-400 hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              <EyeIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Public</span>
            </button>
            <button
              type="button"
              disabled={savingVisibility}
              aria-pressed={!isPublicProfile}
              onClick={() => handleToggleVisibility(false)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${
                !isPublicProfile
                  ? "border border-amber-500/40 bg-amber-500/15 text-amber-300 shadow-sm"
                  : "text-slate-400 hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              <LockIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Private</span>
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-snug text-slate-400">
            {isPublicProfile
              ? "Shown in Explore People, search & posts."
              : "Hidden from People list; found via search or posts."}
          </p>
        </div>

        <div className="surface-panel p-4">
          <p className="text-[11px] font-medium text-slate-400">Member Since</p>
          <p className="mt-1.5 text-sm font-semibold text-white">
            {memberSince}
          </p>
          <p className="mt-1.5 text-[11px] text-slate-400">
            {Array.isArray(profile?.interests) ? profile.interests.length : 0}{" "}
            listed interests
          </p>
        </div>
      </section>

      {/* Profile Completion Checklist + Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="surface-panel p-5 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Complete Your Profile
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                A complete profile helps the MOUAU & Umudike community trust and
                connect with you.
              </p>
            </div>
            <span className="text-xs font-semibold tabular-nums text-brand-400">
              {completion.percent}%
            </span>
          </div>

          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="h-full rounded-full bg-brand-500 transition-all duration-300"
              style={{ width: `${completion.percent}%` }}
            />
          </div>

          <ul className="mt-4 space-y-2">
            {completion.items.map((item) => (
              <li
                key={item.key}
                className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-forest-950/60 px-3 py-2 text-xs"
              >
                <span
                  className={`inline-flex items-center gap-2 ${
                    item.done ? "text-slate-400 line-through" : "text-slate-200"
                  }`}
                >
                  <CheckCircleIcon
                    className={`h-4 w-4 shrink-0 ${
                      item.done ? "text-brand-400" : "text-slate-600"
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {!item.done && (
                  <Link
                    href={item.href}
                    className="text-[11px] font-medium text-brand-400 hover:text-brand-300"
                  >
                    Complete →
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="surface-panel flex flex-col justify-between p-5 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">
                Recent Account Activity
              </h2>
              <Link
                href="/dashboard/activity"
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-400 hover:text-brand-300"
              >
                <span>View all</span>
                <ArrowRightIcon className="h-3 w-3" />
              </Link>
            </div>

            {loadingActivities ? (
              <p className="mt-4 text-xs text-slate-400">Loading activity…</p>
            ) : activities.length === 0 ? (
              <div className="mt-4 rounded-lg border border-white/[0.06] bg-forest-950/60 p-4 text-xs text-slate-400">
                No logged account changes yet. Updates to your profile, privacy,
                or password will appear here.
              </div>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {activities.map((act) => (
                  <li
                    key={act.id}
                    className="flex items-start gap-2.5 rounded-lg border border-white/[0.06] bg-forest-950/60 p-3 text-xs"
                  >
                    <ClockIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-400" />
                    <div className="min-w-0">
                      <p className="font-medium text-slate-200">
                        {act.description}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {new Date(act.created_at).toLocaleString("en-NG", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-5 border-t border-white/[0.06] pt-4">
            <div className="flex flex-wrap gap-2">
              <Link href="/dashboard/profile" className="btn-secondary py-1.5">
                Edit Profile
              </Link>
              <Link href="/dashboard/account" className="btn-secondary py-1.5">
                Account &amp; Security
              </Link>
            </div>
          </div>
        </section>
      </div>

      {/* Saved Items, My Listings, Notifications & Quick Actions Overview */}
      <section className="grid gap-4 md:grid-cols-3">
        <Link
          href="/dashboard/saved"
          className="surface-card flex flex-col justify-between p-5"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-brand-500/25 bg-brand-600/15 text-brand-400">
                <BookmarkIcon className="h-4 w-4" />
              </span>
              <span className="text-xl font-bold tabular-nums text-white">
                {summary.savedCount}
              </span>
            </div>
            <h2 className="mt-3 text-sm font-semibold text-white">
              Saved Items
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              View products, jobs, and opportunities you bookmarked.
            </p>
          </div>
          <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-brand-400">
            Open Saved Items <ArrowRightIcon className="h-3 w-3" />
          </span>
        </Link>

        <Link
          href="/dashboard/products"
          className="surface-card flex flex-col justify-between p-5"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-brand-500/25 bg-brand-600/15 text-brand-400">
                <ShoppingBagIcon className="h-4 w-4" />
              </span>
              <span className="text-xl font-bold tabular-nums text-white">
                {summary.listingsCount}
              </span>
            </div>
            <h2 className="mt-3 text-sm font-semibold text-white">
              My Listings
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Manage your published marketplace items and community listings.
            </p>
          </div>
          <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-brand-400">
            Manage Listings <ArrowRightIcon className="h-3 w-3" />
          </span>
        </Link>

        <Link
          href="/dashboard/activity"
          className="surface-card flex flex-col justify-between p-5"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-brand-500/25 bg-brand-600/15 text-brand-400">
                <BellIcon className="h-4 w-4" />
              </span>
              <span className="text-xl font-bold tabular-nums text-white">
                {summary.unreadNotifications}
              </span>
            </div>
            <h2 className="mt-3 text-sm font-semibold text-white">
              Notifications &amp; Activity
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Unread alerts and recent security or account activity.
            </p>
          </div>
          <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-brand-400">
            View Activity <ArrowRightIcon className="h-3 w-3" />
          </span>
        </Link>
      </section>
    </div>
  );
}
