import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { ProtectedActionButton } from "@/components/auth/ProtectedActionButton";
import { SellerStarRating } from "@/components/marketplace/SellerStarRating";
import { SaveProductButton } from "@/components/marketplace/SaveProductButton";
import { ProductCardMedia } from "@/components/marketplace/ProductCardMedia";
import { SaveJobButton } from "@/components/jobs/SaveJobButton";
import { EventRsvpButton } from "@/components/events/EventRsvpButton";
import { formatEventEntryFee } from "@/lib/utils/events";
import { EventOwnerControls } from "@/components/events/EventOwnerControls";
import { CommunityJoinButton } from "@/components/communities/CommunityJoinButton";
import { PersonFollowButton } from "@/components/people/PersonFollowButton";
import { MediaSlideshow } from "@/components/media/MediaSlideshow";
import { extractAccommodationMedia, extractBlogMedia, extractBusinessMedia, extractJobExtras, extractOpportunityMedia, formatNaira, formatNairaText, formatDateShort, initials } from "@/lib/utils/format";
import { extractProductMedia } from "@/lib/constants/marketplace";
import {
  BellIcon,
  BookmarkIcon,
  BuildingIcon,
  CalendarIcon,
  ClockIcon,
  ExternalLinkIcon,
  MapPinIcon,
  PlusIcon,
  ShoppingBagIcon,
  VerifiedBadgeIcon,
  StarIcon,
  UserIcon,
  UsersIcon,
} from "@/components/ui/Icons";

export function ProductCard({ item }) {
  const { images, videoUrl } = extractProductMedia(item);

  return (
    <article className="surface-card flex flex-col justify-between overflow-hidden">
      <div>
        <ProductCardMedia
          slug={item.slug}
          title={item.title}
          category={item.category}
          condition={item.condition}
          images={images}
          videoUrl={videoUrl}
          containerClassName="h-40 w-full border-b border-white/[0.06]"
          topRightSlot={
            item.is_featured ? (
              <span className="pointer-events-none absolute right-3 top-3 z-10">
                <Badge variant="goldSubtle">Featured</Badge>
              </span>
            ) : null
          }
          bottomRightSlot={
            images.length > 1 || videoUrl ? (
              <div className="pointer-events-none absolute bottom-2.5 right-2.5 z-10 flex items-center gap-1.5">
                {images.length > 1 && (
                  <span className="rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
                    {images.length} photos
                  </span>
                )}
                {videoUrl && (
                  <span className="rounded-md bg-brand-600/90 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                    ▶ Video
                  </span>
                )}
              </div>
            ) : null
          }
        />

        <div className="p-5 pb-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Badge variant="brand">{item.category}</Badge>
              {item.is_sample && <Badge variant="subtle">Sample</Badge>}
            </div>
            <Badge variant="subtle">{item.condition}</Badge>
          </div>

          <Link href={`/marketplace/${item.slug}`} className="group mt-3.5 block">
            <h3 className="text-[15px] font-semibold leading-snug text-white transition group-hover:text-brand-300">
              {item.title}
            </h3>
          </Link>

          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-400">
            {item.description}
          </p>

          <p className="mt-4 text-lg font-bold tabular-nums text-white">
            {formatNaira(item.price_ngn)}
          </p>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <UserIcon className="h-3.5 w-3.5 text-slate-500" />
              {item.seller_username ? (
                <Link
                  href={`/people/${item.seller_username}`}
                  className="text-slate-300 transition hover:text-brand-300 hover:underline"
                >
                  {item.seller_name}
                </Link>
              ) : (
                <span className="text-slate-300">{item.seller_name}</span>
              )}
              {item.seller_verified && (
                <VerifiedBadgeIcon
                  className="h-4 w-4"
                  title="Verified Seller"
                />
              )}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPinIcon className="h-3.5 w-3.5 text-slate-500" />
              <span>{item.campus_location}</span>
            </span>
          </div>
          <div className="mt-2">
            <SellerStarRating count={item.seller_review_count || 0} compact />
          </div>
        </div>
      </div>

      <div className="mt-4 flex gap-2 px-5 pb-5">
        <Link
          href={`/marketplace/${item.slug}`}
          className="btn-primary flex-1"
        >
          View Product
        </Link>
        <SaveProductButton item={item} />
      </div>
    </article>
  );
}

