"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchDiscoverProfiles, likeDatingProfile } from "@/lib/data/datingClient";
import { DatingProfileModal } from "@/components/dating/DatingProfileModal";
import { initials } from "@/lib/utils/format";
import { HeartIcon, MapPinIcon, ShieldIcon } from "@/components/ui/Icons";

/**
 * Privacy-safe Campus & Neighbourhood Zone Map around MOUAU, Umudike.
 * Profiles are grouped by approximate neighbourhood zone — never exact GPS room/lodge.
 */
const UMUDIKE_ZONES = [
  {
    id: "umudike",
    label: "MOUAU Campus",
    matchKey: "umudike",
    subtitle: "Umudike Main Campus",
    distance: "Campus center",
    x: 52,
    y: 44,
  },
  {
    id: "82-bus-stop",
    label: "82 Bus Stop",
    matchKey: "82",
    subtitle: "Off-campus lodges",
    distance: "~0.8 km from gate",
    x: 34,
    y: 56,
  },
  {
    id: "ndoro",
    label: "Ndoro",
    matchKey: "ndoro",
    subtitle: "Ndoro Market & lodges",
    distance: "~1.8 km east",
    x: 74,
    y: 62,
  },
  {
    id: "ahiaeke",
    label: "Ahiaeke",
    matchKey: "ahiaeke",
    subtitle: "Ahiaeke Junction",
    distance: "~3.5 km west",
    x: 22,
    y: 36,
  },
  {
    id: "umuahia",
    label: "Umuahia",
    matchKey: "umuahia",
    subtitle: "Umuahia Town",
    distance: "~9 km west",
    x: 16,
    y: 74,
  },
];

