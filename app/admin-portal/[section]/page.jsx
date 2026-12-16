import { notFound } from "next/navigation";
import { AdminAuthGate } from "@admin/components/AdminAuthGate";
import { AdminShell } from "@admin/components/AdminShell";
import { AdsWrapperSection } from "@admin/sections/AdsWrapperSection";
import { ComingSoonPhaseSection } from "@admin/sections/ComingSoonPhaseSection";
import { ADMIN_NAV_GROUPS } from "@admin/constants/roles";

export const metadata = {
  title: "Admin Portal | MOUAU Connect",
  robots: { index: false, follow: false },
};

const VALID_SECTIONS = new Set(
  ADMIN_NAV_GROUPS.flatMap((g) => g.items.map((i) => i.key))
);

export default async function AdminPortalSectionPage({ params }) {
  const { section } = await params;
  const key = String(section || "").trim().toLowerCase();

  if (!VALID_SECTIONS.has(key) || key === "overview") {
    notFound();
  }

  return (
    <AdminAuthGate>
      <AdminShell activeSection={key}>
        {key === "ads" ? (
          <AdsWrapperSection />
        ) : (
          <ComingSoonPhaseSection sectionKey={key} />
        )}
      </AdminShell>
    </AdminAuthGate>
  );
}