export function JobCard({ job }) {
  const { cleanDescription, externalApplyUrl, primaryImageUrl, isExternal } =
    extractJobExtras(job);

  return (
    <article
      className={`surface-card flex flex-col justify-between overflow-hidden active:scale-[0.995] ${
        job.is_featured && !job.is_expired ? "border-brand-500/35 bg-[#0d190e]" : ""
      }`}
    >
      {primaryImageUrl && (
        <Link
          href={`/jobs/${job.slug}`}
          data-keep-dark="true"
          className="group relative block h-48 w-full overflow-hidden border-b border-white/[0.08] bg-[#0a160c] sm:h-52"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={primaryImageUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-45 blur-2xl"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={primaryImageUrl}
            alt={job.title}
            className="relative z-10 h-full w-full object-contain p-2 transition duration-300 group-hover:scale-[1.03]"
          />
        </Link>
      )}

      <div className="flex flex-1 flex-col justify-between p-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="brand">{job.job_type}</Badge>
            {isExternal && <Badge variant="subtle">External Link</Badge>}
            {job.is_closed || job.is_expired ? (
              <Badge variant="danger">Closed</Badge>
            ) : (
              job.is_featured && <Badge variant="goldSubtle">Featured</Badge>
            )}
            {job.is_sample && <Badge variant="subtle">Sample</Badge>}
          </div>
          <span className="text-[11px] font-medium text-slate-400">
            Deadline: <span className="text-slate-200">{job.deadline}</span>
          </span>
        </div>

        <Link href={`/jobs/${job.slug}`} className="group mt-3.5 block">
          <h3 className="text-[15px] font-semibold leading-snug text-white transition group-hover:text-brand-300">
            {job.title}
          </h3>
        </Link>

        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-300">
          <BuildingIcon className="h-3.5 w-3.5 text-slate-500" />
          <span>{job.employer_name}</span>
          {job.employer_verified && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
              <VerifiedBadgeIcon className="h-3.5 w-3.5" title="Verified Employer" />
              Verified Employer
            </span>
          )}
        </p>

        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-400">
          {cleanDescription}
        </p>

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-slate-400">
            <span className="inline-flex items-center gap-1">
              <MapPinIcon className="h-3.5 w-3.5 text-slate-500" />
              {job.campus_location}
            </span>
            {job.work_hours && (
              <span className="inline-flex items-center gap-1">
                <ClockIcon className="h-3.5 w-3.5 text-slate-500" />
                {job.work_hours}
              </span>
            )}
          </div>
          <p className="font-semibold tabular-nums text-brand-300">
            {formatNairaText(job.salary_text, "Negotiable")}
          </p>
        </div>
      </div>

      <div className="mt-4 flex gap-2">
        <Link href={`/jobs/${job.slug}`} className="btn-primary flex-1">
          View Details
        </Link>
        {job.is_expired ? (
          <span className="inline-flex items-center rounded-lg border border-rose-500/20 bg-rose-500/10 px-3.5 text-xs font-semibold text-rose-300">
            Closed
          </span>
        ) : externalApplyUrl ? (
          <a
            href={externalApplyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary inline-flex items-center gap-1.5 px-3.5"
          >
            <span>Apply</span>
            <ExternalLinkIcon className="h-3.5 w-3.5" />
          </a>
        ) : (
          <ProtectedActionButton
            href={`/jobs/${job.slug}?apply=1`}
            promptTitle="Apply for this job"
            promptMessage="Create a free MOUAU Connect account to apply for jobs directly through the platform."
            className="btn-secondary px-4"
          >
            Apply
          </ProtectedActionButton>
        )}
        <SaveJobButton item={job} variant="icon" />
      </div>
      </div>
    </article>
  );
}

export function EventCard({ event }) {
  const mediaList = Array.isArray(event.media_urls) ? event.media_urls : [];
  const coverImage =
    event.flyer_url ||
    mediaList.find((m) => m?.type === "image" && m?.url)?.url ||
    null;
  const coverVideo =
    !coverImage ? mediaList.find((m) => m?.type === "video" && m?.url)?.url : null;

  return (
    <article className="surface-card flex h-full flex-col overflow-hidden">
      <div className="flex-1">
        {coverImage ? (
          <Link href={`/events/${event.slug}`} className="block overflow-hidden border-b border-white/[0.06]">
            <img
              src={coverImage}
              alt={`${event.title} flyer`}
              className="h-36 w-full object-cover transition duration-300 hover:scale-[1.03]"
            />
          </Link>
        ) : coverVideo ? (
          <Link href={`/events/${event.slug}`} className="block overflow-hidden border-b border-white/[0.06] bg-black">
            <video
              src={coverVideo}
              muted
              playsInline
              preload="metadata"
              className="h-36 w-full object-cover"
            />
          </Link>
        ) : (
          <Link
            href={`/events/${event.slug}`}
            className="flex h-36 w-full flex-col items-center justify-center gap-2 border-b border-white/[0.06] bg-gradient-to-br from-forest-900 via-forest-950 to-brand-950/60 px-4 text-center transition hover:brightness-110"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-brand-500/30 bg-brand-600/15 text-brand-400">
              <CalendarIcon className="h-5 w-5" />
            </div>
            <span className="line-clamp-1 text-[11px] font-medium text-brand-300/80">
              {event.category}
            </span>
          </Link>
        )}
        <div className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Badge variant="brand">{event.category}</Badge>
              {event.is_cancelled && <Badge variant="subtle">Cancelled</Badge>}
              {event.is_past && !event.is_cancelled && <Badge variant="subtle">Completed</Badge>}
              {event.is_sample && <Badge variant="subtle">Sample</Badge>}
            </div>
            <span className="text-xs font-semibold text-brand-300">
              {formatEventEntryFee(event.entry_fee)}
            </span>
          </div>

          <Link href={`/events/${event.slug}`} className="group mt-3 block">
            <h3 className="text-[15px] font-semibold leading-snug text-white transition group-hover:text-brand-300">
              {event.title}
            </h3>
          </Link>

          <div className="mt-2 space-y-1 text-xs text-slate-400">
            <p className="flex items-center gap-1.5 text-slate-300">
              <CalendarIcon className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span>{event.date_label}</span>
            </p>
            <p className="flex items-center gap-1.5">
              <MapPinIcon className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span className="truncate">
                {event.venue} · {event.campus_location}
              </span>
            </p>
          </div>

          {event.organiser_name && (
            <p className="mt-2 text-[11px] text-slate-400">Organised by <span className="font-medium text-slate-300">{event.organiser_name}</span></p>
          )}

          <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-slate-400">
            {event.description}
          </p>
        </div>
      </div>

      <div className="mt-auto">
        {!event.is_past && !event.is_cancelled ? (
          <div className="grid grid-cols-2 items-end gap-2.5 px-5 pb-4">
            <Link
              href={`/events/${event.slug}`}
              className="btn-primary h-10 w-full whitespace-nowrap px-3 py-0 text-xs"
            >
              Event Details
            </Link>
            <EventRsvpButton event={event} />
          </div>
        ) : (
          <div className="px-5 pb-4">
            <Link
              href={`/events/${event.slug}`}
              className="btn-primary h-10 w-full px-3 py-0 text-xs"
            >
              Event Details
            </Link>
          </div>
        )}
        <EventOwnerControls event={event} />
      </div>
    </article>
  );
}

export function ServiceCard({ service }) {
  return (
    <article className="surface-card flex flex-col justify-between p-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Badge variant="brand">{service.category}</Badge>
            {service.is_sample && <Badge variant="subtle">Sample</Badge>}
          </div>
          {!service.is_sample && Number(service.review_count) > 0 && Number.isFinite(Number(service.rating_avg)) && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-300">
              <StarIcon className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              <span className="tabular-nums">{service.rating_avg}</span>
              <span className="text-slate-400">({service.review_count})</span>
            </span>
          )}
        </div>

        <Link href={`/services/${service.slug}`} className="group mt-3.5 block">
          <h3 className="text-[15px] font-semibold leading-snug text-white transition group-hover:text-brand-300">
            {service.title}
          </h3>
        </Link>

        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-300">
          <UserIcon className="h-3.5 w-3.5 text-slate-500" />
          <span>{service.provider_name}</span>
          {service.provider_verified && !service.is_sample && (
            <VerifiedBadgeIcon className="h-4 w-4" title="Verified Provider" />
          )}
        </p>

        <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-slate-400">
          {service.description}
        </p>

        <p className="mt-3.5 text-sm font-semibold tabular-nums text-white">
          {formatNairaText(service.price_text, "Contact for quote")}
        </p>
      </div>

      <div className="mt-4 flex gap-2">
        <Link href={`/services/${service.slug}`} className="btn-primary flex-1 py-2 text-xs">
          View Service
        </Link>
        <ProtectedActionButton
          href={(() => {
            const params = new URLSearchParams();
            if (service.provider_username) params.set("to", service.provider_username);
            if (service.provider_id) params.set("sellerId", service.provider_id);
            if (service.provider_name) params.set("name", service.provider_name);
            if (service.title) params.set("itemTitle", service.title);
            if (service.slug) params.set("itemUrl", `/services/${service.slug}`);
            const qs = params.toString();
            return qs ? `/dashboard/messages?${qs}` : "/dashboard/messages";
          })()}
          promptTitle="Contact Service Provider"
          promptMessage="Join MOUAU Connect to message service providers directly and book appointments."
          className="btn-secondary px-3.5 py-2 text-xs"
        >
          Contact
        </ProtectedActionButton>
      </div>
    </article>
  );
}

