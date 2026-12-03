"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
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

export function NotificationBell() {
  const pathname = usePathname();
  const { user, isAuthenticated } = useAuthGate();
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
    return () => clearInterval(interval);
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

  const handleMarkAll = async () => {
    if (!user?.id) return;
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
          if (next) load();
        }}
        aria-label="Notifications"
        aria-expanded={open}
        className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.05] text-slate-200 transition hover:border-brand-500/40 hover:bg-white/[0.1] hover:text-white active:scale-95"
      >
        <BellIcon className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-brand-500 px-1 text-[11px] font-bold text-white ring-2 ring-forest-950">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Notifications"
          className="pop-in fixed inset-x-3 top-16 z-50 overscroll-contain rounded-2xl border border-white/[0.12] bg-forest-900/98 p-3 shadow-2xl shadow-black/80 backdrop-blur-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-14 sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-white/[0.08] px-2 pb-2.5 pt-1">
            <span className="text-sm font-semibold text-white">
              Notifications
            </span>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAll}
                  className="text-xs font-medium text-brand-400 hover:text-brand-300"
                >
                  Mark all read
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-white/[0.08] hover:text-white sm:hidden"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
          </div>

          {unreadMessages > 0 && (
            <Link
              href="/dashboard/messages"
              onClick={() => setOpen(false)}
              className="mt-2 flex items-center justify-between rounded-xl border border-brand-500/35 bg-brand-600/15 px-3.5 py-2.5 text-xs font-semibold text-brand-300 transition hover:bg-brand-600/25"
            >
              <span className="inline-flex items-center gap-2">
                <MessageSquareIcon className="h-4 w-4" />
                <span>
                  {unreadMessages} unread{" "}
                  {unreadMessages === 1 ? "message" : "messages"}
                </span>
              </span>
              <span>Open Chat →</span>
            </Link>
          )}

          <div className="mt-2 max-h-[60dvh] space-y-1.5 overflow-y-auto overscroll-contain sm:max-h-80">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <BellIcon className="mx-auto h-7 w-7 text-slate-500" />
                <p className="mt-2.5 text-sm font-medium text-slate-200">
                  All caught up
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  New messages, replies, and followers will appear here.
                </p>
              </div>
            ) : (
              items.map((item) => (
                <Link
                  key={item.id}
                  href={item.href || "/dashboard"}
                  onClick={() => handleMarkOne(item)}
                  className={`flex items-start gap-3 rounded-xl px-3 py-2.5 text-xs transition ${
                    item.is_read
                      ? "text-slate-400 hover:bg-white/[0.05] hover:text-slate-200"
                      : "bg-brand-600/12 text-white hover:bg-brand-600/20"
                  }`}
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600/15 text-brand-400">
                    {item.type === "follow" ? (
                      <UsersIcon className="h-4 w-4" />
                    ) : (
                      <MessageSquareIcon className="h-4 w-4" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium leading-snug">
                      {item.title}
                    </p>
                    {item.body && (
                      <p className="mt-0.5 line-clamp-2 text-xs text-slate-400">
                        {item.body}
                      </p>
                    )}
                  </div>
                  {!item.is_read && (
                    <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand-400" />
                  )}
                </Link>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
