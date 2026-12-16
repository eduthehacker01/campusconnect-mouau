"use client";

import { useState } from "react";
import Link from "next/link";
import { ADMIN_NAV_GROUPS } from "@admin/constants/roles";
import { useAdminPortal } from "@admin/components/AdminAuthGate";
import { ArrowLeftIcon, CloseIcon, MenuIcon, ShieldIcon } from "@/components/ui/Icons";
import { initials } from "@/lib/utils/format";

export function AdminShell({ activeSection = "overview", children }) {
  const { admin, roleMeta, can, signOut } = useAdminPortal();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState({});

  const toggleGroup = (id) => {
    setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderNavContent = (onNavigate) => (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-5 overflow-y-auto px-3 py-4">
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
                className="flex w-full items-center justify-between px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500 hover:text-slate-800"
              >
                <span>{group.label}</span>
                <span className="text-[10px]">{isCollapsed ? "+" : "−"}</span>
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
                        className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium transition ${
                          active
                            ? "bg-[#1D9D21] text-white shadow-sm"
                            : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        {!item.ready && (
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                              active
                                ? "bg-white/20 text-white"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            P{item.phase}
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

      <div className="border-t border-slate-200 p-3 space-y-2.5 bg-slate-50/70">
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
              className={`mt-0.5 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${roleMeta.badgeClass}`}
            >
              {roleMeta.label}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={signOut}
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700"
        >
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f4f8f5] text-slate-900">
      {/* Top Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="flex h-14 items-center justify-between gap-3 px-4 lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open admin menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 lg:hidden"
            >
              <MenuIcon className="h-4 w-4" />
            </button>

            <Link href="/admin-portal" className="flex min-w-0 items-center gap-2.5">
              <img
                src="/icons/mouau-logo.png"
                alt="MOUAU Connect"
                className="h-8 w-8 shrink-0 object-contain"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900">
                  MOUAU Connect
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#177e1a]">
                  Admin Portal
                </p>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`hidden items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold sm:inline-flex ${roleMeta.badgeClass}`}
            >
              <ShieldIcon className="h-3 w-3" />
              <span>{roleMeta.label}</span>
            </span>

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
            >
              <ArrowLeftIcon className="h-3.5 w-3.5" />
              <span>Exit to Site</span>
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1440px]">
        {/* Desktop Sidebar */}
        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
          {renderNavContent(() => {})}
        </aside>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              onClick={() => setMobileNavOpen(false)}
              className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs"
            />
            <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-2xl">
              <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4">
                <span className="text-xs font-bold uppercase tracking-wider text-[#177e1a]">
                  Admin Navigation
                </span>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close admin menu"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600"
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-hidden">
                {renderNavContent(() => setMobileNavOpen(false))}
              </div>
            </aside>
          </div>
        )}

        {/* Main Workspace */}
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
