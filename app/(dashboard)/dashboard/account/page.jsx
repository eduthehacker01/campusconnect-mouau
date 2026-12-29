"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { usePresence } from "@/components/auth/PresenceProvider";
import { evaluatePasswordStrength, formatMemberSince } from "@/lib/utils/auth";
import {
  logAccountActivity,
  VERIFICATION_CATEGORIES,
  fetchVerificationRequests,
  submitVerificationRequest,
  fetchPendingDeletionRequest,
  submitDeletionRequest,
  cancelDeletionRequest,
} from "@/lib/data/profileClient";
import { Badge } from "@/components/ui/Badge";
import { INPUT_CLASS } from "@/lib/utils/format";
import { AlertIcon, CheckCircleIcon, ShieldIcon } from "@/components/ui/Icons";
import { PushNotificationSettings } from "@/components/account/PushNotificationSettings";
import { ModerationAppealsPanel } from "@/components/account/ModerationAppealsPanel";
import { CommunityVerificationPanel } from "@/components/account/CommunityVerificationPanel";
import { RoleApplicationsPanel } from "@/components/account/RoleApplicationsPanel";
import {
  resolveStudentStatus,
  resolveProfessionalRole,
} from "@/lib/constants/accountCategories";

function ToggleRow({ id, label, description, checked, onChange }) {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-white/[0.06] bg-forest-950/60 p-3.5"
    >
      <div>
        <p className="text-xs font-semibold text-white">{label}</p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
          {description}
        </p>
      </div>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 rounded accent-brand-600"
      />
    </label>
  );
}

