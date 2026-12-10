"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  BriefcaseIcon,
  CalendarIcon,
  HeartIcon,
  HomeIcon,
  MessageSquareIcon,
  ShoppingBagIcon,
} from "@/components/ui/Icons";

const MOBILE_TABS = [
  { href: "/", label: "Home", Icon: HomeIcon, exact: true },
  { href: "/marketplace", label: "Market", Icon: ShoppingBagIcon },
  { href: "/jobs", label: "Jobs", Icon: BriefcaseIcon },
  { href: "/dating", label: "Dating", Icon: HeartIcon, featured: true },
  { href: "/events", label: "Events", Icon: CalendarIcon },
  { href: "/dashboard/messages", label: "Chat", Icon: MessageSquareIcon, authRequired: true },
];

export function MobileBottomNav() {
  const pathname = usePathname();
  const { isAuthenticated, openAuthPrompt } = useAuthGate();

  return (
    <nav
      aria-label="Mobile Quick Navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.1] bg-forest-950/95 backdrop-blur-xl md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-auto grid max-w-md grid-cols-6">
        {MOBILE_TABS.map(({ href, label, Icon, exact, authRequired, featured }) => {
          const active = exact
            ? pathname === href
            : pathname?.startsWith(href);

          if (featured) {
            return (
              <Link
                key={href}
                href={href}
                className="flex min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 text-[10px] font-semibold text-rose-300 transition active:scale-95"
              >
                <span
                  className={`-mt-2 flex h-8 w-10 items-center justify-center rounded-full bg-gradient-to-tr from-rose-500 to-pink-500 text-white shadow-[0_0_16px_rgba(244,63,94,0.65)] transition ${
                    active
                      ? "ring-2 ring-white/80 scale-105"
                      : "ring-2 ring-rose-300/60 hover:brightness-110"
                  }`}
                >
                  <Icon className="h-4 w-4 fill-white text-white" />
                </span>
                <span className={`max-w-full truncate ${active ? "text-white" : "text-rose-300"}`}>
                  {label}
                </span>
              </Link>
            );
          }

          if (authRequired && !isAuthenticated) {
            return (
              <button
                key={href}
                type="button"
                onClick={() =>
                  openAuthPrompt({
                    title: "Sign in to chat with MOUAU members",
                    message:
                      "Log in or create a free account to send and read direct messages.",
                    nextUrl: href,
                  })
                }
                className="flex min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 py-2 text-[10px] font-medium text-slate-400 transition active:scale-95"
              >
                <span className="flex h-7 w-9 items-center justify-center rounded-full">
                  <Icon className="h-5 w-5 text-slate-400" />
                </span>
                <span className="max-w-full truncate">{label}</span>
              </button>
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
