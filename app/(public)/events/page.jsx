import { PageHeader } from "@/components/layout/PageHeader";
import { UrlFilterBar } from "@/components/filters/UrlFilterBar";
import { EventCard } from "@/components/cards/PublicCards";
import { EmptyState } from "@/components/ui/EmptyState";
import { AuthLinkActionButton } from "@/components/ui/AuthLinkActionButton";
import { getEvents } from "@/lib/data/publicQueries";

export const metadata = {
  title: "Events",
  description:
    "Discover upcoming campus events, tech conferences, social nights, fellowships, and departmental programmes around MOUAU and Umudike.",
};

const EVENT_CATEGORIES = [
  "All",
  "Social & Awards",
  "Tech Conference",
  "Departmental Event",
  "Fellowship & Faith",
];

export default async function EventsPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const q = typeof sp.q === "string" ? sp.q : "";
  const category = typeof sp.category === "string" ? sp.category : "All";
  const location = typeof sp.location === "string" ? sp.location : "All Locations";

  const events = await getEvents({ q, category, location });

  return (
    <div className="space-y-6">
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

      {events.length === 0 ? (
        <EmptyState
          title="No events match your filters"
          description="Try clearing your category or location filter to browse campus events."
          resetHref="/events"
        />
      ) : (
        <div className="space-y-10">
          {events.some((e) => !e.is_past) ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {events
                .filter((e) => !e.is_past)
                .map((event) => (
                  <EventCard key={event.id} event={event} />
                ))}
            </div>
          ) : (
            <EmptyState
              title="No upcoming events right now"
              description="Check past campus events below or publish a new upcoming event."
            />
          )}

          {events.some((e) => e.is_past) && (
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
                {events
                  .filter((e) => e.is_past)
                  .map((event) => (
                    <EventCard key={event.id} event={event} />
                  ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
