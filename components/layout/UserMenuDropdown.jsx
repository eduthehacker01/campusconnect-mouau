"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { initials } from "@/lib/utils/format";
import {
  ChevronDownIcon,
  ClockIcon,
  HomeIcon,
  MegaphoneIcon,
  ShieldIcon,
  UserIcon,
} from "@/components/ui/Icons";

export function UserMenuDropdown() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const pathname = usePathname();
  const router = useRouter();
  const { user, profile, signOut } = useAuthGate();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onScroll = (e) => {
      if (containerRef.current && containerRef.current.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll);
    };
  }, [open]);

  const displayName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.email?.split("@")[0] ||
    "Member";
  const username = profile?.username || user?.user_metadata?.username;
  const category =
    profile?.account_category ||
    profile?.role ||
    user?.user_metadata?.account_category ||
    "Community Member";

  const handleSignOut = async () => {
    setOpen(false);
    await signOut();
    if (pathname?.startsWith("/dashboard")) {
      router.push("/");
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="inline-flex items-center gap-2 rounded-lg border border-white/[0.1] bg-white/[0.04] py-1 pl-1.5 pr-2.5 text-xs font-medium text-slate-200 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
      >
        {profile?.avatar_url ? (
          <img
            src={profile.avatar_url}
            alt={displayName}
            className="h-6 w-6 rounded-md object-cover"
          />
        ) : (
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand-600/25 text-[10px] font-bold text-brand-300">
            {initials(displayName)}
          </span>
        )}
        <span className="max-w-[110px] truncate">{displayName.split(" ")[0]}</span>
        <ChevronDownIcon
          className={`h-3.5 w-3.5 text-slate-400 transition-transform ${open ? "rotate-180" : ""
            }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="User account menu"
          className="pop-in absolute right-0 top-11 z-50 max-h-[calc(100dvh-5rem)] w-60 max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-xl border border-white/[0.14] bg-forest-900 p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.8)]"
        >
          <Link
            href={username ? `/people/${username}` : "/dashboard/profile"}
            onClick={() => setOpen(false)}
            className="block rounded-lg border-b border-white/[0.06] px-3 py-2.5 transition hover:bg-white/[0.06]"
          >
            <p className="truncate text-xs font-semibold text-white">
              {displayName}
            </p>
            {username && (
              <p className="truncate text-[11px] text-brand-400">@{username}</p>
            )}
            <p className="mt-0.5 truncate text-[10px] text-slate-400">
              {category}
            </p>
          </Link>

          <div className="py-1">
            <Link
              href="/dashboard"
              role="menuitem"
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/[0.06] hover:text-white"
            >
              <HomeIcon className="h-3.5 w-3.5 text-brand-400" />
              <span>Dashboard</span>
            </Link>
            <Link
              href="/dashboard/advertise"
              role="menuitem"
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-gold-200 transition hover:bg-gold-500/10 hover:text-gold-100"
            >
              <MegaphoneIcon className="h-3.5 w-3.5 text-gold-300" />
              <span>Advertise</span>
            </Link>
            <Link
              href="/dashboard/profile"
              role="menuitem"
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/[0.06] hover:text-white"
            >
              <UserIcon className="h-3.5 w-3.5 text-slate-400" />
              <span>Edit Profile</span>
            </Link>
            {username && (
              <Link
                href={`/people/${username}`}
                role="menuitem"
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/[0.06] hover:text-white"
              >
                <UserIcon className="h-3.5 w-3.5 text-slate-400" />
                <span>View Public Profile</span>
              </Link>
            )}
            <Link
              href="/dashboard/account"
              role="menuitem"
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/[0.06] hover:text-white"
            >
              <ShieldIcon className="h-3.5 w-3.5 text-slate-400" />
              <span>Account Settings</span>
            </Link>
            <Link
              href="/dashboard/activity"
              role="menuitem"
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/[0.06] hover:text-white"
            >
              <ClockIcon className="h-3.5 w-3.5 text-slate-400" />
              <span>Account Activity</span>
            </Link>
          </div>

          <div className="border-t border-white/[0.06] pt-1">
            <button
              type="button"
              role="menuitem"
              onClick={handleSignOut}
              className="flex w-full items-center rounded-lg px-3 py-2 text-left text-xs font-medium text-rose-300 transition hover:bg-rose-500/10 hover:text-rose-200"
            >
              Sign Out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
