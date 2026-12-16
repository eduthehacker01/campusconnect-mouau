export const ADMIN_ROLE_META = {
  super_admin: {
    key: "super_admin",
    label: "Super Admin",
    badgeClass: "border-emerald-600/30 bg-emerald-600/10 text-emerald-700",
    description: "Full platform control including bans, deletions, roles, and global settings.",
  },
  moderator: {
    key: "moderator",
    label: "Moderator",
    badgeClass: "border-amber-600/30 bg-amber-500/15 text-amber-800",
    description: "Moderates reports, content, warnings, 48h suspensions, events, and ads.",
  },
  support_admin: {
    key: "support_admin",
    label: "Support Admin",
    badgeClass: "border-slate-500/30 bg-slate-500/10 text-slate-700",
    description: "Assists users, reviews basic complaints, and escalates critical issues.",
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
  ],
  support_admin: [
    "overview:read",
    "users:view",
    "reports:support",
    "notifications:read",
    "search:read",
  ],
};

export function hasAdminPermission(role, permission) {
  if (!role || !ROLE_PERMISSIONS[role]) return false;
  const list = ROLE_PERMISSIONS[role];
  return list.includes("*") || list.includes(permission);
}

export const ADMIN_NAV_GROUPS = [
  {
    id: "core",
    label: "Core",
    items: [
      { key: "overview", label: "Overview Dashboard", href: "/admin-portal", phase: 2, ready: true },
      { key: "users", label: "User Management", href: "/admin-portal/users", phase: 3, ready: false, permission: "users:view" },
      { key: "notifications", label: "Admin Alerts", href: "/admin-portal/notifications", phase: 7, ready: false, permission: "notifications:read" },
      { key: "search", label: "Global Search", href: "/admin-portal/search", phase: 8, ready: false, permission: "search:read" },
    ],
  },
  {
    id: "moderation",
    label: "Trust & Moderation",
    items: [
      { key: "reports", label: "Reports & Complaints", href: "/admin-portal/reports", phase: 4, ready: false, permission: "reports:support" },
      { key: "content", label: "Content Moderation", href: "/admin-portal/content", phase: 4, ready: false, permission: "content:moderate" },
      { key: "events", label: "Events Administration", href: "/admin-portal/events", phase: 5, ready: false, permission: "events:moderate" },
      { key: "appeals", label: "Appeals Centre", href: "/admin-portal/appeals", phase: 7, ready: false, permission: "appeals:moderate" },
      { key: "archive", label: "Content Archive", href: "/admin-portal/archive", phase: 8, ready: false, permission: "archive:moderate" },
    ],
  },
  {
    id: "growth",
    label: "Revenue & Identity",
    items: [
      { key: "ads", label: "Advertising Manager", href: "/admin-portal/ads", phase: 2, ready: true, permission: "ads:moderate" },
      { key: "verification", label: "Verification Queue", href: "/admin-portal/verification", phase: 6, ready: false, permission: "verification:moderate" },
    ],
  },
  {
    id: "system",
    label: "System & Governance",
    items: [
      { key: "logs", label: "Activity Logs", href: "/admin-portal/logs", phase: 7, ready: false, permission: "logs:read" },
      { key: "health", label: "Platform Health", href: "/admin-portal/health", phase: 8, ready: false, permission: "overview:read" },
      { key: "settings", label: "System Settings", href: "/admin-portal/settings", phase: 8, ready: false, permission: "settings:manage" },
    ],
  },
];
