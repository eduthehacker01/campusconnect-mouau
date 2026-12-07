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

export function EnablePushBanner() {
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
      showToast("Pop-up notifications enabled! You'll get alerts even when the app is closed.");
    } catch (err) {
      showToast(err?.message || "Could not enable pop-up notifications.");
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
    <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-brand-500/30 bg-brand-600/12 px-3.5 py-2.5">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600/25 text-brand-300">
          <BellIcon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-white">
            Get pop-up alerts for new messages
          </p>
          <p className="text-[11px] text-slate-300">
            Receive instant notifications on your screen even when MOUAU Connect is closed.
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={handleEnable}
          disabled={busy}
          className="btn-primary px-3 py-1.5 text-xs"
        >
          {busy ? "Enabling…" : "Enable Pop-ups"}
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss notification prompt"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-white/[0.08] hover:text-white"
        >
          <CloseIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
