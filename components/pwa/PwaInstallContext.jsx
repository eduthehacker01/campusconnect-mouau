"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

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
  const [isIOS, setIsIOS] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [statusNotice, setStatusNotice] = useState("");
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
            setIsInstalled(false);
            try {
              window.localStorage.removeItem(INSTALLED_KEY);
            } catch {}
            return;
          }
        }
      } catch {
        // Ignore if unavailable in context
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
    setCanShare(typeof navigator.share === "function");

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

  useEffect(() => {
    if (!statusNotice) return;
    const t = setTimeout(() => setStatusNotice(""), 4000);
    return () => clearTimeout(t);
  }, [statusNotice]);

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

    // On iPhone/iPad, open Apple's native Share sheet directly (no text directions modal)
    if (isIOSDevice() && typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "MOUAU Connect",
          text: "MOUAU Connect",
          url: window.location.origin,
        });
        return "shared";
      } catch {
        return "dismissed";
      }
    }

    // On Windows/Android Chrome/Edge, give beforeinstallprompt a short moment if SW just activated
    if (typeof window !== "undefined" && !isIOSDevice()) {
      const delayedPrompt = await new Promise((resolve) => {
        if (window.__mouauDeferredPrompt) {
          resolve(window.__mouauDeferredPrompt);
          return;
        }
        const onPrompt = (e) => {
          e.preventDefault();
          window.__mouauDeferredPrompt = e;
          clearTimeout(timer);
          window.removeEventListener("beforeinstallprompt", onPrompt);
          resolve(e);
        };
        const timer = setTimeout(() => {
          window.removeEventListener("beforeinstallprompt", onPrompt);
          resolve(null);
        }, 1200);
        window.addEventListener("beforeinstallprompt", onPrompt, { once: true });
      });

      if (delayedPrompt) {
        return runPrompt(delayedPrompt);
      }
    }

    setStatusNotice("Use your browser's Install icon in the address bar or menu to install.");
    return "unavailable";
  }, [deferredPrompt, runPrompt]);

  const hasNativePrompt = Boolean(
    deferredPrompt || (typeof window !== "undefined" && window.__mouauDeferredPrompt)
  );
  const canPromptInstall = hasNativePrompt || (isIOS && canShare);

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

      {statusNotice && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-[95] -translate-x-1/2 rounded-full border border-white/15 bg-forest-900 px-4 py-2 text-xs font-medium text-white shadow-xl md:bottom-6"
        >
          {statusNotice}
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
