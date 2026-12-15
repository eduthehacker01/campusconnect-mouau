"use client";

import { useEffect, useState } from "react";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  canUsePushNotifications,
  enablePushNotifications,
  getPushSubscriptionStatus,
} from "@/lib/data/pushNotifications";
import { BellIcon, CloseIcon } from "@/components/ui/Icons";

const DISMISS_KEY = "mouau_push_banner_dismissed";

export function EnablePushBanner({ className = "" } = {}) {
  const { user, showToast } = useAuthGate();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    if (!user?.id || !canUsePushNotifications()) return;
    if (typeof window !== "undefined" && localStorage.getItem(DISMISS_KEY) === "1") {
      return;
    }
    if (typeof Notification !== "undefined" && Notification.permission === "denied") {
      return;
    }
    getPushSubscriptionStatus(user.id)
      .then((status) => {
        if (active && !status.enabled) setVisible(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id]);

  if (!visible) return null;

  const handleEnable = async () => {
    if (!user?.id || busy) return;
    setBusy(true);
    try {
      await enablePushNotifications(user.id);
      setVisible(false);
      showToast("Call & message notifications turned on.");
    } catch (err) {
      showToast(err?.message || "Could not turn on notifications.");
    } finally {
      setBusy(false);
    }
  };

  const handleDismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {}
  };

  return (
    <div className={`flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-forest-900/90 px-3.5 py-2.5 ${className}`}>
      <div className="flex min-w-0 items-center gap-2.5">
        <BellIcon className="h-4 w-4 shrink-0 text-slate-300" />
        <p className="truncate text-xs font-medium text-slate-200">
          Turn on call &amp; message notifications
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={handleEnable}
          disabled={busy}
          className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-700 active:scale-95 disabled:opacity-50"
        >
          {busy ? "…" : "Turn on"}
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-white/[0.06] hover:text-slate-200"
        >
          <CloseIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
