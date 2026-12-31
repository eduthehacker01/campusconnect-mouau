"use client";

import { useState, useCallback, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Logo } from "@/components/ui/Logo";
import { ExploreDropdown } from "@/components/layout/ExploreDropdown";
import { MobileNavDrawer } from "@/components/layout/MobileNavDrawer";
import { UserMenuDropdown } from "@/components/layout/UserMenuDropdown";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { PRIMARY_NAV_LINKS, EXPLORE_NAV_LINKS } from "@/lib/constants/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  SearchIcon,
  MenuIcon,
  MessageSquareIcon,
  HeartIcon,
} from "@/components/ui/Icons";

export function PublicNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, user, profile, signOut, openAuthPrompt } = useAuthGate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const p = pathname || "/";
    const isMarketplace = p === "/marketplace" || p.startsWith("/marketplace/");
    const isAuth = /^\/(login|signup|forgot-password|reset-password|auth\/)/i.test(p);
    if (!isMarketplace && !isAuth) {
      const full = `${window.location.pathname}${window.location.search || ""}`;
      try {
        window.sessionStorage.setItem("mouau_prev_non_marketplace_url", full);
      } catch {}
    }
  }, [pathname]);

  const closeMobile = useCallback(() => setMobileOpen(false), []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search");
  };

  return (
    <>
      <header
        style={{ paddingTop: "env(safe-area-inset-top)" }}
        className="sticky top-0 z-50 border-b border-white/[0.08] bg-forest-950/85 backdrop-blur-xl"
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3.5 py-3 sm:px-4 lg:gap-3 lg:px-6 xl:gap-4">
          <div className="shrink-0">
            <Logo />
          </div>

          <nav
            aria-label="Main Public Navigation"
            className="hidden min-w-0 items-center gap-0.5 lg:flex xl:gap-1"
          >
            {PRIMARY_NAV_LINKS.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname?.startsWith(item.href);

              if (item.featured) {
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition xl:px-3 ${
                      active
                        ? "bg-pink-500/15 text-pink-300 ring-1 ring-inset ring-pink-500/30"
                        : "text-pink-400 hover:bg-white/[0.05] hover:text-pink-300"
                    }`}
                  >
                    <HeartIcon className="h-3.5 w-3.5 fill-pink-400 text-pink-400" />
                    <span>{item.label}</span>
                  </Link>
                );
              }

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition xl:px-3 ${
                    active
                      ? "bg-brand-600/15 text-brand-300 ring-1 ring-inset ring-brand-500/30"
                      : "text-slate-300 hover:bg-white/[0.05] hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            {EXPLORE_NAV_LINKS.length > 0 && <ExploreDropdown />}
            <Link
              href="/dashboard/messages"
              onClick={(e) => {
                if (!isAuthenticated) {
                  e.preventDefault();
                  openAuthPrompt({
                    title: "Open MOUAU Connect Chats",
                    message:
                      "Log in or create a free account to message friends, sellers, and community members.",
                    nextUrl: "/dashboard/messages",
                  });
                }
              }}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition xl:px-3 ${
                pathname?.startsWith("/dashboard/messages")
                  ? "bg-brand-600/15 text-brand-300 ring-1 ring-inset ring-brand-500/30"
                  : "text-slate-300 hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              <MessageSquareIcon className="h-3.5 w-3.5" />
              <span>Chats</span>
            </Link>
          </nav>

          <div className="hidden shrink-0 items-center gap-2 lg:flex xl:gap-2.5">
            <form onSubmit={handleSearchSubmit} className="relative">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  const nextValue = e.target.value;
                  const hadQuery = Boolean(searchQuery.trim());
                  setSearchQuery(nextValue);
                  if (pathname === "/search" && nextValue === "" && hadQuery) {
                    router.push("/search");
                  }
                }}
                placeholder="Search…"
                aria-label="Search MOUAU Connect"
                className="w-28 rounded-lg border border-white/[0.1] bg-forest-900/90 py-1.5 pl-8 pr-2.5 text-xs text-slate-100 placeholder-slate-400 transition-all focus:w-40 focus:border-brand-500/70 focus:outline-none focus:ring-2 focus:ring-brand-500/20 xl:w-44 xl:focus:w-52"
              />
            </form>

            {isAuthenticated ? (
              <div className="flex items-center gap-2">
                <NotificationBell channelSuffix="desktop" />
                <UserMenuDropdown />
              </div>
            ) : (
              <div className="flex shrink-0 items-center gap-2">
                <Link href="/login" className="btn-ghost shrink-0 whitespace-nowrap px-3 py-1.5">
                  Log In
                </Link>
                <Link href="/signup" className="btn-primary shrink-0 whitespace-nowrap px-3.5 py-1.5">
                  Sign Up
                </Link>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 lg:hidden">
            {isAuthenticated && <NotificationBell channelSuffix="mobile" />}
            <Link
              href="/search"
              aria-label="Search"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.05] text-slate-200 transition hover:border-white/20 hover:text-white"
            >
              <SearchIcon className="h-5 w-5" />
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.05] text-slate-100 transition hover:border-white/20 hover:text-white"
            >
              <MenuIcon className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      <MobileNavDrawer
        open={mobileOpen}
        onClose={closeMobile}
        isAuthenticated={isAuthenticated}
        user={user}
        profile={profile}
        onSignOut={signOut}
      />
    </>
  );
}
