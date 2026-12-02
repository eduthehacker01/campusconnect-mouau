"use client";

import { useState, useEffect } from "react";

const ADMIN_BLOCK_IMG = "/mouau-admin-block.jpg";

const MOUAU_CAMPUS_SLIDES = [
  {
    title: "Michael Okpara University of Agriculture — Admin Block",
    image: ADMIN_BLOCK_IMG,
  },
  {
    title: "MOUAU & Umudike Student Community",
    image: ADMIN_BLOCK_IMG,
  },
  {
    title: "Campus Entrepreneurship & Opportunities",
    image: ADMIN_BLOCK_IMG,
  },
];

export function CampusSlideVideoPlayer({ compact = false, hero = false }) {
  const [slideIdx, setSlideIdx] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setSlideIdx((i) => (i + 1) % MOUAU_CAMPUS_SLIDES.length);
    }, 6500);
    return () => clearInterval(timer);
  }, []);

  const current = MOUAU_CAMPUS_SLIDES[slideIdx];
  const sizeCls = hero
    ? "h-52 sm:h-[360px] lg:h-[420px]"
    : compact
    ? "h-44 sm:h-60"
    : "h-48 sm:h-72";

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-white/[0.1] bg-forest-950 ${sizeCls}`}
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
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent px-4 pb-3.5 pt-10">
        <p className="text-xs font-medium text-slate-200">{current.title}</p>
        <div className="mt-2 flex gap-1.5">
          {MOUAU_CAMPUS_SLIDES.map((s, idx) => (
            <span
              key={s.title}
              className={`h-1 rounded-full transition-all duration-300 ${
                idx === slideIdx ? "w-6 bg-brand-500" : "w-1.5 bg-white/30"
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
