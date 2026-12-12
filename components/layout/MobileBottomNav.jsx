"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isSectionEnabled } from "@/lib/constants/navigation";
import {
  BriefcaseIcon,
  CalendarIcon,
  HeartIcon,
  HomeIcon,
  ShoppingBagIcon,
} from "@/components/ui/Icons";

const ALL_MOBILE_TABS = [
  { href: "/", label: "Home", Icon: HomeIcon, exact: true },
  { href: "/marketplace", label: "Market", Icon: ShoppingBagIcon, sectionKey: "marketplace" },
  { href: "/jobs", label: "Jobs", Icon: BriefcaseIcon, sectionKey: "jobs" },
  { href: "/dating", label: "Dating", Icon: HeartIcon, sectionKey: "dating", featured: true },
  { href: "/events", label: "Events", Icon: CalendarIcon, sectionKey: "events" },
];

const MOBILE_TABS = ALL_MOBILE_TABS.filter((tab) =>
  isSectionEnabled(tab.sectionKey)
);

export function MobileBottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Mobile Quick Navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.1] bg-forest-950/95 backdrop-blur-xl md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div
        className="mx-auto grid max-w-md"
        style={{
          gridTemplateColumns: `repeat(${MOBILE_TABS.length}, minmax(0, 1fr))`,
        }}
      >
        {MOBILE_TABS.map(({ href, label, Icon, exact, featured }) => {
          const active = exact
            ? pathname === href
            : pathname?.startsWith(href);

          if (featured) {
            return (
              <Link
                key={href}
                href={href}
                className={`flex min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 py-2 text-[10px] font-medium transition active:scale-95 ${
                  active ? "text-pink-400" : "text-pink-400/90 hover:text-pink-300"
                }`}
              >
                <span
                  className={`flex h-7 w-9 items-center justify-center rounded-full transition ${
                    active ? "bg-pink-500/20" : ""
                  }`}
                >
                  <Icon className="h-5 w-5 fill-pink-500 text-pink-500" />
                </span>
                <span className="max-w-full truncate text-pink-400">
                  {label}
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={href}
              href={href}
              className={`flex min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 py-2 text-[10px] font-medium transition active:scale-95 ${
                active ? "text-brand-400" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <span
                className={`flex h-7 w-9 items-center justify-center rounded-full transition ${
                  active ? "bg-brand-600/20" : ""
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${
                    active ? "text-brand-400" : "text-slate-400"
                  }`}
                />
              </span>
              <span className="max-w-full truncate">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
