"use client";

import { useEffect, useState } from "react";
import { CloseIcon } from "@/components/ui/Icons";

const DISMISS_KEY = "mouau_pwa_prompt_dismissed_v1";

export function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Register service worker cleanly
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    // Do not show if already installed or user dismissed
    const isStandalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;
    if (isStandalone) return;
    if (window.localStorage.getItem(DISMISS_KEY) === "1") return;

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setVisible(true);
    };

    const handleInstalled = () => {
      setVisible(false);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  if (!visible || !deferredPrompt) return null;

  const handleInstall = async () => {
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice?.outcome === "accepted") {
      setVisible(false);
      setDeferredPrompt(null);
    }
  };

  const handleDismiss = () => {
    setVisible(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-4 right-4 z-[60] mx-auto max-w-sm sm:left-auto sm:right-5 md:bottom-5">
      <div className="pop-in flex items-center gap-3 rounded-xl border border-brand-500/35 bg-forest-900/95 p-3.5 shadow-2xl shadow-black/70 backdrop-blur-md">
        <img
          src="/icons/icon-192.png"
          alt="MOUAU Connect app icon"
          className="h-10 w-10 shrink-0 rounded-lg"
        />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-white">
            Install MOUAU Connect
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Add to your home screen for full-screen access.
          </p>
        </div>
        <button
          type="button"
          onClick={handleInstall}
          className="btn-primary shrink-0 px-3 py-1.5 text-xs"
        >
          Install
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install prompt"
          className="rounded-lg p-1 text-slate-400 hover:bg-white/[0.06] hover:text-white"
        >
          <CloseIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
