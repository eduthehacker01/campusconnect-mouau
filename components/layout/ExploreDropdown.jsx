"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { EXPLORE_NAV_LINKS, ADVERTISE_NAV_ITEM } from "@/lib/constants/navigation";
import { CategoryIcon, ChevronDownIcon, MegaphoneIcon, ArrowRightIcon } from "@/components/ui/Icons";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

export function ExploreDropdown() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const containerRef = useRef(null);

  const isExploreActive =
    EXPLORE_NAV_LINKS.some((item) => pathname?.startsWith(item.href)) ||
    pathname?.startsWith(ADVERTISE_NAV_ITEM.href);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    const handleWindowScroll = (e) => {
      if (containerRef.current && containerRef.current.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleWindowScroll, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleWindowScroll);
    };
  }, [open]);

  if (EXPLORE_NAV_LINKS.length === 0) return null;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${isExploreActive || open
          ? "bg-brand-600/15 text-brand-300 ring-1 ring-inset ring-brand-500/30"
          : "text-slate-300 hover:bg-white/[0.05] hover:text-white"
          }`}
      >
        <span>Explore</span>
        <ChevronDownIcon
          className={`h-3.5 w-3.5 transition-transform duration-150 ${open ? "rotate-180" : ""
            }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Explore MOUAU Connect"
          className="pop-in absolute top-11 z-50 max-h-[calc(100dvh-5rem)] w-[450px] max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-xl border border-white/[0.14] bg-forest-900 p-2 shadow-[0_20px_50px_rgba(0,0,0,0.8)] lg:left-auto lg:right-0 xl:left-0 xl:right-auto"
        >
          <div className="grid grid-cols-2 gap-1">
            {EXPLORE_NAV_LINKS.map((item) => {
              const active = pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className={`group flex items-start gap-2.5 rounded-lg p-2.5 transition ${active
                    ? "bg-brand-600/15 ring-1 ring-inset ring-brand-500/30"
                    : "hover:bg-white/[0.05]"
                    }`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition ${active
                      ? "border-brand-500/40 bg-brand-600/20 text-brand-300"
                      : "border-white/[0.08] bg-white/[0.03] text-slate-300 group-hover:border-brand-500/40 group-hover:text-brand-300"
                      }`}
                  >
                    <CategoryIcon iconKey={item.iconKey} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">
                      {item.label}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-400">
                      {item.description}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>

          <div className="my-1.5 border-t border-white/[0.08] pt-1.5">
            <Link
              href={ADVERTISE_NAV_ITEM.href}
              role="menuitem"
              onClick={() => setOpen(false)}
              className={`group flex items-center gap-3 rounded-lg border p-2.5 transition ${
                pathname?.startsWith(ADVERTISE_NAV_ITEM.href)
                  ? "border-gold-500/40 bg-gold-500/15"
                  : "border-gold-500/20 bg-gold-500/[0.06] hover:border-gold-500/40 hover:bg-gold-500/10"
              }`}
            >
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-gold-500/35 bg-gold-500/15 text-gold-300"
              >
                <MegaphoneIcon className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-bold tracking-wide text-gold-200">
                    {ADVERTISE_NAV_ITEM.label}
                  </p>
                  <span className="rounded bg-gold-500/20 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-gold-300">
                    Promoted
                  </span>
                </div>
                <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-300">
                  {ADVERTISE_NAV_ITEM.description}
                </p>
              </div>
              <ArrowRightIcon className="h-3.5 w-3.5 shrink-0 text-gold-300 transition group-hover:translate-x-0.5" />
            </Link>
          </div>

          <div className="border-t border-white/[0.08] pt-1.5">
            <ThemeToggle variant="row" />
          </div>
        </div>
      )}
    </div>
  );
}
