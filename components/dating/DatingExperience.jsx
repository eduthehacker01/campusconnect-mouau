"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  DATING_ACCESS_DAYS,
  DATING_FEE_KOBO,
  DATING_FEE_NGN,
} from "@/lib/constants/dating";
import {
  deleteDatingProfile,
  fetchDatingState,
  startDatingCheckout,
} from "@/lib/data/datingClient";
import { DatingProfileForm } from "@/components/dating/DatingProfileForm";
import { DatingDiscover, DatingMatches } from "@/components/dating/DatingDiscover";
import {
  AlertIcon,
  CheckCircleIcon,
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
            A private space for students, graduates and young people nearby to
            meet, match and chat. Only people who have joined can see profiles,
            so it stays safe and serious.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {action}
            <span className="text-xs text-slate-400">
              {naira(DATING_FEE_NGN)} per month · cancel any time by not renewing
            </span>
          </div>
        </div>
      </section>

      <div className="grid gap-3.5 sm:grid-cols-3">
        {[
          {
            title: "1. Join",
            body: `Log in, pay the ${naira(DATING_FEE_NGN)} monthly entry fee securely with Paystack.`,
            Icon: LockIcon,
          },
          {
            title: "2. Create a profile",
            body: "Add a photo, a short bio and your interests. Use a nickname if you prefer.",
            Icon: HeartIcon,
          },
          {
            title: "3. Match & chat",
            body: "Like profiles you enjoy. When it is mutual, start chatting in Messenger.",
            Icon: CheckCircleIcon,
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
          <strong className="text-white">Stay safe.</strong> 18+ only. Meet in public
          places, tell a friend where you are going, and never send money to
          someone you have not met. Use the flag button to report anyone who
          makes you uncomfortable.
        </p>
      </div>
    </div>
  );
}

/* --------------------------------- Paywall --------------------------------- */
function Paywall({ renewal, paidUntil, onPay, paying, error }) {
  return (
    <div className="mx-auto max-w-md">
      <div className="surface-panel overflow-hidden">
        <div className="bg-gradient-to-br from-rose-500/25 via-pink-600/15 to-transparent p-6 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/20 text-rose-200">
            <LockIcon className="h-6 w-6" />
          </span>
          <h2 className="mt-3 text-lg font-bold text-white">
            {renewal ? "Your access has ended" : "Unlock MOUAU Connect Dating"}
          </h2>
          {renewal && paidUntil && (
            <p className="mt-1 text-xs text-slate-300">Expired on {formatDate(paidUntil)}</p>
          )}
          <p className="mt-4 text-4xl font-extrabold text-white">
            {naira(DATING_FEE_NGN)}
            <span className="text-sm font-medium text-slate-300"> / month</span>
          </p>
        </div>

        <div className="space-y-4 p-6">
          <ul className="space-y-2 text-xs text-slate-300">
            {[
              `${DATING_ACCESS_DAYS} days of full access`,
              "Create your profile and browse everyone",
              "Like, match and chat with people nearby",
              "Pay with card, bank transfer or USSD via Paystack",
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

          <button type="button" onClick={onPay} disabled={paying} className="btn-love w-full py-3 text-sm">
            {paying ? "Opening secure checkout…" : `Pay ${naira(DATING_FEE_NGN)} to join`}
          </button>
          <p className="text-center text-[11px] text-slate-500">
            Secured by Paystack. You must be 18 or older.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ----------------------------- Main experience ----------------------------- */
export function DatingExperience() {
  const { user, isAuthenticated, sessionChecked, showToast } = useAuthGate();

  const [state, setState] = useState(null); // { hasAccess, paidUntil, profile }
  const [loading, setLoading] = useState(false);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState("");
  const [tab, setTab] = useState("discover");
  const [editing, setEditing] = useState(false);
  const [matchKey, setMatchKey] = useState(0);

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

    showToast("Payment confirmed. Welcome to MOUAU Connect Dating!");
    await load();
  };

  const handleDelete = async () => {
    if (!window.confirm("Delete your dating profile? Your likes and matches will no longer be visible.")) return;
    const { error } = await deleteDatingProfile(user.id);
    if (error) return showToast(error);
    showToast("Dating profile deleted.");
    setEditing(false);
    await load();
  };

  /* Not signed in: public landing, action-specific prompt (Explore-First). */
  if (!sessionChecked) {
    return <div className="surface-panel h-64 animate-pulse bg-white/[0.03]" />;
  }

  if (!isAuthenticated) {
    return (
      <Landing
        action={
          <>
            <Link href="/login?next=/dating" className="btn-love px-5 py-3 text-sm">
              Log in to join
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

  if (!state.hasAccess) {
    return (
      <div className="space-y-6">
        <Paywall
          renewal={Boolean(state.paidUntil)}
          paidUntil={state.paidUntil}
          onPay={handlePay}
          paying={paying}
          error={payError}
        />
      </div>
    );
  }

  /* Paid, but no profile yet. */
  if (!state.profile || editing) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <DatingProfileForm
          userId={user.id}
          initial={state.profile}
          onSaved={(profile) => {
            setState((s) => ({ ...s, profile }));
            setEditing(false);
            showToast("Dating profile saved.");
          }}
          onCancel={state.profile ? () => setEditing(false) : undefined}
        />
      </div>
    );
  }

  /* Paid + profile: the app. */
  const tabs = [
    { id: "discover", label: "Discover" },
    { id: "matches", label: "Matches" },
    { id: "me", label: "My profile" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-rose-300">
            MOUAU Connect Dating
          </p>
          <h1 className="mt-0.5 text-xl font-bold tracking-tight text-white sm:text-2xl">
            Hi {state.profile.display_name}
          </h1>
        </div>
        <span className="rounded-full border border-rose-400/25 bg-rose-500/10 px-3 py-1 text-[11px] text-rose-200">
          Active until {formatDate(state.paidUntil)}
        </span>
      </div>

      <div className="mx-auto flex max-w-sm gap-1.5 rounded-xl border border-white/[0.08] bg-forest-900/80 p-1 sm:mx-0 sm:max-w-md">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
              tab === t.id
                ? "bg-gradient-to-r from-rose-500 to-pink-600 text-white shadow"
                : "text-slate-300 hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "discover" && (
        <DatingDiscover
          me={state.profile}
          userId={user.id}
          showToast={showToast}
          onMatch={() => setMatchKey((k) => k + 1)}
        />
      )}

      {tab === "matches" && <DatingMatches refreshKey={matchKey} />}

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
              <p className="text-[13px] leading-relaxed text-slate-300">{state.profile.bio}</p>
            )}
            <p className="text-[11px] text-slate-500">
              {state.profile.is_visible
                ? "Visible to other members"
                : "Hidden. Only you can see this profile."}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" onClick={() => setEditing(true)} className="btn-love px-4 py-2">
                Edit profile
              </button>
              <button type="button" onClick={handleDelete} className="btn-danger">
                Delete profile
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
