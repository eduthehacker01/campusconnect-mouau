"use client";

import { CheckCircleIcon } from "@/components/ui/Icons";

/**
 * Reusable MOUAU Connect Verified Badge (Emerald Green #1BA83D).
 * Can be displayed in Community Verification, Marketplace, Lodges, Dating, and Profiles.
 */
export function VerifiedBadge({
  label = "Verified",
  size = "sm", // "xs" | "sm" | "md"
  className = "",
}) {
  const sizeStyles =
    size === "xs"
      ? "px-1.5 py-0.5 text-[10px] gap-1"
      : size === "md"
      ? "px-3 py-1 text-xs gap-1.5"
      : "px-2.5 py-0.5 text-[11px] gap-1";

  const iconSize =
    size === "xs" ? "h-3 w-3" : size === "md" ? "h-4 w-4" : "h-3.5 w-3.5";

  return (
    <span
      className={`inline-flex items-center rounded-full border border-[#1BA83D]/35 bg-[#1BA83D]/15 font-semibold text-[#1BA83D] ${sizeStyles} ${className}`}
    >
      <CheckCircleIcon className={`${iconSize} shrink-0 text-[#1BA83D]`} />
      <span>{label}</span>
    </span>
  );
}
