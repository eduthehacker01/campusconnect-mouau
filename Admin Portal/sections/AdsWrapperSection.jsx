"use client";

import { AdminAdsManager } from "@/components/ads/AdminAdsManager";
import { useAdminPortal } from "@admin/components/AdminAuthGate";
import { AlertIcon } from "@/components/ui/Icons";

export function AdsWrapperSection() {
  const { role, roleMeta, can } = useAdminPortal();
  const canEditPricing = can("settings:manage");

  return (
    <div className="space-y-4">
      {!canEditPricing && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <AlertIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p>
            Signed in as <strong>{roleMeta.label}</strong>: you can inspect and moderate active
            campaigns, while global ad pricing changes (₦1,000 Standard &amp; ₦5,000 Launch) are
            enforced server-side for <strong>Super Admins</strong> only.
          </p>
        </div>
      )}

      {/* Keep dark theme variables clean inside existing AdminAdsManager */}
      <div
        data-keep-dark={role ? "true" : undefined}
        className="rounded-2xl bg-[#0b140c] p-4 sm:p-6 shadow-sm"
      >
        <AdminAdsManager />
      </div>
    </div>
  );
}
