/**
 * Phase 1 Launch feature flags.
 * Toggle any paused section to `true` to restore it across the navbar,
 * Explore dropdown, mobile drawer, bottom nav, footer, and homepage previews.
 * All paused routes, pages, and database tables remain intact in the background.
 */
export const ENABLED_SECTIONS = {
  marketplace: true,
  accommodation: true,
  events: true,
  dating: true,
   jobs: true,
    communities: true,
  // Paused for Phase 1 launch
  people: false,
  services: false,
  opportunities: false,
  bloggers: false,
  "lost-found": false,
  food: false,
};

export function isSectionEnabled(sectionKey) {
  return !sectionKey || Boolean(ENABLED_SECTIONS[sectionKey]);
}

export const ALL_PRIMARY_NAV_LINKS = [
  { label: "Home", href: "/" },
  { label: "Marketplace", href: "/marketplace", sectionKey: "marketplace" },
  { label: "Accommodation", href: "/accommodation", sectionKey: "accommodation" },
  { label: "Jobs", href: "/jobs", sectionKey: "jobs" },
  { label: "Dating", href: "/dating", sectionKey: "dating", featured: true },
  { label: "Events", href: "/events", sectionKey: "events" },
];

export const PRIMARY_NAV_LINKS = ALL_PRIMARY_NAV_LINKS.filter((item) =>
  isSectionEnabled(item.sectionKey)
);

export const ALL_EXPLORE_NAV_LINKS = [
  {
    label: "People",
    href: "/people",
    iconKey: "people",
    sectionKey: "people",
    description: "Discover public profiles around MOUAU, Umudike & Umuahia",
  },
  {
    label: "Communities",
    href: "/communities",
    iconKey: "communities",
    sectionKey: "communities",
    description: "Explore student & local interest groups",
  },
  {
    label: "Services",
    href: "/services",
    iconKey: "services",
    sectionKey: "services",
    description: "Find student & local service providers",
  },
  {
    label: "Accommodation",
    href: "/accommodation",
    iconKey: "accommodation",
    sectionKey: "accommodation",
    description: "Rooms, hostels, self-cons & roommate listings",
  },
  {
    label: "Opportunities",
    href: "/opportunities",
    iconKey: "opportunities",
    sectionKey: "opportunities",
    description: "Scholarships, SIWES, grants & bootcamps",
  },
  {
    label: "Bloggers",
    href: "/bloggers",
    iconKey: "bloggers",
    sectionKey: "bloggers",
    description: "Read campus articles & discover local writers",
  },
  {
    label: "Lost & Found",
    href: "/lost-and-found",
    iconKey: "lost-found",
    sectionKey: "lost-found",
    description: "Check reported lost and found items",
  },
  {
    label: "Food & Businesses",
    href: "/food-and-businesses",
    iconKey: "food",
    sectionKey: "food",
    description: "Restaurants, food vendors & local businesses",
  },
];

// Exclude paused sections and items already promoted into PRIMARY_NAV_LINKS
const PRIMARY_HREFS = new Set(PRIMARY_NAV_LINKS.map((item) => item.href));

export const EXPLORE_NAV_LINKS = ALL_EXPLORE_NAV_LINKS.filter(
  (item) => isSectionEnabled(item.sectionKey) && !PRIMARY_HREFS.has(item.href)
);

export const EXPLORE_NAV_GROUPS = [
  { label: "People & Community", links: EXPLORE_NAV_LINKS.filter((item) => ["People", "Communities", "Bloggers"].includes(item.label)) },
  { label: "Local Services", links: EXPLORE_NAV_LINKS.filter((item) => ["Services", "Accommodation", "Food & Businesses"].includes(item.label)) },
  { label: "Student Opportunities", links: EXPLORE_NAV_LINKS.filter((item) => item.label === "Opportunities") },
  { label: "Community Support", links: EXPLORE_NAV_LINKS.filter((item) => item.label === "Lost & Found") },
];
