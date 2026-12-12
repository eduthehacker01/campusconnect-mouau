"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { EXPLORE_NAV_GROUPS, EXPLORE_NAV_LINKS } from "@/lib/constants/navigation";
import { CategoryIcon, ChevronDownIcon } from "@/components/ui/Icons";

export function ExploreDropdown() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const menuId = "public-explore-menu";

  const isExploreActive = EXPLORE_NAV_LINKS.some((item) =>
    pathname?.startsWith(item.href)
  );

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
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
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
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={menuId}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && !open) {
            event.preventDefault();
            setOpen(true);
            requestAnimationFrame(() => containerRef.current?.querySelector('[role="menuitem"]')?.focus());
          }
        }}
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
          id={menuId}
          role="menu"
          aria-label="Explore MOUAU Connect"
          className="pop-in absolute left-0 top-11 z-50 max-h-[calc(100dvh-5rem)] w-[450px] max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-xl border border-white/[0.14] bg-forest-900 p-2 shadow-[0_20px_50px_rgba(0,0,0,0.8)]"
        >
          <div className="space-y-2">
            {EXPLORE_NAV_GROUPS.map((group) => (
              <section key={group.label} aria-label={group.label}>
                <h2 className="px-2.5 pb-1 pt-1 text-[9px] font-bold uppercase tracking-[0.14em] text-slate-500">
                  {group.label}
                </h2>
                <div className="grid grid-cols-2 gap-1">
                  {group.links.map((item) => {
                    const active = pathname?.startsWith(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        role="menuitem"
                        onClick={() => setOpen(false)}
                        onKeyDown={(event) => {
                          const items = [...containerRef.current.querySelectorAll('[role="menuitem"]')];
                          const index = items.indexOf(event.currentTarget);
                          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                            event.preventDefault();
                            const direction = event.key === "ArrowDown" ? 1 : -1;
                            items[(index + direction + items.length) % items.length]?.focus();
                          } else if (event.key === "Home" || event.key === "End") {
                            event.preventDefault();
                            items[event.key === "Home" ? 0 : items.length - 1]?.focus();
                          } else if (event.key === "Escape") {
                            event.preventDefault();
                            setOpen(false);
                            triggerRef.current?.focus();
                          }
                        }}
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
                          <p className="text-xs font-semibold text-white">{item.label}</p>
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-400">{item.description}</p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
