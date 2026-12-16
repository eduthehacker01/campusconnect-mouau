import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { AdvertiseLandingCta } from "@/components/ads/AdvertiseLandingCta";
import { ExploreBackButton } from "@/components/explore/ExploreBackButton";
import { getPublicAdSettings } from "@/lib/data/publicQueries";
import { AD_GUIDELINES } from "@/lib/constants/advertising";
import { formatNaira } from "@/lib/utils/format";
import {
  CheckCircleIcon,
  ClockIcon,
  MegaphoneIcon,
  ShieldIcon,
} from "@/components/ui/Icons";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Advertise on MOUAU Connect",
  description:
    "Promote your business, restaurant, products, services, hostels, and events directly to MOUAU students, graduates, and Umudike residents.",
};

const TARGET_ADVERTISERS = [
  {
    title: "Local Businesses",
    detail: "Shops, supermarkets, salons, phone outlets, and brands around Umudike & Umuahia.",
  },
  {
    title: "Restaurants & Food Vendors",
    detail: "Cafes, bakeries, swallow spots, shawarma stands, and meal delivery kitchens.",
  },
  {
    title: "Fashion & Clothing Vendors",
    detail: "Thrift wear, sneakers, tailoring, jewelry, and beauty boutiques.",
  },
  {
    title: "Product Sellers",
    detail: "Laptops, phones, dorm appliances, textbooks, and student essentials.",
  },
  {
    title: "Service Providers",
    detail: "Repairs, laundry, makeup artists, barbers, photographers, and graphic designers.",
  },
  {
    title: "Event Organisers",
    detail: "Campus dinners, workshops, concerts, tech meetups, and fellowships.",
  },
  {
    title: "Accommodation Providers",
    detail: "Hostel caretakers, off-campus lodges, and self-contained apartment agents.",
  },
  {
    title: "Training & Education",
    detail: "ICT academies, exam prep tutors, coding bootcamps, and skill acquisition hubs.",
  },
  {
    title: "Other Legitimate Advertisers",
    detail: "Verified announcements, community projects, and student-focused campaigns.",
  },
];

