"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ADMIN_NAV_GROUPS } from "@admin/constants/roles";
import { useAdminPortal } from "@admin/components/AdminAuthGate";
import { ArrowLeftIcon, BellIcon, CloseIcon, MenuIcon, SearchIcon, ShieldIcon } from "@/components/ui/Icons";
import { initials } from "@/lib/utils/format";

export function AdminShell({ activeSection = "overview", children }) {
  const router = useRouter();
  const { admin, roleMeta, can, signOut, accessToken } = useAdminPortal();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState({
    platform: false,
    system: false,
  });
  const [quickQuery, setQuickQuery] = useState("");
  const [unreadAlerts, setUnreadAlerts] = useState(0);

  useEffect(() => {
    if (!accessToken) return;
    fetch("/api/admin/notifications?unreadOnly=1", {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (typeof j?.unreadCount === "number") setUnreadAlerts(j.unreadCount);
      })
      .catch(() => {});
  }, [accessToken, activeSection]);

  const toggleGroup = (id) => {
    setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleQuickSearch = (e) => {
    e.preventDefault();
    const q = quickQuery.trim();
    if (!q) return;
    setMobileNavOpen(false);
    router.push(`/admin-portal/search?q=${encodeURIComponent(q)}`);
  };

  const renderNavContent = (onNavigate) => (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-4 overflow-y-auto px-3 py-4">
        {ADMIN_NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !item.permission || can(item.permission)
          );
          if (visibleItems.length === 0) return null;
          const isCollapsed = Boolean(collapsedGroups[group.id]);

          return (
            <div key={group.id} className="space-y-1">
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                className="flex w-full items-center justify-between px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.11em] text-slate-500 hover:text-slate-900"
              >
                <span>{group.label}</span>
                <span className="text-xs font-bold text-slate-400">
                  {isCollapsed ? "+" : "−"}
                </span>
              </button>

              {!isCollapsed && (
                <div className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const active = activeSection === item.key;
                    return (
                      <Link
                        key={item.key}
                        href={item.href}
                        onClick={onNavigate}
                        className={`flex items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                          active
                            ? "bg-[#1D9D21] text-white shadow-xs"
                            : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        {item.key === "notifications" && unreadAlerts > 0 && (
                          <span
                            className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                              active ? "bg-white text-[#177e1a]" : "bg-rose-600 text-white"
                            }`}
                          >
                            {unreadAlerts}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="space-y-2.5 border-t border-slate-200 bg-slate-50/70 p-3">
        <div className="flex items-center gap-2.5">
          {admin?.avatar_url ? (
            <img
              src={admin.avatar_url}
              alt={admin.full_name}
              className="h-9 w-9 shrink-0 rounded-xl border border-slate-200 object-cover"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1D9D21]/15 text-xs font-bold text-[#136316]">
              {initials(admin?.full_name || "A")}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-slate-900">
              {admin?.full_name || "Administrator"}
            </p>
            <span
              className={`mt-0.5 inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${roleMeta.badgeClass}`}
            >
              {roleMeta.label}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            <ArrowLeftIcon className="h-3 w-3" />
            <span>Exit</span>
          </Link>
          <button
            type="button"
            onClick={signOut}
            className="rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-50"
          >
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f4f8f5] text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open admin menu"
              className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
            >
              <MenuIcon className="h-4 w-4" />
            </button>
            <Link href="/admin-portal" className="flex items-center gap-2">
              <img
                src="/icons/mouau-logo.png"
                alt="MOUAU Connect"
                className="h-8 w-8 shrink-0 object-contain"
              />
              <div className="leading-tight">
                <p className="text-sm font-bold tracking-tight text-slate-900">
                  MOUAU Connect
                </p>
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#177e1a]">
                  Admin Portal
                </p>
              </div>
            </Link>
          </div>

          <form onSubmit={handleQuickSearch} className="hidden max-w-sm flex-1 md:block">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Global search: name, @username, email, report ID…"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs text-slate-900 outline-none transition focus:border-[#1D9D21] focus:bg-white"
              />
            </div>
          </form>

          <div className="flex items-center gap-2">
            <Link
              href="/admin-portal/notifications"
              aria-label="Admin notifications"
              className="relative rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-700 transition hover:bg-slate-100"
            >
              <BellIcon className="h-4 w-4" />
              {unreadAlerts > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-bold text-white">
                  {unreadAlerts}
                </span>
              )}
            </Link>
            <span
              className={`hidden items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold sm:inline-flex ${roleMeta.badgeClass}`}
            >
              <ShieldIcon className="h-3 w-3" />
              {roleMeta.label}
            </span>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              <ArrowLeftIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Main Site</span>
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1440px]">
        <aside className="sticky top-[53px] hidden h-[calc(100vh-53px)] w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
          {renderNavContent(() => {})}
        </aside>

        {mobileNavOpen && (
          <div
            className="fixed inset-0 z-50 flex lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Admin Navigation"
          >
            <div
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
              onClick={() => setMobileNavOpen(false)}
            />
            <div className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <span className="text-xs font-bold uppercase tracking-wider text-[#177e1a]">
                  Admin Navigation
                </span>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close admin menu"
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                {renderNavContent(() => setMobileNavOpen(false))}
              </div>
            </div>
          </div>
        )}

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
