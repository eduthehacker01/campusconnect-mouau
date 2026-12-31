"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  DATING_ACCESS_DAYS,
  DATING_FEE_KOBO,
  DATING_FEE_NGN,
  FREE_DAILY_LIKES,
  FREE_MAP_PROFILE_VIEWS,
  getDatingMedia,
  getDatingProfileCompletion,
} from "@/lib/constants/dating";
import {
  deleteDatingProfile,
  fetchDatingState,
  markDatingLikesSeen,
  markDatingViewsSeen,
  startDatingCheckout,
  touchDatingPresence,
} from "@/lib/data/datingClient";
import dynamic from "next/dynamic";
const DatingProfileForm = dynamic(
  () => import("@/components/dating/DatingProfileForm").then((m) => m.DatingProfileForm),
  { ssr: false }
);
const DatingChat = dynamic(
  () => import("@/components/dating/DatingChat").then((m) => m.DatingChat),
  { ssr: false }
);
const DatingChatsInbox = dynamic(
  () => import("@/components/dating/DatingChat").then((m) => m.DatingChatsInbox),
  { ssr: false }
);
const DatingAreaMap = dynamic(
  () => import("@/components/dating/DatingAreaMap").then((m) => m.DatingAreaMap),
  { ssr: false }
);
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
  ArrowLeftIcon,
  CheckCircleIcon,
  CloseIcon,
  EyeIcon,
  HeartIcon,
  LockIcon,
  MapPinIcon,
  MessageSquareIcon,
  ShieldIcon,
  UsersIcon,
} from "@/components/ui/Icons";

const naira = (n) => `₦${n.toLocaleString("en-NG")}`;

