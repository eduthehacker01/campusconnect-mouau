"use client";

import { useRouter } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { PlusIcon } from "@/components/ui/Icons";

export function PostJobTrigger() {
  const router = useRouter();
  const { isAuthenticated, openAuthPrompt } = useAuthGate();

  const handleClick = () => {
    if (!isAuthenticated) {
      openAuthPrompt({
        title: "Post a Job on MOUAU Connect",
        message:
          "Create a free account to post job openings and connect with candidates around MOUAU, Umudike, and Umuahia.",
        nextUrl: "/dashboard/applications?post=1",
      });
      return;
    }
    router.push("/dashboard/applications?post=1");
  };

  return (
    <button type="button" onClick={handleClick} className="btn-primary">
      <PlusIcon className="h-3.5 w-3.5" />
      <span>Post a Job</span>
    </button>
  );
}
