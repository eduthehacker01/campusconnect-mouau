import { AdminAdsManager } from "@/components/ads/AdminAdsManager";

export const metadata = {
  title: "Ad Moderation & Pricing",
  description: "Administrator review queue and pricing settings for MOUAU Connect Advertising.",
};

export default function AdminAdsPage() {
  return <AdminAdsManager />;
}
