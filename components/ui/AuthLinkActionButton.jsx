"use client";

import { useRouter } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { PlusIcon } from "@/components/ui/Icons";

export function AuthLinkActionButton({
  href,
  label,
  promptTitle,
  promptMessage,
  className = "btn-primary",
}) {
  const router = useRouter();
  const { isAuthenticated, openAuthPrompt } = useAuthGate();

  const handleClick = () => {
    const safeHref = sanitizeNextUrl(href, "/dashboard");
    if (!isAuthenticated) {
      openAuthPrompt({
        title: promptTitle || label,
        message:
          promptMessage ||
          "Create a free MOUAU Connect account to publish listings and connect with the community.",
        nextUrl: safeHref,
      });
      return;
    }
    router.push(safeHref);
  };

  return (
    <button type="button" onClick={handleClick} className={className}>
      <PlusIcon className="h-3.5 w-3.5" />
      <span>{label}</span>
    </button>
  );
}
