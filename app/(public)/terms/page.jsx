import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";

export const metadata = {
  title: "Terms of Service",
  description:
    "Rules, responsibilities, and community guidelines for using MOUAU Connect Marketplace, Dating, Accommodation, Jobs, and Communities.",
};

const SECTIONS = [
  {
    title: "1. About MOUAU Connect",
    body: "MOUAU Connect is an independent community platform connecting students, graduates, local businesses, and residents around Michael Okpara University of Agriculture, Umudike (MOUAU) and nearby areas. MOUAU Connect is not an official organ of the university administration unless explicitly stated.",
  },
  {
    title: "2. Eligibility & Account Responsibility",
    body: "You are responsible for keeping your account credentials secure and ensuring the information you submit is accurate. Impersonating another student, staff member, business, or public figure is strictly prohibited and may lead to immediate suspension.",
  },
  {
    title: "3. Marketplace & Direct Transactions",
    body: "MOUAU Connect does NOT currently hold, escrow, or process buyer-to-seller payments for Marketplace items, lodges, or services. All purchases, inspections, and transfers happen directly between buyers and sellers. Always inspect items in person, confirm bank transfers inside your own banking app, and never rely on payment screenshots or forwarded SMS alerts.",
  },
  {
    title: "4. Prohibited Content & Conduct",
    body: "You may not post fraudulent listings, counterfeit or illegal goods, fake job offers, phishing links, harassment, hate speech, non-consensual intimate content, or spam. Automated or repetitive posting designed to manipulate visibility is not permitted.",
  },
  {
    title: "5. Dating & Community Respect",
    body: "Users of the Dating and Communities sections must be at least 18 years old and treat others with respect. Harassment, stalking, blackmail, or sharing another person's private photos or contact details without consent will result in permanent removal.",
  },
  {
    title: "6. Verification & Moderation",
    body: "Verified Badges are granted only after review by authorized MOUAU Connect moderators. Attempting to forge IDs, bypass liveness checks, or manipulate verification status is grounds for permanent ban. We reserve the right to hide, archive, or remove listings and suspend accounts that receive credible reports or violate these terms.",
  },
  {
    title: "7. Paid Promotions & Optional Passes",
    body: "Optional paid features (such as sponsored ads or dating passes) are processed via Paystack. Promotional fees are non-refundable once an ad or pass has been activated, except in verified cases of duplicate billing or technical failure.",
  },
];

export default function TermsOfServicePage() {
  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        eyebrow="Legal"
        title="Terms of Service"
        description="By using MOUAU Connect, you agree to keep the community safe, honest, and respectful for everyone around MOUAU and Umudike."
      />

      <div className="surface-panel space-y-6 p-5 sm:p-8">
        <p className="text-xs text-slate-400">
          Last Updated: December 2026
        </p>

        <div className="space-y-5">
          {SECTIONS.map((section) => (
            <section
              key={section.title}
              className="border-t border-white/[0.08] pt-5 first:border-t-0 first:pt-0"
            >
              <h2 className="text-base font-bold text-white sm:text-lg">
                {section.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                {section.body}
              </p>
            </section>
          ))}
        </div>

        <div className="flex flex-wrap gap-3 border-t border-white/[0.08] pt-6">
          <Link href="/privacy" className="btn-secondary text-xs">
            Privacy Policy
          </Link>
          <Link href="/safety" className="btn-secondary text-xs">
            Safety Guidelines
          </Link>
          <Link href="/help" className="btn-primary text-xs">
            Help &amp; Support
          </Link>
        </div>
      </div>
    </div>
  );
}
