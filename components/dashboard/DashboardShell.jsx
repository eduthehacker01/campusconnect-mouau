"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  DASHBOARD_NAV_ITEMS,
  UPCOMING_DASHBOARD_MODULES,
} from "@/lib/constants/dashboardNav";
import { initials } from "@/lib/utils/format";
import {
  ArrowRightIcon,
  BookmarkIcon,
  BriefcaseIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  HomeIcon,
  MegaphoneIcon,
  MessageSquareIcon,
  PenLineIcon,
  PlusIcon,
  ShieldIcon,
  ShoppingBagIcon,
  UserIcon,
  UsersIcon,
} from "@/components/ui/Icons";

function DashboardNavIcon({ iconKey, className = "h-4 w-4" }) {
  switch (iconKey) {
    case "overview":
      return <HomeIcon className={className} />;
    case "profile":
      return <UserIcon className={className} />;
    case "publish":
      return <PlusIcon className={className} />;
    case "advertise":
      return <MegaphoneIcon className={className} />;
    case "products":
      return <ShoppingBagIcon className={className} />;
    case "saved":
      return <BookmarkIcon className={className} />;
    case "applications":
      return <BriefcaseIcon className={className} />;
    case "events":
      return <CalendarIcon className={className} />;
    case "communities":
      return <UsersIcon className={className} />;
    case "posts":
      return <PenLineIcon className={className} />;
    case "messages":
      return <MessageSquareIcon className={className} />;
    case "account":
      return <ShieldIcon className={className} />;
    case "activity":
      return <ClockIcon className={className} />;
    default:
      return <HomeIcon className={className} />;
  }
}

