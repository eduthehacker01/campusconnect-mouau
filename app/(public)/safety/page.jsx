import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";

export const metadata = {
  title: "Safety Guidelines",
  description:
    "Essential safety tips for buying, selling, renting lodges, dating, and meeting people safely on MOUAU Connect.",
};

const GROUPS = [
  {
    title: "Marketplace & Buying/Selling Safely",
    tips: [
      "Inspect every product physically before paying—test phones, laptops, and electronics thoroughly.",
      "Avoid sending upfront deposits or delivery fees to unfamiliar sellers before seeing the item.",
      "Always confirm bank transfers directly inside your own banking app. Never trust screenshots or forwarded SMS alerts as proof of payment.",
      "Meet in well-lit, busy campus or public areas (such as around School Gate, Admin Block, or busy daytime spots) and bring a friend for high-value items.",
      "Be cautious of deals that look unrealistically cheap or buyers/sellers pressuring you to pay immediately.",
    ],
  },
  {
    title: "Accommodation & Lodge Hunting",
    tips: [
      "Always inspect the actual room/lodge in person and confirm the caretaker or landlord's identity before paying rent.",
      "Verify water supply, power situation, security, and exact tenancy terms before committing.",
      "Never pay an inspection fee or rent deposit to an unverified agent you have not met at the property.",
    ],
  },
  {
    title: "Dating & Meeting New People",
    tips: [
      "Keep early conversations inside MOUAU Connect chat until you feel comfortable.",
      "For first meetups, choose a public daytime location and let a trusted friend know where you are going.",
      "Never send money, gift cards, or private sensitive photos to someone you just met online.",
      "Use the Block and Report buttons immediately if anyone makes you feel unsafe or pressured.",
    ],
  },
  {
    title: "Account & Financial Security",
    tips: [
      "Never share your password, email verification link, OTP, ATM PIN, or banking details with anyone—including anyone claiming to be MOUAU Connect staff.",
      "Look for the Emerald Green Verified Badge to identify members who have completed ID + AI Liveness Verification.",
      "MOUAU Connect does not currently receive or hold payments for direct buyer-seller transactions.",
    ],
  },
];

export default function SafetyGuidelinesPage() {
  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        eyebrow="Trust & Safety"
        title="Campus & Marketplace Safety"
        description="Practical rules to help you trade, rent, connect, and meet safely around MOUAU and Umudike."
      />

      <div className="grid gap-5 md:grid-cols-2">
        {GROUPS.map((group) => (
          <section key={group.title} className="surface-panel p-5 sm:p-6">
            <h2 className="text-base font-bold text-white sm:text-lg">
              {group.title}
            </h2>
            <ul className="mt-3 list-disc space-y-2.5 pl-5 text-sm leading-relaxed text-slate-300">
              {group.tips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="surface-panel flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <div>
          <h2 className="text-base font-bold text-white">
            Spotted a scammer or suspicious listing?
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-300 sm:text-sm">
            Use the Report button on any listing, profile, or chat thread so our
            moderation team can investigate promptly.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link href="/dashboard/account" className="btn-primary text-xs">
            Get Verified
          </Link>
          <Link href="/help" className="btn-secondary text-xs">
            Help &amp; Support
          </Link>
        </div>
      </div>
    </div>
  );
}
