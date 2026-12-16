import { AdminAuthGate } from "@admin/components/AdminAuthGate";
import { AdminShell } from "@admin/components/AdminShell";
import { OverviewSection } from "@admin/sections/OverviewSection";

export const metadata = {
  title: "Admin Portal | MOUAU Connect",
  robots: { index: false, follow: false },
};

export default function AdminPortalHomePage() {
  return (
    <AdminAuthGate>
      <AdminShell activeSection="overview">
        <OverviewSection />
      </AdminShell>
    </AdminAuthGate>
  );
}