export default async function AdvertisePage() {
  const settings = await getPublicAdSettings();

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-3">
        <ExploreBackButton fallbackHref="/" label="Back" />
        <Link
          href="/dashboard/advertise"
          className="text-xs font-medium text-gold-300 transition hover:text-gold-200"
        >
          Advertiser Dashboard →
        </Link>
      </div>

      <PageHeader
        eyebrow="MOUAU Connect Advertising"
        title="Promote Your Brand Across MOUAU & Umudike"
        description="Reach students, graduates, campus shoppers, and residents around Umudike with clear sponsored placements. Public visitors can explore campaign options freely; sign in when ready to launch."
        action={<AdvertiseLandingCta variant="gold" label="Create Your Advert" />}
      />

      {/* Available Formats & Centralized Pricing */}
      <section className="space-y-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
            Formats &amp; Transparent Pricing
          </p>
          <h2 className="mt-1 text-xl font-bold text-white sm:text-2xl">
            Two Clear Advertising Placements
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="surface-panel flex flex-col justify-between gap-4 border-brand-500/25 p-5 sm:p-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-md border border-brand-500/35 bg-brand-600/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-brand-300">
                  Standard Sponsored
                </span>
                <span className="text-lg font-extrabold tabular-nums text-white">
                  {formatNaira(settings.standard_daily_price_ngn)}
                  <span className="text-xs font-normal text-slate-400"> / 24 hours</span>
                </span>
              </div>
              <h3 className="text-base font-bold text-white sm:text-lg">
                Standard Sponsored Advertisements
              </h3>
              <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
                Displayed naturally within relevant sections — Homepage, Marketplace, Food &amp;
                Businesses, Services, Events, and Explore feeds — with a clear Sponsored label and
                direct call-to-action button. Never disguised as ordinary posts.
              </p>
            </div>
            <ul className="space-y-1.5 border-t border-white/[0.06] pt-3 text-xs text-slate-300">
              <li className="flex items-center gap-2">
                <CheckCircleIcon className="h-3.5 w-3.5 shrink-0 text-brand-400" />
                <span>Starts at {formatNaira(settings.standard_daily_price_ngn)} per 24-hour campaign day</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircleIcon className="h-3.5 w-3.5 shrink-0 text-brand-400" />
                <span>Select 1 to {settings.max_duration_days} days with exact total cost before payment</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircleIcon className="h-3.5 w-3.5 shrink-0 text-brand-400" />
                <span>Main image, optional brand logo, location targeting &amp; live metrics</span>
              </li>
            </ul>
          </div>

          <div className="surface-panel flex flex-col justify-between gap-4 border-gold-500/30 p-5 sm:p-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-md border border-gold-500/40 bg-gold-500/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-gold-300">
                  Full-Screen Launch
                </span>
                <span className="text-lg font-extrabold tabular-nums text-white">
                  {formatNaira(settings.fullscreen_daily_price_ngn)}
                  <span className="text-xs font-normal text-slate-400"> / 24 hours</span>
                </span>
              </div>
              <h3 className="text-base font-bold text-white sm:text-lg">
                Full-Screen Launch Advertisements
              </h3>
              <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
                High-visibility launch placement shown cleanly after MOUAU Connect loads. Includes
                your brand logo, headline, image, and CTA — with a {settings.launch_countdown_seconds}-second
                countdown before Skip Ad, zero auto-redirects, and zero audio autoplay.
              </p>
            </div>
            <ul className="space-y-1.5 border-t border-white/[0.06] pt-3 text-xs text-slate-300">
              <li className="flex items-center gap-2">
                <ClockIcon className="h-3.5 w-3.5 shrink-0 text-gold-300" />
                <span>Shown at most once every {settings.launch_frequency_hours} hours per user</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircleIcon className="h-3.5 w-3.5 shrink-0 text-gold-300" />
                <span>Never interrupts login, sign up, messaging, or active payments</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircleIcon className="h-3.5 w-3.5 shrink-0 text-gold-300" />
                <span>Dismissible via Skip Ad after {settings.launch_countdown_seconds}s countdown</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Who Can Advertise */}
      <section className="space-y-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
            Eligible Advertisers
          </p>
          <h2 className="mt-1 text-xl font-bold text-white sm:text-2xl">
            Who Can Advertise on MOUAU Connect
          </h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TARGET_ADVERTISERS.map((group) => (
            <div key={group.title} className="surface-card p-4">
              <h3 className="text-sm font-semibold text-white">{group.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">{group.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works & Review Process */}
      <section className="surface-panel space-y-5 p-5 sm:p-7">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
            How Campaigns Launch
          </p>
          <h2 className="mt-1 text-xl font-bold text-white sm:text-2xl">
            Payment, Review &amp; Approval Process
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-white/[0.08] bg-forest-950/60 p-4">
            <span className="text-xs font-bold text-brand-400">01 · Build &amp; Upload</span>
            <p className="mt-1.5 text-sm font-semibold text-white">Create Your Campaign</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Enter title, business name, category, images, placement, target audience, and start date.
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-forest-950/60 p-4">
            <span className="text-xs font-bold text-brand-400">02 · Live Preview</span>
            <p className="mt-1.5 text-sm font-semibold text-white">Inspect Before Paying</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Preview the advert exactly as students and visitors will see it, and edit any field freely.
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-forest-950/60 p-4">
            <span className="text-xs font-bold text-brand-400">03 · Paystack Verify</span>
            <p className="mt-1.5 text-sm font-semibold text-white">Secure Server Payment</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Pay the calculated Naira total via Paystack. Every payment is confirmed on our server before submission.
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-forest-950/60 p-4">
            <span className="text-xs font-bold text-brand-400">04 · Instant Go-Live</span>
            <p className="mt-1.5 text-sm font-semibold text-white">Approved Automatically</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Once payment is verified on the server, your advert is approved automatically and runs until its expiry date.
            </p>
          </div>
        </div>
      </section>

      {/* Advertising Safety Guidelines */}
      <section className="surface-panel border-amber-500/20 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-300">
            <ShieldIcon className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1 space-y-2">
            <h2 className="text-base font-bold text-white">
              Community Advertising Safety Rules
            </h2>
            <p className="text-xs leading-relaxed text-slate-300">
              Every campaign is moderated against strict community safety policies. Advertisers
              must agree to these terms before submitting, and users can report any advert directly:
            </p>
            <ul className="grid gap-1.5 pt-1 text-xs text-slate-300 sm:grid-cols-2">
              {AD_GUIDELINES.map((rule) => (
                <li key={rule} className="flex items-start gap-2">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Bottom Action */}
      <section className="surface-panel flex flex-col items-start justify-between gap-4 border-gold-500/25 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-gold-300">
            <MegaphoneIcon className="h-4 w-4" />
            <span>Ready to Reach MOUAU &amp; Umudike?</span>
          </div>
          <h2 className="mt-1 text-lg font-bold text-white sm:text-xl">
            Start from {formatNaira(settings.standard_daily_price_ngn)} for 24 hours
          </h2>
          <p className="mt-1 text-xs text-slate-300">
            Track real campaign status, start and expiry dates, impressions, and clicks inside your Advertiser Dashboard.
          </p>
        </div>
        <div className="shrink-0">
          <AdvertiseLandingCta variant="gold" label="Create Your Advert" />
        </div>
      </section>
    </div>
  );
}
