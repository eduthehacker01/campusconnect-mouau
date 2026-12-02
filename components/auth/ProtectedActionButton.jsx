"use client";

import { usePathname } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { sanitizeNextUrl } from "@/lib/utils/auth";

export function ProtectedActionButton({
  children,
  className = "",
  promptTitle = "Join MOUAU Connect",
  promptMessage = "Join MOUAU Connect to complete this action and connect with the community.",
  authenticatedMessage = "You're signed in! Full interactive features for this module are coming in the next phase.",
  onAuthenticatedClick,
  type = "button",
  title,
}) {
  const pathname = usePathname();
  const { isAuthenticated, openAuthPrompt, showToast } = useAuthGate();

  const handleClick = (e) => {
    if (!isAuthenticated) {
      e.preventDefault();
      const currentPath =
        typeof window !== "undefined"
          ? `${window.location.pathname}${window.location.search}`
          : pathname || "/";
      openAuthPrompt({
        title: promptTitle,
        message: promptMessage,
        nextUrl: sanitizeNextUrl(currentPath, "/"),
      });
      return;
    }
    if (onAuthenticatedClick) {
      onAuthenticatedClick(e);
    } else {
      showToast(authenticatedMessage);
    }
  };

  return (
    <button type={type} onClick={handleClick} className={className} title={title}>
      {children}
    </button>
  );
}
