import { Suspense } from "react";
import { AdvertiserDashboard } from "@/components/ads/AdvertiserDashboard";

export const metadata = {
  title: "Advertising Dashboard",
  description: "Create, preview, pay for, and track your MOUAU Connect advertising campaigns.",
};

export default function DashboardAdvertisePage() {
  return (
    <Suspense
      fallback={
        <div className="surface-panel p-8 text-center text-xs text-slate-400">
          Loading advertising manager…
        </div>
      }
    >
      <AdvertiserDashboard />
    </Suspense>
  );
}
