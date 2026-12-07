"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  DATING_ACCESS_DAYS,
  DATING_FEE_KOBO,
  DATING_FEE_NGN,
  FREE_DAILY_LIKES,
} from "@/lib/constants/dating";
import {
  deleteDatingProfile,
  fetchDatingState,
  startDatingCheckout,
} from "@/lib/data/datingClient";
import { DatingProfileForm } from "@/components/dating/DatingProfileForm";
import { DatingChat, DatingChatsInbox } from "@/components/dating/DatingChat";
import { DatingAreaMap } from "@/components/dating/DatingAreaMap";
import {
  DatingDiscover,
  DatingLikedYou,
  DatingMatches,
  DatingWhoILiked,
  DatingWhoViewed,
} from "@/components/dating/DatingDiscover";
import { initials } from "@/lib/utils/format";
import {
  AlertIcon,
  CheckCircleIcon,
  CloseIcon,
  HeartIcon,
  LockIcon,
  ShieldIcon,
} from "@/components/ui/Icons";

const naira = (n) => `₦${n.toLocaleString("en-NG")}`;

function formatDate(iso) {
  return new Date(iso).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/* --------------------------- Public landing hero --------------------------- */
function Landing({ action }) {
  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl border border-rose-400/20 bg-gradient-to-br from-forest-900 via-forest-900 to-rose-950/60 p-6 sm:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-rose-500/20 blur-3xl"
        />
        <div className="relative max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-rose-400/30 bg-rose-500/10 px-3 py-1 text-[11px] font-medium text-rose-200">
            <HeartIcon className="h-3.5 w-3.5" />
            MOUAU Connect Dating · 18+
          </span>
          <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
            Meet someone real around{" "}
            <span className="bg-gradient-to-r from-rose-300 to-pink-400 bg-clip-text text-transparent">
              MOUAU &amp; Umudike
            </span>
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-[15px]">
            Join free with {FREE_DAILY_LIKES} likes every day, slide right to
            like or left to skip, and chat privately inside MOUAU Dating the
            moment you match.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {action}
            <span className="text-xs text-slate-400">
              Free to join · Optional Premium {naira(DATING_FEE_NGN)}/month
            </span>
          </div>
        </div>
      </section>

      <div className="grid gap-3.5 sm:grid-cols-3">
        {[
          {
            title: "1. Slide & Match Free",
            body: `Get ${FREE_DAILY_LIKES} free likes every day. Slide right to like, left to skip.`,
            Icon: HeartIcon,
          },
          {
            title: "2. Private Dating Chat",
            body: "When it's mutual, chat privately right inside MOUAU Dating — separate from business chat.",
            Icon: CheckCircleIcon,
          },
          {
            title: `3. Go Premium (${naira(DATING_FEE_NGN)}/mo)`,
            body: "Unlock unlimited likes, see Who Liked You, and see Who Viewed Your Profile.",
            Icon: LockIcon,
          },
        ].map(({ title, body, Icon }) => (
          <div key={title} className="surface-card p-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-500/15 text-rose-300">
              <Icon className="h-4 w-4" />
            </span>
            <h3 className="mt-3 text-sm font-semibold text-white">{title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">{body}</p>
          </div>
        ))}
      </div>

      <div className="surface-panel flex items-start gap-3 p-4 text-xs leading-relaxed text-slate-300">
        <ShieldIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
        <p>
          <strong className="text-white">Stay safe.</strong> 18+ only. Meet in
          public places, tell a friend where you are going, and never send money
          to someone you have not met.
        </p>
      </div>
    </div>
  );
}

/* ----------------------------- Upgrade Modal ----------------------------- */
function UpgradeModal({ reason, onPay, onClose, paying, error }) {
  return (
    <div
      role="dialog"
      aria-label="Upgrade to MOUAU Dating Premium"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="surface-panel relative w-full max-w-md overflow-hidden shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3.5 top-3.5 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/30 text-slate-300 hover:bg-black/50 hover:text-white"
        >
          <CloseIcon className="h-4 w-4" />
        </button>

        <div className="bg-gradient-to-br from-rose-500/25 via-pink-600/15 to-transparent p-6 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/20 text-rose-200">
            <HeartIcon className="h-6 w-6" />
          </span>
          <h2 className="mt-3 text-lg font-bold text-white">
            MOUAU Dating Premium
          </h2>
          {reason && <p className="mt-1 text-xs text-rose-200">{reason}</p>}
          <p className="mt-3 text-4xl font-extrabold text-white">
            {naira(DATING_FEE_NGN)}
            <span className="text-sm font-medium text-slate-300"> / month</span>
          </p>
        </div>

        <div className="space-y-4 p-6">
          <ul className="space-y-2 text-xs text-slate-300">
            {[
              "Unlimited likes every day (no 5/day limit)",
              "See everyone who liked your profile",
              "See everyone who viewed your profile",
              `${DATING_ACCESS_DAYS} days of full Premium via Paystack`,
            ].map((line) => (
              <li key={line} className="flex items-start gap-2">
                <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                <span>{line}</span>
              </li>
            ))}
          </ul>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
            >
              <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            onClick={onPay}
            disabled={paying}
            className="btn-love w-full py-3 text-sm"
          >
            {paying ? "Opening Paystack…" : `Pay ${naira(DATING_FEE_NGN)} for 30 Days`}
          </button>
          <p className="text-center text-[11px] text-slate-500">
            Secured by Paystack (Card, Bank Transfer, USSD, OPay).
          </p>
        </div>
      </div>
    </div>
  );
}

/* ------------------------ It's a Match! Celebration ------------------------ */
function MatchCelebrationModal({ match, onStartChat, onClose }) {
  if (!match) return null;

  return (
    <div
      role="dialog"
      aria-label="It is a match"
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="surface-panel w-full max-w-sm overflow-hidden text-center shadow-2xl"
      >
        <div className="bg-gradient-to-br from-rose-500/30 via-pink-600/20 to-transparent p-7">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-rose-200">
            It&apos;s a Match! 🎉
          </p>
          <div className="mx-auto mt-4 h-24 w-24 overflow-hidden rounded-full border-2 border-rose-400 shadow-lg">
            {match.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={match.photo_url}
                alt={match.display_name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-rose-500/20 text-2xl font-bold text-rose-100">
                {initials(match.display_name)}
              </div>
            )}
          </div>
          <h2 className="mt-4 text-xl font-bold text-white">
            You &amp; {match.display_name}
          </h2>
          <p className="mt-1 text-xs text-slate-300">
            You both liked each other! Start a private chat right here in MOUAU Dating.
          </p>

          <div className="mt-6 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => onStartChat(match)}
              className="btn-love w-full py-3 text-sm"
            >
              Start Chatting Now
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn-ghost w-full py-2 text-xs text-slate-300"
            >
              Keep Sliding
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* --------------------- Scrollable Tabs With Visual Cues -------------------- */
function ScrollableDatingTabs({ tabs, activeTab, onSelect }) {
  const scrollerRef = useRef(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const updateScrollHints = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollHints();
    const el = scrollerRef.current;
    if (!el) return;
    el.addEventListener("scroll", updateScrollHints, { passive: true });
    window.addEventListener("resize", updateScrollHints);
    const timer = setTimeout(updateScrollHints, 120);
    return () => {
      el.removeEventListener("scroll", updateScrollHints);
      window.removeEventListener("resize", updateScrollHints);
      clearTimeout(timer);
    };
  }, [updateScrollHints, tabs.length]);

  const scrollByDir = (dir) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 160, behavior: "smooth" });
  };

  const isScrollable = canLeft || canRight;

  return (
    <div className="space-y-1.5">
      <div className="relative rounded-xl border border-white/[0.08] bg-forest-900/80 p-1">
        {canLeft && (
          <div className="pointer-events-none absolute inset-y-1 left-1 z-10 flex items-center rounded-l-lg bg-gradient-to-r from-forest-950 via-forest-950/90 to-transparent pr-5 pl-0.5">
            <button
              type="button"
              onClick={() => scrollByDir(-1)}
              aria-label="Scroll tabs left"
              className="pointer-events-auto flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-forest-900/95 text-white shadow-md transition hover:border-rose-400/50 hover:text-rose-200 active:scale-95"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
          </div>
        )}

        <div
          ref={scrollerRef}
          className="no-scrollbar flex gap-1 overflow-x-auto scroll-smooth"
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelect(t.id)}
              className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition sm:flex-1 ${
                activeTab === t.id
                  ? "bg-gradient-to-r from-rose-500 to-pink-600 text-white shadow"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {canRight && (
          <div className="pointer-events-none absolute inset-y-1 right-1 z-10 flex items-center rounded-r-lg bg-gradient-to-l from-forest-950 via-forest-950/90 to-transparent pl-5 pr-0.5">
            <button
              type="button"
              onClick={() => scrollByDir(1)}
              aria-label="Scroll tabs right"
              className="pointer-events-auto flex h-7 w-7 items-center justify-center rounded-full border border-rose-400/40 bg-forest-900/95 text-rose-200 shadow-md transition hover:border-rose-400 hover:text-white active:scale-95"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
          </div>
        )}
      </div>

      {isScrollable && (
        <div className="flex items-center justify-between px-1 text-[10px] font-medium text-slate-400">
          <span className={canLeft ? "text-rose-300" : "opacity-40"}>← Scroll left</span>
          <span>Swipe tabs</span>
          <span className={canRight ? "text-rose-300" : "opacity-40"}>Scroll right →</span>
        </div>
      )}
    </div>
  );
}

