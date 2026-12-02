"use client";

import { useState, useEffect } from "react";

const ADMIN_BLOCK_IMG = "/mouau-admin-block.jpg";

const MOUAU_CAMPUS_SLIDES = [
  {
    title: "Michael Okpara University of Agriculture — Admin Block",
    image: ADMIN_BLOCK_IMG,
    video:
      "https://assets.mixkit.co/videos/preview/mixkit-aerial-view-of-a-university-campus-41559-large.mp4",
  },
  {
    title: "MOUAU & Umudike Student Community",
    image: ADMIN_BLOCK_IMG,
    video:
      "https://assets.mixkit.co/videos/preview/mixkit-students-walking-in-a-university-campus-4519-large.mp4",
  },
  {
    title: "Campus Entrepreneurship & Opportunities",
    image: ADMIN_BLOCK_IMG,
    video:
      "https://assets.mixkit.co/videos/preview/mixkit-young-people-studying-together-outside-4527-large.mp4",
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
    ? "h-72 sm:h-[380px] lg:h-[430px]"
    : compact
    ? "h-52 sm:h-64"
    : "h-64 sm:h-80";

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-white/[0.1] bg-forest-950 ${sizeCls}`}
    >
      <div key={slideIdx} className="video-slide-in relative h-full w-full">
        <img
          src={current.image}
          alt={current.title}
          className="ken-burns h-full w-full object-cover"
        />
        <video
          key={current.video}
          src={current.video}
          poster={current.image}
          autoPlay
          loop
          muted
          playsInline
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20 mix-blend-screen"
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
