import { PageHeader } from "@/components/layout/PageHeader";
import { UrlFilterBar } from "@/components/filters/UrlFilterBar";
import { PersonCard } from "@/components/cards/PublicCards";
import { EmptyState } from "@/components/ui/EmptyState";
import { SponsoredAdSection } from "@/components/ads/SponsoredAdSection";
import { getPeople } from "@/lib/data/publicQueries";

export const metadata = {
  title: "People",
  description:
    "Discover public profiles of MOUAU students, graduates, creatives, founders, and community members around Umudike and Umuahia.",
};

export default async function PeoplePage({ searchParams }) {
  const sp = (await searchParams) || {};
  const q = typeof sp.q === "string" ? sp.q : "";
  const interest = typeof sp.interest === "string" ? sp.interest : "All";
  const location = typeof sp.location === "string" ? sp.location : "All Locations";
  const department = typeof sp.department === "string" ? sp.department : "All";
  const college = typeof sp.college === "string" ? sp.college : "All";

  const [people, allPeople] = await Promise.all([
    getPeople({ q, interest, location, department, college }),
    getPeople(),
  ]);
  const departments = [...new Set(allPeople.map((person) => person.department).filter(Boolean))].sort();
  const colleges = [...new Set(allPeople.map((person) => person.college || person.faculty).filter(Boolean))].sort();
  const interests = ["All", ...new Set(allPeople.flatMap((person) => person.interests || []).filter(Boolean))].sort((a, b) => a === "All" ? -1 : b === "All" ? 1 : a.localeCompare(b));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Social Discovery"
        title="People Around MOUAU, Umudike & Umuahia"
        description="Browse public profiles by campus, department, or shared interests. Create an account when you are ready to follow or send a message."
      />

      <UrlFilterBar
        initialQ={q}
        initialLocation={location}
        initialCategory={interest}
        categoryParamName="interest"
        categories={interests}
        extraFilters={[
          { param: "college", label: "College", value: college, options: colleges },
          { param: "department", label: "Department", value: department, options: departments },
        ]}
        searchPlaceholder="Search people by name, department, college, or interest…"
      />

      {people.length === 0 ? (
        <EmptyState
          icon="🤝"
          title="No public profiles match your search"
          description="Try clearing your interest or location filter to browse all public profiles."
          resetHref="/people"
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {people.map((person) => (
            <PersonCard key={person.id} person={person} />
          ))}
        </div>
      )}

      <SponsoredAdSection placement="explore" compact />
    </div>
  );
}
