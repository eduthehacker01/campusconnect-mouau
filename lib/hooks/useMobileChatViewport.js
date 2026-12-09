"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Keeps a full-screen mobile chat container pinned to the exact visual viewport
 * so opening the mobile keyboard never scrolls the contact header off-screen.
 */
export function useMobileChatViewport(active, desktopBreakpoint = 1024) {
  const [rect, setRect] = useState(null);

  const syncViewport = useCallback(() => {
    if (typeof window === "undefined") return;
    if (!active || window.innerWidth >= desktopBreakpoint) {
      setRect(null);
      return;
    }

    const vv = window.visualViewport;
    if (vv) {
      setRect({
        top: Math.max(0, Math.round(vv.offsetTop)),
        height: Math.max(240, Math.round(vv.height)),
      });
    } else {
      setRect({
        top: 0,
        height: window.innerHeight,
      });
    }
  }, [active, desktopBreakpoint]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    syncViewport();

    const vv = window.visualViewport;
    window.addEventListener("resize", syncViewport);
    vv?.addEventListener("resize", syncViewport);
    vv?.addEventListener("scroll", syncViewport);

    const isMobileNow = active && window.innerWidth < desktopBreakpoint;
    let prevHtmlOverflow = "";
    let prevBodyOverflow = "";
    if (isMobileNow) {
      prevHtmlOverflow = document.documentElement.style.overflow;
      prevBodyOverflow = document.body.style.overflow;
      document.documentElement.style.overflow = "hidden";
      document.body.style.overflow = "hidden";
    }

    return () => {
      window.removeEventListener("resize", syncViewport);
      vv?.removeEventListener("resize", syncViewport);
      vv?.removeEventListener("scroll", syncViewport);
      if (isMobileNow) {
        document.documentElement.style.overflow = prevHtmlOverflow;
        document.body.style.overflow = prevBodyOverflow;
      }
    };
  }, [active, desktopBreakpoint, syncViewport]);

  const style = rect
    ? {
        top: `${rect.top}px`,
        height: `${rect.height}px`,
        bottom: "auto",
      }
    : undefined;

  return { style, syncViewport };
}
