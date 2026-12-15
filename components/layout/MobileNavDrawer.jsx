"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  PRIMARY_NAV_LINKS,
  EXPLORE_NAV_LINKS,
  ADVERTISE_NAV_ITEM,
} from "@/lib/constants/navigation";
import {
  CategoryIcon,
  ChevronDownIcon,
  CloseIcon,
  MegaphoneIcon,
} from "@/components/ui/Icons";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

export function MobileNavDrawer({ open, onClose, isAuthenticated, user, profile, onSignOut }) {
  const pathname = usePathname();
  const router = useRouter();
  const [exploreOpen, setExploreOpen] = useState(true);
  const [query, setQuery] = useState("");

  useEffect(() => {
    onClose();
  }, [pathname, onClose]);

  useEffect(() => {
    if (!open) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [open]);

  if (!open) return null;

  const handleSearch = (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    onClose();
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search");
  };

  return (
    <div
      className="fixed inset-0 z-[65] touch-none bg-black/70 backdrop-blur-sm lg:hidden"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[100dvh] w-80 max-w-[85vw] touch-pan-y flex-col overflow-y-auto overscroll-contain border-r border-white/[0.08] bg-forest-950 p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
          <span className="text-sm font-semibold text-white">
            MOUAU Connect
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSearch} className="mt-4">
          <div className="flex gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search MOUAU Connect…"
              aria-label="Search public content"
              className="w-full rounded-lg border border-white/[0.1] bg-forest-900 px-3 py-2 text-xs text-white placeholder-slate-400 focus:border-brand-500 focus:outline-none"
            />
            <button type="submit" className="btn-primary px-3 py-2">
              Go
            </button>
          </div>
        </form>

        <nav aria-label="Mobile Primary Navigation" className="mt-4 space-y-1">
          {PRIMARY_NAV_LINKS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                className={`block rounded-lg px-3 py-2 text-sm font-medium transition ${
                  item.featured
                    ? active
                      ? "bg-pink-500/15 text-pink-300 ring-1 ring-inset ring-pink-500/30"
                      : "text-pink-400 hover:bg-white/[0.05] hover:text-pink-300"
                    : active
                    ? "bg-brand-600/15 text-brand-300 ring-1 ring-inset ring-brand-500/30"
                    : "text-slate-300 hover:bg-white/[0.05] hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {EXPLORE_NAV_LINKS.length > 0 && (
          <div className="mt-4 border-t border-white/[0.08] pt-4">
            <button
              type="button"
              onClick={() => setExploreOpen((v) => !v)}
              aria-expanded={exploreOpen}
              className="flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400"
            >
              <span>Explore</span>
              <ChevronDownIcon
                className={`h-3.5 w-3.5 transition-transform ${
                  exploreOpen ? "rotate-180" : ""
                }`}
              />
            </button>
            {exploreOpen && (
              <div className="mt-1 space-y-0.5">
                {EXPLORE_NAV_LINKS.map((item) => {
                  const active = pathname?.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onClose}
                      className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                        active
                          ? "bg-brand-600/15 text-brand-300"
                          : "text-slate-300 hover:bg-white/[0.05] hover:text-white"
                      }`}
                    >
                      <CategoryIcon
                        iconKey={item.iconKey}
                        className="h-4 w-4 text-slate-400"
                      />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
                <div className="my-1.5 border-t border-white/[0.08] pt-1.5">
                  <Link
                    href={ADVERTISE_NAV_ITEM.href}
                    onClick={onClose}
                    className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm font-semibold transition ${
                      pathname?.startsWith(ADVERTISE_NAV_ITEM.href)
                        ? "border-gold-500/40 bg-gold-500/15 text-gold-200"
                        : "border-gold-500/20 bg-gold-500/[0.06] text-gold-300 hover:border-gold-500/40 hover:bg-gold-500/10"
                    }`}
                  >
                    <MegaphoneIcon className="h-4 w-4 shrink-0 text-gold-300" />
                    <span>{ADVERTISE_NAV_ITEM.label}</span>
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="mt-auto space-y-3 border-t border-white/[0.08] pt-4">
          <ThemeToggle variant="row" />
          {isAuthenticated ? (
            <div className="space-y-2">
              <div className="rounded-lg border border-white/[0.06] bg-forest-900/70 px-3 py-2">
                <p className="truncate text-xs font-semibold text-white">
                  {profile?.full_name || user?.user_metadata?.full_name || "Member"}
                </p>
                <p className="truncate text-[11px] text-slate-400">
                  {profile?.account_category || user?.email}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/dashboard"
                  onClick={onClose}
                  className="btn-primary py-2 text-center"
                >
                  Dashboard
                </Link>
                <Link
                  href="/dashboard/profile"
                  onClick={onClose}
                  className="btn-secondary py-2 text-center"
                >
                  My Profile
                </Link>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSignOut();
                  onClose();
                }}
                className="btn-danger w-full"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/login"
                onClick={onClose}
                className="btn-secondary text-center"
              >
                Log In
              </Link>
              <Link
                href="/signup"
                onClick={onClose}
                className="btn-primary text-center"
              >
                Sign Up
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
