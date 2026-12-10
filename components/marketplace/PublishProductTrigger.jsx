"use client";

import { useRouter } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { PlusIcon } from "@/components/ui/Icons";

export function PublishProductTrigger({
  className = "btn-primary",
  label = "Publish Product",
}) {
  const router = useRouter();
  const { isAuthenticated, openAuthPrompt } = useAuthGate();

  const handleClick = () => {
    if (!isAuthenticated) {
      openAuthPrompt({
        title: "Publish a Product on MOUAU Connect",
        message:
          "Create a free MOUAU Connect account to list items for sale in the MOUAU & Umudike marketplace.",
        nextUrl: "/dashboard/products?new=1",
      });
      return;
    }
    router.push("/dashboard/products?new=1");
  };

  return (
    <button type="button" onClick={handleClick} className={className}>
      <PlusIcon className="h-4 w-4 shrink-0" />
      <span>{label}</span>
    </button>
  );
}
