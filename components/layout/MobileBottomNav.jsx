"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { usePublicMobileNavigation } from "@/components/layout/PublicMobileNavigationContext";
import { EXPLORE_NAV_LINKS } from "@/lib/constants/navigation";
import {
  BriefcaseIcon,
  CategoryIcon,
  HomeIcon,
  MessageSquareIcon,
  ShoppingBagIcon,
} from "@/components/ui/Icons";

const MOBILE_TABS = [
  { href: "/", label: "Home", Icon: HomeIcon, exact: true },
  { href: "/marketplace", label: "Market", Icon: ShoppingBagIcon },
  { label: "Explore", explore: true },
  { href: "/jobs", label: "Jobs", Icon: BriefcaseIcon },
  { href: "/dashboard/messages", label: "Chat", Icon: MessageSquareIcon, authRequired: true },
];

function TabIcon({ tab, active }) {
  if (tab.explore) {
    return (
      <CategoryIcon
        iconKey="communities"
        className={`h-5 w-5 ${active ? "text-brand-400" : "text-slate-400"}`}
      />
    );
  }
  return (
    <tab.Icon
      className={`h-5 w-5 ${active ? "text-brand-400" : "text-slate-400"}`}
    />
  );
}

export function MobileBottomNav() {
  const pathname = usePathname();
  const { isAuthenticated, openAuthPrompt } = useAuthGate();
  const { openMobileNavigation } = usePublicMobileNavigation();

  return (
    <nav
      aria-label="Mobile Quick Navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.1] bg-forest-950/95 backdrop-blur-xl md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-auto grid max-w-md grid-cols-5">
        {MOBILE_TABS.map((tab) => {
          const active = tab.explore
            ? EXPLORE_NAV_LINKS.some((item) => pathname?.startsWith(item.href))
            : tab.exact
              ? pathname === tab.href
              : pathname?.startsWith(tab.href);
          const className = `flex min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 py-2 text-[10px] font-medium transition active:scale-95 ${active ? "text-brand-400" : "text-slate-400 hover:text-slate-200"}`;
          const content = (
            <>
              <span className={`flex h-7 w-9 items-center justify-center rounded-full ${active ? "bg-brand-600/20" : ""}`}>
                <TabIcon tab={tab} active={active} />
              </span>
              <span className="max-w-full truncate">{tab.label}</span>
            </>
          );

          if (tab.explore) {
            return (
              <button
                key="explore"
                type="button"
                onClick={openMobileNavigation}
                aria-label="Open Explore navigation"
                aria-haspopup="dialog"
                className={className}
              >
                {content}
              </button>
            );
          }

          if (tab.authRequired && !isAuthenticated) {
            return (
              <button
                key={tab.href}
                type="button"
                onClick={() => openAuthPrompt({
                  title: "Sign in to chat with MOUAU members",
                  message: "Log in or create a free account to send and read direct messages.",
                  nextUrl: tab.href,
                })}
                aria-label="Open Chat"
                className={className}
              >
                {content}
              </button>
            );
          }

          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-label={tab.authRequired ? "Open Chat" : undefined}
              className={className}
            >
              {content}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
