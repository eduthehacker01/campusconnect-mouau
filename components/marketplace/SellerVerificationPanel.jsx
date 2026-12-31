"use client";

import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  fetchVerificationRequests,
  submitVerificationRequest,
} from "@/lib/data/profileClient";
import { Badge } from "@/components/ui/Badge";
import { INPUT_CLASS } from "@/lib/utils/format";
import { AlertIcon, CheckCircleIcon, ShieldIcon } from "@/components/ui/Icons";

async function getAuthHeader() {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : null;
}

export function SellerVerificationPanel({ onPhoneVerifiedChange }) {
  const { user, profile, refreshProfile, showToast } = useAuthGate();

  const phoneVerified = Boolean(profile?.phone_verified);
  const hasSavedPhone = Boolean(profile?.phone_number?.trim());
  const hasProfileBadge = profile?.kyc_status === "approved";

  // Phone OTP / phone-save state
  const [phoneInput, setPhoneInput] = useState(profile?.phone_number || "");
  const [otpSentTo, setOtpSentTo] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [phoneError, setPhoneError] = useState("");
  const [providerMissing, setProviderMissing] = useState(false);
  const [smsConfigured, setSmsConfigured] = useState(null);
  const [editingPhone, setEditingPhone] = useState(false);

  // Seller verification request state (distinct from phone OTP)
  const [requests, setRequests] = useState([]);
  const [tradeName, setTradeName] = useState("");
  const [campusLocation, setCampusLocation] = useState(profile?.campus_location || "");
  const [details, setDetails] = useState("");
  const [submittingSeller, setSubmittingSeller] = useState(false);
  const [sellerError, setSellerError] = useState("");
  const [showSellerForm, setShowSellerForm] = useState(false);

  const marketplaceApproved =
    hasProfileBadge ||
    profile?.role_statuses?.marketplace_seller === "approved" ||
    (Array.isArray(profile?.approved_roles) &&
      profile.approved_roles.includes("marketplace_seller")) ||
    requests.some(
      (r) =>
        String(r?.category || "").toLowerCase().includes("marketplace") &&
        r.status === "approved"
    );
  const sellerApproved = marketplaceApproved;

  useEffect(() => {
    if (profile?.phone_number && !phoneInput) {
      setPhoneInput(profile.phone_number);
    }
    if (profile?.campus_location && !campusLocation) {
      setCampusLocation(profile.campus_location);
    }
  }, [profile?.phone_number, profile?.campus_location]);

  useEffect(() => {
    onPhoneVerifiedChange?.(phoneVerified || (smsConfigured === false && hasSavedPhone));
  }, [phoneVerified, smsConfigured, hasSavedPhone, onPhoneVerifiedChange]);

  useEffect(() => {
    let active = true;
    if (!user?.id || phoneVerified) return;
    getAuthHeader().then(async (headers) => {
      if (!headers || !active) return;
      try {
        const res = await fetch("/api/verification/phone/send", { headers });
        const json = await res.json().catch(() => ({}));
        if (active && res.ok) {
          setSmsConfigured(Boolean(json.smsConfigured));
        }
      } catch {
        // Ignore silent status check errors.
      }
    });
    return () => {
      active = false;
    };
  }, [user?.id, phoneVerified]);

  useEffect(() => {
    let mounted = true;
    if (!user?.id) return;
    fetchVerificationRequests(user.id).then((rows) => {
      if (mounted) setRequests(rows);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const latestRequest = requests[0] || null;
  const hasActivePending =
    latestRequest &&
    ["pending", "under_review", "info_requested"].includes(latestRequest.status);

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setPhoneError("");
    setProviderMissing(false);
    const headers = await getAuthHeader();
    if (!headers) {
      setPhoneError("Please sign in again to verify your phone number.");
      return;
    }

    setSendingOtp(true);
    try {
      // If SMS provider is not configured, save the seller phone number directly without OTP.
      if (smsConfigured === false) {
        const res = await fetch("/api/verification/phone/save", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...headers },
          body: JSON.stringify({ phoneNumber: phoneInput }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setPhoneError(json.error || "Could not save phone number.");
          return;
        }
        await refreshProfile?.();
        setEditingPhone(false);
        showToast("Phone number saved! You can now publish Marketplace listings.");
        return;
      }

      const res = await fetch("/api/verification/phone/send", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ phoneNumber: phoneInput }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (json.providerMissing) {
          setSmsConfigured(false);
          // Automatically fall back to saving the phone number so the user isn't blocked.
          const saveRes = await fetch("/api/verification/phone/save", {
            method: "POST",
            headers: { "Content-Type": "application/json", ...headers },
            body: JSON.stringify({ phoneNumber: phoneInput }),
          });
          const saveJson = await saveRes.json().catch(() => ({}));
          if (saveRes.ok) {
            await refreshProfile?.();
            setEditingPhone(false);
            showToast("Phone number saved! You can now publish Marketplace listings.");
            return;
          }
          setPhoneError(saveJson.error || json.error || "Could not save phone number.");
          return;
        }
        setPhoneError(json.error || "Could not send verification code.");
        return;
      }
      setOtpSentTo(json.phoneE164 || phoneInput);
      showToast(json.message || "OTP sent! Check your SMS messages.");
    } catch {
      setPhoneError("Network error while saving phone number.");
    } finally {
      setSendingOtp(false);
    }
  };

  const handleConfirmOtp = async (e) => {
    e.preventDefault();
    setPhoneError("");
    const headers = await getAuthHeader();
    if (!headers) {
      setPhoneError("Please sign in again to confirm your code.");
      return;
    }

    setVerifyingOtp(true);
    try {
      const res = await fetch("/api/verification/phone/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          phoneNumber: otpSentTo || phoneInput,
          code: otpCode,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPhoneError(json.error || "Could not verify OTP code.");
        return;
      }
      setOtpCode("");
      setOtpSentTo("");
      await refreshProfile();
      showToast("Phone number verified! You can now publish marketplace listings.");
    } catch {
      setPhoneError("Network error while confirming OTP.");
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleSubmitSellerVerification = async (e) => {
    e.preventDefault();
    setSellerError("");
    if (!user?.id) return;

    const cleanTrade = tradeName.trim();
    const cleanLoc = campusLocation.trim();
    const cleanDetails = details.trim();

    if (cleanTrade.length < 2) {
      setSellerError("Enter your business, store, or full name.");
      return;
    }
    if (cleanDetails.length < 15) {
      setSellerError("Briefly describe what you sell and how admins can verify you (at least 15 characters).");
      return;
    }

    // Explicitly block accidental submission of sensitive financial secrets
    if (/\b(bvn|atm\s*pin|cvv|card\s*number)\b/i.test(`${cleanTrade} ${cleanDetails}`)) {
      setSellerError(
        "Do not include BVN, ATM PINs, card numbers, or passwords. Only share public business or campus details."
      );
      return;
    }

    const composed = [
      `Seller / Store Name: ${cleanTrade}`,
      cleanLoc ? `Campus / Area: ${cleanLoc}` : null,
      profile?.phone_number ? `Phone: ${profile.phone_number}` : null,
      `Details: ${cleanDetails}`,
    ]
      .filter(Boolean)
      .join(" | ");

    setSubmittingSeller(true);
    const { data, error } = await submitVerificationRequest({
      userId: user.id,
      category: "Marketplace Seller",
      supportingInfo: composed,
    });
    setSubmittingSeller(false);

    if (error) {
      setSellerError(error);
      return;
    }

    if (data) {
      setRequests((prev) => [data, ...prev]);
      setTradeName("");
      setDetails("");
      setShowSellerForm(false);
      showToast("Seller verification request submitted for admin review.");
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {/* 1. Phone Verification / Seller Phone Number (Required before publishing) */}
      <section className="surface-panel space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldIcon className="h-4 w-4 text-brand-400" />
            <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-white">
              {smsConfigured === false ? "1. Seller Phone Number" : "1. Phone Verification (OTP)"}
            </h2>
          </div>
          {phoneVerified ? (
            <Badge variant="verified">Phone Verified</Badge>
          ) : smsConfigured === false && hasSavedPhone ? (
            <Badge variant="verified">Ready to Publish</Badge>
          ) : (
            <Badge variant="gold">Required to Publish</Badge>
          )}
        </div>

        {phoneVerified || (smsConfigured === false && hasSavedPhone && !editingPhone) ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-brand-500/25 bg-brand-600/10 px-3 py-2.5 text-xs text-brand-300">
            <div className="flex items-center gap-2">
              <CheckCircleIcon className="h-4 w-4 shrink-0" />
              <span>
                {phoneVerified ? "Verified phone:" : "Saved phone:"}{" "}
                <strong>{profile?.phone_number}</strong>. You can publish Marketplace listings.
              </span>
            </div>
            {!phoneVerified && (
              <button
                type="button"
                onClick={() => setEditingPhone(true)}
                className="shrink-0 text-[11px] font-semibold text-brand-300 underline hover:text-white"
              >
                Change
              </button>
            )}
          </div>
        ) : (
          <>
            <p className="text-xs leading-relaxed text-slate-300">
              {smsConfigured === false
                ? "Save your active Nigerian phone number before publishing listings on MOUAU Connect Marketplace."
                : "Sellers must confirm their phone number via SMS OTP before publishing listings on MOUAU Connect Marketplace."}
            </p>

            {!otpSentTo ? (
              <form onSubmit={handleSendOtp} className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="e.g. 08012345678"
                  aria-label="Nigerian phone number"
                  className={`${INPUT_CLASS} flex-1 py-2 text-xs`}
                />
                <button
                  type="submit"
                  disabled={sendingOtp}
                  className="btn-primary shrink-0 px-4 py-2"
                >
                  {sendingOtp
                    ? smsConfigured === false
                      ? "Saving…"
                      : "Sending…"
                    : smsConfigured === false
                    ? "Save Phone"
                    : "Send OTP"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirmOtp} className="space-y-2">
                <p className="text-[11px] text-slate-400">
                  Enter the 6-digit code sent to <strong className="text-white">{otpSentTo}</strong>:
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="6-digit OTP"
                    aria-label="6-digit OTP code"
                    className={`${INPUT_CLASS} flex-1 py-2 text-xs tracking-widest`}
                  />
                  <button
                    type="submit"
                    disabled={verifyingOtp || otpCode.length !== 6}
                    className="btn-primary shrink-0 px-4 py-2"
                  >
                    {verifyingOtp ? "Checking…" : "Confirm"}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOtpSentTo("");
                    setOtpCode("");
                    setPhoneError("");
                  }}
                  className="text-[11px] font-medium text-brand-400 hover:underline"
                >
                  Change number or resend code
                </button>
              </form>
            )}

            {phoneError && (
              <div
                role="alert"
                className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-[11px] ${
                  providerMissing
                    ? "border-amber-500/30 bg-amber-500/10 text-amber-200"
                    : "border-rose-500/30 bg-rose-500/10 text-rose-300"
                }`}
              >
                <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{phoneError}</span>
              </div>
            )}
          </>
        )}
      </section>

      {/* 2. Marketplace Seller Verification (Admin Approved — Distinct from Phone OTP) */}
      <section className="surface-panel space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircleIcon className="h-4 w-4 text-brand-400" />
            <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-white">
              2. Marketplace Seller Verification
            </h2>
          </div>
          {sellerApproved ? (
            <Badge variant="verified">Verified Marketplace Seller</Badge>
          ) : latestRequest?.status === "pending" || latestRequest?.status === "under_review" ? (
            <Badge variant="gold">
              {latestRequest.status === "under_review" ? "Under Review" : "Pending Review"}
            </Badge>
          ) : latestRequest?.status === "rejected" ? (
            <Badge variant="danger">Rejected</Badge>
          ) : (
            <Badge variant="subtle">Seller Trust</Badge>
          )}
        </div>

        {sellerApproved ? (
          <div className="flex items-center gap-2 rounded-xl border border-brand-500/25 bg-brand-600/10 px-3 py-2.5 text-xs text-brand-300">
            <CheckCircleIcon className="h-4 w-4 shrink-0" />
            <span>
              {hasProfileBadge
                ? "Your seller account is approved for Marketplace and has an active Verification Badge."
                : "Your seller account is verified for Marketplace listings. Platform Verification Badges are reviewed separately by admins."}
            </span>
          </div>
        ) : (
          <>
            <p className="text-xs leading-relaxed text-slate-300">
              Apply for admin-reviewed <strong>Marketplace Seller</strong> verification to
              build buyer trust. Note: Marketplace approval does not automatically include a profile Verification Badge. Never share BVN, ATM PINs, or passwords.
            </p>

            {latestRequest && (
              <div className="rounded-xl border border-white/[0.08] bg-forest-950/60 p-3 text-[11px] text-slate-300">
                <p className="font-semibold text-white">
                  Latest request ({latestRequest.category}):{" "}
                  <span className="uppercase">{latestRequest.status.replace("_", " ")}</span>
                </p>
                {latestRequest.reviewer_notes && (
                  <p className="mt-1 text-amber-300">
                    Admin note: {latestRequest.reviewer_notes}
                  </p>
                )}
              </div>
            )}

            {!hasActivePending && !showSellerForm && (
              <button
                type="button"
                onClick={() => setShowSellerForm(true)}
                className="btn-secondary w-full py-2"
              >
                {latestRequest?.status === "rejected"
                  ? "Submit New Seller Verification Request"
                  : "Request Seller Verification"}
              </button>
            )}

            {showSellerForm && (
              <form onSubmit={handleSubmitSellerVerification} className="space-y-2.5">
                <input
                  type="text"
                  value={tradeName}
                  onChange={(e) => setTradeName(e.target.value)}
                  placeholder="Business / Store name or Full Name *"
                  className={`${INPUT_CLASS} py-2 text-xs`}
                />
                <input
                  type="text"
                  value={campusLocation}
                  onChange={(e) => setCampusLocation(e.target.value)}
                  placeholder="Campus department / Umudike area"
                  className={`${INPUT_CLASS} py-2 text-xs`}
                />
                <textarea
                  rows={2}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="What do you sell and how can admins verify your campus/business presence? (No BVN/PINs)"
                  className={`${INPUT_CLASS} py-2 text-xs`}
                />
                {sellerError && (
                  <p role="alert" className="text-[11px] text-rose-300">
                    {sellerError}
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowSellerForm(false);
                      setSellerError("");
                    }}
                    className="btn-ghost py-1.5"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingSeller}
                    className="btn-primary py-1.5"
                  >
                    {submittingSeller ? "Submitting…" : "Submit for Admin Review"}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </section>
    </div>
  );
}
