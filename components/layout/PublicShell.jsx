import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";

export function PublicShell({ children }) {
  return (
    <div className="flex min-h-screen flex-col overflow-x-clip pb-16 md:pb-0">
      <PublicNavbar />
      <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 px-3.5 pt-4 sm:px-4 sm:pt-6 lg:px-6">
        {children}
      </main>
      <PublicFooter />
      <MobileBottomNav />
    </div>
  );
}
