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

function detectInstallPlatform() {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent || "";
  const isInApp =
    /FBAN|FBAV|Instagram|WhatsApp|TikTok|Snapchat|Line\/|MicroMessenger/i.test(ua);
  const isIOS =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  if (isInApp) return isIOS ? "inapp-ios" : "inapp-android";
  if (isIOS) return "ios";
  if (isAndroid) return "android";
  return "desktop";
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
  const [showGuide, setShowGuide] = useState(false);
  const [platform, setPlatform] = useState("desktop");
  const [notifSeenVersion, setNotifSeenVersion] = useState(0);

  const syncRealInstallState = useCallback(async () => {
    if (typeof window === "undefined") return;

    const standalone = checkStandaloneInstalled();
    if (standalone) {
      setIsInstalled(true);
      setDeferredPrompt(null);
      try {
        window.localStorage.setItem(INSTALLED_KEY, "1");
      } catch {}
      return;
    }

    // If Chrome/Edge fired beforeinstallprompt (including pre-hydration capture),
    // the browser confirms the app is NOT currently installed on this device.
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
      try {
        window.localStorage.setItem(INSTALLED_KEY, "1");
      } catch {}
      return;
    }

    // Authoritative browser check when supported (Chrome/Edge on Android & Desktop):
    // detects both existing installs AND uninstalls immediately.
    if (typeof navigator !== "undefined" && typeof navigator.getInstalledRelatedApps === "function") {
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
            // Browser reports 0 installed apps -> treat as uninstalled / not installed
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

    // Fallback when neither getInstalledRelatedApps nor beforeinstallprompt is available yet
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

    setPlatform(detectInstallPlatform());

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
      // Browser only fires beforeinstallprompt when NOT installed -> clear any stale flag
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
      setShowGuide(false);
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

  const triggerInstall = useCallback(async () => {
    if (checkStandaloneInstalled()) {
      setIsInstalled(true);
      return "installed";
    }

    const activePrompt =
      deferredPrompt || (typeof window !== "undefined" ? window.__mouauDeferredPrompt : null);

    if (activePrompt) {
      try {
        await activePrompt.prompt();
        const choice = await activePrompt.userChoice;
        if (choice?.outcome === "accepted") {
          window.__mouauDeferredPrompt = null;
          window.__mouauAppInstalled = true;
          setDeferredPrompt(null);
          setIsInstalled(true);
          setShowGuide(false);
          try {
            window.localStorage.setItem(INSTALLED_KEY, "1");
          } catch {}
          return "accepted";
        }
        // Prompt was dismissed by user: keep prompt reference cleared until next beforeinstallprompt
        window.__mouauDeferredPrompt = null;
        setDeferredPrompt(null);
        return "dismissed";
      } catch {
        // Fallback to manual browser steps if prompt call failed
      }
    }

    setShowGuide(true);
    return "guide";
  }, [deferredPrompt]);

  return (
    <PwaInstallContext.Provider
      value={{
        isInstalled,
        hasNativePrompt: Boolean(
          deferredPrompt || (typeof window !== "undefined" && window.__mouauDeferredPrompt)
        ),
        bannerDismissed,
        dismissBanner,
        triggerInstall,
        refreshInstallState: syncRealInstallState,
        isInstallNotifSeen,
        markInstallNotifSeen,
      }}
    >
      {children}

      {showGuide && !isInstalled && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          onClick={() => setShowGuide(false)}
          className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="pop-in w-full max-w-md rounded-2xl border border-white/[0.14] bg-forest-900 p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/icons/icon-192.png"
                  alt="MOUAU Connect app icon"
                  className="h-11 w-11 shrink-0 rounded-xl border border-white/15"
                />
                <div>
                  <h2
                    id="pwa-install-guide-title"
                    className="text-base font-bold text-white"
                  >
                    Install MOUAU Connect
                  </h2>
                  <p className="text-xs text-slate-400">
                    Install directly from your browser so the app icon appears on your device
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.08] hover:text-white"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 rounded-xl border border-white/[0.1] bg-white/[0.04] p-3.5 text-xs leading-relaxed text-slate-200">
              {platform === "ios" || platform === "inapp-ios" ? (
                <>
                  <p className="font-semibold text-white">On iPhone / iPad (Safari):</p>
                  <ol className="list-decimal space-y-1.5 pl-4 text-slate-300">
                    <li>
                      {platform === "inapp-ios"
                        ? "Tap the Safari icon at the corner first so you are not inside an in-app browser."
                        : "Tap the Share button (square with an up arrow) at the bottom of Safari."}
                    </li>
                    <li>
                      Scroll down and tap <strong>Add to Home Screen</strong>.
                    </li>
                    <li>
                      Tap <strong>Add</strong> — the <strong>MOUAU Connect</strong> icon will appear directly on your Home Screen.
                    </li>
                  </ol>
                </>
              ) : platform === "inapp-android" ? (
                <>
                  <p className="font-semibold text-white">Open in Chrome to Install:</p>
                  <ol className="list-decimal space-y-1.5 pl-4 text-slate-300">
                    <li>
                      In-app browsers (WhatsApp / Instagram / TikTok) cannot install apps directly.
                    </li>
                    <li>
                      Tap the <strong>⋮</strong> menu at the top right and select{" "}
                      <strong>Open in Chrome</strong>.
                    </li>
                    <li>
                      Then tap <strong>Install</strong> on the popup or{" "}
                      <strong>⋮ → Install app</strong> so MOUAU Connect appears in your app drawer &amp; home screen.
                    </li>
                  </ol>
                </>
              ) : platform === "android" ? (
                <>
                  <p className="font-semibold text-white">On Android (Chrome / Edge / Samsung):</p>
                  <ol className="list-decimal space-y-1.5 pl-4 text-slate-300">
                    <li>
                      Tap your browser&apos;s <strong>⋮</strong> menu at the top right.
                    </li>
                    <li>
                      Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>, then confirm <strong>Install</strong>.
                    </li>
                    <li>
                      Look for the <strong>MOUAU Connect</strong> icon on your home screen or app drawer.
                    </li>
                  </ol>
                </>
              ) : (
                <>
                  <p className="font-semibold text-white">On Desktop (Chrome / Edge):</p>
                  <ol className="list-decimal space-y-1.5 pl-4 text-slate-300">
                    <li>
                      Click the <strong>Install MOUAU Connect</strong> icon in the right side of the browser address bar, or open browser menu (<strong>⋮</strong>) → <strong>Cast, save, and share</strong> → <strong>Install page as app</strong> / <strong>Install MOUAU Connect</strong>.
                    </li>
                    <li>
                      Click <strong>Install</strong> — it opens in its own app window and is added to your Start Menu / Applications folder (and desktop if checked).
                    </li>
                  </ol>
                </>
              )}
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="btn-primary px-4 py-2 text-xs"
              >
                Got It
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
      bannerDismissed: false,
      dismissBanner: () => {},
      triggerInstall: async () => "guide",
      refreshInstallState: async () => {},
      isInstallNotifSeen: () => false,
      markInstallNotifSeen: () => {},
    };
  }
  return ctx;
}
