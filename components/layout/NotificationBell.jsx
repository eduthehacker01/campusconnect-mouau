"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { usePwaInstall } from "@/components/pwa/PwaInstallContext";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  fetchNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from "@/lib/data/publishingClient";
import {
  BellIcon,
  CloseIcon,
  MessageSquareIcon,
  UsersIcon,
} from "@/components/ui/Icons";

export function NotificationBell({ channelSuffix = "default" } = {}) {
  const pathname = usePathname();
  const { user, isAuthenticated } = useAuthGate();
  const {
    isInstalled,
    canPromptInstall,
    triggerInstall,
    refreshInstallState,
    isInstallNotifSeen,
    markInstallNotifSeen,
  } = usePwaInstall();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const containerRef = useRef(null);

  const load = useCallback(async () => {
    if (!user?.id) return;
    const res = await fetchNotifications(user.id, 15);
    setItems(res.items);
    setUnreadCount(res.unreadCount);
    setUnreadMessages(res.unreadMessages || 0);
  }, [user?.id]);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      setItems([]);
      setUnreadCount(0);
      setUnreadMessages(0);
      return;
    }
    load();
    const interval = setInterval(load, 45000);
    const supabase = getSupabaseBrowserClient();
    let channel = null;
    try {
      if (supabase) {
        channel = supabase
          .channel(`notif:${user.id}:${channelSuffix}`)
          .on(
            "postgres_changes",
            {
              event: "INSERT",
              schema: "public",
              table: "notifications",
              filter: `user_id=eq.${user.id}`,
            },
            () => {
              load();
            }
          )
          .subscribe();
      }
    } catch {
      channel = null;
    }
    return () => {
      clearInterval(interval);
      if (supabase && channel) {
        try {
          supabase.removeChannel(channel);
        } catch {}
      }
    };
  }, [isAuthenticated, user?.id, load]);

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
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!isAuthenticated) return null;

  const handleMarkOne = async (item) => {
    setOpen(false);
    if (!item.is_read && user?.id) {
      await markNotificationRead(item.id, user.id);
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    }
  };

  const showInstallItem = Boolean(isInstalled || canPromptInstall);
  const installNotifUnread = Boolean(
    user?.id && canPromptInstall && !isInstalled && !isInstallNotifSeen(user.id)
  );
  const totalUnread = unreadCount + (installNotifUnread ? 1 : 0);

  const handleInstallNotifClick = async () => {
    if (user?.id) markInstallNotifSeen(user.id);
    setOpen(false);
    if (!isInstalled) {
      await triggerInstall();
    }
  };

  const handleMarkAll = async () => {
    if (!user?.id) return;
    markInstallNotifSeen(user.id);
    await markAllNotificationsRead(user.id);
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    setUnreadMessages(0);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) {
            load();
            refreshInstallState?.();
          }
        }}
        aria-label="Notifications"
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.04] text-slate-300 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
      >
        <BellIcon className="h-4 w-4" />
        {totalUnread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white ring-2 ring-forest-950">
            {totalUnread > 9 ? "9+" : totalUnread}
          </span>
        )}
      </button>

      {open && (
        <>
          {/* Subtle mobile dark overlay behind the panel to separate from page content */}
          {typeof document !== "undefined" && createPortal(
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-x-0 top-[61px] z-[30] h-[calc(100dvh-61px)] bg-black/60 sm:hidden"
            />,
            document.body
          )}

          <div
            role="menu"
            aria-label="Notifications"
            className="pop-in fixed inset-x-3 top-[64px] z-50 max-h-[calc(100dvh-5.5rem)] w-auto overflow-y-auto overscroll-contain rounded-xl border border-white/[0.14] bg-forest-900 p-2.5 shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-80 sm:max-w-[calc(100vw-1.5rem)]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] px-2 pb-2 pt-0.5">
              <span className="text-xs font-semibold text-white">
                Notifications
              </span>
              <div className="flex items-center gap-2">
                {totalUnread > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAll}
                    className="text-[11px] font-medium text-brand-400 hover:text-brand-300"
                  >
                    Mark all read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close notifications"
                  className="rounded-md p-1 text-slate-400 transition hover:bg-white/[0.08] hover:text-white"
                >
                  <CloseIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {unreadMessages > 0 && (
              <Link
                href="/dashboard/messages"
                onClick={() => setOpen(false)}
                className="mt-1.5 flex items-center justify-between rounded-lg border border-brand-500/30 bg-brand-600/15 px-3 py-2 text-xs font-medium text-brand-300 transition hover:bg-brand-600/25"
              >
                <span className="inline-flex items-center gap-2">
                  <MessageSquareIcon className="h-3.5 w-3.5" />
                  <span>
                    {unreadMessages} unread direct{" "}
                    {unreadMessages === 1 ? "message" : "messages"}
                  </span>
                </span>
                <span>Open →</span>
              </Link>
            )}

            <div className="mt-1.5 max-h-[min(60vh,18rem)] space-y-1 overflow-y-auto">
              {/* Persistent App Install Notification (only shown when native prompt/share is ready or already installed) */}
              {showInstallItem && (
                <button
                  type="button"
                  onClick={handleInstallNotifClick}
                  className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                    isInstalled
                      ? "text-slate-400 hover:bg-white/[0.04]"
                      : installNotifUnread
                      ? "bg-brand-600/10 text-white hover:bg-brand-600/20"
                      : "text-slate-200 hover:bg-white/[0.06]"
                  }`}
                >
                  <img
                    src="/icons/icon-192.png"
                    alt=""
                    className="mt-0.5 h-6 w-6 shrink-0 rounded-md border border-white/10 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold leading-snug">
                        {isInstalled ? "MOUAU Connect Installed" : "Install MOUAU Connect"}
                      </p>
                      {isInstalled ? (
                        <span className="shrink-0 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                          Installed ✓
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          Install
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {isInstalled
                        ? "MOUAU Connect is installed on this device."
                        : "Tap to install MOUAU Connect on your device."}
                    </p>
                  </div>
                  {installNotifUnread && !isInstalled && (
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-400" />
                  )}
                </button>
              )}

              {!showInstallItem && items.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-slate-400">
                  You&apos;re all caught up. New messages, replies, and followers
                  will appear here.
                </p>
              ) : (
                items.map((item) => (
                  <Link
                    key={item.id}
                    href={item.href || "/dashboard"}
                    onClick={() => handleMarkOne(item)}
                    className={`flex items-start gap-2.5 rounded-lg px-2.5 py-2 text-xs transition ${item.is_read
                      ? "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                      : "bg-brand-600/10 text-white hover:bg-brand-600/20"
                      }`}
                  >
                    <span className="mt-0.5 shrink-0 text-brand-400">
                      {item.type === "follow" ? (
                        <UsersIcon className="h-3.5 w-3.5" />
                      ) : (
                        <MessageSquareIcon className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium leading-snug">{item.title}</p>
                      {item.body && (
                        <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-400">
                          {item.body}
                        </p>
                      )}
                    </div>
                    {!item.is_read && (
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-400" />
                    )}
                  </Link>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
