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
    label: "My Products",
    href: "/dashboard/products",
    iconKey: "products",
    description: "Publish and manage marketplace listings",
  },
  {
    label: "Saved Items",
    href: "/dashboard/saved",
    iconKey: "saved",
    description: "Your saved products and bookmarks",
  },
  {
    label: "Communities & Network",
    href: "/dashboard/communities",
    iconKey: "communities",
    description: "Joined communities & people you follow",
  },
  {
    label: "My Posts",
    href: "/dashboard/posts",
    iconKey: "posts",
    description: "Discussions you published across communities",
  },
  {
    label: "Messages",
    href: "/dashboard/messages",
    iconKey: "messages",
    description: "Private direct messages",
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

// Extensible module slots reserved for Phase 5 integrations
export const UPCOMING_DASHBOARD_MODULES = [
  { label: "My Job Applications", phase: "Phase 5" },
  { label: "My Events", phase: "Phase 5" },
];
