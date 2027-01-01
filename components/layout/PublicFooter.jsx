"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/ui/Logo";
import { IndependentPlatformNotice } from "@/components/layout/IndependentPlatformNotice";
import {
  PRIMARY_NAV_LINKS,
  EXPLORE_NAV_LINKS,
  ADVERTISE_NAV_ITEM,
} from "@/lib/constants/navigation";

export function PublicFooter() {
  const pathname = usePathname();
  const isHomePage = pathname === "/";

  return (
    <footer className="mt-20 border-t border-white/[0.08] bg-forest-950/95 pb-20 text-gray-200 md:pb-0">
      <div className="mx-auto max-w-7xl px-4 py-12 lg:px-6">
        {isHomePage ? (
          <div className="grid gap-10 md:grid-cols-12">
            <div className={EXPLORE_NAV_LINKS.length > 0 ? "md:col-span-5" : "md:col-span-7"}>
              <Logo />
              <p className="mt-3.5 max-w-sm text-xs leading-relaxed text-gray-200 sm:text-sm">
                Connecting People. Creating Opportunities. Building Communities.
              </p>
            </div>

            <div className={EXPLORE_NAV_LINKS.length > 0 ? "md:col-span-3" : "md:col-span-5"}>
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                Platform
              </h3>
              <ul className="mt-3.5 space-y-2.5 text-xs">
                {PRIMARY_NAV_LINKS.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="transition hover:text-white"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href="/search" className="transition hover:text-white">
                    Global Search
                  </Link>
                </li>
                <li>
                  <Link href={ADVERTISE_NAV_ITEM.href} className="font-medium text-gold-300 transition hover:text-gold-200">
                    {ADVERTISE_NAV_ITEM.label}
                  </Link>
                </li>
              </ul>
            </div>

            {EXPLORE_NAV_LINKS.length > 0 && (
              <div className="md:col-span-4">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  Explore
                </h3>
                <ul className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                  {EXPLORE_NAV_LINKS.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className="transition hover:text-white"
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <div>
            <Logo />
            <p className="mt-3.5 max-w-sm text-xs leading-relaxed text-gray-200 sm:text-sm">
              Connecting People. Creating Opportunities. Building Communities.
            </p>
          </div>
        )}

        <IndependentPlatformNotice className="mt-8" />

        <div className="mt-6 flex flex-col items-center justify-between gap-3 border-t border-white/[0.06] pt-6 text-[11px] text-gray-300 sm:flex-row">
          <p>© {new Date().getFullYear()} MOUAU Connect. All rights reserved.</p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
            <Link href="/about" className="transition hover:text-white">
              About Us
            </Link>
            <Link href="/safety" className="transition hover:text-white">
              Safety
            </Link>
            <Link href="/help" className="transition hover:text-white">
              Help &amp; Support
            </Link>
            <Link href="/privacy" className="transition hover:text-white">
              Privacy Policy
            </Link>
            <Link href="/terms" className="transition hover:text-white">
              Terms of Service
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