export function ArticleCard({ article }) {
  const { mediaItems } = extractBlogMedia(article);

  return (
    <article className="surface-card flex flex-col justify-between p-5">
      <div>
        {mediaItems.length > 0 && (
          <MediaSlideshow
            mediaItems={mediaItems}
            href={`/bloggers/articles/${article.slug}`}
            alt={article.title}
            containerClassName="mb-3.5 rounded-xl border border-white/[0.08] bg-forest-950/70"
            mediaHeightClass="h-48 w-full"
            imageFitClass="object-contain"
          />
        )}
        <div className="flex items-center justify-between gap-2">
          <Badge variant={article.author_verified ? "verified" : "brand"}>
            {article.author_verified && (
              <VerifiedBadgeIcon className="h-3.5 w-3.5" title="Verified Blogger" />
            )}
            {article.author_verified ? "Verified Blogger" : "Blogger"}
          </Badge>
          {article.is_popular && <Badge variant="goldSubtle">Popular</Badge>}
        </div>

        <Link
          href={`/bloggers/articles/${article.slug}`}
          className="group mt-3.5 block"
        >
          <h3 className="text-[15px] font-semibold leading-snug text-white transition group-hover:text-brand-300">
            {article.title}
          </h3>
        </Link>

        <p className="mt-1.5 text-xs text-slate-400">
          By{" "}
          {article.author_is_blogger ? (
            <Link href={`/bloggers/${encodeURIComponent(article.author_username)}`} className="font-medium text-slate-200 transition hover:text-brand-300 hover:underline">
              {article.author_name}
            </Link>
          ) : (
            <span className="font-medium text-slate-200">{article.author_name}</span>
          )}{" "}
          · {article.read_time_mins} min read ·{" "}
          {Number(article.read_count).toLocaleString()} reads · {formatDateShort(article.published_at)}
        </p>

        <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed text-slate-400">
          {article.excerpt}
        </p>
      </div>

      <div className="mt-4 flex gap-2">
        <Link
          href={`/bloggers/articles/${article.slug}`}
          className="btn-primary flex-1"
        >
          Read Article
        </Link>
        {article.author_is_blogger && <ProtectedActionButton
          href={`/bloggers/${article.author_username}`}
          promptTitle={`Follow ${article.author_name}`}
          promptMessage="Join MOUAU Connect to follow campus bloggers and get notified when they publish new articles."
          className="btn-secondary px-3.5"
        >
          <PlusIcon className="h-3.5 w-3.5" />
          <span>Follow</span>
        </ProtectedActionButton>}
      </div>
    </article>
  );
}

