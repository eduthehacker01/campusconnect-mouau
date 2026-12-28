import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { AdminBlockWatermark } from "@/components/home/AdminBlockWatermark";
import { IndependentPlatformNotice } from "@/components/layout/IndependentPlatformNotice";
import { ArrowLeftIcon } from "@/components/ui/Icons";

export default function AuthLayout({ children }) {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-x-hidden px-4 py-6 sm:px-6 sm:py-10">
      <AdminBlockWatermark opacity="opacity-[0.08]" />

      <div className="relative z-10 w-full max-w-[600px]">
        <div className="mb-5 flex items-center justify-between gap-3">
          <Logo />
          <Link href="/" className="btn-secondary px-3 py-1.5">
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            <span>Back to Exploring</span>
          </Link>
        </div>

        <div className="pop-in rounded-2xl border border-white/[0.1] bg-forest-900/95 p-5 shadow-2xl shadow-black/50 backdrop-blur-md sm:p-8">
          {children}
        </div>

        <IndependentPlatformNotice variant="compact" className="mt-5" />
      </div>
    </div>
  );
}
