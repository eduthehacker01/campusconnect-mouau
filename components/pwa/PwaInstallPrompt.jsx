"use client";

import { useEffect, useState } from "react";
import { CloseIcon } from "@/components/ui/Icons";
import { usePwaInstall } from "@/components/pwa/PwaInstallContext";

export function PwaInstallPrompt() {
  const { isInstalled, canPromptInstall, bannerDismissed, dismissBanner, triggerInstall } =
    usePwaInstall();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 700);
    return () => clearTimeout(timer);
  }, []);

  if (!ready || isInstalled || bannerDismissed || !canPromptInstall) return null;

  return (
    <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-4 right-4 z-[60] mx-auto max-w-sm sm:left-auto sm:right-5 md:bottom-5">
      <div className="pop-in flex items-center gap-3 rounded-xl border border-brand-500/35 bg-forest-900/95 p-3.5 shadow-2xl shadow-black/40 backdrop-blur-md">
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
            Add to your home screen for quick full-screen access.
          </p>
        </div>
        <button
          type="button"
          onClick={triggerInstall}
          className="btn-primary shrink-0 px-3 py-1.5 text-xs"
        >
          Install
        </button>
        <button
          type="button"
          onClick={dismissBanner}
          aria-label="Dismiss install prompt"
          className="rounded-lg p-1 text-slate-400 hover:bg-white/[0.06] hover:text-white"
        >
          <CloseIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