function formatBusinessHighlights(raw) {
  return String(raw || "")
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[•*-]\s*/, "").trim())
    .filter(
      (line) =>
        Boolean(line) &&
        !/^business\s+(highlights|specialties):?$/i.test(line) &&
        !/^[.\-•*\s]+$/.test(line)
    )
    .join(" · ");
}

export function BusinessCard({ business }) {
  const { mediaItems } = extractBusinessMedia(business);
  const formattedHighlights = formatBusinessHighlights(business.specialty);

  return (
    <article className="surface-card flex flex-col justify-between p-5">
      <div>
        {mediaItems.length > 0 && (
          <MediaSlideshow
            mediaItems={mediaItems}
            href={`/food-and-businesses/${business.slug}`}
            alt={business.name}
            containerClassName="mb-3.5 rounded-xl border border-white/[0.08] bg-forest-950/70"
            mediaHeightClass="h-48 w-full"
            imageFitClass="object-contain"
          />
        )}
        <div className="flex items-center justify-between gap-2">
          <Badge variant="subtle">{business.business_type}</Badge>
          {business.verified && !business.is_sample && <Badge variant="verified">Verified</Badge>}
        </div>

        <Link
          href={`/food-and-businesses/${business.slug}`}
          className="group mt-3.5 block"
        >
          <h3 className="text-[15px] font-semibold leading-snug text-white transition group-hover:text-brand-300">
            {business.name}
          </h3>
        </Link>

        <div className="mt-2 space-y-1 text-xs text-slate-400">
          <p className="flex items-center gap-1.5">
            <MapPinIcon className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span className="truncate">
              {business.address} · {business.campus_location}
            </span>
          </p>
          <p className="flex items-center gap-1.5 text-brand-300/90">
            <ClockIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{business.opening_hours}</span>
          </p>
        </div>

        {formattedHighlights && (
          <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-slate-400">
            <strong className="font-medium text-slate-300">Highlights:</strong>{" "}
            {formattedHighlights}
          </p>
        )}

        <p className="mt-3 text-sm font-semibold tabular-nums text-white">
          {business.price_range}
        </p>
      </div>

      <Link
        href={`/food-and-businesses/${business.slug}`}
        className="btn-primary mt-4 w-full"
      >
        View Profile & Menu
      </Link>
    </article>
  );
}