function formatDate(iso) {
  return new Date(iso).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/* --------------------- Standalone Dating App Top Header -------------------- */
function DatingTopBar({
  profile,
  isPremium,
  likesLeft,
  paidUntil,
  activeTab,
  onSelectProfile,
  onSelectDiscover,
  onOpenUpgrade,
  showBack,
  onBack,
}) {
  return (
    <header
      style={{ paddingTop: "env(safe-area-inset-top)" }}
      className="sticky top-0 z-40 border-b border-rose-500/15 bg-[#11080c]/95 backdrop-blur-xl"
    >
      <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-3.5 py-2.5 sm:px-5">
        <button
          type="button"
          onClick={onSelectDiscover}
          className="flex items-center gap-2 text-left transition active:scale-[0.98]"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-md shadow-rose-950/50">
            <HeartIcon className="h-4 w-4" />
          </span>
          <div>
            <span className="block text-sm font-bold tracking-tight text-white">
              MOUAU Dating
            </span>
            <span className="block text-[10px] font-medium text-rose-300">
              18+
            </span>
          </div>
        </button>

        <div className="flex items-center gap-2">
          {profile && (
            <>
              {isPremium ? (
                <span
                  title={`Active until ${formatDate(paidUntil)}`}
                  className="hidden rounded-full border border-rose-400/30 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-200 sm:inline-block"
                >
                  Premium
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenUpgrade("")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-rose-500 to-pink-600 px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm transition active:scale-95"
                >
                  <span>{likesLeft}/{FREE_DAILY_LIKES}</span>
                  <span className="opacity-70">·</span>
                  <span>Upgrade</span>
                </button>
              )}

              <button
                type="button"
                onClick={onSelectProfile}
                aria-label="My Dating Profile"
                title="My Dating Profile"
                className={`flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border transition active:scale-95 ${
                  activeTab === "me"
                    ? "border-rose-400 ring-2 ring-rose-500/40"
                    : "border-white/15 hover:border-rose-400/50"
                }`}
              >
                {profile.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={profile.photo_url}
                    alt={profile.display_name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center bg-rose-500/20 text-xs font-bold text-rose-200">
                    {initials(profile.display_name)}
                  </span>
                )}
              </button>
            </>
          )}

          <Link
            href="/"
            aria-label="Back to MOUAU Connect"
            title="Back to MOUAU Connect"
            className="inline-flex h-9 items-center gap-1 rounded-full border border-white/[0.14] bg-white/[0.04] px-2.5 text-[11px] font-medium text-slate-200 transition hover:border-white/25 hover:text-white"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            <span>Exit</span>
          </Link>
        </div>
      </div>
    </header>
  );
}

/* --------------------- Fixed Bottom Dating App Navigation ------------------ */
function DatingBottomDock({
  activeTab,
  onSelect,
  incomingLikesCount,
  viewsCount,
  unreadChatCount,
}) {
  const items = [
    { id: "discover", label: "Discover", Icon: HeartIcon },
    { id: "map", label: "Map", Icon: MapPinIcon },
    {
      id: "likes",
      label: "Likes",
      Icon: UsersIcon,
      badge: incomingLikesCount > 0 ? incomingLikesCount : 0,
    },
    {
      id: "views",
      label: "Views",
      Icon: EyeIcon,
      badge: viewsCount > 0 ? viewsCount : 0,
    },
    {
      id: "chat",
      label: "Chat",
      Icon: MessageSquareIcon,
      badge: unreadChatCount > 0 ? unreadChatCount : 0,
    },
  ];

  return (
    <nav
      aria-label="Dating Navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-rose-500/15 bg-[#11080c]/95 backdrop-blur-xl"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {items.map(({ id, label, Icon, badge }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-2.5 text-[10px] font-medium transition active:scale-95 ${
                active ? "text-rose-400" : "text-slate-300 hover:text-white"
              }`}
            >
              <span
                className={`relative flex h-7 w-11 items-center justify-center rounded-full transition ${
                  active ? "bg-rose-500/20" : ""
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${
                    active ? "text-rose-400" : "text-slate-300"
                  }`}
                />
                {badge > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white ring-2 ring-white/25">
                    {badge > 99 ? "99+" : badge}
                  </span>
                )}
              </span>
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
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
            Real students, real sparks — discover genuine connections around
            campus and Umudike. Create your free profile in seconds and see
            who&apos;s waiting to meet you.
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
              `Unlimited map profile views (Free includes ${FREE_MAP_PROFILE_VIEWS})`,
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

/* ----------------------------- Main experience ----------------------------- */
export function DatingExperience() {
  const { user, isAuthenticated, sessionChecked, showToast } = useAuthGate();

  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(false);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState("");
  const [upgradeModal, setUpgradeModal] = useState({ open: false, reason: "" });
  const [newMatch, setNewMatch] = useState(null);
  const [activeChat, setActiveChat] = useState(null);
  const [tab, setTab] = useState("discover"); // discover | map | likes | views | chat | me
  const [likesSubTab, setLikesSubTab] = useState("liked-you"); // liked-you | you-liked | matches
  const [editing, setEditing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [liveActivityKey, setLiveActivityKey] = useState(0);
  const [previousTab, setPreviousTab] = useState("discover");
  const tabRef = useRef(tab);
  const syncInFlightRef = useRef(false);

  useEffect(() => {
    tabRef.current = tab;
  }, [tab]);

  const selectTab = (nextTab) => {
    if (nextTab !== tab) setPreviousTab(tab);

    // Clear unread Likes notification badge once the user opens or leaves the Likes tab
    if ((nextTab === "likes" || tab === "likes") && user?.id) {
      if (Array.isArray(state?.whoLikedMeList) && state.whoLikedMeList.length > 0) {
        markDatingLikesSeen(user.id, state.whoLikedMeList);
      }
      setState((prev) => (prev ? { ...prev, incomingLikesCount: 0 } : prev));
    }

    // Clear unread Views notification badge once the user opens or leaves the Views tab
    if ((nextTab === "views" || tab === "views") && user?.id) {
      if (Array.isArray(state?.whoViewedMeList) && state.whoViewedMeList.length > 0) {
        markDatingViewsSeen(user.id, state.whoViewedMeList);
      }
      setState((prev) => (prev ? { ...prev, viewsCount: 0 } : prev));
    }

    setTab(nextTab);

    if (user?.id && nextTab !== "views" && nextTab !== "likes") {
      fetchDatingState(user.id).then((fresh) => {
        if (!fresh) return;
        setState((prev) =>
          prev
            ? {
                ...prev,
                incomingLikesCount: fresh.incomingLikesCount || 0,
                whoLikedMeList: fresh.whoLikedMeList || [],
                viewsCount: fresh.viewsCount || 0,
                whoViewedMeList: fresh.whoViewedMeList || [],
                unreadChatCount: fresh.unreadChatCount || 0,
              }
            : fresh
        );
      });
    }
  };

  const load = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    const s = await fetchDatingState(user.id);
    setState(s);
    setLoading(false);
    if (s?.profile) {
      touchDatingPresence(user.id);
    }
  }, [user?.id]);

  useEffect(() => {
    if (isAuthenticated) load();
    else setState(null);
  }, [isAuthenticated, load]);

  // Realtime + fast visible-tab polling so profile views, likes, matches & chats surface immediately
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    let active = true;

    const syncBadges = async ({ force = false, bumpActivity = false } = {}) => {
      if (!active) return;
      if (
        !force &&
        typeof document !== "undefined" &&
        document.visibilityState !== "visible"
      ) {
        return;
      }
      if (syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      try {
        const fresh = await fetchDatingState(user.id);
        if (!active || !fresh) return;
        const currentTab = tabRef.current;
        if (currentTab === "likes" && Array.isArray(fresh.whoLikedMeList)) {
          markDatingLikesSeen(user.id, fresh.whoLikedMeList);
        }
        if (currentTab === "views" && Array.isArray(fresh.whoViewedMeList)) {
          markDatingViewsSeen(user.id, fresh.whoViewedMeList);
        }
        let listsChanged = bumpActivity;
        setState((prev) => {
          if (!prev) return fresh;
          if (
            (fresh.whoViewedMeList?.length || 0) !== (prev.whoViewedMeList?.length || 0) ||
            (fresh.whoLikedMeList?.length || 0) !== (prev.whoLikedMeList?.length || 0) ||
            (fresh.unreadChatCount || 0) !== (prev.unreadChatCount || 0)
          ) {
            listsChanged = true;
          }
          return {
            ...prev,
            incomingLikesCount:
              currentTab === "likes" ? 0 : fresh.incomingLikesCount || 0,
            whoLikedMeList: fresh.whoLikedMeList || [],
            viewsCount: currentTab === "views" ? 0 : fresh.viewsCount || 0,
            whoViewedMeList: fresh.whoViewedMeList || [],
            unreadChatCount: fresh.unreadChatCount || 0,
          };
        });
        if (listsChanged && currentTab !== "discover") {
          setLiveActivityKey((k) => k + 1);
        }
      } finally {
        syncInFlightRef.current = false;
      }
    };

    const handleWake = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        syncBadges({ force: true });
      }
    };

    const timer = setInterval(() => syncBadges(), 2500);
    window.addEventListener("focus", handleWake);
    document.addEventListener("visibilitychange", handleWake);

    const supabase = getSupabaseBrowserClient();
    let liveChannel = null;
    if (supabase) {
      liveChannel = supabase
        .channel(`dating-live:${user.id}`)
        .on("broadcast", { event: "dating_update" }, () => {
          syncBadges({ force: true, bumpActivity: true });
        })
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "dating_views",
            filter: `viewed_id=eq.${user.id}`,
          },
          () => {
            syncBadges({ force: true, bumpActivity: true });
          }
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "dating_likes",
            filter: `to_user=eq.${user.id}`,
          },
          () => {
            syncBadges({ force: true, bumpActivity: true });
          }
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "dating_messages",
            filter: `recipient_id=eq.${user.id}`,
          },
          () => {
            syncBadges({ force: true, bumpActivity: true });
          }
        )
        .subscribe();
    }

    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", handleWake);
      document.removeEventListener("visibilitychange", handleWake);
      if (liveChannel && supabase) supabase.removeChannel(liveChannel);
    };
  }, [isAuthenticated, user?.id]);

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

  const isPremium = Boolean(state?.hasAccess);
  const likesLeft = Math.max(0, FREE_DAILY_LIKES - (state?.likesUsedToday || 0));

  const renderContent = () => {
    if (!sessionChecked || (isAuthenticated && (loading || !state))) {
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

    if (activeChat) {
      return (
        <DatingChat
          userId={user.id}
          me={state.profile}
          peer={activeChat}
          onBack={() => setActiveChat(null)}
          onMessagesRead={() => {
            fetchDatingState(user.id).then((s) =>
              setState((prev) =>
                prev ? { ...prev, unreadChatCount: s.unreadChatCount || 0 } : s
              )
            );
          }}
          onUnmatched={() => {
            setActiveChat(null);
            setRefreshKey((k) => k + 1);
            load();
          }}
          showToast={showToast}
        />
      );
    }

    return (
      <>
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
            onProfileUpdated={(updated) =>
              setState((s) => (s ? { ...s, profile: updated } : s))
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
            onProfileUpdated={(updated) =>
              setState((s) => (s ? { ...s, profile: updated } : s))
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

        {tab === "likes" && (
          <div className="space-y-4">
            <div className="mx-auto flex max-w-md gap-1 rounded-xl border border-white/[0.08] bg-forest-900/80 p-1">
              {[
                {
                  id: "liked-you",
                  label:
                    (state.whoLikedMeList?.length || 0) > 0
                      ? `Liked You (${state.whoLikedMeList.length})`
                      : "Liked You",
                },
                { id: "you-liked", label: "You Liked" },
                { id: "matches", label: "Matches" },
              ].map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setLikesSubTab(sub.id)}
                  className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
                    likesSubTab === sub.id
                      ? "bg-gradient-to-r from-rose-500 to-pink-600 text-white shadow"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>

            {likesSubTab === "liked-you" && (
              <DatingLikedYou
                userId={user.id}
                isPremium={isPremium}
                initialItems={state.whoLikedMeList}
                refreshKey={refreshKey + liveActivityKey}
                showToast={showToast}
                onLikesLoaded={(loadedRows) => {
                  if (user?.id && Array.isArray(loadedRows)) {
                    markDatingLikesSeen(user.id, loadedRows);
                  }
                  setState((prev) =>
                    prev
                      ? {
                          ...prev,
                          incomingLikesCount: 0,
                          whoLikedMeList: Array.isArray(loadedRows)
                            ? loadedRows
                            : prev.whoLikedMeList,
                        }
                      : prev
                  );
                }}
                onPassDone={(passed) => {
                  setState((s) =>
                    s
                      ? {
                          ...s,
                          incomingLikesCount: 0,
                          whoLikedMeList: (s.whoLikedMeList || []).filter(
                            (p) => p.user_id !== passed?.user_id
                          ),
                        }
                      : s
                  );
                  setRefreshKey((k) => k + 1);
                }}
                onMatch={(matchData) => {
                  setNewMatch(matchData);
                  setState((s) =>
                    s
                      ? {
                          ...s,
                          incomingLikesCount: 0,
                          whoLikedMeList: (s.whoLikedMeList || []).filter(
                            (p) => p.user_id !== matchData?.user_id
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

            {likesSubTab === "you-liked" && (
              <DatingWhoILiked
                userId={user.id}
                refreshKey={refreshKey}
                showToast={showToast}
                onOpenChat={(peer) => setActiveChat(peer)}
              />
            )}

            {likesSubTab === "matches" && (
              <DatingMatches
                userId={user.id}
                refreshKey={refreshKey + liveActivityKey}
                onOpenChat={(peer) => setActiveChat(peer)}
                showToast={showToast}
              />
            )}
          </div>
        )}

        {tab === "views" && (
          <DatingWhoViewed
            userId={user.id}
            isPremium={isPremium}
            initialItems={state.whoViewedMeList}
            refreshKey={refreshKey + liveActivityKey}
            showToast={showToast}
            onViewsLoaded={(loadedRows) => {
              if (user?.id && Array.isArray(loadedRows)) {
                markDatingViewsSeen(user.id, loadedRows);
              }
              setState((prev) =>
                prev
                  ? {
                      ...prev,
                      viewsCount: 0,
                      whoViewedMeList: Array.isArray(loadedRows)
                        ? loadedRows
                        : prev.whoViewedMeList,
                    }
                  : prev
              );
            }}
            onMatch={(matchData) => {
              setNewMatch(matchData);
              setRefreshKey((k) => k + 1);
            }}
            onOpenUpgrade={(reason) =>
              setUpgradeModal({ open: true, reason: reason || "" })
            }
          />
        )}

        {tab === "chat" && (
          <DatingChatsInbox
            userId={user.id}
            refreshKey={refreshKey + liveActivityKey}
            onOpenChat={(peer) => setActiveChat(peer)}
          />
        )}

        {tab === "me" && (() => {
          const completion = getDatingProfileCompletion(state.profile);
          return (
          <div className="mx-auto max-w-sm space-y-4">
            {/* Profile Completeness Meter */}
            <div className="surface-panel p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-white">
                  Profile Strength
                </p>
                <span
                  className={`text-xs font-bold ${
                    completion.score === 100 ? "text-rose-300" : "text-rose-200"
                  }`}
                >
                  {completion.score}%
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  style={{ width: `${completion.score}%` }}
                  className={`h-full rounded-full transition-all duration-300 ${
                    completion.score === 100
                      ? "bg-rose-500"
                      : "bg-gradient-to-r from-rose-500 to-pink-500"
                  }`}
                />
              </div>
              {completion.missing.length > 0 ? (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-400">Boost matches:</span>
                  {completion.missing.slice(0, 3).map((tip) => (
                    <button
                      key={tip}
                      type="button"
                      onClick={() => setEditing(true)}
                      className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-medium text-rose-200 hover:bg-rose-500/25"
                    >
                      + {tip}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-[11px] text-rose-200">
                  ✓ Your profile is 100% complete and stands out in Discover.
                </p>
              )}
            </div>

            <div className="surface-panel overflow-hidden">
              {state.profile.photo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={state.profile.photo_url}
                  alt="Your dating profile"
                  className="h-72 w-full object-cover"
                />
              ) : null}

              {getDatingMedia(state.profile).length > 1 && (
                <div className="flex gap-2 overflow-x-auto border-b border-white/[0.06] bg-black/25 px-4 py-2.5">
                  {getDatingMedia(state.profile).map((m, idx) => (
                    <div
                      key={`me-media-${idx}`}
                      className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-white/[0.12] bg-forest-950"
                    >
                      {m.type === "video" ? (
                        <div className="flex h-full w-full flex-col items-center justify-center bg-rose-500/20 text-[9px] font-bold text-rose-200">
                          <span>▶</span>
                          <span>Video</span>
                        </div>
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={m.url}
                          alt={`Your photo ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-3.5 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-base font-bold text-white">
                      {state.profile.display_name}, {state.profile.age}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-400">
                      {state.profile.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPinIcon className="h-3.5 w-3.5" />
                          {state.profile.location}
                        </span>
                      )}
                      {state.profile.department_or_job && (
                        <span className="text-rose-200">
                          · {state.profile.department_or_job}
                        </span>
                      )}
                    </div>
                  </div>
                  {isPremium && (
                    <span className="shrink-0 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-rose-200">
                      Premium until {formatDate(state.paidUntil)}
                    </span>
                  )}
                </div>

                {(state.profile.looking_for || state.profile.love_language) && (
                  <div className="flex flex-wrap gap-1.5">
                    {state.profile.looking_for && (
                      <span className="rounded-full border border-rose-400/25 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-medium text-rose-100">
                        {state.profile.looking_for}
                      </span>
                    )}
                    {state.profile.love_language && (
                      <span className="rounded-full border border-rose-400/30 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-medium text-rose-200">
                        {state.profile.love_language}
                      </span>
                    )}
                  </div>
                )}

                {state.profile.video_url && (
                  <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-black">
                    <video
                      src={state.profile.video_url}
                      controls
                      playsInline
                      className="max-h-56 w-full object-contain"
                    />
                  </div>
                )}

                {state.profile.bio && (
                  <p className="text-[13px] leading-relaxed text-slate-300">
                    {state.profile.bio}
                  </p>
                )}

                {state.profile.what_i_love && (
                  <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.05] p-3">
                    <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                      What I love &amp; enjoy
                    </p>
                    <p className="text-xs leading-relaxed text-slate-200">
                      {state.profile.what_i_love}
                    </p>
                  </div>
                )}

                {state.profile.personality_prompt && (
                  <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
                    <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      What makes a great connection
                    </p>
                    <p className="text-xs leading-relaxed text-slate-200">
                      {state.profile.personality_prompt}
                    </p>
                  </div>
                )}

                {Array.isArray(state.profile.interests) &&
                  state.profile.interests.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {state.profile.interests.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-medium text-rose-200"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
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
          </div>
          );
        })()}
      </>
    );
  };

  const showBottomDock =
    isAuthenticated && Boolean(state?.profile) && !editing && !activeChat;

  return (
    <div
      className={`dating-theme relative flex min-h-screen flex-col overflow-x-clip bg-[#11080c] text-gray-100 ${
        showBottomDock ? "pb-20" : "pb-8"
      }`}
    >
      <DatingTopBar
        profile={isAuthenticated && state?.profile ? state.profile : null}
        isPremium={isPremium}
        likesLeft={likesLeft}
        paidUntil={state?.paidUntil}
        activeTab={tab}
        showBack={isAuthenticated && Boolean(state?.profile) && !activeChat && (tab !== "discover" || editing)}
        onBack={() => {
          if (editing) { setEditing(false); return; }
          selectTab(previousTab === tab ? "discover" : previousTab);
        }}
        onSelectProfile={() => {
          setActiveChat(null);
          setEditing(false);
          selectTab("me");
        }}
        onSelectDiscover={() => {
          setActiveChat(null);
          setEditing(false);
          selectTab("discover");
        }}
        onOpenUpgrade={(reason) => setUpgradeModal({ open: true, reason })}
      />

      <main className="mx-auto w-full min-w-0 max-w-4xl flex-1 px-3 pt-1.5 sm:px-5 sm:pt-5">
        {renderContent()}
      </main>

      {showBottomDock && (
        <DatingBottomDock
          activeTab={tab}
          onSelect={selectTab}
          incomingLikesCount={state.incomingLikesCount || 0}
          viewsCount={state.viewsCount || 0}
          unreadChatCount={state.unreadChatCount || 0}
        />
      )}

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
