import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";

export const metadata = {
  title: "Privacy Policy",
  description:
    "How MOUAU Connect collects, uses, protects, and deletes your personal information, verification documents, and activity data.",
};

const SECTIONS = [
  {
    title: "1. Information We Collect",
    items: [
      "Account details you provide when signing up, such as your full name, username, email address, phone number, department/level (for students), and profile bio.",
      "Content you choose to publish on MOUAU Connect, including Marketplace listings, Accommodation posts, Jobs, Events, Community posts, Dating profiles, and direct messages.",
      "Verification records submitted voluntarily under Community Verification or Seller Verification, such as a Student ID card or government-issued ID (NIN, driver's license, or passport) and a single still verification selfie.",
      "Basic technical and security telemetry (such as device push notification tokens if enabled, report logs, and login timestamps) used to protect accounts and prevent abuse.",
    ],
  },
  {
    title: "2. On-Device AI Liveness & Biometric Privacy",
    items: [
      "During AI Liveness Verification, live camera frames are processed strictly on your device in real time to verify that a real person is present.",
      "We do NOT record, stream, or upload your live verification video.",
      "Only the final neutral still selfie and your uploaded ID photo are transmitted securely and stored in a private, access-controlled storage bucket.",
      "Verification documents and selfies are never made public and are accessible only to you and authorized MOUAU Connect moderators reviewing your verification request.",
    ],
  },
  {
    title: "3. How We Use Your Information",
    items: [
      "To operate and personalize MOUAU Connect features (Marketplace, Accommodation, Dating, Jobs, Events, Communities, Messaging, and Voice/Video Calls).",
      "To verify user and seller identities, display Verified Badges, and reduce fraud or impersonation around MOUAU and Umudike.",
      "To investigate user reports, enforce community standards, and send essential account, security, or push notifications.",
    ],
  },
  {
    title: "4. Information We Never Ask For",
    items: [
      "MOUAU Connect will NEVER ask for your ATM PIN, card CVV, bank password, mobile banking OTP, or BVN.",
      "If any user or message claiming to represent MOUAU Connect asks for banking credentials or OTPs, do not respond and report the account immediately.",
    ],
  },
  {
    title: "5. Data Sharing & Third-Party Services",
    items: [
      "We do not sell your personal data to advertisers or third parties.",
      "We use trusted infrastructure providers (such as Supabase for database/authentication/storage, Vercel for hosting, and Paystack for optional paid promotions or dating passes) solely to operate the platform.",
      "Public profile fields and listings you publish are visible to visitors browsing the platform.",
    ],
  },
  {
    title: "6. Your Rights & Account Deletion (NDPA)",
    items: [
      "In line with the Nigeria Data Protection Act (NDPA), you can update your profile information, manage notification preferences, or request permanent deletion of your account and associated data at any time from Dashboard → My Account.",
      "You can also block other users or report abusive accounts directly from profiles, listings, and chat threads.",
    ],
  },
];

export default function PrivacyPolicyPage() {
  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        eyebrow="Legal & Privacy"
        title="Privacy Policy"
        description="Your privacy and safety matter. Here is a clear, plain-English overview of how MOUAU Connect handles your data."
      />

      <div className="surface-panel space-y-6 p-5 sm:p-8">
        <p className="text-xs text-slate-400">
          Effective Date: December 2026 · Independent platform serving MOUAU, Umudike &amp; surrounding communities.
        </p>

        <div className="space-y-6">
          {SECTIONS.map((section) => (
            <section
              key={section.title}
              className="border-t border-white/[0.08] pt-5 first:border-t-0 first:pt-0"
            >
              <h2 className="text-base font-bold text-white sm:text-lg">
                {section.title}
              </h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-300">
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="flex flex-wrap gap-3 border-t border-white/[0.08] pt-6">
          <Link href="/terms" className="btn-secondary text-xs">
            Terms of Service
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