export function CommunityCard({ community, onMembershipChange }) {
  const memberCount = Number(community.member_count || community.members_count || 0);
  return (
    <article className="surface-card flex flex-col justify-between p-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Badge variant="subtle">{community.category}</Badge>
            {community.is_sample && <Badge variant="subtle">Sample</Badge>}
          </div>
          {!community.is_sample && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300">
              <UsersIcon className="h-3.5 w-3.5 text-brand-400" />
              <span className="tabular-nums">
                {memberCount.toLocaleString()} {memberCount === 1 ? "member" : "members"}
              </span>
            </span>
          )}
        </div>

        <Link
          href={`/communities/${community.slug}`}
          className="group mt-3.5 block"
        >
          {community.image_url && (
            <div className="mb-3 overflow-hidden rounded-xl border border-white/10 bg-forest-950/60">
              <img
                src={community.image_url}
                alt={community.name}
                className="h-36 w-full object-cover transition duration-300 group-hover:scale-[1.02]"
              />
            </div>
          )}
          <div className="flex items-center gap-2.5">
            {community.avatar_url && (
              <img
                src={community.avatar_url}
                alt={`${community.name} profile`}
                className="h-9 w-9 shrink-0 rounded-xl border border-white/10 object-cover"
              />
            )}
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold leading-snug text-white transition group-hover:text-brand-300">
                {community.name}
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Admin: <span className="text-slate-300">{community.admin_name}</span> ·{" "}
                {community.campus_location}
              </p>
            </div>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            {community.description}
          </p>
        </Link>
      </div>

      <div className="mt-4 flex gap-2">
        <CommunityJoinButton
          community={community}
          onMembershipChange={onMembershipChange}
        />
      </div>
    </article>
  );
}

