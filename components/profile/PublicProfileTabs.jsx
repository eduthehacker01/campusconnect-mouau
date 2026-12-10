"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import {
  ArticleCard,
  ProductCard,
  ServiceCard,
} from "@/components/cards/PublicCards";
import { SellerReviewsSection } from "@/components/marketplace/SellerReviewsSection";
import { getPublicConnectionSummary } from "@/lib/data/socialClient";
import { isRealUserUuid } from "@/lib/utils/sellerRating";
import {
  CalendarIcon,
  GraduationCapIcon,
  MapPinIcon,
  UsersIcon,
} from "@/components/ui/Icons";

export function PublicProfileTabs({
  person,
  category,
  affiliation,
  memberSince,
  marketplaceListings = [],
  services = [],
  articles = [],
  initialReviews = [],
}) {
  const [activeTab, setActiveTab] = useState("overview");

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hash === "#seller-reviews") {
      setActiveTab("reviews");
    }
  }, []);
  const [reviewCount, setReviewCount] = useState(
    Array.isArray(initialReviews) ? initialReviews.length : 0
  );
  const [connections, setConnections] = useState({
    followerCount: 0,
    followingCount: 0,
    loaded: false,
  });

  const sellerTarget = {
    seller_id: isRealUserUuid(person?.id) ? person.id : null,
    seller_username: person?.username || null,
    seller_name: person?.full_name || "MOUAU Seller",
    slug: marketplaceListings[0]?.slug || null,
  };

  useEffect(() => {
    let mounted = true;
    if (!person?.username) return;
    getPublicConnectionSummary(person.id, person.username).then((stats) => {
      if (!mounted) return;
      setConnections({
        followerCount: stats.followerCount,
        followingCount: stats.followingCount,
        loaded: true,
      });
    });
    return () => {
      mounted = false;
    };
  }, [person?.id, person?.username]);

  const tabs = [
    { key: "overview", label: "Overview" },
    {
      key: "reviews",
      label: "Reviews",
      count: reviewCount,
    },
    {
      key: "marketplace",
      label: "Marketplace Listings",
      count: marketplaceListings.length,
    },
    { key: "services", label: "Services", count: services.length },
    { key: "articles", label: "Articles", count: articles.length },
    {
      key: "connections",
      label: "Connections",
      count: connections.loaded ? connections.followerCount : undefined,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Tab Bar */}
      <div
        role="tablist"
        aria-label={`Profile sections for ${person.full_name}`}
        className="no-scrollbar flex gap-2 overflow-x-auto pb-1"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                isActive
                  ? "bg-brand-600 text-white"
                  : "border border-white/[0.08] bg-forest-900/80 text-slate-300 hover:text-white"
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-white/[0.06] text-slate-400"
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* OVERVIEW TAB */}
      {activeTab === "overview" && (
        <section className="surface-panel space-y-6 p-6 sm:p-8">
          <div>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              About
            </h2>
            {person.bio ? (
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
                {person.bio}
              </p>
            ) : (
              <p className="mt-2 text-xs text-slate-400">
                {person.full_name} hasn&apos;t added a public bio yet.
              </p>
            )}
          </div>

          <div className="grid gap-3 border-t border-white/[0.08] pt-5 sm:grid-cols-3">
            <div className="rounded-xl border border-white/[0.06] bg-forest-950/60 p-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Community Role
              </p>
              <p className="mt-1 text-xs font-semibold text-white">{category}</p>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-forest-950/60 p-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Location
              </p>
              <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                <MapPinIcon className="h-3.5 w-3.5 text-brand-400" />
                <span>{person.campus_location || "MOUAU, Umudike"}</span>
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-forest-950/60 p-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Member Since
              </p>
              <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                <CalendarIcon className="h-3.5 w-3.5 text-brand-400" />
                <span>{memberSince}</span>
              </p>
            </div>
          </div>

          {affiliation && (
            <div className="border-t border-white/[0.08] pt-5">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
                Academic &amp; Department
              </h2>
              <p className="mt-2 inline-flex items-center gap-2 text-sm text-slate-200">
                <GraduationCapIcon className="h-4 w-4 text-brand-400" />
                <span>
                  {affiliation}
                  {person.level ? ` (${person.level})` : ""}
                </span>
              </p>
            </div>
          )}

          {Array.isArray(person.interests) && person.interests.length > 0 && (
            <div className="border-t border-white/[0.08] pt-5">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
                Interests
              </h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {person.interests.map((tag) => (
                  <Badge key={tag} variant="subtle">
                    #{tag}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* MARKETPLACE TAB */}
      {activeTab === "marketplace" && (
        <section>
          {marketplaceListings.length === 0 ? (
            <div className="surface-panel p-8 text-center">
              <p className="text-sm font-semibold text-white">
                No public marketplace listings yet
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Published items listed by {person.full_name} will appear here.
              </p>
              <Link href="/marketplace" className="btn-secondary mt-4 inline-flex">
                Browse Marketplace
              </Link>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {marketplaceListings.map((item) => (
                <ProductCard key={item.id || item.slug} item={item} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* SERVICES TAB */}
      {activeTab === "services" && (
        <section>
          {services.length === 0 ? (
            <div className="surface-panel p-8 text-center">
              <p className="text-sm font-semibold text-white">
                No public services listed yet
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Services offered by {person.full_name} around MOUAU and Umudike
                will appear here.
              </p>
              <Link href="/services" className="btn-secondary mt-4 inline-flex">
                Browse Services
              </Link>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {services.map((service) => (
                <ServiceCard key={service.id || service.slug} service={service} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* ARTICLES TAB */}
      {activeTab === "articles" && (
        <section>
          {articles.length === 0 ? (
            <div className="surface-panel p-8 text-center">
              <p className="text-sm font-semibold text-white">
                No published articles yet
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Articles published by {person.full_name} on MOUAU Connect will
                appear here.
              </p>
              <Link href="/bloggers" className="btn-secondary mt-4 inline-flex">
                Explore Campus Bloggers
              </Link>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {articles.map((art) => (
                <ArticleCard key={art.id || art.slug} article={art} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* CONNECTIONS TAB */}
      {activeTab === "connections" && (
        <section className="surface-panel space-y-5 p-6 sm:p-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600/20 text-brand-400">
              <UsersIcon className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                Community Connections
              </h2>
              <p className="text-xs text-slate-400">
                Public follow summary for @{person.username}
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-white/[0.08] bg-forest-950/70 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Followers
              </p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-white">
                {connections.loaded ? connections.followerCount : "—"}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Members following {person.full_name}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-forest-950/70 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Following
              </p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-white">
                {connections.loaded ? connections.followingCount : "—"}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                MOUAU Connect members followed
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-400">
            To respect member privacy settings, personal contact details and
            private connection lists are never displayed publicly.
          </p>
        </section>
      )}

      {/* REVIEWS TAB */}
      {activeTab === "reviews" && (
        <SellerReviewsSection
          item={sellerTarget}
          initialReviews={initialReviews}
          redirectHref={person?.username ? `/people/${person.username}` : "/people"}
          onCountChange={setReviewCount}
        />
      )}
    </div>
  );
}
