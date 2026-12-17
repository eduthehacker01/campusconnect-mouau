"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { CloseIcon } from "@/components/ui/Icons";

const DISMISS_KEY = "mouau_pwa_prompt_dismissed_v1";
const INSTALLED_KEY = "mouau_pwa_installed_v2";
const NOTIF_SEEN_PREFIX = "mouau_pwa_notif_seen_v1_";

const PwaInstallContext = createContext(null);

function isIOSDevice() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return (
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function isInAppBrowser() {
  if (typeof navigator === "undefined") return false;
  return /FBAN|FBAV|Instagram|WhatsApp|TikTok|Snapchat|Line\/|MicroMessenger/i.test(
    navigator.userAgent || ""
  );
}

function checkStandaloneInstalled() {
  if (typeof window === "undefined") return false;
  return Boolean(
    window.matchMedia?.("(display-mode: standalone)").matches ||
      window.navigator.standalone === true
  );
}

export function PwaInstallProvider({ children }) {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(true);
  const [showSafariCard, setShowSafariCard] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [inApp, setInApp] = useState(false);
  const [notifSeenVersion, setNotifSeenVersion] = useState(0);

  const syncRealInstallState = useCallback(async () => {
    if (typeof window === "undefined") return;

    const standalone = checkStandaloneInstalled();
    if (standalone) {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowSafariCard(false);
      try {
        window.localStorage.setItem(INSTALLED_KEY, "1");
      } catch {}
      return;
    }

    const earlyPrompt = window.__mouauDeferredPrompt || null;
    if (earlyPrompt) {
      setDeferredPrompt(earlyPrompt);
      setIsInstalled(false);
      try {
        window.localStorage.removeItem(INSTALLED_KEY);
      } catch {}
      return;
    }

    if (window.__mouauAppInstalled) {
      setIsInstalled(true);
      setShowSafariCard(false);
      try {
        window.localStorage.setItem(INSTALLED_KEY, "1");
      } catch {}
      return;
    }

    if (
      typeof navigator !== "undefined" &&
      typeof navigator.getInstalledRelatedApps === "function"
    ) {
      try {
        const related = await navigator.getInstalledRelatedApps();
        if (Array.isArray(related)) {
          if (related.length > 0) {
            setIsInstalled(true);
            try {
              window.localStorage.setItem(INSTALLED_KEY, "1");
            } catch {}
            return;
          } else {
            setIsInstalled(false);
            try {
              window.localStorage.removeItem(INSTALLED_KEY);
            } catch {}
            return;
          }
        }
      } catch {
        // Ignore if blocked in private mode / unsupported context
      }
    }

    let storedInstalled = false;
    try {
      storedInstalled = window.localStorage.getItem(INSTALLED_KEY) === "1";
    } catch {}
    setIsInstalled(storedInstalled);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    setIsIOS(isIOSDevice());
    setInApp(isInAppBrowser());

    try {
      setBannerDismissed(window.localStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      setBannerDismissed(false);
    }

    syncRealInstallState();

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      window.__mouauDeferredPrompt = e;
      window.__mouauAppInstalled = false;
      setDeferredPrompt(e);
      setIsInstalled(false);
      try {
        window.localStorage.removeItem(INSTALLED_KEY);
      } catch {}
    };

    const handleInstalled = () => {
      window.__mouauDeferredPrompt = null;
      window.__mouauAppInstalled = true;
      setDeferredPrompt(null);
      setIsInstalled(true);
      setShowSafariCard(false);
      try {
        window.localStorage.setItem(INSTALLED_KEY, "1");
      } catch {}
    };

    const handleStateEvent = () => {
      syncRealInstallState();
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "hidden") return;
      syncRealInstallState();
    };

    const mq = window.matchMedia?.("(display-mode: standalone)");
    const handleDisplayChange = (e) => {
      if (e.matches) handleInstalled();
      else syncRealInstallState();
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    window.addEventListener("mouau-pwa-state", handleStateEvent);
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    mq?.addEventListener?.("change", handleDisplayChange);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
      window.removeEventListener("mouau-pwa-state", handleStateEvent);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      mq?.removeEventListener?.("change", handleDisplayChange);
    };
  }, [syncRealInstallState]);

  const dismissBanner = useCallback(() => {
    setBannerDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {}
  }, []);

  const isInstallNotifSeen = useCallback(
    (userId) => {
      void notifSeenVersion;
      if (isInstalled || typeof window === "undefined") return true;
      if (!userId) return false;
      try {
        return window.localStorage.getItem(`${NOTIF_SEEN_PREFIX}${userId}`) === "1";
      } catch {
        return false;
      }
    },
    [isInstalled, notifSeenVersion]
  );

  const markInstallNotifSeen = useCallback((userId) => {
    if (!userId || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(`${NOTIF_SEEN_PREFIX}${userId}`, "1");
      setNotifSeenVersion((v) => v + 1);
    } catch {}
  }, []);

  const runPrompt = useCallback(async (promptEvent) => {
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice?.outcome === "accepted") {
        window.__mouauDeferredPrompt = null;
        window.__mouauAppInstalled = true;
        setDeferredPrompt(null);
        setIsInstalled(true);
        setShowSafariCard(false);
        try {
          window.localStorage.setItem(INSTALLED_KEY, "1");
        } catch {}
        return "accepted";
      }
      window.__mouauDeferredPrompt = null;
      setDeferredPrompt(null);
      return "dismissed";
    } catch {
      return "failed";
    }
  }, []);

  const triggerInstall = useCallback(async () => {
    if (checkStandaloneInstalled()) {
      setIsInstalled(true);
      return "installed";
    }

    const immediatePrompt =
      deferredPrompt || (typeof window !== "undefined" ? window.__mouauDeferredPrompt : null);

    if (immediatePrompt) {
      return runPrompt(immediatePrompt);
    }

    // On iOS Safari / desktop browsers without an active beforeinstallprompt event,
    // show the clear visual prompt pointing to Safari's Add to Home Screen / browser Install button
    setShowSafariCard(true);
    return "guide";
  }, [deferredPrompt, runPrompt]);

  const hasNativePrompt = Boolean(
    deferredPrompt || (typeof window !== "undefined" && window.__mouauDeferredPrompt)
  );
  const canPromptInstall = hasNativePrompt || isIOS;

  return (
    <PwaInstallContext.Provider
      value={{
        isInstalled,
        hasNativePrompt,
        canPromptInstall,
        bannerDismissed,
        dismissBanner,
        triggerInstall,
        refreshInstallState: syncRealInstallState,
        isInstallNotifSeen,
        markInstallNotifSeen,
      }}
    >
      {children}

      {showSafariCard && !isInstalled && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-safari-install-title"
          onClick={() => setShowSafariCard(false)}
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/65 p-3 pb-[calc(1rem+env(safe-area-inset-bottom))] backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="pop-in w-full max-w-sm rounded-2xl border border-brand-500/35 bg-forest-900 p-4 shadow-2xl sm:p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/icons/icon-192.png"
                  alt="MOUAU Connect app icon"
                  className="h-10 w-10 shrink-0 rounded-xl border border-white/15"
                />
                <div>
                  <h2
                    id="pwa-safari-install-title"
                    className="text-sm font-bold text-white"
                  >
                    Install MOUAU Connect
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    {isIOS
                      ? "Add directly to your iPhone Home Screen"
                      : "Install directly to your device"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSafariCard(false)}
                aria-label="Close install card"
                className="rounded-lg p-1 text-slate-400 hover:bg-white/[0.08] hover:text-white"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="mt-3.5 space-y-2 rounded-xl border border-white/[0.1] bg-white/[0.04] p-3 text-xs leading-relaxed text-slate-200">
                {inApp ? (
                  <p>
                    Open this page in <strong>Safari</strong> first, then tap Safari&apos;s bottom{" "}
                    <strong>Share (↑)</strong> icon and choose{" "}
                    <strong>Add to Home Screen</strong>.
                  </p>
                ) : (
                  <>
                    <p>
                      Apple Safari does not allow auto-install from a webpage button. Install in 2
                      taps:
                    </p>
                    <ol className="list-decimal space-y-1 pl-4 text-slate-300">
                      <li>
                        Tap Safari&apos;s bottom{" "}
                        <span className="inline-flex items-center rounded border border-white/20 bg-white/10 px-1.5 py-0.5 font-semibold text-white">
                          Share ↑
                        </span>{" "}
                        toolbar icon below.
                      </li>
                      <li>
                        Scroll down and tap <strong>Add to Home Screen</strong> → <strong>Add</strong>.
                      </li>
                    </ol>
                  </>
                )}
              </div>
            ) : (
              <div className="mt-3.5 rounded-xl border border-white/[0.1] bg-white/[0.04] p-3 text-xs leading-relaxed text-slate-200">
                Click the <strong>Install</strong> icon on the right side of your browser&apos;s
                address bar (or browser menu <strong>⋮ → Install MOUAU Connect</strong>) to add it to
                your device.
              </div>
            )}

            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={() => setShowSafariCard(false)}
                className="btn-primary px-4 py-1.5 text-xs"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </PwaInstallContext.Provider>
  );
}

export function usePwaInstall() {
  const ctx = useContext(PwaInstallContext);
  if (!ctx) {
    return {
      isInstalled: false,
      hasNativePrompt: false,
      canPromptInstall: false,
      bannerDismissed: false,
      dismissBanner: () => {},
      triggerInstall: async () => "unavailable",
      refreshInstallState: async () => {},
      isInstallNotifSeen: () => false,
      markInstallNotifSeen: () => {},
    };
  }
  return ctx;
}
