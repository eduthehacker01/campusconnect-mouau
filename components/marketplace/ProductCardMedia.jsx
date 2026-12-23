"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ShoppingBagIcon,
} from "@/components/ui/Icons";

export function ProductCardMedia({
  slug,
  title,
  category,
  condition,
  images = [],
  videoUrl = null,
  containerClassName = "",
  topLeftSlot = null,
  topRightSlot = null,
  bottomLeftSlot = null,
  bottomRightSlot = null,
  placeholderPadding = "px-4",
}) {
  const slides = [
    ...images.map((url, idx) => ({
      key: `img-${idx}`,
      kind: "image",
      url,
    })),
    ...(videoUrl
      ? [
          {
            key: "video-0",
            kind: "video",
            url: videoUrl,
          },
        ]
      : []),
  ];

  const [activeIndex, setActiveIndex] = useState(0);
  const touchRef = useRef({ x: 0, y: 0, active: false });
  const swipedRef = useRef(false);

  if (slides.length === 0) {
    return (
      <Link
        href={`/marketplace/${slug}`}
        className={`group relative block overflow-hidden bg-gradient-to-br from-forest-950 via-[#0d1f0f] to-brand-950/70 ${containerClassName}`}
      >
        <div
          className={`flex h-full w-full flex-col items-center justify-center gap-2 text-center ${placeholderPadding}`}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-brand-500/25 bg-brand-600/15 text-brand-300 transition group-hover:bg-brand-600 group-hover:text-white">
            <ShoppingBagIcon className="h-5 w-5" />
          </span>
          <span className="text-[11px] font-medium text-slate-400">
            {category} · {condition}
          </span>
        </div>
        {topLeftSlot}
        {topRightSlot}
        {bottomLeftSlot}
        {bottomRightSlot}
      </Link>
    );
  }

  const safeIndex = activeIndex >= slides.length ? 0 : activeIndex;
  const activeSlide = slides[safeIndex];
  const hasMultiple = slides.length > 1;

  const goPrev = (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const goNext = (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    setActiveIndex((prev) => (prev + 1) % slides.length);
  };

  const handleTouchStart = (e) => {
    if (!hasMultiple || e.touches.length !== 1) return;
    if (activeSlide.kind === "video") {
      const rect = e.currentTarget.getBoundingClientRect();
      if (e.touches[0].clientY > rect.bottom - 50) return;
    }
    touchRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      active: true,
    };
  };

  const handleTouchMove = (e) => {
    if (!hasMultiple || !touchRef.current.active || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - touchRef.current.x;
    const dy = e.touches[0].clientY - touchRef.current.y;
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
      e.stopPropagation();
    }
  };

  const handleTouchEnd = (e) => {
    if (!hasMultiple || !touchRef.current.active) return;
    touchRef.current.active = false;
    const touch = e.changedTouches?.[0];
    if (!touch) return;
    const dx = touch.clientX - touchRef.current.x;
    const dy = touch.clientY - touchRef.current.y;
    if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy)) {
      e.stopPropagation();
      swipedRef.current = true;
      setTimeout(() => {
        swipedRef.current = false;
      }, 260);
      if (dx < 0) {
        setActiveIndex((prev) => (prev + 1) % slides.length);
      } else {
        setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
      }
    }
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className={`group relative overflow-hidden bg-gradient-to-br from-forest-950 via-[#0d1f0f] to-brand-950/70 ${
        hasMultiple ? "touch-pan-y" : ""
      } ${containerClassName}`}
    >
      {activeSlide.kind === "video" ? (
        <video
          key={activeSlide.url}
          src={activeSlide.url}
          controls
          playsInline
          preload="metadata"
          onClick={(e) => e.stopPropagation()}
          className="h-full w-full bg-black object-contain"
        />
      ) : (
        <Link
          href={`/marketplace/${slug}`}
          onClick={(e) => {
            if (swipedRef.current) e.preventDefault();
          }}
          className="block h-full w-full"
        >
          <img
            src={activeSlide.url}
            alt={title}
            loading={safeIndex === 0 ? "lazy" : "eager"}
            decoding="async"
            onError={(e) => {
              if (e.currentTarget.dataset.fallbackApplied) return;
              e.currentTarget.dataset.fallbackApplied = "1";
              e.currentTarget.src = "/mouau-admin-block.jpg";
            }}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          />
        </Link>
      )}

      {hasMultiple && (
        <>
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous photo or video"
            className="absolute left-1.5 top-1/2 z-10 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/80 active:scale-95"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next photo or video"
            className="absolute right-1.5 top-1/2 z-10 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/80 active:scale-95"
          >
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </button>
        </>
      )}

      {topLeftSlot}
      {topRightSlot}
      {activeSlide.kind !== "video" && bottomLeftSlot}
      {activeSlide.kind !== "video" && bottomRightSlot}

      {hasMultiple && activeSlide.kind !== "video" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1.5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1"
        >
          {slides.map((s, idx) => (
            <span
              key={s.key}
              className={`h-1.5 rounded-full transition-all ${
                idx === safeIndex ? "w-3 bg-white" : "w-1.5 bg-white/50"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
