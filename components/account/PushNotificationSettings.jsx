"use client";

import { useEffect, useState } from "react";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  canUsePushNotifications,
  disablePushNotifications,
  enablePushNotifications,
  getPushSubscriptionStatus,
} from "@/lib/data/pushNotifications";

export function PushNotificationSettings() {
  const { user } = useAuthGate();
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    setSupported(canUsePushNotifications());
    if (user?.id && canUsePushNotifications()) {
      getPushSubscriptionStatus(user.id)
        .then((status) => {
          if (active) setEnabled(status.enabled);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [user?.id]);

  const handleToggle = async () => {
    if (!user?.id || busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (enabled) {
        await disablePushNotifications(user.id);
        setEnabled(false);
        setMessage("Browser alerts are turned off.");
      } else {
        await enablePushNotifications(user.id);
        setEnabled(true);
        setMessage("Browser alerts are enabled on this device.");
      }
    } catch (error) {
      setMessage(error?.message || "Could not update browser alert settings.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-white/[0.06] bg-forest-950/60 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-xl">
          <p className="text-xs font-semibold text-white">Browser Push Alerts</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
            Show new messages, replies, and follows on this device, even when MOUAU Connect is closed.
          </p>
        </div>
        <button
          type="button"
          onClick={handleToggle}
          disabled={!supported || busy}
          className={enabled ? "btn-ghost px-3 py-2 text-xs" : "btn-primary px-3 py-2 text-xs"}
        >
          {busy ? "Updating…" : enabled ? "Turn off" : "Enable alerts"}
        </button>
      </div>
      {message && (
        <p role="status" className="mt-2 text-[11px] text-slate-400">{message}</p>
      )}
      {!supported && (
        <p className="mt-2 text-[11px] text-amber-300">
          Push alerts are not supported in this browser. Try installing the app or using a supported browser.
        </p>
      )}
    </div>
  );
}
