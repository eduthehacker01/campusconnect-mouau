import Link from "next/link";
import { PublicShell } from "@/components/layout/PublicShell";

export const revalidate = 60;
import { AdminBlockWatermark } from "@/components/home/AdminBlockWatermark";
import { CampusSlideVideoPlayer } from "@/components/home/CampusSlideVideoPlayer";
import { HomeSearchForm } from "@/components/home/HomeSearchForm";
import { EXPLORE_NAV_LINKS } from "@/lib/constants/navigation";
import {
  getMarketplaceListings,
  getJobs,
  getEvents,
  getServices,
  getArticles,
  getBusinesses,
  getCommunities,
} from "@/lib/data/publicQueries";
import {
  ProductCard,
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
  CalendarIcon,
  CategoryIcon,
  GraduationCapIcon,
  ShoppingBagIcon,
} from "@/components/ui/Icons";

function SectionHeading({ eyebrow, title, href, linkLabel = "View all" }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
      <div>
        {eyebrow && (
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
            {eyebrow}
          </p>
        )}
        <h2 className="mt-1 text-xl font-bold tracking-tight text-white sm:text-2xl">
          {title}
        </h2>
      </div>
      {href && (
        <Link
          href={href}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-300 transition hover:text-brand-300"
        >
          <span>{linkLabel}</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}

const HERO_QUICK_LINKS = [
  { href: "/marketplace", label: "Marketplace", Icon: ShoppingBagIcon },
  { href: "/jobs", label: "Jobs & Internships", Icon: BriefcaseIcon },
  { href: "/events", label: "Upcoming Events", Icon: CalendarIcon },
  { href: "/opportunities", label: "Scholarships & SIWES", Icon: GraduationCapIcon },
];

export default async function HomePage() {
  const [
    products,
    jobs,
    events,
    services,
    articles,
    businesses,
    communities,
  ] = await Promise.all([
    getMarketplaceListings(),
    getJobs(),
    getEvents(),
    getServices(),
    getArticles(),
    getBusinesses(),
    getCommunities(),
  ]);

  const featuredProducts = products.slice(0, 3);
  const latestJobs = jobs.slice(0, 2);
  const upcomingEvents = events.slice(0, 3);
  const popularServices = services.slice(0, 3);
  const latestArticles = articles.slice(0, 3);
  const featuredBusinesses = businesses.slice(0, 3);
  const featuredCommunities = communities.slice(0, 2);

  return (
    <PublicShell>
      <div className="space-y-9 sm:space-y-14">
        {/* 1. Hero Introduction & Global Search */}
        <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-forest-900/90 p-4 sm:p-9 lg:p-10">
          <AdminBlockWatermark opacity="opacity-[0.1]" />

          <div className="relative z-10 grid items-center gap-5 sm:gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-brand-500/25 bg-brand-600/10 px-2.5 py-0.5 text-[11px] font-medium text-brand-300 sm:px-3 sm:py-1 sm:text-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                <span>MOUAU · Umudike · Umuahia</span>
              </div>

              <h1 className="mt-3 text-2xl font-bold leading-[1.18] tracking-tight text-white sm:mt-4 sm:text-4xl lg:text-[42px]">
                Connecting People.{" "}
                <span className="text-brand-400">Creating Opportunities.</span>{" "}
                Building Communities.
              </h1>

              <p className="mt-2.5 max-w-xl text-xs leading-relaxed text-slate-300 sm:mt-3.5 sm:text-[15px]">
                Discover products, part-time & remote jobs, campus events,
                student services, lodges, scholarships, bloggers, and local
                businesses around Michael Okpara University of Agriculture,
                Umudike (MOUAU).
              </p>

              <HomeSearchForm />

              <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-0.5 sm:mt-4 sm:flex-wrap sm:overflow-visible">
                {HERO_QUICK_LINKS.map(({ href, label, Icon }) => (
                  <Link
                    key={href}
                    href={href}
                    className="btn-secondary shrink-0 px-2.5 py-1.5 text-[11px] sm:px-3 sm:text-xs"
                  >
                    <Icon className="h-3.5 w-3.5 text-brand-400" />
                    <span>{label}</span>
                  </Link>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5">
              <CampusSlideVideoPlayer />
            </div>
          </div>
        </section>

        {/* 2. Explore Categories */}
        <section>
          <SectionHeading
            eyebrow="Explore Freely"
            title="Explore Categories"
          />
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {EXPLORE_NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="surface-card group flex flex-col p-4"
              >
                <span
                  aria-hidden="true"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-brand-400 transition group-hover:border-brand-500/40 group-hover:bg-brand-600/15 group-hover:text-brand-300"
                >
                  <CategoryIcon iconKey={item.iconKey} className="h-4 w-4" />
                </span>
                <h3 className="mt-3.5 text-sm font-semibold text-white transition group-hover:text-brand-300">
                  {item.label}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  {item.description}
                </p>
              </Link>
            ))}
          </div>
        </section>

        {/* 3. Featured Marketplace Products */}
        <section>
          <SectionHeading
            eyebrow="Campus Commerce"
            title="Featured Marketplace Products"
            href="/marketplace"
            linkLabel="Browse all products"
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featuredProducts.map((item) => (
              <ProductCard key={item.id} item={item} />
            ))}
          </div>
        </section>

        {/* 4. Latest Job Opportunities */}
        <section>
          <SectionHeading
            eyebrow="Work & Internships"
            title="Latest Job Opportunities"
            href="/jobs"
            linkLabel="Browse all jobs"
          />
          <div className="grid gap-4 md:grid-cols-2">
            {latestJobs.map((job) => (
              <JobCard key={job.id} job={job} />
            ))}
          </div>
        </section>

        {/* 5. Upcoming Events */}
        <section>
          <SectionHeading
            eyebrow="Happening Around Campus"
            title="Upcoming Events"
            href="/events"
            linkLabel="See all events"
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {upcomingEvents.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        </section>

        {/* 6. Popular Services */}
        <section>
          <SectionHeading
            eyebrow="Skills & Local Talent"
            title="Popular Services"
            href="/services"
            linkLabel="Explore services"
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {popularServices.map((service) => (
              <ServiceCard key={service.id} service={service} />
            ))}
          </div>
        </section>

        {/* 7. Latest Blogger Articles */}
        <section>
          <SectionHeading
            eyebrow="Campus Journalism & Guides"
            title="Latest Blogger Articles"
            href="/bloggers"
            linkLabel="Read all articles"
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {latestArticles.map((article) => (
              <ArticleCard key={article.id} article={article} />
            ))}
          </div>
        </section>

        {/* 8. Featured Businesses */}
        <section>
          <SectionHeading
            eyebrow="Dining & Local Brands"
            title="Featured Food & Businesses"
            href="/food-and-businesses"
            linkLabel="Explore businesses"
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featuredBusinesses.map((biz) => (
              <BusinessCard key={biz.id} business={biz} />
            ))}
          </div>
        </section>

        {/* 9. Community Discovery */}
        <section>
          <SectionHeading
            eyebrow="Interest Hubs"
            title="Discover Communities"
            href="/communities"
            linkLabel="Explore all communities"
          />
          <div className="grid gap-4 md:grid-cols-2">
            {featuredCommunities.map((community) => (
              <CommunityCard key={community.id} community={community} />
            ))}
          </div>
        </section>

        {/* 10. Registration Call-To-Action */}
        <section className="relative overflow-hidden rounded-2xl border border-brand-500/25 bg-forest-900 p-7 text-center sm:p-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_60%_at_50%_0%,rgba(29,157,33,0.16),transparent)]"
          />
          <div className="relative z-10">
            <span className="inline-flex rounded-full border border-brand-500/30 bg-brand-600/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-brand-300">
              Free Community Account
            </span>
            <h2 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Ready to Connect, Sell, Apply, or Join Communities?
            </h2>
            <p className="mx-auto mt-2.5 max-w-xl text-xs leading-relaxed text-slate-300 sm:text-sm">
              Browsing MOUAU Connect is always open to everyone. Create a free
              account when you want to message sellers, apply for jobs, RSVP to
              events, follow bloggers, or publish your own listings.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link href="/signup" className="btn-primary px-6 py-2.5 text-sm">
                Create Free Account
              </Link>
              <Link href="/login" className="btn-secondary px-6 py-2.5 text-sm">
                Log In
              </Link>
            </div>
          </div>
        </section>
      </div>
    </PublicShell>
  );
}