export default function DashboardAccountPage() {
  const router = useRouter();
  const { user, profile, isEmailVerified, refreshProfile, showToast, signOut } =
    useAuthGate();
  const { showOnlineStatus, setShowOnlineStatus } = usePresence();

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState("");
  const [resending, setResending] = useState(false);

  const [isPublic, setIsPublic] = useState(true);
  const [privacy, setPrivacy] = useState({
    show_location: true,
    show_academic_info: true,
    show_interests: true,
  });
  const [notifications, setNotifications] = useState({
    email_updates: true,
    security_alerts: true,
    community_digest: true,
    opportunity_alerts: true,
  });
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsError, setPrefsError] = useState("");

  // Email update state
  const [newEmail, setNewEmail] = useState("");
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [emailSent, setEmailSent] = useState(false);

  // User Verification Foundation state
  const [verifRequests, setVerifRequests] = useState([]);
  const [verifCategory, setVerifCategory] = useState(VERIFICATION_CATEGORIES[0]);
  const [verifInfo, setVerifInfo] = useState("");
  const [verifLoading, setVerifLoading] = useState(false);
  const [verifError, setVerifError] = useState("");

  // Account Deletion Request state
  const [pendingDeletion, setPendingDeletion] = useState(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    let mounted = true;
    if (!user?.id) return;
    Promise.all([
      fetchVerificationRequests(user.id),
      fetchPendingDeletionRequest(user.id),
    ]).then(([vReqs, delReq]) => {
      if (!mounted) return;
      setVerifRequests(vReqs);
      setPendingDeletion(delReq);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!profile) return;
    setIsPublic(profile.is_public !== false);
    if (profile.privacy_settings) {
      setPrivacy({
        show_location: profile.privacy_settings.show_location !== false,
        show_academic_info: profile.privacy_settings.show_academic_info !== false,
        show_interests: profile.privacy_settings.show_interests !== false,
      });
    }
    if (profile.notification_settings) {
      setNotifications({
        email_updates: profile.notification_settings.email_updates !== false,
        security_alerts: profile.notification_settings.security_alerts !== false,
        community_digest: profile.notification_settings.community_digest !== false,
        opportunity_alerts:
          profile.notification_settings.opportunity_alerts !== false,
      });
    }
  }, [profile]);

  const strength = useMemo(
    () => evaluatePasswordStrength(newPassword),
    [newPassword]
  );

  const handleResendVerification = async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !user?.email) return;
    setResending(true);
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: user.email,
      options: { emailRedirectTo: `${origin}/auth/callback?next=/dashboard/account` },
    });
    setResending(false);
    if (error) {
      showToast(error.message);
    } else {
      showToast("Verification email sent! Check your inbox.");
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwError("");
    if (!strength.meetsMinimum) {
      return setPwError(
        "New password must be at least 8 characters and include both letters and numbers."
      );
    }
    if (newPassword !== confirmPassword) {
      return setPwError("Passwords do not match.");
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) return setPwError("Authentication service is not configured.");

    setPwLoading(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setPwLoading(false);

    if (error) return setPwError(error.message);

    setNewPassword("");
    setConfirmPassword("");
    if (user?.id) {
      await logAccountActivity(
        user.id,
        "password_changed",
        "Changed account password from Account Settings"
      );
    }
    showToast("Password updated successfully.");
  };

  const handleSavePreferences = async () => {
    setPrefsError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !user?.id) return;

    setSavingPrefs(true);
    const { error } = await supabase.from("profiles").upsert(
      {
        id: user.id,
        is_public: isPublic,
        privacy_settings: privacy,
        notification_settings: notifications,
      },
      { onConflict: "id" }
    );
    setSavingPrefs(false);

    if (error) {
      return setPrefsError(error.message);
    }

    await logAccountActivity(
      user.id,
      "preferences_updated",
      `Updated privacy (${isPublic ? "Public" : "Private"}) & notification preferences`
    );
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (token) {
        await fetch("/api/profile/visibility", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ is_public: isPublic, skip_log: true }),
        });
      }
    } catch {}
    await refreshProfile();
    showToast("Privacy and notification preferences saved.");
  };

  const handleLogout = async () => {
    await signOut();
    router.push("/");
  };

  const handleEmailUpdate = async (e) => {
    e.preventDefault();
    setEmailError("");
    setEmailSent(false);
    const clean = newEmail.trim().toLowerCase();
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      return setEmailError("Please enter a valid new email address.");
    }
    if (clean === (user?.email || "").toLowerCase()) {
      return setEmailError("That is already your current email address.");
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) return setEmailError("Authentication service is not configured.");

    setEmailLoading(true);
    const { error } = await supabase.auth.updateUser({ email: clean });
    setEmailLoading(false);

    if (error) return setEmailError(error.message);

    setEmailSent(true);
    setNewEmail("");
    if (user?.id) {
      await logAccountActivity(
        user.id,
        "email_change_requested",
        `Requested email address update to ${clean}`
      );
    }
    showToast("Confirmation sent to verify your new email address.");
  };

  const handleSubmitVerification = async (e) => {
    e.preventDefault();
    setVerifError("");
    if (!user?.id) return;

    setVerifLoading(true);
    const { data, error } = await submitVerificationRequest({
      userId: user.id,
      category: verifCategory,
      supportingInfo: verifInfo,
    });
    setVerifLoading(false);

    if (error) return setVerifError(error);
    if (data) {
      setVerifRequests((prev) => [data, ...prev]);
      setVerifInfo("");
      showToast("Verification request submitted for manual review.");
    }
  };

  const handleRequestDeletion = async (e) => {
    e.preventDefault();
    setDeleteError("");
    if (deleteConfirmText.trim().toUpperCase() !== "DELETE") {
      return setDeleteError('Please type "DELETE" to confirm your request.');
    }
    if (!user?.id) return;

    setDeleteLoading(true);
    const { data, error } = await submitDeletionRequest({
      userId: user.id,
      reason: deleteReason,
    });
    setDeleteLoading(false);

    if (error) return setDeleteError(error);
    setPendingDeletion(data);
    setDeleteConfirmText("");
    setDeleteReason("");
    showToast("Account deletion request submitted.");
  };

  const handleCancelDeletion = async () => {
    if (!user?.id || !pendingDeletion?.id) return;
    setDeleteLoading(true);
    const { error } = await cancelDeletionRequest({
      userId: user.id,
      requestId: pendingDeletion.id,
    });
    setDeleteLoading(false);
    if (error) {
      setDeleteError(error);
      return;
    }
    setPendingDeletion(null);
    showToast("Pending account deletion request cancelled.");
  };

  return (
    <div className="min-w-0 w-full max-w-full space-y-6 overflow-x-hidden">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
          Security & Preferences
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
          My Account
        </h1>
      </div>

      {/* Account Info & Verification Status */}
      <section className="surface-panel min-w-0 space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">
            Account Information
          </h2>
          <Badge variant={isEmailVerified ? "verified" : "gold"}>
            <CheckCircleIcon className="h-3 w-3" />
            {isEmailVerified ? "Email Verified" : "Pending Verification"}
          </Badge>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
          <div className="min-w-0 rounded-xl border border-white/[0.06] bg-forest-950/60 p-3.5">
            <p className="text-[11px] text-slate-400">Private Email Address</p>
            <p className="mt-1 break-words text-sm font-medium text-white">
              {user?.email || "—"}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Never displayed on your public profile.
            </p>
          </div>
          <div className="min-w-0 rounded-xl border border-white/[0.06] bg-forest-950/60 p-3.5">
            <p className="text-[11px] text-slate-400">Member Since</p>
            <p className="mt-1 text-sm font-medium text-white">
              {formatMemberSince(profile?.created_at || user?.created_at)}
            </p>
            <p className="mt-1 break-words text-[11px] text-slate-500">
              Status: {resolveStudentStatus(profile)} · Role:{" "}
              {resolveProfessionalRole(profile)}
            </p>
          </div>
        </div>

        {!isEmailVerified && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-3.5">
            <p className="text-xs text-slate-300">
              Your email address is not verified yet. Send a new confirmation
              link to <strong className="text-white">{user?.email}</strong>.
            </p>
            <button
              type="button"
              onClick={handleResendVerification}
              disabled={resending}
              className="btn-secondary py-1.5"
            >
              {resending ? "Sending…" : "Resend Verification Email"}
            </button>
          </div>
        )}
      </section>

      {/* Update Email Address */}
      <form
        onSubmit={handleEmailUpdate}
        className="surface-panel space-y-4 p-6"
        noValidate
      >
        <div>
          <h2 className="text-sm font-semibold text-white">
            Update Email Address
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Change your login email. Supabase will send a confirmation link
            before the new address takes effect.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="flex-1">
            <label htmlFor="acc-new-email" className="sr-only">
              New Email Address
            </label>
            <input
              id="acc-new-email"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="Enter new email address…"
              className={INPUT_CLASS}
            />
          </div>
          <button
            type="submit"
            disabled={emailLoading}
            className="btn-secondary shrink-0"
          >
            {emailLoading ? "Sending…" : "Update Email"}
          </button>
        </div>

        {emailError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-300"
          >
            <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{emailError}</span>
          </div>
        )}

        {emailSent && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-lg border border-brand-500/30 bg-brand-600/15 px-3.5 py-2.5 text-xs font-medium text-brand-300"
          >
            <CheckCircleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Verification link sent. Confirm the change from your email inbox
              to finish updating your address.
            </span>
          </div>
        )}
      </form>

      {/* Change Password */}
      <form
        onSubmit={handlePasswordChange}
        className="surface-panel space-y-4 p-6"
        noValidate
      >
        <h2 className="text-sm font-semibold text-white">Change Password</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="acc-new-pw"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              New Password
            </label>
            <div className="relative">
              <input
                id="acc-new-pw"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min. 8 chars + number"
                className={`${INPUT_CLASS} pr-14`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-1 text-[11px] text-slate-300"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="acc-confirm-pw"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Confirm New Password
            </label>
            <input
              id="acc-confirm-pw"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Password strength:</span>
            <span className="font-medium text-slate-200">{strength.label}</span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className={`h-full transition-all ${strength.color}`}
              style={{ width: `${strength.score}%` }}
            />
          </div>
        </div>

        {pwError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-300"
          >
            <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{pwError}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button type="submit" disabled={pwLoading} className="btn-primary">
            {pwLoading ? "Updating…" : "Update Password"}
          </button>
        </div>
      </form>

      {/* Privacy & Notification Preferences */}
      <section className="surface-panel space-y-5 p-6">
        <div>
          <h2 className="text-sm font-semibold text-white">
            Privacy Preferences
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Control what appears on your public profile. Private details like
            your email are never shown publicly.
          </p>
          <div className="mt-3 space-y-2.5">
            <ToggleRow
              id="pref-online-status"
              label="Show Online Status"
              description="Show a green active dot on your profile when you are inside the app. Turn this off if you don't want anyone to see when you're online."
              checked={showOnlineStatus}
              onChange={(v) => {
                setShowOnlineStatus(v);
                showToast(
                  v
                    ? "Online status enabled. Members can see when you're active."
                    : "Online status hidden. You will appear offline."
                );
              }}
            />
            <ToggleRow
              id="pref-public"
              label="Public Profile Visibility"
              description="Show your profile in the Explore People directory. When off (Private), you stay hidden from People unless someone searches your name or username, or clicks from your posts."
              checked={isPublic}
              onChange={setIsPublic}
            />
            <ToggleRow
              id="pref-loc"
              label="Show Location"
              description="Display your general area (e.g., MOUAU, Umudike) on your public profile."
              checked={privacy.show_location}
              onChange={(v) => setPrivacy((p) => ({ ...p, show_location: v }))}
            />
            <ToggleRow
              id="pref-acad"
              label="Show Academic Affiliation"
              description="Display your college/faculty, department, and level when applicable."
              checked={privacy.show_academic_info}
              onChange={(v) =>
                setPrivacy((p) => ({ ...p, show_academic_info: v }))
              }
            />
            <ToggleRow
              id="pref-int"
              label="Show Interests"
              description="Display your interest tags on your public profile."
              checked={privacy.show_interests}
              onChange={(v) => setPrivacy((p) => ({ ...p, show_interests: v }))}
            />
          </div>
        </div>

        <div className="border-t border-white/[0.06] pt-5">
          <h2 className="text-sm font-semibold text-white">
            Notification Preferences
          </h2>
          <div className="mt-3">
            <PushNotificationSettings />
          </div>
          <div className="mt-3 space-y-2.5">
            <ToggleRow
              id="notif-security"
              label="Security & Account Alerts"
              description="Receive emails about password changes and important account activity."
              checked={notifications.security_alerts}
              onChange={(v) =>
                setNotifications((n) => ({ ...n, security_alerts: v }))
              }
            />
            <ToggleRow
              id="notif-opp"
              label="Opportunities & Campus Updates"
              description="Get notified about scholarships, SIWES placements, and local jobs."
              checked={notifications.opportunity_alerts}
              onChange={(v) =>
                setNotifications((n) => ({ ...n, opportunity_alerts: v }))
              }
            />
            <ToggleRow
              id="notif-comm"
              label="Community Digest"
              description="Periodic highlights from MOUAU & Umudike communities and events."
              checked={notifications.community_digest}
              onChange={(v) =>
                setNotifications((n) => ({ ...n, community_digest: v }))
              }
            />
          </div>
        </div>

        {prefsError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-300"
          >
            <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{prefsError}</span>
          </div>
        )}

        <div className="flex justify-end border-t border-white/[0.06] pt-4">
          <button
            type="button"
            onClick={handleSavePreferences}
            disabled={savingPrefs}
            className="btn-primary"
          >
            {savingPrefs ? "Saving…" : "Save Preferences"}
          </button>
        </div>
      </section>

      {/* Student Status, Professional Roles & Verification Applications */}
      <RoleApplicationsPanel />

      {/* Community Verification (Student School ID + Face / Non-Student Gov ID + Face) */}
      <CommunityVerificationPanel
        verifRequests={verifRequests}
        onSubmitted={(created) => {
          if (created) setVerifRequests((prev) => [created, ...prev]);
        }}
      />

      {/* Account Deletion Request */}
      <section className="surface-panel space-y-4 border-rose-500/20 p-6">
        <div>
          <h2 className="text-sm font-semibold text-rose-300">
            Account Deletion Request
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
            Request permanent removal of your MOUAU Connect account and
            associated personal data. Requests are reviewed and processed
            securely; you can cancel a pending request at any time before
            completion.
          </p>
        </div>

        {pendingDeletion ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] p-4">
            <div className="text-xs text-slate-200">
              <p className="font-semibold text-amber-300">
                Deletion Request Pending
              </p>
              <p className="mt-0.5 text-slate-400">
                Submitted on{" "}
                {new Date(pendingDeletion.requested_at).toLocaleDateString(
                  "en-NG",
                  { dateStyle: "medium" }
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCancelDeletion}
              disabled={deleteLoading}
              className="btn-secondary py-1.5"
            >
              {deleteLoading ? "Cancelling…" : "Cancel Request"}
            </button>
          </div>
        ) : (
          <form onSubmit={handleRequestDeletion} className="space-y-3">
            <div>
              <label
                htmlFor="delete-reason"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Reason (optional)
              </label>
              <input
                id="delete-reason"
                type="text"
                maxLength={500}
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="Tell us briefly why you are leaving (optional)"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="delete-confirm"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Type <strong className="text-rose-300">DELETE</strong> to
                confirm
              </label>
              <input
                id="delete-confirm"
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                className={INPUT_CLASS}
              />
            </div>

            {deleteError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-300"
              >
                <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={deleteLoading}
                className="btn-danger"
              >
                {deleteLoading ? "Submitting…" : "Request Account Deletion"}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Account Standing, Warnings & Appeals */}
      <ModerationAppealsPanel onStatusSynced={() => refreshProfile?.()} />

      {/* Session / Sign Out */}
      <section className="surface-panel flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h2 className="text-sm font-semibold text-white">Sign Out</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            End your active MOUAU Connect session on this browser.
          </p>
        </div>
        <button type="button" onClick={handleLogout} className="btn-danger">
          Sign Out of Account
        </button>
      </section>
    </div>
  );
}
