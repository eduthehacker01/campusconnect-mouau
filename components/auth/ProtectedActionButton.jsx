"use client";

import { usePathname, useRouter } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { sanitizeNextUrl } from "@/lib/utils/auth";

export function ProtectedActionButton({
  children,
  className = "",
  promptTitle = "Join MOUAU Connect",
  promptMessage = "Join MOUAU Connect to complete this action and connect with the community.",
  authenticatedMessage = "Done!",
  href = "",
  onAuthenticatedClick,
  type = "button",
  title,
}) {
  const pathname = usePathname();
  const router = useRouter();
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
        nextUrl: sanitizeNextUrl(href || currentPath, "/"),
      });
      return;
    }
    if (onAuthenticatedClick) {
      onAuthenticatedClick(e);
    } else if (href) {
      router.push(sanitizeNextUrl(href, "/"));
    } else if (authenticatedMessage) {
      showToast(authenticatedMessage);
    }
  };

  return (
    <button type={type} onClick={handleClick} className={className} title={title}>
      {children}
    </button>
  );
}
