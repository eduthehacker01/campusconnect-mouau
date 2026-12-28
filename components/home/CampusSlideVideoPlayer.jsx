"use client";

import { useState, useEffect, useCallback, useRef } from "react";

const MOUAU_CAMPUS_SLIDES = [
  {
    title: "Student Community: Socialising",
    subtitle: "MOUAU Campus · Connect, Collaborate & Grow Together",
    image: "/slides/student-community-socialising.jpg",
  },
  {
    title: "Connections & Opportunities",
    subtitle: "Young adults interacting at campus events & community gatherings",
    image: "/slides/connections-and-opportunities.jpg",
  },
  {
    title: "Campus Dining & Local Food Spots",
    subtitle: "Discover Trusted Eateries Around Umudike",
    image: "/slides/mouau-food.jpg",
  },
];

export function CampusSlideVideoPlayer({ compact = false, hero = false }) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchRef = useRef({ x: 0, y: 0, active: false });

  const nextSlide = useCallback(() => {
    setSlideIdx((i) => (i + 1) % MOUAU_CAMPUS_SLIDES.length);
  }, []);

  const prevSlide = useCallback(() => {
    setSlideIdx(
      (i) => (i - 1 + MOUAU_CAMPUS_SLIDES.length) % MOUAU_CAMPUS_SLIDES.length
    );
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    MOUAU_CAMPUS_SLIDES.forEach((s) => {
      const img = new window.Image();
      img.src = s.image;
    });
  }, []);

  useEffect(() => {
    if (paused) return undefined;
    const timer = setInterval(nextSlide, 5500);
    return () => clearInterval(timer);
  }, [nextSlide, paused]);

  const handleTouchStart = (e) => {
    if (e.touches.length !== 1) return;
    setPaused(true);
    touchRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      active: true,
    };
  };

  const handleTouchEnd = (e) => {
    if (!touchRef.current.active) return;
    touchRef.current.active = false;
    setPaused(false);
    const touch = e.changedTouches?.[0];
    if (!touch) return;
    const dx = touch.clientX - touchRef.current.x;
    const dy = touch.clientY - touchRef.current.y;
    if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) nextSlide();
      else prevSlide();
    }
  };

  const current = MOUAU_CAMPUS_SLIDES[slideIdx];
  const sizeCls = hero
    ? "h-56 sm:h-[360px] lg:h-[420px]"
    : compact
    ? "h-44 sm:h-60"
    : "h-52 sm:h-64 lg:h-72";

  return (
    <div
      data-keep-dark="true"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`group relative touch-pan-y overflow-hidden rounded-xl border border-white/[0.12] bg-black ${sizeCls}`}
    >
      {MOUAU_CAMPUS_SLIDES.map((slide, idx) => {
        const isActive = idx === slideIdx;
        return (
          <div
            key={slide.image}
            aria-hidden={!isActive}
            className={`absolute inset-0 h-full w-full transition-opacity duration-700 ${
              isActive ? "z-10 opacity-100" : "pointer-events-none z-0 opacity-0"
            }`}
          >
            <img
              src={slide.image}
              alt={slide.title}
              loading="eager"
              decoding="async"
              className="ken-burns h-full w-full object-cover object-[center_25%]"
            />
          </div>
        );
      })}

      {/* Prev / Next Controls */}
      <button
        type="button"
        onClick={prevSlide}
        aria-label="Previous campus slide"
        className="absolute left-2.5 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/80 active:scale-95 sm:opacity-85 sm:group-hover:opacity-100"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <button
        type="button"
        onClick={nextSlide}
        aria-label="Next campus slide"
        className="absolute right-2.5 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/80 active:scale-95 sm:opacity-85 sm:group-hover:opacity-100"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M9 18l6-6-6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {/* Caption & Interactive Indicators */}
      <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-4 pb-3.5 pt-12">
        <p
          style={{ color: "#ffffff" }}
          className="text-xs font-bold leading-snug drop-shadow-sm sm:text-sm"
        >
          {current.title}
        </p>
        <p
          style={{ color: "#e2e8f0" }}
          className="mt-0.5 text-[11px] font-medium drop-shadow-sm"
        >
          {current.subtitle}
        </p>
        <div className="mt-2.5 flex items-center gap-1.5">
          {MOUAU_CAMPUS_SLIDES.map((s, idx) => (
            <button
              key={s.title}
              type="button"
              onClick={() => setSlideIdx(idx)}
              aria-label={`Show slide ${idx + 1}: ${s.title}`}
              style={{
                backgroundColor: idx === slideIdx ? "#1D9D21" : "rgba(255, 255, 255, 0.55)",
              }}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                idx === slideIdx ? "w-6" : "w-2 hover:opacity-90"
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
