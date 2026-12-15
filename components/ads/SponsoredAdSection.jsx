import Link from "next/link";
import { getActiveAdvertisements } from "@/lib/data/publicQueries";
import { SponsoredAdCard } from "@/components/ads/SponsoredAdCard";
import { MegaphoneIcon } from "@/components/ui/Icons";

export async function SponsoredAdSection({
  placement = "homepage",
  limit = 2,
  compact = false,
}) {
  const ads = await getActiveAdvertisements({
    format: "standard",
    placement,
    limit,
  });

  if (!ads || ads.length === 0) return null;

  return (
    <section
      aria-label="Sponsored Advertisements"
      className={compact ? "space-y-3" : "space-y-3.5"}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MegaphoneIcon className="h-3.5 w-3.5 text-gold-300" />
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gold-300">
            Sponsored Promotions
          </span>
        </div>
        <Link
          href="/advertise"
          className="text-[11px] font-medium text-slate-400 transition hover:text-gold-300"
        >
          Advertise here
        </Link>
      </div>

      <div
        className={`grid gap-4 ${
          ads.length === 1 ? "grid-cols-1 max-w-xl" : "grid-cols-1 md:grid-cols-2"
        }`}
      >
        {ads.map((ad) => (
          <SponsoredAdCard key={ad.id} ad={ad} placement={placement} />
        ))}
      </div>
    </section>
  );
}
