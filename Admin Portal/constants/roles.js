export const ADMIN_ROLE_META = {
  super_admin: {
    key: "super_admin",
    label: "Super Admin",
    badgeClass: "border-emerald-600/30 bg-emerald-600/10 text-emerald-700",
    description: "Full platform governance including bans, permanent deletions, roles, ad pricing, and global settings.",
  },
  moderator: {
    key: "moderator",
    label: "Moderator",
    badgeClass: "border-amber-600/30 bg-amber-500/15 text-amber-800",
    description: "Moderates reports, content, warnings, 48h temporary suspensions, events, ads, verifications, and appeals.",
  },
  support_admin: {
    key: "support_admin",
    label: "Support Admin",
    badgeClass: "border-slate-500/30 bg-slate-500/10 text-slate-700",
    description: "Assists users, inspects account status, reviews basic complaints, and escalates serious reports.",
  },
};

export const ROLE_PERMISSIONS = {
  super_admin: ["*"],
  moderator: [
    "overview:read",
    "users:view",
    "users:warn_suspend",
    "reports:support",
    "reports:moderate",
    "content:moderate",
    "events:moderate",
    "ads:moderate",
    "verification:moderate",
    "appeals:moderate",
    "logs:read",
    "notifications:read",
    "search:read",
    "archive:moderate",
    "analytics:read",
    "health:read",
  ],
  support_admin: [
    "overview:read",
    "users:view",
    "reports:support",
    "notifications:read",
    "search:read",
    "health:read",
  ],
};

export function hasAdminPermission(role, permission) {
  if (!role || !ROLE_PERMISSIONS[role]) return false;
  if (!permission) return true;
  const list = ROLE_PERMISSIONS[role];
  return list.includes("*") || list.includes(permission);
}

export const ADMIN_NAV_GROUPS = [
  {
    id: "overview",
    label: "Overview",
    items: [
      { key: "overview", label: "Dashboard", href: "/admin-portal", ready: true, permission: "overview:read" },
    ],
  },
  {
    id: "users",
    label: "User Management",
    items: [
      { key: "users", label: "All Users", href: "/admin-portal/users", ready: true, permission: "users:view" },
      { key: "users-active", label: "Active Users", href: "/admin-portal/users-active", ready: true, permission: "users:view" },
      { key: "users-suspended", label: "Suspended Users", href: "/admin-portal/users-suspended", ready: true, permission: "users:view" },
      { key: "users-banned", label: "Banned Users", href: "/admin-portal/users-banned", ready: true, permission: "users:view" },
    ],
  },
  {
    id: "moderation",
    label: "Moderation",
    items: [
      { key: "reports", label: "Reports & Complaints", href: "/admin-portal/reports", ready: true, permission: "reports:support" },
      { key: "content", label: "Content Moderation", href: "/admin-portal/content", ready: true, permission: "content:moderate" },
      { key: "appeals", label: "Appeals", href: "/admin-portal/appeals", ready: true, permission: "appeals:moderate" },
      { key: "archive", label: "Content Archive", href: "/admin-portal/archive", ready: true, permission: "archive:moderate" },
    ],
  },
  {
    id: "platform",
    label: "Platform Management",
    items: [
      { key: "events", label: "Events", href: "/admin-portal/events", ready: true, permission: "events:moderate" },
      { key: "communities", label: "Communities", href: "/admin-portal/communities", ready: true, permission: "content:moderate" },
      { key: "marketplace", label: "Marketplace", href: "/admin-portal/marketplace", ready: true, permission: "content:moderate" },
      { key: "jobs", label: "Jobs", href: "/admin-portal/jobs", ready: true, permission: "content:moderate" },
      { key: "dating", label: "Dating", href: "/admin-portal/dating", ready: true, permission: "content:moderate" },
      { key: "services", label: "Services", href: "/admin-portal/services", ready: true, permission: "content:moderate" },
      { key: "accommodation", label: "Accommodation", href: "/admin-portal/accommodation", ready: true, permission: "content:moderate" },
      { key: "opportunities", label: "Opportunities", href: "/admin-portal/opportunities", ready: true, permission: "content:moderate" },
      { key: "bloggers", label: "Bloggers", href: "/admin-portal/bloggers", ready: true, permission: "content:moderate" },
      { key: "lost-and-found", label: "Lost & Found", href: "/admin-portal/lost-and-found", ready: true, permission: "content:moderate" },
      { key: "businesses", label: "Food & Businesses", href: "/admin-portal/businesses", ready: true, permission: "content:moderate" },
    ],
  },
  {
    id: "monetisation",
    label: "Monetisation",
    items: [
      { key: "ads", label: "Advertisements", href: "/admin-portal/ads", ready: true, permission: "ads:moderate" },
      { key: "campaigns", label: "Campaigns", href: "/admin-portal/campaigns", ready: true, permission: "ads:moderate" },
      { key: "payments", label: "Payments", href: "/admin-portal/payments", ready: true, permission: "ads:moderate" },
    ],
  },
  {
    id: "verification",
    label: "Verification",
    items: [
      { key: "verification", label: "Verification Requests", href: "/admin-portal/verification", ready: true, permission: "verification:moderate" },
      { key: "role-verification", label: "Role & Verification Management", href: "/admin-portal/role-verification", ready: true, permission: "roles:verify_manage" },
    ],
  },
  {
    id: "administration",
    label: "Administration",
    items: [
      { key: "admin-users", label: "Admin Users", href: "/admin-portal/admin-users", ready: true, permission: "admins:manage" },
      { key: "roles", label: "Roles & Permissions", href: "/admin-portal/roles", ready: true, permission: "admins:manage" },
      { key: "logs", label: "Activity Logs", href: "/admin-portal/logs", ready: true, permission: "logs:read" },
      { key: "notifications", label: "Notifications", href: "/admin-portal/notifications", ready: true, permission: "notifications:read" },
    ],
  },
  {
    id: "system",
    label: "System",
    items: [
      { key: "analytics", label: "Analytics", href: "/admin-portal/analytics", ready: true, permission: "analytics:read" },
      { key: "search", label: "Global Search", href: "/admin-portal/search", ready: true, permission: "search:read" },
      { key: "health", label: "Platform Health", href: "/admin-portal/health", ready: true, permission: "health:read" },
      { key: "settings", label: "Settings", href: "/admin-portal/settings", ready: true, permission: "settings:manage" },
    ],
  },
];
