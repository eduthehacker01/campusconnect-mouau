import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";

export const metadata = {
  title: "About Us",
  description:
    "Learn about MOUAU Connect — the community-driven digital platform built for students, graduates, local businesses, and residents around MOUAU and Umudike.",
};

const HIGHLIGHTS = [
  {
    title: "Campus Marketplace",
    description:
      "Buy and sell laptops, phones, textbooks, furniture, fashion, and everyday essentials safely within the MOUAU & Umudike community.",
    href: "/marketplace",
  },
  {
    title: "Verified Accommodation",
    description:
      "Browse rooms, hostels, self-contained apartments, and roommate opportunities around Main Gate, Ndoro, Ahiaeke, and Umudike.",
    href: "/accommodation",
  },
  {
    title: "Jobs, SIWES & Opportunities",
    description:
      "Discover student-friendly internships, part-time gigs, scholarships, and career openings with one-click saved CV applications.",
    href: "/jobs",
  },
  {
    title: "Events, Services & Food",
    description:
      "Stay updated on campus concerts, departmental nights, trusted local food spots, student services, and Lost & Found alerts.",
    href: "/events",
  },
  {
    title: "Private Dating & Campus Chat",
    description:
      "Connect, match, message, and make voice or video calls privately with verified MOUAU students and singles nearby.",
    href: "/dating",
  },
  {
    title: "Communities & Bloggers",
    description:
      "Join study groups, clubs, fellowships, and read campus stories written by student creators and bloggers.",
    href: "/communities",
  },
];

export default function AboutPage() {
  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        eyebrow="Who We Are"
        title="About MOUAU Connect"
        description="Connecting People. Creating Opportunities. Building Communities around Michael Okpara University of Agriculture, Umudike (MOUAU)."
      />

      <section className="surface-panel space-y-4 p-6 sm:p-8">
        <h2 className="text-base font-bold text-white sm:text-lg">
          Our Mission
        </h2>
        <p className="text-sm leading-relaxed text-slate-300">
          MOUAU Connect was built to give students, graduates, local business owners, and residents around Umudike and Umuahia one fast, safe, and reliable hub to connect, trade, find accommodation, discover opportunities, and build real campus communities.
        </p>
        <p className="text-sm leading-relaxed text-slate-300">
          Instead of scattered WhatsApp broadcasts and unverified links, MOUAU Connect brings campus commerce, verified housing agents, real-time messaging, voice/video calls, and community discovery together in one place — accessible on both Android and iPhone.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-brand-400">
          What You Can Do on MOUAU Connect
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {HIGHLIGHTS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="surface-panel block p-5 transition hover:border-brand-500/40"
            >
              <h3 className="text-sm font-bold text-white">{item.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                {item.description}
              </p>
            </Link>
          ))}
        </div>
      </section>

      <section className="surface-panel space-y-3 p-6 sm:p-8">
        <h2 className="text-base font-bold text-white">
          Trust, Safety &amp; Independence
        </h2>
        <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
          MOUAU Connect is an independent community platform for the MOUAU &amp; Umudike ecosystem and is not an official portal of Michael Okpara University of Agriculture, Umudike. We use community verification, role approvals for accommodation agents, anti-scam notices, and in-app reporting to help keep members safe.
        </p>
        <div className="flex flex-wrap gap-2 pt-2">
          <Link href="/signup" className="btn-primary text-xs">
            Create Free Account
          </Link>
          <Link href="/advertise" className="btn-secondary text-xs">
            Advertise With Us
          </Link>
          <Link href="/safety" className="btn-secondary text-xs">
            Safety Guidelines
          </Link>
        </div>
      </section>
    </div>
  );
}
