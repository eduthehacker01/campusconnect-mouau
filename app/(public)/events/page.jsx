import { PageHeader } from "@/components/layout/PageHeader";
import { UrlFilterBar } from "@/components/filters/UrlFilterBar";
import { EventCard } from "@/components/cards/PublicCards";
import { EmptyState } from "@/components/ui/EmptyState";
import { AuthLinkActionButton } from "@/components/ui/AuthLinkActionButton";
import { getEvents } from "@/lib/data/publicQueries";
import { SponsoredAdSection } from "@/components/ads/SponsoredAdSection";
import { EventsBackButton } from "@/components/events/EventsBackButton";
import { EventPeriodFilters } from "@/components/events/EventPeriodFilters";

export const metadata = {
  title: "Events",
  description:
    "Discover upcoming campus events, tech conferences, social nights, fellowships, and departmental programmes around MOUAU and Umudike.",
};

const EVENT_CATEGORIES = [
  "All",
  "Social & Awards",
  "Social & Entertainment",
  "Parties & Celebrations",
  "Tech Conference",
  "Tech & Innovation",
  "Departmental Event",
  "Fellowship & Faith",
  "Sports & Recreation",
  "Career & Networking",
  "Business & Entrepreneurship",
  "Seminar & Training",
  "Workshop",
  "Scholarships & Opportunities",
  "Community Events",
];

export default async function EventsPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const q = typeof sp.q === "string" ? sp.q : "";
  const category = typeof sp.category === "string" ? sp.category : "All";
  const location = typeof sp.location === "string" ? sp.location : "All Locations";
  const when = typeof sp.when === "string" ? sp.when : "";
  const price = typeof sp.price === "string" ? sp.price : "";
  const from = typeof sp.from === "string" ? sp.from : "";
  const to = typeof sp.to === "string" ? sp.to : "";

  const events = await getEvents({ q, category, location, when, price, from, to });
  const upcomingEvents = events.filter((e) => !e.is_past && !e.is_cancelled);
  const pastEvents = events
    .filter((e) => e.is_past && !e.is_cancelled)
    .sort((a, b) => {
      const aTime = Date.parse(a.ends_at || a.starts_at || "") || 0;
      const bTime = Date.parse(b.ends_at || b.starts_at || "") || 0;
      return bTime - aTime;
    });
  const cancelledEvents = events.filter((e) => e.is_cancelled);

  return (
    <div className="space-y-6">
      <EventsBackButton href="/" label="Back" allowAnyInternal />
      <PageHeader
        eyebrow="Campus & Community Calendar"
        title="Upcoming Events"
        description="Explore upcoming conferences, social nights, fellowships, workshops, and departmental programmes around MOUAU, Umudike, and Umuahia."
        action={
          <AuthLinkActionButton
            href="/dashboard/publish?type=event"
            label="Create Event"
            promptTitle="Create an Event"
            promptMessage="Join MOUAU Connect to publish campus events and track RSVPs."
          />
        }
      />

      <UrlFilterBar
        initialQ={q}
        initialLocation={location}
        initialCategory={category}
        categories={EVENT_CATEGORIES}
        searchPlaceholder="Search events, venues, organisers…"
      />
      <EventPeriodFilters />

      <p className="text-xs text-slate-400">
        {upcomingEvents.length} upcoming · {pastEvents.length}{" "}
        {pastEvents.length === 1 ? "past event" : "past events"}
        {cancelledEvents.length > 0 ? ` · ${cancelledEvents.length} cancelled` : ""}
      </p>

      {events.length === 0 ? (
        <EmptyState
          title="No events match your filters"
          description="Try clearing your category or location filter to browse campus events."
          resetHref="/events"
        />
      ) : (
        <div className="space-y-10">
          {upcomingEvents.length > 0 ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {upcomingEvents.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No upcoming events right now"
              description="Check the archive or publish a new upcoming event for MOUAU and Umudike."
            />
          )}

          {pastEvents.length > 0 && (
            <section className="space-y-4 border-t border-white/[0.08] pt-6">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  Archive
                </p>
                <h2 className="mt-1 text-lg font-bold tracking-tight text-slate-200">
                  Past Events
                </h2>
              </div>
              <div className="grid gap-5 opacity-80 sm:grid-cols-2 lg:grid-cols-3">
                {pastEvents.map((event) => (
                  <EventCard key={event.id} event={event} />
                ))}
              </div>
            </section>
          )}
          {cancelledEvents.length > 0 && (
            <section className="space-y-4 border-t border-white/[0.08] pt-6">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-rose-300">Cancelled</p>
                <h2 className="mt-1 text-lg font-bold tracking-tight text-slate-200">Cancelled Events</h2>
              </div>
              <div className="grid gap-5 opacity-80 sm:grid-cols-2 lg:grid-cols-3">
                {events.filter((e) => e.is_cancelled).map((event) => <EventCard key={event.id} event={event} />)}
              </div>
            </section>
          )}
        </div>
      )}

      <SponsoredAdSection placement="events" compact />
    </div>
  );
}
