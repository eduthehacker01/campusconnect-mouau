import { Suspense } from "react";
import { notFound } from "next/navigation";
import { AdminAuthGate } from "@admin/components/AdminAuthGate";
import { AdminShell } from "@admin/components/AdminShell";
import { AdminLoadingSkeleton } from "@admin/components/AdminUiPrimitives";
import { AdsWrapperSection } from "@admin/sections/AdsWrapperSection";
import { UsersSection } from "@admin/sections/UsersSection";
import { ReportsSection } from "@admin/sections/ReportsSection";
import { ContentModerationSection } from "@admin/sections/ContentModerationSection";
import { EventsAdminSection } from "@admin/sections/EventsAdminSection";
import { VerificationSection } from "@admin/sections/VerificationSection";
import { RoleVerificationSection } from "@admin/sections/RoleVerificationSection";
import { AppealsSection } from "@admin/sections/AppealsSection";
import { RolesAndAdminsSection } from "@admin/sections/RolesAndAdminsSection";
import {
  ActivityLogsSection,
  AnalyticsSection,
  ContentArchiveSection,
  GlobalSearchSection,
  NotificationsSection,
  PaymentsLedgerSection,
  PlatformHealthSection,
  SystemSettingsSection,
} from "@admin/sections/GovernanceOpsSections";
import { ADMIN_NAV_GROUPS } from "@admin/constants/roles";
import { PLATFORM_SECTION_TO_CONTENT_KEY } from "@admin/constants/contentRegistry";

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

  let body = null;
  if (key === "users") body = <UsersSection defaultStatusFilter="all" />;
  else if (key === "users-active") body = <UsersSection defaultStatusFilter="active" />;
  else if (key === "users-suspended") body = <UsersSection defaultStatusFilter="suspended" />;
  else if (key === "users-banned") body = <UsersSection defaultStatusFilter="banned" />;
  else if (key === "reports") body = <ReportsSection />;
  else if (key === "content") body = <ContentModerationSection defaultContentType="all" />;
  else if (key === "appeals") body = <AppealsSection />;
  else if (key === "archive") body = <ContentArchiveSection />;
  else if (key === "events") body = <EventsAdminSection />;
  else if (PLATFORM_SECTION_TO_CONTENT_KEY[key]) {
    body = (
      <ContentModerationSection
        defaultContentType={PLATFORM_SECTION_TO_CONTENT_KEY[key]}
      />
    );
  } else if (key === "ads" || key === "campaigns") body = <AdsWrapperSection />;
  else if (key === "payments") body = <PaymentsLedgerSection />;
  else if (key === "verification") body = <VerificationSection />;
  else if (key === "role-verification") body = <RoleVerificationSection />;
  else if (key === "admin-users") body = <RolesAndAdminsSection showMatrixFocus={false} />;
  else if (key === "roles") body = <RolesAndAdminsSection showMatrixFocus={true} />;
  else if (key === "logs") body = <ActivityLogsSection />;
  else if (key === "notifications") body = <NotificationsSection />;
  else if (key === "analytics") body = <AnalyticsSection />;
  else if (key === "search") body = <GlobalSearchSection />;
  else if (key === "health") body = <PlatformHealthSection />;
  else if (key === "settings") body = <SystemSettingsSection />;

  return (
    <AdminAuthGate>
      <AdminShell activeSection={key}>
        <Suspense fallback={<AdminLoadingSkeleton rows={6} />}>{body}</Suspense>
      </AdminShell>
    </AdminAuthGate>
  );
}
