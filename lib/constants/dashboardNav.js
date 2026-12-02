export const DASHBOARD_NAV_ITEMS = [
  {
    label: "Overview",
    href: "/dashboard",
    iconKey: "overview",
    description: "Account summary & profile progress",
  },
  {
    label: "My Profile",
    href: "/dashboard/profile",
    iconKey: "profile",
    description: "Public profile, avatar, cover & interests",
  },
  {
    label: "My Account",
    href: "/dashboard/account",
    iconKey: "account",
    description: "Password, privacy & notifications",
  },
  {
    label: "Activity",
    href: "/dashboard/activity",
    iconKey: "activity",
    description: "Account history & recent changes",
  },
];

// Extensible module slots reserved for Phase 3+ integrations
export const UPCOMING_DASHBOARD_MODULES = [
  { label: "My Posts", phase: "Phase 3" },
  { label: "My Communities", phase: "Phase 3" },
  { label: "My Products", phase: "Phase 4" },
  { label: "My Job Applications", phase: "Phase 5" },
  { label: "My Events", phase: "Phase 5" },
  { label: "My Saved Items", phase: "Phase 5" },
];
