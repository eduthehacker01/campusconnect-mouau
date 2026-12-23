"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DATING_FEE_NGN, FREE_MAP_PROFILE_VIEWS } from "@/lib/constants/dating";
import { fetchDiscoverProfiles, likeDatingProfile } from "@/lib/data/datingClient";
import { DatingProfileModal } from "./DatingProfileModal";

const TILE_SIZE = 256;
const MIN_ZOOM = 2;
const MAX_ZOOM = 15;

// Approximate geographic anchors so exact GPS is never exposed.
const LOCATION_ANCHORS = [
  { key: "82", match: ["82", "bus stop"], lat: 5.4835, lng: 7.526, spread: 0.008, label: "82 Bus Stop" },
  { key: "ndoro", match: ["ndoro", "market", "oru"], lat: 5.4705, lng: 7.5565, spread: 0.008, label: "Ndoro" },
  { key: "ahiaeke", match: ["ahiaeke", "timber"], lat: 5.5045, lng: 7.5085, spread: 0.009, label: "Ahiaeke" },
  { key: "umuahia", match: ["umuahia", "isigate", "world bank"], lat: 5.5249, lng: 7.4922, spread: 0.014, label: "Umuahia" },
  { key: "umudike", match: ["umudike", "mouau", "campus", "main gate", "hostel", "amaba", "aba road"], lat: 5.4795, lng: 7.5425, spread: 0.011, label: "MOUAU" },
  { key: "aba", match: ["aba", "ariaria"], lat: 5.1066, lng: 7.3667, spread: 0.03, label: "Aba" },
  { key: "owerri", match: ["owerri", "imo"], lat: 5.4891, lng: 7.0176, spread: 0.04, label: "Owerri" },
  { key: "port harcourt", match: ["port harcourt", "rivers", "ph"], lat: 4.8156, lng: 7.0498, spread: 0.05, label: "PH" },
  { key: "enugu", match: ["enugu", "nsukka"], lat: 6.4584, lng: 7.5464, spread: 0.05, label: "Enugu" },
  { key: "lagos", match: ["lagos", "lekki", "yaba", "ikeja"], lat: 6.5244, lng: 3.3792, spread: 0.08, label: "Lagos" },
  { key: "abuja", match: ["abuja", "fct", "gwarinpa"], lat: 9.0765, lng: 7.3986, spread: 0.08, label: "Abuja" },
  { key: "uk", match: ["uk", "london", "united kingdom", "manchester"], lat: 51.5072, lng: -0.1276, spread: 0.4, label: "UK" },
  { key: "usa", match: ["usa", "united states", "new york", "america"], lat: 39.8283, lng: -98.5795, spread: 1.5, label: "USA" },
  { key: "canada", match: ["canada", "toronto"], lat: 43.6532, lng: -79.3832, spread: 0.6, label: "CA" },
];

const DEFAULT_ANCHOR = LOCATION_ANCHORS[4]; // MOUAU / Umudike

const VIEW_PRESETS = [
  { id: "campus", label: "Campus", lat: 5.493, lng: 7.523, zoom: 12 },
  { id: "nigeria", label: "Nigeria", lat: 6.45, lng: 6.9, zoom: 6 },
  { id: "world", label: "World", lat: 20, lng: 10, zoom: 2 },
];

function clampLat(lat) {
  return Math.max(-76, Math.min(78, lat));
}

function wrapLng(lng) {
  let n = ((lng + 180) % 360 + 360) % 360 - 180;
  if (n === -180 && lng > 0) n = 180;
  return n;
}

