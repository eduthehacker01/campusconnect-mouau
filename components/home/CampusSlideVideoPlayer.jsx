"use client";

import { useState, useEffect, useCallback } from "react";

const MOUAU_CAMPUS_SLIDES = [
  {
    title: "Michael Okpara University of Agriculture — Admin Block",
    subtitle: "MOUAU Campus · Umudike",
    image: "/mouau-admin-block.jpg",
  },
  {
    title: "MOUAU & Umudike Student Community",
    subtitle: "Connect, Collaborate & Grow Together",
    image: "/slides/mouau-students.jpg",
  },
  {
    title: "Campus Dining & Local Food Spots",
    subtitle: "Discover Trusted Eateries Around Umudike",
    image: "/slides/mouau-food.jpg",
  },
];

export function CampusSlideVideoPlayer({ compact = false, hero = false }) {
  const [slideIdx, setSlideIdx] = useState(0);

  const nextSlide = useCallback(() => {
    setSlideIdx((i) => (i + 1) % MOUAU_CAMPUS_SLIDES.length);
  }, []);

  const prevSlide = useCallback(() => {
    setSlideIdx(
      (i) => (i - 1 + MOUAU_CAMPUS_SLIDES.length) % MOUAU_CAMPUS_SLIDES.length
    );
  }, []);

  useEffect(() => {
    const timer = setInterval(nextSlide, 6000);
    return () => clearInterval(timer);
  }, [nextSlide]);

  const current = MOUAU_CAMPUS_SLIDES[slideIdx];
  const sizeCls = hero
    ? "h-52 sm:h-[360px] lg:h-[420px]"
    : compact
    ? "h-44 sm:h-60"
    : "h-48 sm:h-64 lg:h-72";

  return (
    <div
      className={`group relative overflow-hidden rounded-xl border border-white/[0.1] bg-forest-950 ${sizeCls}`}
    >
      <div key={slideIdx} className="video-slide-in relative h-full w-full">
        <img
          src={current.image}
          alt={current.title}
          loading="eager"
          decoding="async"
          className="ken-burns h-full w-full object-cover"
        />
      </div>

      {/* Prev / Next Controls */}
      <button
        type="button"
        onClick={prevSlide}
        aria-label="Previous campus slide"
        className="absolute left-2.5 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-sm transition hover:bg-black/70 sm:opacity-0 sm:group-hover:opacity-100"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <button
        type="button"
        onClick={nextSlide}
        aria-label="Next campus slide"
        className="absolute right-2.5 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-sm transition hover:bg-black/70 sm:opacity-0 sm:group-hover:opacity-100"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M9 18l6-6-6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {/* Caption & Interactive Indicators */}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-4 pb-3.5 pt-10">
        <p className="text-xs font-semibold text-white">{current.title}</p>
        <p className="mt-0.5 text-[11px] text-slate-300">{current.subtitle}</p>
        <div className="mt-2.5 flex items-center gap-1.5">
          {MOUAU_CAMPUS_SLIDES.map((s, idx) => (
            <button
              key={s.title}
              type="button"
              onClick={() => setSlideIdx(idx)}
              aria-label={`Show slide ${idx + 1}: ${s.title}`}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                idx === slideIdx
                  ? "w-6 bg-brand-500"
                  : "w-2 bg-white/35 hover:bg-white/60"
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