export function PersonCard({
  person,
  matchReasons = [],
  initialIsFollowing,
  onFollowChange,
}) {
  if (!person?.username) return null;
  const profileHref = `/people/${encodeURIComponent(person.username)}`;
  return (
    <article className="surface-card flex min-w-0 w-full flex-col justify-between overflow-hidden p-4 sm:p-5">
      <div className="min-w-0">
        {Array.isArray(matchReasons) && matchReasons.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-1.5">
            {matchReasons.map((reason) => (
              <span
                key={reason}
                className="max-w-full truncate rounded-md border border-brand-500/30 bg-brand-600/15 px-2 py-0.5 text-[10px] font-semibold text-brand-300"
              >
                {reason}
              </span>
            ))}
          </div>
        )}
        <div className="flex min-w-0 items-center gap-3">
          <Link href={profileHref} className="shrink-0">
            {person.avatar_url ? (
              <img
                src={person.avatar_url}
                alt={person.full_name}
                className="h-12 w-12 rounded-xl border border-white/15 object-cover"
              />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-brand-500/30 bg-brand-600/20 text-sm font-bold text-brand-300">
                {initials(person.full_name)}
              </div>
            )}
          </Link>
          <div className="min-w-0 flex-1">
            <Link
              href={profileHref}
              className="group flex min-w-0 items-center gap-1.5"
            >
              <h3 className="truncate text-sm font-semibold text-white transition group-hover:text-brand-300">
                {person.full_name}
              </h3>
              {person.is_verified && (
                <VerifiedBadgeIcon
                  className="h-4 w-4 shrink-0"
                  title="Verified Member"
                />
              )}
            </Link>
            <p className="truncate text-xs text-slate-400">
              {person.department} {person.level ? `· ${person.level}` : ""}
            </p>
            {person.campus_location && (
              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400">
                <MapPinIcon className="h-3 w-3 text-slate-500" />
                <span>{person.campus_location}</span>
              </p>
            )}
          </div>
        </div>

        {person.bio && (
          <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-400">
            {person.bio}
          </p>
        )}

        {Array.isArray(person.interests) && person.interests.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {person.interests.map((tag) => (
              <span
                key={tag}
                className="max-w-full truncate rounded-md border border-white/[0.07] bg-white/[0.03] px-2 py-0.5 text-[11px] text-slate-300"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 flex min-w-0 gap-2">
        <Link
          href={profileHref}
          className="btn-secondary min-w-0 flex-1 px-3 py-2"
        >
          <span className="truncate">View Profile</span>
        </Link>
        <PersonFollowButton
          username={person.username}
          fullName={person.full_name}
          profileHref={profileHref}
          initialIsFollowing={initialIsFollowing}
          onFollowChange={onFollowChange}
        />
      </div>
    </article>
  );
}

export function AccommodationCard({ item }) {
  const { mediaItems, cleanText } = extractAccommodationMedia(item);

  return (
    <article className="surface-card flex flex-col justify-between p-5">
      <div>
        {mediaItems.length > 0 && (
          <MediaSlideshow
            mediaItems={mediaItems}
            href={`/accommodation/${item.slug}`}
            alt={item.title}
            containerClassName="mb-3.5 rounded-xl border border-white/[0.08] bg-forest-950/70"
            mediaHeightClass="h-48 w-full"
            imageFitClass="object-contain"
          />
        )}
        <div className="flex items-center justify-between gap-2">
          <Badge
            variant={item.listing_type.includes("Roommate") ? "gold" : "brand"}
          >
            {item.listing_type}
          </Badge>
          <span className="inline-flex items-center gap-1 text-xs text-slate-400">
            <MapPinIcon className="h-3.5 w-3.5 text-slate-500" />
            {item.area}
          </span>
        </div>

        <Link
          href={`/accommodation/${item.slug}`}
          className="group mt-3.5 block"
        >
          <h3 className="text-[15px] font-semibold leading-snug text-white transition group-hover:text-brand-300">
            {item.title}
          </h3>
        </Link>

        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-400">
          {cleanText}
        </p>

        <p className="mt-4 text-lg font-bold tabular-nums text-white">
          {formatNaira(item.price_ngn)}{" "}
          <span className="text-xs font-normal text-slate-400">
            / {item.price_period}
          </span>
        </p>
        <p className="mt-1 text-xs text-slate-400">{item.campus_location}</p>
      </div>

      <div className="mt-4 flex gap-2">
        <Link
          href={`/accommodation/${item.slug}`}
          className="btn-primary flex-1"
        >
          View Details
        </Link>
        <ProtectedActionButton
          href={`/accommodation/${item.slug}`}
          promptTitle="Contact Lister"
          promptMessage="Join MOUAU Connect to contact caretakers or potential roommates safely."
          className="btn-secondary px-3.5"
        >
          Contact
        </ProtectedActionButton>
      </div>
    </article>
  );
}

export function OpportunityCard({ item }) {
  const { images, campusLocation } = extractOpportunityMedia(item);

  return (
    <article className="surface-card flex flex-col justify-between overflow-hidden p-5">
      <div>
        {images.length > 0 && (
          <Link
            href={`/opportunities/${item.slug}`}
            className="relative mb-3.5 block overflow-hidden rounded-xl border border-white/[0.08] bg-forest-950"
          >
            <img
              src={images[0]}
              alt={item.title}
              loading="lazy"
              decoding="async"
              className="h-48 w-full object-contain transition duration-300"
            />
            {images.length > 1 && (
              <span className="pointer-events-none absolute bottom-2 right-2 rounded-md bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                {images.length} photos
              </span>
            )}
          </Link>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Badge variant="brand">{item.opportunity_type}</Badge>
            <Badge variant={item.is_expired ? "danger" : item.is_closing_soon ? "goldSubtle" : "subtle"}>
              {item.is_closed ? "Closed" : item.is_expired ? "Expired" : item.is_closing_soon ? "Closing soon" : "Open"}
            </Badge>
            {item.is_sample && <Badge variant="subtle">Sample</Badge>}
          </div>
          <Badge variant="subtle">
            <ClockIcon className="h-3 w-3" />
            {item.deadline}
          </Badge>
        </div>

        <Link
          href={`/opportunities/${item.slug}`}
          className="group mt-3.5 block"
        >
          <h3 className="text-[15px] font-semibold leading-snug text-white transition group-hover:text-brand-300">
            {item.title}
          </h3>
        </Link>

        <p className="mt-1.5 text-xs text-slate-400">
          Source: <span className="text-slate-300">{item.source_name}</span>
        </p>
        {campusLocation && (
          <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">
            <MapPinIcon className="h-3 w-3 shrink-0 text-slate-500" />
            <span className="truncate">{campusLocation}</span>
          </p>
        )}
        <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-slate-400">
          <strong className="font-medium text-slate-300">Eligibility:</strong>{" "}
          {item.eligibility}
        </p>
        <p className="mt-3 whitespace-pre-line line-clamp-3 text-sm font-semibold text-brand-300">
          {item.benefit_text}
        </p>
      </div>

      <Link
        href={`/opportunities/${item.slug}`}
        className="btn-primary mt-4 w-full"
      >
        View Eligibility & Apply Info
      </Link>
    </article>
  );
}

export function LostFoundCard({ item }) {
  return (
    <article className="surface-card flex flex-col justify-between overflow-hidden p-5">
      <div>
        {item.image_url && (
          <Link
            href={`/lost-and-found/${item.slug}`}
            className="mb-3.5 block overflow-hidden rounded-xl border border-white/[0.08] bg-forest-950"
          >
            <img
              src={item.image_url}
              alt={item.title}
              loading="lazy"
              decoding="async"
              className="h-36 w-full object-cover transition duration-300 hover:scale-[1.03]"
            />
          </Link>
        )}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Badge variant={item.item_status === "LOST" ? "danger" : "brand"}>
              {item.item_status}
            </Badge>
            <Badge variant={item.is_resolved ? "subtle" : "brand"}>{item.is_resolved ? "Resolved" : "Active"}</Badge>
          </div>
          <span className="text-xs text-slate-400">{item.reported_label}</span>
        </div>

        <Link
          href={`/lost-and-found/${item.slug}`}
          className="group mt-3.5 block"
        >
          <h3 className="text-[15px] font-semibold leading-snug text-white transition group-hover:text-brand-300">
            {item.title}
          </h3>
        </Link>

        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-300">
          <MapPinIcon className="h-3.5 w-3.5 shrink-0 text-brand-400" />
          <span>
            {item.area_detail} ({item.campus_location})
          </span>
        </p>
        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-400">
          {item.description}
        </p>
      </div>

      <Link
        href={`/lost-and-found/${item.slug}`}
        className="btn-primary mt-4 w-full"
      >
        View Item & Contact Info
      </Link>
    </article>
  );
}
