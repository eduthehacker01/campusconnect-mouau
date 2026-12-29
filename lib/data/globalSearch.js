import {
  getMarketplaceListings,
  getJobs,
  getEvents,
  getPeople,
  getCommunities,
  getServices,
  getAccommodations,
  getOpportunities,
  getArticles,
  getLostFoundItems,
  getBusinesses,
} from "@/lib/data/publicQueries";
import { searchActiveProfilesServer } from "@/lib/server/publicProfiles";

function matchesLocationSimple(itemLocation, filterLocation) {
  if (!filterLocation || filterLocation === "All Locations") return true;
  if (!itemLocation) return false;
  const needle = filterLocation.split(",")[0].trim().toLowerCase();
  return String(itemLocation).toLowerCase().includes(needle);
}

export async function runGlobalSearch({
  q = "",
  location = "All Locations",
  category = "all",
} = {}) {
  const cleanQ = String(q || "").trim().replace(/^@+/, "");
  const [
    marketplace,
    jobs,
    events,
    publicPeople,
    searchedAllPeople,
    communities,
    services,
    accommodation,
    opportunities,
    articles,
    lostFound,
    businesses,
  ] = await Promise.all([
    getMarketplaceListings({ q, location }),
    getJobs({ q, location }),
    getEvents({ q, location }),
    getPeople({ q, location }),
    cleanQ.length >= 2 ? searchActiveProfilesServer(cleanQ, 24) : Promise.resolve([]),
    getCommunities({ q }),
    getServices({ q, location }),
    getAccommodations({ q, location }),
    getOpportunities({ q }),
    getArticles({ q }),
    getLostFoundItems({ q, location }),
    getBusinesses({ q, location }),
  ]);

  const seenPeopleKeys = new Set(
    publicPeople.map((p) => String(p.username || p.id || "").toLowerCase()).filter(Boolean)
  );
  const extraMatchedPeople = (searchedAllPeople || []).filter((p) => {
    const key = String(p?.username || p?.id || "").toLowerCase();
    if (!key || seenPeopleKeys.has(key)) return false;
    if (!matchesLocationSimple(p.campus_location, location)) return false;
    seenPeopleKeys.add(key);
    return true;
  });
  const people = [...publicPeople, ...extraMatchedPeople];

  const groups = [
    { key: "marketplace", label: "Marketplace", href: "/marketplace", items: marketplace },
    { key: "jobs", label: "Jobs", href: "/jobs", items: jobs },
    { key: "events", label: "Events", href: "/events", items: events },
    { key: "services", label: "Services", href: "/services", items: services },
    { key: "accommodation", label: "Accommodation", href: "/accommodation", items: accommodation },
    { key: "opportunities", label: "Opportunities", href: "/opportunities", items: opportunities },
    { key: "articles", label: "Articles & Bloggers", href: "/bloggers", items: articles },
    { key: "businesses", label: "Food & Businesses", href: "/food-and-businesses", items: businesses },
    { key: "people", label: "People", href: "/people", items: people },
    { key: "communities", label: "Communities", href: "/communities", items: communities },
    { key: "lost-and-found", label: "Lost & Found", href: "/lost-and-found", items: lostFound },
  ];

  const totalCount = groups.reduce((sum, g) => sum + g.items.length, 0);
  const filteredGroups =
    category === "all" ? groups : groups.filter((g) => g.key === category);

  return {
    groups,
    filteredGroups,
    totalCount,
  };
}
