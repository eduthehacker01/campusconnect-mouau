"use client";

import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { ArrowRightIcon, MegaphoneIcon } from "@/components/ui/Icons";

export function AdvertiseLandingCta({ label = "Create Your Advert", variant = "primary" }) {
  const { isAuthenticated, openAuthPrompt } = useAuthGate();
  const target = "/dashboard/advertise?create=1";

  if (isAuthenticated) {
    return (
      <Link
        href={target}
        className={
          variant === "gold"
            ? "inline-flex items-center justify-center gap-2 rounded-xl bg-gold-500 px-5 py-3 text-xs font-bold text-forest-950 transition hover:bg-gold-400 sm:text-sm"
            : "btn-primary px-5 py-3 text-xs sm:text-sm"
        }
      >
        <MegaphoneIcon className="h-4 w-4 shrink-0" />
        <span>{label}</span>
        <ArrowRightIcon className="h-4 w-4 shrink-0" />
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={() =>
        openAuthPrompt({
          title: "Sign in to create your advert",
          message:
            "Log in or create a free MOUAU Connect account to set up, preview, pay for, and track your advertising campaigns.",
          nextUrl: target,
        })
      }
      className={
        variant === "gold"
          ? "inline-flex items-center justify-center gap-2 rounded-xl bg-gold-500 px-5 py-3 text-xs font-bold text-forest-950 transition hover:bg-gold-400 sm:text-sm"
          : "btn-primary px-5 py-3 text-xs sm:text-sm"
      }
    >
      <MegaphoneIcon className="h-4 w-4 shrink-0" />
      <span>{label}</span>
      <ArrowRightIcon className="h-4 w-4 shrink-0" />
    </button>
  );
}
