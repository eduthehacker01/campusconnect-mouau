import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { ExploreBackButton } from "@/components/explore/ExploreBackButton";
import { Badge } from "@/components/ui/Badge";
import { ListingDetailActions } from "@/components/listings/ListingDetailActions";
import { SafetyBanner } from "@/components/ui/SafetyBanner";
import { getLostFoundBySlug } from "@/lib/data/publicQueries";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const item = await getLostFoundBySlug(slug);
  if (!item) return { title: "Item Not Found" };
  return {
    title: item.title,
    description: item.description,
  };
}

export default async function LostFoundDetailPage({ params }) {
  const { slug } = await params;
  const item = await getLostFoundBySlug(slug);
  if (!item) notFound();

  return (
    <div className="space-y-6">
      <ExploreBackButton fallbackHref="/lost-and-found" label="Back to Lost & Found" />
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Lost & Found", href: "/lost-and-found" },
          { label: item.title },
        ]}
      />

      <article className="mx-auto max-w-3xl space-y-6 surface-panel p-6 sm:p-8">
        <SafetyBanner
          title="Protect your information"
          message="Do not share card or student ID numbers, private phone numbers, home addresses, passwords, or photos of sensitive documents. Arrange handovers through a safe public place or an official campus collection point."
        />
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={item.item_status === "LOST" ? "danger" : "brand"}>
            {item.item_status}
          </Badge>
          <Badge variant={item.is_resolved ? "subtle" : "brand"}>{item.is_resolved ? "Resolved" : "Active"}</Badge>
          <Badge variant="subtle">{item.reported_label}</Badge>
          <Badge variant="subtle">{item.campus_location}</Badge>
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
          {item.title}
        </h1>

        {item.image_url && (
          <div className="overflow-hidden rounded-2xl border border-white/[0.1] bg-black/50">
            <img
              src={item.image_url}
              alt={item.title}
              className="max-h-96 w-full object-contain"
            />
          </div>
        )}

        <p className="text-sm font-semibold text-gold-400">
          Location Details: {item.area_detail}
        </p>

        <div className="border-t border-white/[0.08] pt-5">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
            Item Description
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            {item.description}
          </p>
        </div>

        <div className="rounded-2xl border border-brand-700/60 bg-forest-950/80 p-4">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
            Contact Instructions
          </h2>
          <p className="mt-1.5 text-sm text-slate-300">
            {item.contact_instructions}
          </p>
        </div>

        <ListingDetailActions
          itemType="lost-and-found"
          itemSlug={item.slug || item.id}
          itemTitle={item.title}
          itemPriceText={`${item.item_status} · ${item.area_detail}`}
          itemHref={`/lost-and-found/${item.slug || item.id}`}
          contactLabel="Contact Owner / Finder"
          contactPromptTitle="Contact Owner or Finder"
          contactPromptMessage="Join MOUAU Connect to message the owner or finder directly and arrange a safe handover."
          recipientId={item.reporter_id || ""}
          recipientUsername={item.reporter_username || ""}
          recipientName={item.reporter_name || "MOUAU Member"}
          showContact={!item.is_resolved}
          saveLabel="Save Alert"
          savedLabel="Saved Alert"
          savePromptTitle="Save Lost & Found Alert"
          savePromptMessage="Join MOUAU Connect to bookmark this Lost & Found alert in your Saved Items."
          reportTargetType="lost-and-found"
          reportTargetId={item.slug || item.id}
          layout="inline"
        />
      </article>
    </div>
  );
}
