import Link from "next/link";
import { PublicShell } from "@/components/layout/PublicShell";

export const revalidate = 15;

export const metadata = {
  alternates: {
    canonical: "/",
  },
};

import { AdminBlockWatermark } from "@/components/home/AdminBlockWatermark";
import { CampusSlideVideoPlayer } from "@/components/home/CampusSlideVideoPlayer";
import { HomeSearchForm } from "@/components/home/HomeSearchForm";
import { SponsoredAdSection } from "@/components/ads/SponsoredAdSection";
import {
  EXPLORE_NAV_LINKS,
  isSectionEnabled,
} from "@/lib/constants/navigation";
import {
  getMarketplaceListings,
  getAccommodations,
  getJobs,
  getEvents,
  getServices,
  getArticles,
  getBusinesses,
  getCommunities,
} from "@/lib/data/publicQueries";
import {
  ProductCard,
  AccommodationCard,
  JobCard,
  EventCard,
  ServiceCard,
  ArticleCard,
  BusinessCard,
  CommunityCard,
} from "@/components/cards/PublicCards";
import {
  ArrowRightIcon,
  BriefcaseIcon,
  BuildingIcon,
  CalendarIcon,
  CategoryIcon,
  GraduationCapIcon,
  HeartIcon,
  MegaphoneIcon,
  ShoppingBagIcon,
} from "@/components/ui/Icons";