function latLngToWorldPx(lat, lng, zoom) {
  const scale = TILE_SIZE * 2 ** zoom;
  const x = ((lng + 180) / 360) * scale;
  const sinLat = Math.sin((Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function worldPxToLatLng(px, py, zoom) {
  const scale = TILE_SIZE * 2 ** zoom;
  const lng = wrapLng((px / scale) * 360 - 180);
  const n = Math.PI - (2 * Math.PI * Math.max(0, Math.min(scale, py))) / scale;
  const lat = clampLat((180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))));
  return { lat, lng };
}

function hashId(str = "") {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function resolveAnchor(location) {
  const normalized = (location || "").toLowerCase();
  if (normalized) {
    for (const anchor of LOCATION_ANCHORS) {
      if (anchor.match.some((m) => normalized.includes(m))) {
        return anchor;
      }
    }
  }
  return DEFAULT_ANCHOR;
}

function buildMapPins(profiles) {
  const zoneCounts = new Map();
  return profiles.map((person) => {
    const anchor = resolveAnchor(person.location);
    const idx = zoneCounts.get(anchor.key) || 0;
    zoneCounts.set(anchor.key, idx + 1);

    const seed = hashId(person.user_id || person.display_name || String(idx));
    // Golden-angle spiral + deterministic jitter keeps same-area bubbles cleanly separated.
    const angle = idx * 2.399963 + seed * Math.PI * 0.65;
    const radiusFactor = idx === 0 ? 0.18 : 0.45 + Math.sqrt(idx) * 0.42;
    const dLat = Math.sin(angle) * anchor.spread * radiusFactor * 0.85;
    const dLng = Math.cos(angle) * anchor.spread * radiusFactor * 1.15;

    return {
      person,
      anchor,
      lat: clampLat(anchor.lat + dLat),
      lng: wrapLng(anchor.lng + dLng),
    };
  });
}

function isOnlineRecently(ts) {
  if (!ts) return false;
  const diffMs = Date.now() - new Date(ts).getTime();
  return diffMs >= 0 && diffMs < 15 * 60 * 1000;
}

function getInitials(name) {
  if (!name) return "?";
  const parts = String(name).trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

export function DatingAreaMap({
  me,
  userId,
  isPremium,
  likesLeft,
  showToast,
  onLikeSent,
  onMatch,
  onOpenUpgrade,
}) {
  const [profiles, setProfiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [inspecting, setInspecting] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [viewedMapIds, setViewedMapIds] = useState([]);

  const mapViewStorageKey = userId ? `cc_dating_map_views_${userId}` : null;

  useEffect(() => {
    if (!mapViewStorageKey || typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(mapViewStorageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        setViewedMapIds(parsed.filter((id) => typeof id === "string"));
      }
    } catch {
      setViewedMapIds([]);
    }
  }, [mapViewStorageKey]);

  const mapViewsLeft = isPremium
    ? Infinity
    : Math.max(0, FREE_MAP_PROFILE_VIEWS - viewedMapIds.length);
  const mapLimitReached = !isPremium && mapViewsLeft <= 0;

  const openMapUpgradePrompt = useCallback(() => {
    onOpenUpgrade?.(
      `Free plan lets you view ${FREE_MAP_PROFILE_VIEWS} profiles from the map. Upgrade for ₦${DATING_FEE_NGN}/month for unlimited map views.`
    );
  }, [onOpenUpgrade]);

  const handleInspectProfile = useCallback(
    (person) => {
      if (!person?.user_id) return;
      if (isPremium || viewedMapIds.includes(person.user_id)) {
        setInspecting(person);
        return;
      }
      if (viewedMapIds.length >= FREE_MAP_PROFILE_VIEWS) {
        openMapUpgradePrompt();
        return;
      }
      const nextViewed = [...viewedMapIds, person.user_id];
      setViewedMapIds(nextViewed);
      justHitLimitRef.current = nextViewed.length >= FREE_MAP_PROFILE_VIEWS;
      if (mapViewStorageKey && typeof window !== "undefined") {
        try {
          window.localStorage.setItem(mapViewStorageKey, JSON.stringify(nextViewed));
        } catch {
          // Ignore storage quota / private mode failures cleanly.
        }
      }
      setInspecting(person);
    },
    [isPremium, viewedMapIds, mapViewStorageKey, openMapUpgradePrompt]
  );

  const [view, setView] = useState({ lat: 5.493, lng: 7.523, zoom: 12 });
  const [viewportSize, setViewportSize] = useState({ width: 800, height: 560 });
  const [isDragging, setIsDragging] = useState(false);

  const mapRef = useRef(null);
  const justHitLimitRef = useRef(false);
  const dragRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    originWorldX: 0,
    originWorldY: 0,
    zoom: 12,
  });

  useEffect(() => {
    let active = true;
    fetchDiscoverProfiles(me).then((list) => {
      if (!active) return;
      setProfiles(list || []);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [me]);

  useEffect(() => {
    const el = mapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const updateSize = () => {
      setViewportSize({
        width: el.clientWidth || 800,
        height: el.clientHeight || 560,
      });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pins = useMemo(() => buildMapPins(profiles), [profiles]);

  const handleLike = async (person) => {
    if (busyId) return;
    if (!isPremium && likesLeft <= 0) {
      onOpenUpgrade?.("You've used your 5 free likes for today.");
      return;
    }
    setBusyId(person.user_id);
    const { matched, limitReached, error } = await likeDatingProfile(
      userId,
      person.user_id
    );
    setBusyId(null);
    if (limitReached) {
      onOpenUpgrade?.("You've used your 5 free likes for today.");
      return;
    }
    if (error) return showToast?.(error);
    onLikeSent?.();
    setProfiles((prev) => prev.filter((p) => p.user_id !== person.user_id));
    if (matched) {
      onMatch?.({
        user_id: person.user_id,
        display_name: person.display_name,
        age: person.age,
        photo_url: person.photo_url,
      });
    } else {
      showToast?.(`You liked ${person.display_name} ❤️`);
    }
  };

  const adjustZoom = useCallback((delta) => {
    setView((prev) => ({
      ...prev,
      zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.zoom + delta)),
    }));
  }, []);

  const applyPreset = (preset) => {
    setView({ lat: preset.lat, lng: preset.lng, zoom: preset.zoom });
  };

  const handlePointerDown = (e) => {
    // Ignore drag start on interactive UI buttons/pins so taps trigger cleanly.
    if (e.target.closest("[data-map-control='true']")) return;
    const centerPx = latLngToWorldPx(view.lat, view.lng, view.zoom);
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      originWorldX: centerPx.x,
      originWorldY: centerPx.y,
      zoom: view.zoom,
    };
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Safe fallback if capture is unavailable.
    }
  };

  const handlePointerMove = (e) => {
    const drag = dragRef.current;
    if (!drag.active) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 4) {
      drag.moved = true;
    }
    if (!drag.moved) return;
    const nextCenter = worldPxToLatLng(
      drag.originWorldX - dx,
      drag.originWorldY - dy,
      drag.zoom
    );
    setView((prev) => ({ ...prev, lat: nextCenter.lat, lng: nextCenter.lng }));
  };

  const handlePointerUp = (e) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    setIsDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore cleanup errors.
    }
  };

  const handleWheel = (e) => {
    if (Math.abs(e.deltaY) < 4) return;
    adjustZoom(e.deltaY < 0 ? 1 : -1);
  };

  // Compute visible Slippy Map tiles for current center & zoom.
  const centerWorld = latLngToWorldPx(view.lat, view.lng, view.zoom);
  const topLeftWorldX = centerWorld.x - viewportSize.width / 2;
  const topLeftWorldY = centerWorld.y - viewportSize.height / 2;

  const tilesCount = 2 ** view.zoom;
  const minTileX = Math.floor(topLeftWorldX / TILE_SIZE);
  const maxTileX = Math.floor((topLeftWorldX + viewportSize.width) / TILE_SIZE);
  const minTileY = Math.floor(topLeftWorldY / TILE_SIZE);
  const maxTileY = Math.floor((topLeftWorldY + viewportSize.height) / TILE_SIZE);

  const tiles = [];
  for (let ty = minTileY; ty <= maxTileY; ty += 1) {
    if (ty < 0 || ty >= tilesCount) continue;
    for (let tx = minTileX; tx <= maxTileX; tx += 1) {
      const wrappedTx = ((tx % tilesCount) + tilesCount) % tilesCount;
      tiles.push({
        key: `${view.zoom}-${tx}-${ty}`,
        left: tx * TILE_SIZE - topLeftWorldX,
        top: ty * TILE_SIZE - topLeftWorldY,
        src: `https://tile.openstreetmap.org/${view.zoom}/${wrappedTx}/${ty}.png`,
      });
    }
  }

  // Project pins onto viewport coordinates (handle world wrap cleanly).
  const worldWidth = TILE_SIZE * tilesCount;
  const visiblePins = [];
  for (const pin of pins) {
    const pos = latLngToWorldPx(pin.lat, pin.lng, view.zoom);
    let sx = pos.x - topLeftWorldX;
    if (sx < -80) sx += worldWidth;
    if (sx > viewportSize.width + 80) sx -= worldWidth;
    const sy = pos.y - topLeftWorldY;

    if (
      sx < -64 ||
      sx > viewportSize.width + 64 ||
      sy < -64 ||
      sy > viewportSize.height + 64
    ) {
      continue;
    }

    visiblePins.push({
      ...pin,
      sx,
      sy,
      online: isOnlineRecently(pin.person.last_active_at || pin.person.updated_at),
    });
  }

  // Group overlapping pins into viewport clusters below zoom 15 so dense areas stay readable.
  const clusteredEntries = [];
  if (view.zoom < 15) {
    const cellPx = view.zoom <= 11 ? 76 : 64;
    const buckets = new Map();
    for (const pin of visiblePins) {
      const gx = Math.floor(pin.sx / cellPx);
      const gy = Math.floor(pin.sy / cellPx);
      const key = `${gx}:${gy}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(pin);
    }
    for (const [key, items] of buckets.entries()) {
      if (items.length === 1) {
        clusteredEntries.push({ type: "pin", ...items[0] });
      } else {
        const avgSx = items.reduce((s, i) => s + i.sx, 0) / items.length;
        const avgSy = items.reduce((s, i) => s + i.sy, 0) / items.length;
        const avgLat = items.reduce((s, i) => s + i.lat, 0) / items.length;
        const avgLng = items.reduce((s, i) => s + i.lng, 0) / items.length;
        clusteredEntries.push({
          type: "cluster",
          key: `cluster-${key}`,
          sx: avgSx,
          sy: avgSy,
          lat: avgLat,
          lng: avgLng,
          count: items.length,
          items,
          lead: items[0],
        });
      }
    }
  } else {
    for (const pin of visiblePins) {
      clusteredEntries.push({ type: "pin", ...pin });
    }
  }

  return (
    <div className="w-full">
      <div
        ref={mapRef}
        data-keep-dark="true"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        className={`relative h-[calc(100dvh-10.5rem)] min-h-[380px] w-full overflow-hidden rounded-2xl border border-zinc-800/90 bg-[#0b1622] select-none touch-none sm:h-[620px] ${
          isDragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        {/* Dark Web Mercator map tiles (keyless OpenStreetMap with dark-mode filter) */}
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden bg-[#0b1622]"
          style={{
            filter:
              "invert(100%) hue-rotate(180deg) brightness(88%) contrast(95%) saturate(65%)",
          }}
        >
          {tiles.map((tile) => (
            <img
              key={tile.key}
              src={tile.src}
              alt=""
              draggable={false}
              onError={(e) => {
                e.currentTarget.style.opacity = "0";
              }}
              style={{
                position: "absolute",
                left: `${tile.left}px`,
                top: `${tile.top}px`,
                width: `${TILE_SIZE}px`,
                height: `${TILE_SIZE}px`,
              }}
              className="max-w-none opacity-100 transition-opacity duration-200"
            />
          ))}
        </div>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/20 via-transparent to-slate-950/35" />

        {/* Circular profile photo bubbles & zoom clusters directly on the map */}
        {clusteredEntries.map((entry) => {
          if (entry.type === "cluster") {
            return (
              <button
                key={entry.key}
                type="button"
                data-map-control="true"
                onClick={() =>
                  setView((prev) => ({
                    lat: entry.lat,
                    lng: entry.lng,
                    zoom: Math.min(MAX_ZOOM, prev.zoom + 2),
                  }))
                }
                style={{ left: `${entry.sx}px`, top: `${entry.sy}px` }}
                title={`${entry.count} people around ${entry.lead?.anchor?.label || "Umudike"} — click to zoom in`}
                className="group absolute z-10 -translate-x-1/2 -translate-y-1/2 cursor-pointer focus:z-20 focus:outline-none hover:z-20"
              >
                <span className="relative flex h-14 w-14 items-center justify-center rounded-full border-2 border-rose-400 bg-zinc-900/95 p-[2px] ring-4 ring-rose-500/25 shadow-[0_0_20px_rgba(244,63,94,0.45)] transition-transform duration-150 group-hover:scale-110">
                  {entry.lead?.person?.photo_url ? (
                    <img
                      src={entry.lead.person.photo_url}
                      alt=""
                      draggable={false}
                      className="h-full w-full rounded-full object-cover opacity-55"
                    />
                  ) : (
                    <span className="h-full w-full rounded-full bg-zinc-800" />
                  )}
                  <span className="absolute inset-0 flex flex-col items-center justify-center rounded-full bg-zinc-950/55 text-white">
                    <span className="text-sm font-extrabold leading-none">
                      {entry.count}
                    </span>
                    <span className="text-[8px] font-semibold uppercase tracking-wider text-rose-200">
                      nearby
                    </span>
                  </span>
                </span>
              </button>
            );
          }

          const { person, anchor, sx, sy, online } = entry;
          const isCampusZoom = view.zoom >= 11;
          const sizeClass = isCampusZoom ? "h-14 w-14 sm:h-16 sm:w-16" : "h-12 w-12 sm:h-14 sm:w-14";
          const alreadyViewed = viewedMapIds.includes(person.user_id);
          const lockedPin = mapLimitReached && !alreadyViewed;

          return (
            <button
              key={person.user_id}
              type="button"
              data-map-control="true"
              onClick={() => handleInspectProfile(person)}
              style={{
                left: `${sx}px`,
                top: `${sy}px`,
              }}
              title={
                lockedPin
                  ? `Upgrade (₦${DATING_FEE_NGN}) to view more profiles from the map`
                  : `${person.display_name}, ${person.age} · ${person.location || anchor.label}`
              }
              className="group absolute z-10 -translate-x-1/2 -translate-y-1/2 cursor-pointer focus:z-20 focus:outline-none hover:z-20"
            >
              <span
                className={`relative flex ${sizeClass} items-center justify-center rounded-full border-2 bg-zinc-900 p-[2px] ring-4 transition-transform duration-150 group-hover:scale-110 group-active:scale-95 ${
                  lockedPin
                    ? "border-zinc-500/80 opacity-80 ring-zinc-600/20 shadow-lg"
                    : "border-rose-400 ring-rose-500/25 shadow-[0_0_18px_rgba(244,63,94,0.45)]"
                }`}
              >
                {person.photo_url ? (
                  <img
                    src={person.photo_url}
                    alt={person.display_name}
                    draggable={false}
                    className={`h-full w-full rounded-full object-cover ${
                      lockedPin ? "grayscale-[35%]" : ""
                    }`}
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center rounded-full bg-zinc-800 text-xs font-bold text-white">
                    {getInitials(person.display_name)}
                  </span>
                )}

                {/* Top-right badge (lock when free cap reached / verified / active / heart) */}
                {lockedPin ? (
                  <span
                    className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-zinc-950 bg-rose-500 text-[9px] font-bold text-white shadow"
                    title={`Upgrade ₦${DATING_FEE_NGN} to view`}
                  >
                    🔒
                  </span>
                ) : person.is_verified ? (
                  <span
                    className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-zinc-950 bg-sky-500 text-[9px] font-bold text-white shadow"
                    title="Verified profile"
                  >
                    ✓
                  </span>
                ) : online ? (
                  <span
                    className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full border-2 border-zinc-950 bg-emerald-400 shadow"
                    title="Active recently"
                  />
                ) : (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-zinc-950 bg-pink-500 text-[8px] text-white shadow">
                    ♥
                  </span>
                )}

                {/* Bottom-center name & area label clearly readable */}
                <span
                  style={{ color: "#ffffff", backgroundColor: "rgba(9, 9, 11, 0.9)" }}
                  className="absolute -bottom-3 left-1/2 max-w-[125px] -translate-x-1/2 truncate rounded-full border border-white/25 px-2 py-0.5 text-[10px] font-semibold leading-tight shadow-md"
                >
                  {person.display_name ? `${person.display_name.split(" ")[0]} · ${anchor.label}` : anchor.label}
                </span>
              </span>
            </button>
          );
        })}

        {/* Floating top controls */}
        <div
          data-map-control="true"
          className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-center justify-between gap-2"
        >
          <div
            style={{ backgroundColor: "rgba(9, 9, 11, 0.9)" }}
            className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/20 p-1 backdrop-blur-md shadow-lg"
          >
            {VIEW_PRESETS.map((preset) => {
              const active = Math.abs(view.zoom - preset.zoom) <= 1 &&
                Math.abs(view.lat - preset.lat) < 6;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  style={{ color: active ? "#ffffff" : "#e4e4e7" }}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    active
                      ? "bg-rose-600"
                      : "hover:bg-white/10"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {!isPremium && mapLimitReached ? (
            <button
              type="button"
              onClick={openMapUpgradePrompt}
              style={{ color: "#ffffff" }}
              className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-rose-400/50 bg-rose-600/95 px-3 py-1 text-[11px] font-semibold backdrop-blur-md shadow-lg transition hover:bg-rose-500 cursor-pointer"
            >
              <span>🔒</span>
              <span>3/3 free views used · Unlock ₦{DATING_FEE_NGN}</span>
            </button>
          ) : (
            <div
              style={{ backgroundColor: "rgba(9, 9, 11, 0.9)", color: "#f4f4f5" }}
              className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-white/20 px-3 py-1 text-[11px] font-semibold backdrop-blur-md shadow-lg"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              {loading
                ? "Loading map…"
                : isPremium
                  ? `${profiles.length} on map · Tap a photo`
                  : `${mapViewsLeft}/${FREE_MAP_PROFILE_VIEWS} free map views left`}
            </div>
          )}
        </div>

        {/* Bottom-right zoom controls */}
        <div
          data-map-control="true"
          style={{ backgroundColor: "rgba(9, 9, 11, 0.9)" }}
          className="absolute bottom-3 right-3 z-20 flex flex-col overflow-hidden rounded-xl border border-white/20 backdrop-blur-md shadow-lg"
        >
          <button
            type="button"
            onClick={() => adjustZoom(1)}
            disabled={view.zoom >= MAX_ZOOM}
            aria-label="Zoom in"
            style={{ color: "#ffffff" }}
            className="flex h-9 w-9 items-center justify-center border-b border-white/15 text-base font-bold transition hover:bg-white/10 disabled:opacity-40 cursor-pointer"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => adjustZoom(-1)}
            disabled={view.zoom <= MIN_ZOOM}
            aria-label="Zoom out"
            style={{ color: "#ffffff" }}
            className="flex h-9 w-9 items-center justify-center text-base font-bold transition hover:bg-white/10 disabled:opacity-40 cursor-pointer"
          >
            −
          </button>
        </div>

        {/* Minimal map attribution */}
        <div
          style={{ backgroundColor: "rgba(9, 9, 11, 0.85)", color: "#e4e4e7" }}
          className="pointer-events-none absolute bottom-2 left-3 z-20 rounded border border-white/15 px-2 py-0.5 text-[10px] font-medium"
        >
          © OpenStreetMap contributors
        </div>

        {/* Empty state overlay only if zero profiles exist */}
        {!loading && profiles.length === 0 && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-4">
            <div className="rounded-2xl border border-zinc-700/80 bg-zinc-950/85 px-5 py-4 text-center backdrop-blur-md">
              <p className="text-sm font-semibold text-white">No profiles on the map yet</p>
              <p className="mt-1 text-xs text-zinc-400">
                New students nearby will appear here automatically.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Tap any photo bubble to inspect full profile & like */}
      <DatingProfileModal
        person={inspecting}
        me={me}
        currentUserId={userId}
        onClose={() => {
          setInspecting(null);
          if (justHitLimitRef.current && !isPremium) {
            justHitLimitRef.current = false;
            openMapUpgradePrompt();
          }
        }}
        onLike={(p) => {
          justHitLimitRef.current = false;
          return handleLike(p);
        }}
        onBlocked={(blockedId) =>
          setProfiles((prev) => prev.filter((p) => p.user_id !== blockedId))
        }
        showToast={showToast}
      />
    </div>
  );
}
