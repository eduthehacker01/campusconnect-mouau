import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";

export const metadata = {
  title: "Help & Support",
  description:
    "Frequently asked questions and support guide for MOUAU Connect verification, marketplace listings, calls, dating, and account safety.",
};

const FAQS = [
  {
    q: "I signed up but didn't see my verification email. What should I do?",
    a: "First check both your Inbox and your Spam / Junk folder for the link from MOUAU Connect, then tap the link to activate your account. If you still don't see it, tap 'Resend Link' on the Verify Your Email screen or try logging in if you previously registered with that email.",
  },
  {
    q: "How do I get the Verified Badge?",
    a: "Go to Dashboard → My Account → Community Verification. Upload your Student ID card (for students) or a valid government ID (NIN, driver's license, or passport for non-students) and complete the quick on-device AI Face Liveness check. Once an authorized moderator approves your request, your Verified Badge appears automatically.",
  },
  {
    q: "Is posting on the Marketplace free?",
    a: "Yes! Posting listings on the MOUAU Connect Marketplace is free. You only pay if you choose optional sponsored ads to boost visibility across the platform.",
  },
  {
    q: "How do I report a scam, fake listing, or abusive user?",
    a: "Open the listing, user profile, or chat conversation and tap the Report button. Select the reason and add helpful details. Multiple distinct reports automatically escalate the account to our Admin Portal for urgent review.",
  },
  {
    q: "Why isn't my camera or microphone working during calls or face verification?",
    a: "Make sure you allowed Camera and Microphone permissions for MOUAU Connect in your browser settings (Chrome/Safari) and that no other app is currently locking your camera. Refresh the page and try again.",
  },
  {
    q: "How can I delete my account or appeal a moderation action?",
    a: "You can submit an Account Deletion Request directly from Dashboard → My Account. If your account was suspended or restricted and you believe it was a mistake, use the appeal form shown on your account status banner.",
  },
];

export default function HelpSupportPage() {
  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        eyebrow="Support"
        title="Help & Support Center"
        description="Quick answers to common questions about accounts, verification, Marketplace, Dating, calls, and safety."
      />

      <div className="grid gap-4 md:grid-cols-3">
        <Link
          href="/dashboard/account"
          className="surface-panel block p-5 transition hover:border-brand-500/40"
        >
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-400">
            Identity &amp; Trust
          </p>
          <h2 className="mt-1 text-base font-bold text-white">
            Community Verification
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
            Upload your ID and complete AI face liveness verification to earn your badge.
          </p>
        </Link>

        <Link
          href="/safety"
          className="surface-panel block p-5 transition hover:border-brand-500/40"
        >
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-400">
            Stay Safe
          </p>
          <h2 className="mt-1 text-base font-bold text-white">
            Safety Guidelines
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
            Learn how to inspect items, verify transfers, and meet safely on campus.
          </p>
        </Link>

        <Link
          href="/advertise"
          className="surface-panel block p-5 transition hover:border-brand-500/40"
        >
          <p className="text-xs font-semibold uppercase tracking-wider text-gold-300">
            Grow on Campus
          </p>
          <h2 className="mt-1 text-base font-bold text-white">
            Advertise on MOUAU Connect
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
            Promote your business, event, or brand to thousands of students around Umudike.
          </p>
        </Link>
      </div>

      <section className="surface-panel space-y-4 p-5 sm:p-8">
        <h2 className="text-lg font-bold text-white">
          Frequently Asked Questions
        </h2>
        <div className="divide-y divide-white/[0.08]">
          {FAQS.map((item) => (
            <div key={item.q} className="py-4 first:pt-2 last:pb-0">
              <h3 className="text-sm font-semibold text-white sm:text-base">
                {item.q}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
                {item.a}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