function matchZone(locationText) {
  const loc = (locationText || "").toLowerCase();
  if (loc.includes("82")) return "82-bus-stop";
  if (loc.includes("ndoro")) return "ndoro";
  if (loc.includes("ahiaeke")) return "ahiaeke";
  if (loc.includes("umuahia")) return "umuahia";
  return "umudike";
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
  const [selectedZoneId, setSelectedZoneId] = useState(() =>
    matchZone(me?.location)
  );
  const [busyId, setBusyId] = useState(null);
  const [inspecting, setInspecting] = useState(null);

  useEffect(() => {
    let active = true;
    fetchDiscoverProfiles(me).then((list) => {
      if (!active) return;
      setProfiles(list);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [me]);

  const byZone = useMemo(() => {
    const map = {};
    for (const z of UMUDIKE_ZONES) map[z.id] = [];
    for (const p of profiles) {
      const zid = matchZone(p.location);
      map[zid].push(p);
    }
    return map;
  }, [profiles]);

  const selectedZone =
    UMUDIKE_ZONES.find((z) => z.id === selectedZoneId) || UMUDIKE_ZONES[0];
  const zoneProfiles = byZone[selectedZone.id] || [];
  const myZoneId = matchZone(me?.location);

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
    if (error) return showToast(error);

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
      showToast(`You liked ${person.display_name} ❤️`);
    }
  };

  return (
    <div className="space-y-4">
      {/* Interactive Campus & Umudike Zone Map */}
      <div className="surface-panel relative overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
          <div>
            <p className="text-xs font-semibold text-white">
              MOUAU &amp; Umudike Area Map
            </p>
            <p className="text-[11px] text-slate-400">
              Tap any area pin to see people nearby
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-[10px] font-medium text-slate-300">
            <ShieldIcon className="h-3 w-3 text-brand-400" />
            Approximate zones only
          </span>
        </div>

        {/* Map Canvas */}
        <div className="relative h-[300px] w-full overflow-hidden bg-[#071109] sm:h-[340px]">
          {/* Subtle Stylized Umudike Road & Radar Grid SVG */}
          <svg
            viewBox="0 0 1000 500"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-45"
          >
            {/* Subtle map grid */}
            <defs>
              <pattern
                id="umudike-grid"
                width="50"
                height="50"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 50 0 L 0 0 0 50"
                  fill="none"
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth="1"
                />
              </pattern>
            </defs>
            <rect width="1000" height="500" fill="url(#umudike-grid)" />

            {/* Radar rings centered on MOUAU */}
            <circle
              cx="520"
              cy="220"
              r="95"
              fill="rgba(244,63,94,0.05)"
              stroke="rgba(244,63,94,0.2)"
              strokeWidth="1.5"
              strokeDasharray="6 6"
            />
            <circle
              cx="520"
              cy="220"
              r="195"
              fill="none"
              stroke="rgba(29,157,33,0.16)"
              strokeWidth="1.5"
              strokeDasharray="8 8"
            />
            <circle
              cx="520"
              cy="220"
              r="310"
              fill="none"
              stroke="rgba(255,255,255,0.07)"
              strokeWidth="1"
            />

            {/* Umuahia - Ikot Ekpene Highway */}
            <path
              d="M 60 400 Q 220 260, 350 280 T 520 220 T 760 310 L 960 350"
              fill="none"
              stroke="rgba(29,157,33,0.35)"
              strokeWidth="5"
              strokeLinecap="round"
            />
            {/* Ahiaeke - Campus link road */}
            <path
              d="M 220 180 Q 380 190, 520 220"
              fill="none"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="3"
              strokeDasharray="5 5"
            />
          </svg>

          {/* Interactive Zone Pins */}
          {UMUDIKE_ZONES.map((zone) => {
            const count = byZone[zone.id]?.length || 0;
            const active = zone.id === selectedZone.id;
            const isMine = zone.id === myZoneId;

            return (
              <button
                key={zone.id}
                type="button"
                onClick={() => setSelectedZoneId(zone.id)}
                style={{ left: `${zone.x}%`, top: `${zone.y}%` }}
                className="group absolute -translate-x-1/2 -translate-y-1/2 focus:outline-none"
              >
                {/* Pulsing ring for active pin */}
                {active && (
                  <span className="pointer-events-none absolute -inset-2 animate-ping rounded-full bg-rose-500/30" />
                )}

                <div
                  className={`relative flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-semibold shadow-xl transition ${
                    active
                      ? "scale-105 bg-gradient-to-r from-rose-500 to-pink-600 text-white ring-2 ring-white/40"
                      : "border border-white/15 bg-forest-900/95 text-slate-200 hover:border-rose-400/50 hover:text-white"
                  }`}
                >
                  <MapPinIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="whitespace-nowrap">{zone.label}</span>
                  <span
                    className={`flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                      active
                        ? "bg-black/25 text-white"
                        : count > 0
                        ? "bg-rose-500/25 text-rose-200"
                        : "bg-white/10 text-slate-400"
                    }`}
                  >
                    {count}
                  </span>
                </div>

                {isMine && (
                  <span className="mt-1 block text-center text-[9px] font-semibold text-brand-400">
                    Your area
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Zone Profiles */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-white">
              {selectedZone.label}{" "}
              <span className="font-normal text-slate-400">
                ({zoneProfiles.length})
              </span>
            </h2>
            <p className="text-[11px] text-slate-400">
              {selectedZone.subtitle} · {selectedZone.distance}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="surface-panel h-32 animate-pulse bg-white/[0.03]" />
        ) : zoneProfiles.length === 0 ? (
          <div className="surface-panel p-6 text-center text-xs text-slate-400">
            No new profiles in <strong>{selectedZone.label}</strong> right now.
            Tap another pin on the map to explore nearby areas!
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {zoneProfiles.map((person) => (
              <li
                key={person.user_id}
                className="surface-panel overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setInspecting(person)}
                  className="group relative block h-44 w-full overflow-hidden bg-forest-950 text-left"
                >
                  {person.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={person.photo_url}
                      alt={person.display_name}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-rose-500/15 text-2xl font-bold text-rose-200">
                      {initials(person.display_name)}
                    </div>
                  )}
                  <span className="pointer-events-none absolute right-2 top-2 rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur">
                    View
                  </span>
                </button>
                <div className="p-3">
                  <button
                    type="button"
                    onClick={() => setInspecting(person)}
                    className="block w-full truncate text-left text-xs font-semibold text-white hover:text-rose-200"
                  >
                    {person.display_name}, {person.age}
                  </button>
                  {person.bio && (
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-400">
                      {person.bio}
                    </p>
                  )}
                  <div className="mt-2.5 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setInspecting(person)}
                      className="btn-secondary flex-1 py-1.5 text-[11px]"
                    >
                      View
                    </button>
                    <button
                      type="button"
                      disabled={busyId === person.user_id}
                      onClick={() => handleLike(person)}
                      className="btn-love flex-1 py-1.5 text-[11px]"
                    >
                      <HeartIcon className="h-3.5 w-3.5" />
                      <span>{busyId === person.user_id ? "…" : "Like"}</span>
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <DatingProfileModal
        person={inspecting}
        me={me}
        currentUserId={userId}
        onClose={() => setInspecting(null)}
        onLike={handleLike}
        onBlocked={(blockedId) =>
          setProfiles((prev) => prev.filter((p) => p.user_id !== blockedId))
        }
        showToast={showToast}
      />
    </div>
  );
}
