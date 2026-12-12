"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  PRIMARY_NAV_LINKS,
  EXPLORE_NAV_LINKS,
} from "@/lib/constants/navigation";
import {
  CategoryIcon,
  ChevronDownIcon,
  CloseIcon,
  MessageSquareIcon,
} from "@/components/ui/Icons";

export function MobileNavDrawer({ open, onClose, isAuthenticated, user, profile, onSignOut }) {
  const pathname = usePathname();
  const router = useRouter();
  const { openAuthPrompt } = useAuthGate();
  const [exploreOpen, setExploreOpen] = useState(true);
  const [query, setQuery] = useState("");
  const panelRef = useRef(null);
  const closeButtonRef = useRef(null);

  useEffect(() => {
    onClose();
  }, [pathname, onClose]);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = panelRef.current?.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      previousFocus?.focus?.();
    };
  }, [open, onClose]);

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
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="MOUAU Connect navigation"
        onClick={(e) => e.stopPropagation()}
        className="flex h-[100dvh] w-80 max-w-[85vw] touch-pan-y flex-col overflow-y-auto overscroll-contain border-r border-white/[0.08] bg-forest-950 p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
          <span className="text-sm font-semibold text-white">
            MOUAU Connect
          </span>
          <button
            ref={closeButtonRef}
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

        <Link
          href="/dashboard/messages"
          onClick={(event) => {
            if (!isAuthenticated) {
              event.preventDefault();
              onClose();
              openAuthPrompt({
                title: "Open MOUAU Connect Chats",
                message: "Log in or create a free account to message friends, sellers, and community members.",
                nextUrl: "/dashboard/messages",
              });
            } else {
              onClose();
            }
          }}
          className={`mt-2 flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition ${pathname?.startsWith("/dashboard/messages") ? "bg-brand-600/15 text-brand-300" : "text-slate-300 hover:bg-white/[0.05] hover:text-white"}`}
        >
          <MessageSquareIcon className="h-4 w-4" />
          Chats
        </Link>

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
              </div>
            )}
          </div>
        )}

        <div className="mt-auto border-t border-white/[0.08] pt-4">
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