export function DashboardShell({ children }) {
  const pathname = usePathname();
  const isMessagesPage = pathname?.startsWith("/dashboard/messages");
  const isProductsPage = pathname?.startsWith("/dashboard/products");
  const isSavedPage = pathname?.startsWith("/dashboard/saved");
  const isPublishPage = pathname?.startsWith("/dashboard/publish");
  const isCommunitiesPage = pathname?.startsWith("/dashboard/communities");
  const isAdvertisePage =
    pathname?.startsWith("/dashboard/advertise") ||
    pathname?.startsWith("/dashboard/admin/ads");
  const router = useRouter();
  const {
    user,
    profile,
    isAuthenticated,
    isEmailVerified,
    sessionChecked,
    signOut,
  } = useAuthGate();

  useEffect(() => {
    if (sessionChecked && !isAuthenticated) {
      const next = encodeURIComponent(pathname || "/dashboard");
      router.replace(`/login?next=${next}`);
    }
  }, [sessionChecked, isAuthenticated, pathname, router]);

  if (!sessionChecked || !isAuthenticated) {
    return (
      <div className="flex min-h-screen flex-col">
        <PublicNavbar />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
          {sessionChecked ? (
            <div className="flex min-h-[50vh] items-center justify-center">
              <div className="space-y-3 text-center">
                <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
                <p className="text-xs text-slate-400">Redirecting to login…</p>
              </div>
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="hidden space-y-4 lg:col-span-3 lg:block">
                <div className="surface-panel space-y-3 p-4">
                  <div className="flex items-center gap-3">
                    <div className="h-11 w-11 animate-pulse rounded-xl bg-white/[0.06]" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3.5 w-28 animate-pulse rounded bg-white/[0.08]" />
                      <div className="h-3 w-20 animate-pulse rounded bg-white/[0.05]" />
                    </div>
                  </div>
                  <div className="space-y-2 pt-2">
                    <div className="h-8 w-full animate-pulse rounded-lg bg-white/[0.04]" />
                    <div className="h-8 w-full animate-pulse rounded-lg bg-white/[0.04]" />
                    <div className="h-8 w-full animate-pulse rounded-lg bg-white/[0.04]" />
                  </div>
                </div>
              </div>
              <div className="space-y-4 lg:col-span-9">
                <div className="surface-panel h-28 animate-pulse bg-white/[0.03]" />
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="surface-panel h-24 animate-pulse bg-white/[0.03]" />
                  <div className="surface-panel h-24 animate-pulse bg-white/[0.03]" />
                  <div className="surface-panel h-24 animate-pulse bg-white/[0.03]" />
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    );
  }

  const displayName =
    profile?.full_name || user?.user_metadata?.full_name || "MOUAU Member";
  const displayCategory =
    profile?.account_category ||
    profile?.role ||
    user?.user_metadata?.account_category ||
    "Community Member";
  const username = profile?.username || user?.user_metadata?.username;

  const handleSignOut = async () => {
    await signOut();
    router.push("/");
  };

  return (
    <div
      className={`flex min-h-screen flex-col overflow-x-clip pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0 ${
        isMessagesPage ? "h-dvh overflow-hidden" : ""
      }`}
    >
      <PublicNavbar />

      {/* Compact Mobile Dashboard Strip (hidden on dedicated app screens) */}
      {!isProductsPage && !isSavedPage && !isMessagesPage && !isAdvertisePage && !isPublishPage && !isCommunitiesPage && (
        <div className="sticky top-[calc(57px+env(safe-area-inset-top))] z-30 border-b border-white/[0.08] bg-forest-950/95 backdrop-blur-md lg:hidden">
        <div className="mx-auto max-w-7xl px-4 py-2.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={displayName}
                  className="h-7 w-7 shrink-0 rounded-lg border border-white/15 object-cover"
                />
              ) : (
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-600/20 text-[11px] font-bold text-brand-300">
                  {initials(displayName)}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">
                  {displayName}
                </p>
              </div>
            </div>
            {username && (
              <Link
                href={`/people/${username}`}
                className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-brand-400"
              >
                <span>{profile?.is_public === false ? "View Profile" : "Public Profile"}</span>
                <ArrowRightIcon className="h-3 w-3" />
              </Link>
            )}
          </div>

          <nav
            aria-label="Mobile Dashboard Navigation"
            className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5"
          >
            {DASHBOARD_NAV_ITEMS.map((item) => {
              const active =
                item.href === "/dashboard"
                  ? pathname === "/dashboard"
                  : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-brand-600 text-white"
                      : "border border-white/[0.08] bg-forest-900/90 text-slate-300"
                  }`}
                >
                  <DashboardNavIcon
                    iconKey={item.iconKey}
                    className={`h-3.5 w-3.5 ${
                      active ? "text-white" : "text-slate-400"
                    }`}
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            {profile?.is_admin && (
              <Link
                href="/dashboard/admin/ads"
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                  pathname?.startsWith("/dashboard/admin/ads")
                    ? "bg-gold-500 text-forest-950"
                    : "border border-gold-500/25 bg-gold-500/10 text-gold-200"
                }`}
              >
                <ShieldIcon className="h-3.5 w-3.5" />
                <span>Ad Moderation</span>
              </Link>
            )}
          </nav>
        </div>
        </div>
      )}

      <div
        className={`mx-auto w-full max-w-7xl flex-1 px-4 lg:px-6 ${
          isMessagesPage
            ? "flex min-h-0 flex-col overflow-hidden py-2.5 lg:py-4"
            : "py-5 sm:py-7"
        }`}
      >
        <div
          className={`grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-12 ${
            isMessagesPage ? "flex-1 min-h-0 grid-rows-[minmax(0,1fr)]" : ""
          }`}
        >
          {/* Desktop Sidebar Navigation */}
          <aside
            className={`hidden space-y-4 lg:col-span-3 lg:block ${
              isMessagesPage ? "no-scrollbar lg:h-full lg:overflow-y-auto lg:pr-1" : ""
            }`}
          >
            {/* Member Summary Card */}
            <div className="surface-panel p-4">
              <Link
                href={username ? `/people/${username}` : "/dashboard/profile"}
                className="flex items-center gap-3 rounded-xl transition hover:opacity-90"
              >
                {profile?.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={displayName}
                    className="h-11 w-11 shrink-0 rounded-xl border border-white/15 object-cover"
                  />
                ) : (
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-brand-500/30 bg-brand-600/20 text-sm font-bold text-brand-300">
                    {initials(displayName)}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">
                    {displayName}
                  </p>
                  {username && (
                    <p className="truncate text-xs text-brand-400">@{username}</p>
                  )}
                  <p className="truncate text-[11px] text-slate-400">
                    {displayCategory}
                  </p>
                </div>
              </Link>

              <div className="mt-3.5 flex items-center justify-between border-t border-white/[0.06] pt-3 text-[11px]">
                <span className="inline-flex items-center gap-1 text-slate-400">
                  <CheckCircleIcon
                    className={`h-3.5 w-3.5 ${
                      isEmailVerified ? "text-brand-400" : "text-amber-400"
                    }`}
                  />
                  {isEmailVerified ? "Email verified" : "Email unverified"}
                </span>
                {username && (
                  <Link
                    href={`/people/${username}`}
                    className="inline-flex items-center gap-1 font-medium text-brand-400 transition hover:text-brand-300"
                  >
                    <span>{profile?.is_public === false ? "View Profile" : "Public Profile"}</span>
                    <ArrowRightIcon className="h-3 w-3" />
                  </Link>
                )}
              </div>
            </div>

            {/* Primary Dashboard Nav */}
            <nav
              aria-label="Dashboard Navigation"
              className="surface-panel p-2"
            >
              <p className="px-2.5 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                Personal Dashboard
              </p>
              <div className="space-y-0.5">
                {DASHBOARD_NAV_ITEMS.map((item) => {
                  const active =
                    item.href === "/dashboard"
                      ? pathname === "/dashboard"
                      : pathname?.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
                        active
                          ? "bg-brand-600/15 text-brand-300 ring-1 ring-inset ring-brand-500/30"
                          : "text-slate-300 hover:bg-white/[0.05] hover:text-white"
                      }`}
                    >
                      <DashboardNavIcon
                        iconKey={item.iconKey}
                        className={`h-4 w-4 ${
                          active ? "text-brand-400" : "text-slate-400"
                        }`}
                      />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
                {profile?.is_admin && (
                  <Link
                    href="/dashboard/admin/ads"
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
                      pathname?.startsWith("/dashboard/admin/ads")
                        ? "bg-gold-500/15 text-gold-200 ring-1 ring-inset ring-gold-500/35"
                        : "text-gold-300 hover:bg-gold-500/10 hover:text-gold-200"
                    }`}
                  >
                    <ShieldIcon className="h-4 w-4 text-gold-300" />
                    <span>Ad Moderation</span>
                  </Link>
                )}
              </div>

              {UPCOMING_DASHBOARD_MODULES.length > 0 && (
                <div className="mt-3 border-t border-white/[0.06] pt-3">
                  <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                    Upcoming Modules
                  </p>
                  <div className="space-y-0.5">
                    {UPCOMING_DASHBOARD_MODULES.map((mod) => (
                      <div
                        key={mod.label}
                        className="flex items-center justify-between rounded-lg px-3 py-1.5 text-xs text-slate-500"
                      >
                        <span>{mod.label}</span>
                        <span className="rounded bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-slate-500">
                          {mod.phase}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-3 border-t border-white/[0.06] pt-2">
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="btn-ghost w-full justify-start text-rose-300 hover:bg-rose-500/10 hover:text-rose-200"
                >
                  Sign Out
                </button>
              </div>
            </nav>
          </aside>

          {/* Main Dashboard Content */}
          <main
            className={`min-w-0 w-full max-w-full lg:col-span-9 ${
              isMessagesPage ? "h-full min-h-0 overflow-hidden" : ""
            }`}
          >
            {children}
          </main>
        </div>
      </div>

      <MobileBottomNav />
    </div>
  );
}