function SectionHeading({ eyebrow, title, href, linkLabel = "View all" }) {
  return (
    <div className="mb-3.5 flex items-end justify-between gap-2 sm:mb-5">
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-brand-400 sm:text-[11px]">
            {eyebrow}
          </p>
        )}
        <h2 className="mt-0.5 text-lg font-bold tracking-tight text-white sm:mt-1 sm:text-2xl">
          {title}
        </h2>
      </div>
      {href && (
        <Link
          href={href}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-brand-500/40 hover:text-brand-300 sm:border-0 sm:bg-transparent sm:p-0 sm:text-xs"
        >
          <span>{linkLabel}</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}

const ALL_HERO_QUICK_LINKS = [
  { href: "/marketplace", label: "Marketplace", Icon: ShoppingBagIcon, sectionKey: "marketplace" },
  { href: "/accommodation", label: "Accommodation", Icon: BuildingIcon, sectionKey: "accommodation" },
  { href: "/events", label: "Upcoming Events", Icon: CalendarIcon, sectionKey: "events" },
  { href: "/dating", label: "Dating", Icon: HeartIcon, sectionKey: "dating", featured: true },
  { href: "/jobs", label: "Jobs & Internships", Icon: BriefcaseIcon, sectionKey: "jobs" },
  { href: "/opportunities", label: "Scholarships & SIWES", Icon: GraduationCapIcon, sectionKey: "opportunities" },
  { href: "/advertise", label: "Advertise", Icon: MegaphoneIcon, promoted: true },
];

const HERO_QUICK_LINKS = ALL_HERO_QUICK_LINKS.filter((item) =>
  isSectionEnabled(item.sectionKey)
);

const CORE_LAUNCH_TILES = [
  {
    href: "/marketplace",
    label: "Marketplace",
    description: "Buy and sell laptops, phones, books, gadgets & campus essentials.",
    Icon: ShoppingBagIcon,
    sectionKey: "marketplace",
  },
  {
    href: "/accommodation",
    label: "Accommodation",
    description: "Verified rooms, hostels, self-cons & roommate listings around Umudike.",
    Icon: BuildingIcon,
    sectionKey: "accommodation",
  },
  {
    href: "/events",
    label: "Events",
    description: "Campus concerts, departmental nights, workshops & hangouts.",
    Icon: CalendarIcon,
    sectionKey: "events",
  },
  {
    href: "/dating",
    label: "Dating",
    description: "Meet, match & chat privately with MOUAU students and singles nearby.",
    Icon: HeartIcon,
    sectionKey: "dating",
    featured: true,
  },
].filter((item) => isSectionEnabled(item.sectionKey));

export default async function HomePage() {
  const showMarketplace = isSectionEnabled("marketplace");
  const showAccommodation = isSectionEnabled("accommodation");
  const showEvents = isSectionEnabled("events");
  const showDating = isSectionEnabled("dating");
  const showJobs = isSectionEnabled("jobs");
  const showServices = isSectionEnabled("services");
  const showBloggers = isSectionEnabled("bloggers");
  const showFood = isSectionEnabled("food");
  const showCommunities = isSectionEnabled("communities");

  const [
    products,
    accommodations,
    jobs,
    events,
    services,
    articles,
    businesses,
    communities,
  ] = await Promise.all([
    showMarketplace ? getMarketplaceListings() : [],
    showAccommodation ? getAccommodations() : [],
    showJobs ? getJobs() : [],
    showEvents ? getEvents() : [],
    showServices ? getServices() : [],
    showBloggers ? getArticles() : [],
    showFood ? getBusinesses() : [],
    showCommunities ? getCommunities() : [],
  ]);

  const featuredProducts = products.slice(0, 3);
  const featuredAccommodations = accommodations.slice(0, 3);
  const latestJobs = jobs.filter((j) => !j.is_expired).slice(0, 2);
  const upcomingEvents = events.filter((e) => !e.is_past).slice(0, 3);
  const popularServices = services.slice(0, 3);
  const latestArticles = articles.slice(0, 3);
  const featuredBusinesses = businesses.slice(0, 3);
  const featuredCommunities = communities.slice(0, 2);

  return (
    <PublicShell showFooter>
      <div className="space-y-7 sm:space-y-14">
        {/* 1. Hero Introduction & Global Search */}
        <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-forest-900/90 p-3.5 sm:p-9 lg:p-10">
          <AdminBlockWatermark opacity="opacity-[0.1]" />

          <div className="relative z-10 grid items-center gap-4 sm:gap-8 lg:grid-cols-12">
            <div className="min-w-0 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-brand-500/25 bg-brand-600/10 px-2.5 py-0.5 text-[11px] font-medium text-brand-300 sm:px-3 sm:py-1 sm:text-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                <span>MOUAU · Umudike · Umuahia</span>
              </div>

              <h1 className="mt-2.5 text-[22px] font-bold leading-[1.18] tracking-tight text-white sm:mt-4 sm:text-4xl lg:text-[42px]">
                Connecting People.{" "}
                <span className="text-brand-400">Creating Opportunities.</span>{" "}
                Building Communities.
              </h1>

              <p className="mt-2 max-w-xl text-xs leading-relaxed text-gray-200 sm:mt-3.5 sm:text-[15px]">
                Buy and sell on Marketplace, find verified Accommodation &amp;
                roommates, discover campus Events, and connect on Dating around
                Michael Okpara University of Agriculture, Umudike (MOUAU).
              </p>

              <HomeSearchForm />

              <div className="relative mt-3 sm:mt-4">
                <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5 pr-6 sm:flex-wrap sm:overflow-visible sm:pr-0">
                  {HERO_QUICK_LINKS.map(({ href, label, Icon, featured, promoted }) => (
                    <Link
                      key={href}
                      href={href}
                      className={`btn-secondary shrink-0 px-2.5 py-1.5 text-[11px] sm:px-3 sm:text-xs ${
                        featured
                          ? "border-pink-500/30 text-pink-300 hover:border-pink-400/50"
                          : promoted
                          ? "border-gold-500/35 bg-gold-500/10 text-gold-200 hover:border-gold-400/60 hover:bg-gold-500/15"
                          : ""
                      }`}
                    >
                      <Icon
                        className={`h-3.5 w-3.5 ${
                          featured
                            ? "fill-pink-400 text-pink-400"
                            : promoted
                            ? "text-gold-300"
                            : "text-brand-400"
                        }`}
                      />
                      <span>{label}</span>
                    </Link>
                  ))}
                </div>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-forest-900 to-transparent sm:hidden"
                />
              </div>
            </div>

            <div className="min-w-0 lg:col-span-5">
              <CampusSlideVideoPlayer />
            </div>
          </div>
        </section>

        {/* 2. Core Launch Sections (and Explore Categories when enabled) */}
        <section>
          <SectionHeading
            eyebrow="Explore Freely"
            title={
              EXPLORE_NAV_LINKS.length > 0
                ? "Explore Categories"
                : "Explore MOUAU Connect"
            }
          />
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-4">
            {EXPLORE_NAV_LINKS.length > 0
              ? EXPLORE_NAV_LINKS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="surface-card group flex flex-col p-3 sm:p-4"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-brand-400 transition group-hover:border-brand-500/40 group-hover:bg-brand-600/15 group-hover:text-brand-300 sm:h-9 sm:w-9"
                    >
                      <CategoryIcon iconKey={item.iconKey} className="h-4 w-4" />
                    </span>
                    <h3 className="mt-2.5 text-xs font-semibold text-white transition group-hover:text-brand-300 sm:mt-3.5 sm:text-sm">
                      {item.label}
                    </h3>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-gray-200 sm:mt-1 sm:text-xs sm:leading-relaxed">
                      {item.description}
                    </p>
                  </Link>
                ))
              : CORE_LAUNCH_TILES.map(({ href, label, description, Icon, featured }) => (
                  <Link
                    key={href}
                    href={href}
                    className="surface-card group flex flex-col p-3 sm:p-4"
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-8 w-8 items-center justify-center rounded-lg border transition sm:h-9 sm:w-9 ${
                        featured
                          ? "border-pink-500/25 bg-pink-500/10 text-pink-400 group-hover:border-pink-400/50 group-hover:bg-pink-500/20"
                          : "border-white/[0.08] bg-white/[0.03] text-brand-400 group-hover:border-brand-500/40 group-hover:bg-brand-600/15 group-hover:text-brand-300"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 ${featured ? "fill-pink-400 text-pink-400" : ""}`}
                      />
                    </span>
                    <h3
                      className={`mt-2.5 text-xs font-semibold text-white transition sm:mt-3.5 sm:text-sm ${
                        featured ? "group-hover:text-pink-300" : "group-hover:text-brand-300"
                      }`}
                    >
                      {label}
                    </h3>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-gray-200 sm:mt-1 sm:text-xs sm:leading-relaxed">
                      {description}
                    </p>
                  </Link>
                ))}
          </div>

          {/* Promotional Card under Explore Categories */}
          <div className="mt-3 sm:mt-4">
            <Link
              href="/advertise"
              className="group flex flex-col gap-3 rounded-2xl border border-gold-500/30 bg-forest-900 p-4 transition hover:border-gold-400/55 sm:flex-row sm:items-center sm:justify-between sm:p-5"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gold-500/35 bg-gold-500/15 text-gold-300"
                >
                  <MegaphoneIcon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <span className="inline-block rounded bg-gold-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-gold-300">
                    Sponsored Placements
                  </span>
                  <h3 className="mt-1 text-sm font-bold text-white">
                    Advertise with MOUAU Connect
                  </h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
                    Reach students, young people and local customers around MOUAU.
                  </p>
                </div>
              </div>
              <span className="inline-flex w-full shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gold-500 px-4 py-2.5 text-xs font-bold text-forest-950 transition group-hover:bg-gold-400 sm:w-auto">
                <span>Start Advertising</span>
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </span>
            </Link>
          </div>
        </section>

        <SponsoredAdSection placement="homepage" />

        {/* 3. Featured Marketplace Products */}
        {showMarketplace && featuredProducts.length > 0 && (
          <section>
            <SectionHeading
              eyebrow="Campus Commerce"
              title="Featured Marketplace"
              href="/marketplace"
              linkLabel="See all"
            />
            <div className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:pb-0 lg:grid-cols-3">
              {featuredProducts.map((item) => (
                <div
                  key={item.id}
                  className="w-[80vw] max-w-[300px] shrink-0 snap-start sm:w-auto sm:max-w-none"
                >
                  <ProductCard item={item} />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 4. Campus Accommodation */}
        {showAccommodation && featuredAccommodations.length > 0 && (
          <section>
            <SectionHeading
              eyebrow="Lodges & Roommates"
              title="Campus Accommodation"
              href="/accommodation"
              linkLabel="See all"
            />
            <div className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:pb-0 lg:grid-cols-3">
              {featuredAccommodations.map((item) => (
                <div
                  key={item.id}
                  className="w-[82vw] max-w-[310px] shrink-0 snap-start sm:w-auto sm:max-w-none"
                >
                  <AccommodationCard item={item} />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 5. Upcoming Events */}
        {showEvents && upcomingEvents.length > 0 && (
          <section>
            <SectionHeading
              eyebrow="Happening Around Campus"
              title="Upcoming Events"
              href="/events"
              linkLabel="See all"
            />
            <div className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:pb-0 lg:grid-cols-3">
              {upcomingEvents.map((event) => (
                <div
                  key={event.id}
                  className="w-[82vw] max-w-[310px] shrink-0 snap-start sm:w-auto sm:max-w-none"
                >
                  <EventCard event={event} />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 6. MOUAU Dating Spotlight */}
        {showDating && (
          <section className="surface-panel flex flex-col items-start justify-between gap-4 border-pink-500/20 p-5 sm:flex-row sm:items-center sm:p-6">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-pink-400">
                <HeartIcon className="h-3.5 w-3.5 fill-pink-400 text-pink-400" />
                <span>MOUAU Dating</span>
              </p>
              <h2 className="mt-1 text-lg font-bold tracking-tight text-white sm:text-xl">
                Meet &amp; Connect with Students Around Umudike
              </h2>
              <p className="mt-1 max-w-xl text-xs leading-relaxed text-gray-200 sm:text-sm">
                Discover nearby campus profiles, match with people who share your
                vibe, and chat privately on MOUAU Connect.
              </p>
            </div>
            <Link
              href="/dating"
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-rose-500 sm:text-sm"
            >
              <HeartIcon className="h-4 w-4 fill-white text-white" />
              <span>Open Dating</span>
            </Link>
          </section>
        )}

        {/* Paused Phase 2 Sections (auto-restored when toggled true in ENABLED_SECTIONS) */}
        {showJobs && latestJobs.length > 0 && (
          <section>
            <SectionHeading
              eyebrow="Work & Internships"
              title="Latest Jobs"
              href="/jobs"
              linkLabel="See all"
            />
            <div className="grid gap-3 sm:gap-4 md:grid-cols-2">
              {latestJobs.map((job) => (
                <JobCard key={job.id} job={job} />
              ))}
            </div>
          </section>
        )}

        {showServices && popularServices.length > 0 && (
          <section>
            <SectionHeading
              eyebrow="Skills & Local Talent"
              title="Popular Services"
              href="/services"
              linkLabel="Explore"
            />
            <div className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:pb-0 lg:grid-cols-3">
              {popularServices.map((service) => (
                <div
                  key={service.id}
                  className="w-[82vw] max-w-[310px] shrink-0 snap-start sm:w-auto sm:max-w-none"
                >
                  <ServiceCard service={service} />
                </div>
              ))}
            </div>
          </section>
        )}

        {showBloggers && latestArticles.length > 0 && (
          <section>
            <SectionHeading
              eyebrow="Campus Journalism & Guides"
              title="Latest Articles"
              href="/bloggers"
              linkLabel="Read all"
            />
            <div className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:pb-0 lg:grid-cols-3">
              {latestArticles.map((article) => (
                <div
                  key={article.id}
                  className="w-[82vw] max-w-[310px] shrink-0 snap-start sm:w-auto sm:max-w-none"
                >
                  <ArticleCard article={article} />
                </div>
              ))}
            </div>
          </section>
        )}

        {showFood && featuredBusinesses.length > 0 && (
          <section>
            <SectionHeading
              eyebrow="Dining & Local Brands"
              title="Food & Businesses"
              href="/food-and-businesses"
              linkLabel="Explore"
            />
            <div className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:pb-0 lg:grid-cols-3">
              {featuredBusinesses.map((biz) => (
                <div
                  key={biz.id}
                  className="w-[82vw] max-w-[310px] shrink-0 snap-start sm:w-auto sm:max-w-none"
                >
                  <BusinessCard business={biz} />
                </div>
              ))}
            </div>
          </section>
        )}

        {showCommunities && featuredCommunities.length > 0 && (
          <section>
            <SectionHeading
              eyebrow="Interest Hubs"
              title="Discover Communities"
              href="/communities"
              linkLabel="See all"
            />
            <div className="grid gap-3 sm:gap-4 md:grid-cols-2">
              {featuredCommunities.map((community) => (
                <CommunityCard key={community.id} community={community} />
              ))}
            </div>
          </section>
        )}
      </div>
    </PublicShell>
  );
}