/* ----------------------------- Main experience ----------------------------- */
export function DatingExperience() {
  const { user, isAuthenticated, sessionChecked, showToast } = useAuthGate();

  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(false);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState("");
  const [upgradeModal, setUpgradeModal] = useState({ open: false, reason: "" });
  const [newMatch, setNewMatch] = useState(null);
  const [activeChat, setActiveChat] = useState(null); // { user_id, display_name, age, photo_url }
  const [tab, setTab] = useState("discover");
  const [editing, setEditing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const load = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    const s = await fetchDatingState(user.id);
    setState(s);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    if (isAuthenticated) load();
    else setState(null);
  }, [isAuthenticated, load]);

  const handlePay = async () => {
    setPayError("");
    setPaying(true);
    const res = await startDatingCheckout({
      userId: user.id,
      email: user.email,
      amountKobo: DATING_FEE_KOBO,
    });
    setPaying(false);

    if (res.cancelled) return;
    if (!res.ok) return setPayError(res.error || "Payment failed.");

    setUpgradeModal({ open: false, reason: "" });
    showToast("Premium unlocked! Unlimited likes, Who Liked You & Views are now open.");
    await load();
    setRefreshKey((k) => k + 1);
  };

  const handleDelete = async () => {
    if (
      !window.confirm(
        "Delete your dating profile? Your likes and matches will no longer be visible."
      )
    )
      return;
    const { error } = await deleteDatingProfile(user.id);
    if (error) return showToast(error);
    showToast("Dating profile deleted.");
    setEditing(false);
    await load();
  };

  if (!sessionChecked) {
    return <div className="surface-panel h-64 animate-pulse bg-white/[0.03]" />;
  }

  if (!isAuthenticated) {
    return (
      <Landing
        action={
          <>
            <Link href="/login?next=/dating" className="btn-love px-5 py-3 text-sm">
              Log in to join free
            </Link>
            <Link href="/signup" className="btn-secondary px-5 py-3 text-sm">
              Create account
            </Link>
          </>
        }
      />
    );
  }

  if (loading || !state) {
    return <div className="surface-panel h-64 animate-pulse bg-white/[0.03]" />;
  }

  if (!state.profile || editing) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <DatingProfileForm
          userId={user.id}
          initial={state.profile}
          onSaved={(profile) => {
            setState((s) => ({ ...s, profile }));
            setEditing(false);
            showToast("Dating profile saved!");
          }}
          onCancel={state.profile ? () => setEditing(false) : undefined}
        />
      </div>
    );
  }

  /* Inside Private Dating Chat */
  if (activeChat) {
    return (
      <DatingChat
        userId={user.id}
        peer={activeChat}
        onBack={() => setActiveChat(null)}
        showToast={showToast}
      />
    );
  }

  const isPremium = Boolean(state.hasAccess);
  const likesLeft = Math.max(0, FREE_DAILY_LIKES - (state.likesUsedToday || 0));

  const tabs = [
    { id: "discover", label: "Discover" },
    { id: "map", label: "Map" },
    {
      id: "liked-you",
      label:
        state.incomingLikesCount > 0
          ? `Liked You (${state.incomingLikesCount})`
          : "Liked You",
    },
    {
      id: "views",
      label: state.viewsCount > 0 ? `Views (${state.viewsCount})` : "Views",
    },
    { id: "you-liked", label: "You Liked" },
    { id: "matches", label: "Matches" },
    { id: "chat", label: "Chat" },
    { id: "me", label: "Profile" },
  ];

  return (
    <div className="space-y-5">
      {/* Header + Plan Pill */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-rose-300">
            MOUAU Connect Dating
          </p>
          <h1 className="mt-0.5 text-xl font-bold tracking-tight text-white sm:text-2xl">
            Hi {state.profile.display_name}
          </h1>
        </div>

        {isPremium ? (
          <span className="rounded-full border border-rose-400/30 bg-rose-500/15 px-3 py-1 text-[11px] font-medium text-rose-200">
            Premium · Unlimited until {formatDate(state.paidUntil)}
          </span>
        ) : (
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-white/[0.1] bg-forest-900 px-3 py-1 text-[11px] font-medium text-slate-300">
              {likesLeft}/{FREE_DAILY_LIKES} likes left today
            </span>
            <button
              type="button"
              onClick={() => setUpgradeModal({ open: true, reason: "" })}
              className="btn-love px-3 py-1.5 text-[11px]"
            >
              Upgrade {naira(DATING_FEE_NGN)}
            </button>
          </div>
        )}
      </div>

      {/* Horizontal Scrollable Tabs with Visible Left/Right Indicators */}
      <ScrollableDatingTabs tabs={tabs} activeTab={tab} onSelect={setTab} />

      {tab === "discover" && (
        <DatingDiscover
          me={state.profile}
          userId={user.id}
          isPremium={isPremium}
          likesLeft={likesLeft}
          showToast={showToast}
          onLikeSent={() =>
            setState((s) =>
              s ? { ...s, likesUsedToday: (s.likesUsedToday || 0) + 1 } : s
            )
          }
          onMatch={(matchData) => {
            setNewMatch(matchData);
            setRefreshKey((k) => k + 1);
          }}
          onOpenUpgrade={(reason) =>
            setUpgradeModal({ open: true, reason: reason || "" })
          }
        />
      )}

      {tab === "map" && (
        <DatingAreaMap
          me={state.profile}
          userId={user.id}
          isPremium={isPremium}
          likesLeft={likesLeft}
          showToast={showToast}
          onLikeSent={() =>
            setState((s) =>
              s ? { ...s, likesUsedToday: (s.likesUsedToday || 0) + 1 } : s
            )
          }
          onMatch={(matchData) => {
            setNewMatch(matchData);
            setRefreshKey((k) => k + 1);
          }}
          onOpenUpgrade={(reason) =>
            setUpgradeModal({ open: true, reason: reason || "" })
          }
        />
      )}

      {tab === "liked-you" && (
        <DatingLikedYou
          userId={user.id}
          isPremium={isPremium}
          refreshKey={refreshKey}
          showToast={showToast}
          onMatch={(matchData) => {
            setNewMatch(matchData);
            setState((s) =>
              s
                ? {
                    ...s,
                    incomingLikesCount: Math.max(
                      0,
                      (s.incomingLikesCount || 1) - 1
                    ),
                  }
                : s
            );
            setRefreshKey((k) => k + 1);
          }}
          onOpenUpgrade={(reason) =>
            setUpgradeModal({ open: true, reason: reason || "" })
          }
        />
      )}

      {tab === "views" && (
        <DatingWhoViewed
          userId={user.id}
          isPremium={isPremium}
          refreshKey={refreshKey}
          showToast={showToast}
          onMatch={(matchData) => {
            setNewMatch(matchData);
            setRefreshKey((k) => k + 1);
          }}
          onOpenUpgrade={(reason) =>
            setUpgradeModal({ open: true, reason: reason || "" })
          }
        />
      )}

      {tab === "you-liked" && (
        <DatingWhoILiked
          userId={user.id}
          refreshKey={refreshKey}
          showToast={showToast}
          onOpenChat={(peer) => setActiveChat(peer)}
        />
      )}

      {tab === "matches" && (
        <DatingMatches
          refreshKey={refreshKey}
          onOpenChat={(peer) => setActiveChat(peer)}
        />
      )}

      {tab === "chat" && (
        <DatingChatsInbox
          userId={user.id}
          refreshKey={refreshKey}
          onOpenChat={(peer) => setActiveChat(peer)}
        />
      )}

      {tab === "me" && (
        <div className="surface-panel mx-auto max-w-sm overflow-hidden sm:mx-0">
          {state.profile.photo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={state.profile.photo_url}
              alt="Your dating profile"
              className="h-72 w-full object-cover"
            />
          ) : null}
          <div className="space-y-3 p-4">
            <p className="text-base font-bold text-white">
              {state.profile.display_name}, {state.profile.age}
            </p>
            {state.profile.bio && (
              <p className="text-[13px] leading-relaxed text-slate-300">
                {state.profile.bio}
              </p>
            )}
            <p className="text-[11px] text-slate-500">
              {state.profile.is_visible
                ? "Visible to other members"
                : "Hidden. Only you can see this profile."}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="btn-love px-4 py-2"
              >
                Edit profile
              </button>
              <button type="button" onClick={handleDelete} className="btn-danger">
                Delete profile
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upgrade Modal */}
      {upgradeModal.open && (
        <UpgradeModal
          reason={upgradeModal.reason}
          onPay={handlePay}
          onClose={() => {
            setUpgradeModal({ open: false, reason: "" });
            setPayError("");
          }}
          paying={paying}
          error={payError}
        />
      )}

      {/* Instant Match Celebration Modal (opens PRIVATE Dating Chat!) */}
      <MatchCelebrationModal
        match={newMatch}
        onStartChat={(peer) => {
          setNewMatch(null);
          setActiveChat(peer);
        }}
        onClose={() => setNewMatch(null)}
      />
    </div>
  );
}
