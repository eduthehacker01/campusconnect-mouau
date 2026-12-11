import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { Badge } from "@/components/ui/Badge";
import { EventCard } from "@/components/cards/PublicCards";
import { EventDetailActions } from "@/components/events/EventDetailActions";
import { getEventBySlug } from "@/lib/data/publicQueries";
import { EventsBackButton } from "@/components/events/EventsBackButton";
import { ReportListingButton } from "@/components/ui/ReportListingButton";
import { formatEventDateTime, formatEventEntryFee, safeExternalUrl } from "@/lib/utils/events";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const { event } = await getEventBySlug(slug);
  if (!event) return { title: "Event Not Found" };
  return {
    title: event.title,
    description: event.description,
  };
}

export default async function EventDetailPage({ params }) {
  const { slug } = await params;
  const { event, upcoming } = await getEventBySlug(slug);

  if (!event) notFound();

  return (
    <div className="space-y-8">
      <EventsBackButton href="/events" label="Back to Events" />
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Events", href: "/events" },
          { label: event.title },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <article className="overflow-hidden rounded-3xl border border-white/[0.08] bg-forest-900/90 shadow-xl lg:col-span-8">
          {(() => {
            const mediaList = Array.isArray(event.media_urls) ? event.media_urls : [];
            const images = mediaList.filter((m) => m?.type === "image" && m?.url);
            const videos = mediaList.filter((m) => m?.type === "video" && m?.url);
            const heroImage = event.flyer_url || images[0]?.url || null;
            const extraImages = heroImage
              ? images.filter((m) => m.url !== heroImage)
              : images;

            return (
              <>
                {heroImage && (
                  <img
                    src={heroImage}
                    alt={`${event.title} flyer`}
                    className="h-56 w-full object-cover sm:h-72"
                  />
                )}
                {(extraImages.length > 0 || videos.length > 0) && (
                  <div className="grid grid-cols-2 gap-2 border-b border-white/[0.08] bg-forest-950/60 p-3 sm:grid-cols-3">
                    {extraImages.map((img, i) => (
                      <img
                        key={`ev-img-${i}`}
                        src={img.url}
                        alt={`${event.title} photo ${i + 2}`}
                        className="h-32 w-full rounded-xl object-cover"
                      />
                    ))}
                    {videos.map((vid, i) => (
                      <video
                        key={`ev-vid-${i}`}
                        src={vid.url}
                        controls
                        playsInline
                        preload="metadata"
                        className="h-32 w-full rounded-xl bg-black object-cover"
                      />
                    ))}
                  </div>
                )}
              </>
            );
          })()}

          <div className="space-y-5 p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="gold">{event.category}</Badge>
              {event.status === "cancelled" ? <Badge variant="subtle">Cancelled</Badge> : event.is_past ? <Badge variant="subtle">Completed</Badge> : <Badge variant="verified">Upcoming</Badge>}
              <Badge variant="verified">{/^free(?:\b|\s*\()/i.test(event.entry_fee || "") ? formatEventEntryFee(event.entry_fee) : `Entry: ${formatEventEntryFee(event.entry_fee)}`}</Badge>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {event.title}
            </h1>

            <div className="grid gap-3 rounded-2xl border border-white/[0.08] bg-forest-950/75 p-4 sm:grid-cols-2 text-xs">
              <div>
                <p className="text-brand-300/70">Date & Time</p>
                  <p className="mt-1 font-bold text-white">{formatEventDateTime(event.starts_at, event.ends_at)}</p>
              </div>
              <div>
                <p className="text-brand-300/70">Venue</p>
                <p className="mt-1 font-bold text-white">
                  {event.venue} ({event.campus_location})
                </p>
              </div>
              <div>
                <p className="text-brand-300/70">Entry Fee</p>
                <p className="mt-1 font-extrabold text-gold-400">
                  {formatEventEntryFee(event.entry_fee)}
                </p>
              </div>
              <div>
                <p className="text-brand-300/70">Organiser</p>
                <p className="mt-1 font-bold text-white">{event.organiser_name}</p>
              </div>
            </div>

            {(event.directions || event.registration_instructions || event.registration_url) && (
              <div className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-4">
                {event.directions && <div><h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-400">Directions</h2><p className="mt-1 text-sm leading-relaxed text-slate-300">{event.directions}</p></div>}
                {event.registration_instructions && <div><h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-400">Registration</h2><p className="mt-1 text-sm leading-relaxed text-slate-300">{event.registration_instructions}</p></div>}
                {safeExternalUrl(event.registration_url) && <a href={safeExternalUrl(event.registration_url)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-500">Register for this event</a>}
              </div>
            )}

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-400">
                About This Event
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                {event.description}
              </p>
            </div>
          </div>
        </article>

        <aside className="space-y-4 lg:col-span-4">
          <div className="surface-panel p-6">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              Attendance & Organiser
            </h2>
            <p className="mt-3 text-sm font-semibold text-white">
              {event.organiser_name}
            </p>
            <EventDetailActions event={event} />
            <div className="mt-4 border-t border-white/[0.08] pt-4">
              <ReportListingButton targetType="event" targetId={event.slug} targetTitle={event.title} label="Report Event" />
            </div>
          </div>
        </aside>
      </div>

      {upcoming.length > 0 && (
        <section>
          <h2 className="mb-4 text-lg font-bold tracking-tight text-white">
            More Upcoming Events
          </h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {upcoming.map((ev) => (
              <EventCard key={ev.id} event={ev} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
