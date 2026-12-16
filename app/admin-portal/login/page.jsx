"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AdminAuthGate, useAdminPortal } from "@admin/components/AdminAuthGate";

function AdminLoginRedirect() {
  const router = useRouter();
  const portal = useAdminPortal();

  useEffect(() => {
    if (portal?.authorized) {
      router.replace("/admin-portal");
    }
  }, [portal?.authorized, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f4f8f5] px-4 text-slate-900">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#1D9D21] border-t-transparent" />
        <p className="mt-4 text-sm font-semibold text-slate-800">
          Redirecting to Admin Portal…
        </p>
      </div>
    </div>
  );
}

export default function AdminPortalLoginPage() {
  return (
    <AdminAuthGate>
      <AdminLoginRedirect />
    </AdminAuthGate>
  );
}
