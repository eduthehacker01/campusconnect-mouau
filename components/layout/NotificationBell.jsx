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
import { BellIcon, MessageSquareIcon, UsersIcon } from "@/components/ui/Icons";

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
        className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.04] text-slate-300 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
      >
        <BellIcon className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-white ring-2 ring-forest-950">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Notifications"
          className="pop-in absolute right-0 top-11 z-50 w-80 max-w-[90vw] overscroll-contain rounded-xl border border-white/[0.1] bg-forest-900/95 p-2 shadow-2xl shadow-black/70 backdrop-blur-xl"
        >
          <div className="flex items-center justify-between border-b border-white/[0.06] px-2.5 pb-2 pt-1">
            <span className="text-xs font-semibold text-white">
              Notifications
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAll}
                className="text-[11px] font-medium text-brand-400 hover:text-brand-300"
              >
                Mark all read
              </button>
            )}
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

          <div className="mt-1.5 max-h-72 space-y-1 overflow-y-auto overscroll-contain">
            {items.length === 0 ? (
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
                  className={`flex items-start gap-2.5 rounded-lg px-2.5 py-2 text-xs transition ${
                    item.is_read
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
      )}
    </div>
  );
}
