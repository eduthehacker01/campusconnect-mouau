import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";

export function PublicShell({ children, showFooter = false }) {
  return (
    <div
      className={`flex min-h-screen flex-col overflow-x-clip pb-16 ${
        showFooter ? "md:pb-0" : "md:pb-10"
      }`}
    >
      <PublicNavbar />
      <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 px-3.5 pt-4 sm:px-4 sm:pt-6 lg:px-6">
        {children}
      </main>
      {showFooter && <PublicFooter />}
      <MobileBottomNav />
    </div>
  );
}
