"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { COLLEGES_MAP, COLLEGES } from "@/lib/constants/colleges";
import { INPUT_CLASS } from "@/lib/utils/format";
import {
  AlertIcon,
  ArrowRightIcon,
  BriefcaseIcon,
  GraduationCapIcon,
  PenLineIcon,
  ShoppingBagIcon,
  UploadIcon,
} from "@/components/ui/Icons";

const ACCOUNT_ROLES = [
  { key: "Student", label: "Student", desc: "MOUAU Umudike", Icon: GraduationCapIcon },
  { key: "Business", label: "Business", desc: "Vendor / Seller", Icon: ShoppingBagIcon },
  { key: "Employer", label: "Employer", desc: "Post Jobs", Icon: BriefcaseIcon },
  { key: "Blogger", label: "Blogger", desc: "Campus Media", Icon: PenLineIcon },
];

export function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useAuthGate();

  const nextUrl = searchParams.get("next") || "/";
  const safeNext = nextUrl.startsWith("/") ? nextUrl : "/";

  const [step, setStep] = useState(1);
  const [role, setRole] = useState("Student");
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    studentId: "",
    college: "CAERSE",
    department: COLLEGES_MAP.CAERSE[0],
    password: "",
    agreedTerms: true,
  });

  const [kycDocType, setKycDocType] = useState("MOUAU Student ID Card");
  const [kycFile, setKycFile] = useState(null);
  const [kycPreview, setKycPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const passwordStrength = useMemo(() => {
    const p = form.password || "";
    if (!p) return { score: 0, label: "Enter password", color: "bg-white/10" };
    let s = 0;
    if (p.length >= 6) s++;
    if (p.length >= 10) s++;
    if (/[A-Z]/.test(p) && /[0-9]/.test(p)) s++;
    if (/[^A-Za-z0-9]/.test(p)) s++;
    if (s <= 1) return { score: 25, label: "Weak", color: "bg-rose-500" };
    if (s === 2) return { score: 55, label: "Fair", color: "bg-amber-400" };
    if (s === 3) return { score: 80, label: "Good", color: "bg-emerald-400" };
    return { score: 100, label: "Strong", color: "bg-brand-500" };
  }, [form.password]);

  const update = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleKycFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please upload an image file (JPG or PNG).");
      return;
    }
    setKycFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      setKycPreview(reader.result);
      setError("");
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError("Authentication service is not configured.");
      return;
    }

    if (step === 1) {
      if (!form.fullName.trim()) return setError("Please enter your full name.");
      if (!form.email.trim() || !form.email.includes("@")) {
        return setError("Please enter a valid email address.");
      }
      if (role === "Student" && !form.studentId.trim()) {
        return setError("Please enter your Matric Number (e.g. MOUAU/21/12345).");
      }
      if (form.password.length < 6) {
        return setError("Password must be at least 6 characters.");
      }
      if (!form.agreedTerms) {
        return setError("Please agree to the community safety rules.");
      }

      setLoading(true);
      const cleanEmail = form.email.trim().toLowerCase();
      const { error: signUpErr } = await supabase.auth.signUp({
        email: cleanEmail,
        password: form.password,
        options: {
          data: {
            full_name: form.fullName.trim(),
            matric_number: form.studentId.trim().toUpperCase(),
            college: form.college,
            department: form.department,
            role,
          },
        },
      });
      setLoading(false);
      if (signUpErr) return setError(signUpErr.message);

      showToast("Account created! Complete your optional profile verification.");
      setStep(2);
      return;
    }

    if (step === 2) {
      setLoading(true);
      const {
        data: { user },
        error: userErr,
      } = await supabase.auth.getUser();
      if (userErr || !user) {
        setLoading(false);
        showToast("Account created! You can now log in.");
        router.push(`/login?next=${encodeURIComponent(safeNext)}`);
        return;
      }

      let publicKycUrl = null;
      if (kycFile) {
        const ext = (kycFile.name.split(".").pop() || "jpg").toLowerCase();
        const filePath = `${user.id}/${Date.now()}-kyc.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from("kyc-ids")
          .upload(filePath, kycFile, { upsert: true });
        if (uploadErr) {
          setLoading(false);
          return setError(`Upload error: ${uploadErr.message}`);
        }
        const { data: urlData } = supabase.storage
          .from("kyc-ids")
          .getPublicUrl(filePath);
        publicKycUrl = urlData?.publicUrl || null;
      }

      const { error: profErr } = await supabase.from("profiles").upsert(
        {
          id: user.id,
          full_name: form.fullName.trim(),
          email: user.email || form.email.trim().toLowerCase(),
          matric_number: form.studentId.trim().toUpperCase(),
          college: form.college,
          department: form.department,
          role,
          kyc_image_url: publicKycUrl,
          kyc_status: publicKycUrl ? "pending" : "unverified",
        },
        { onConflict: "id" }
      );
      setLoading(false);
      if (profErr) return setError(profErr.message);

      showToast("Account created! Welcome to MOUAU Connect.");
      router.push(safeNext);
    }
  };

  return (
    <div>
      <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
        {step === 1 && "Create Your Free Account"}
        {step === 2 && "Student Verification (KYC)"}
      </h1>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
        {step === 1 &&
          "Join MOUAU Connect to connect with sellers, apply for jobs, and join campus communities."}
        {step === 2 &&
          "Upload your Student ID Card or Course Form (optional for non-students)."}
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        {step === 1 && (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {ACCOUNT_ROLES.map(({ key, label, desc, Icon }) => {
                const selected = role === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setRole(key)}
                    className={`rounded-lg border p-2.5 text-left transition ${
                      selected
                        ? "border-brand-500/70 bg-brand-600/15 text-white ring-1 ring-inset ring-brand-500/30"
                        : "border-white/[0.08] bg-white/[0.02] text-slate-300 hover:border-white/20 hover:bg-white/[0.05]"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 ${
                        selected ? "text-brand-400" : "text-slate-400"
                      }`}
                    />
                    <p className="mt-2 text-xs font-semibold text-white">
                      {label}
                    </p>
                    <p className="text-[10px] text-slate-400">{desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Full Name
                </label>
                <input
                  name="fullName"
                  value={form.fullName}
                  onChange={update}
                  placeholder="e.g. Tobechi Okafor"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Email Address
                </label>
                <input
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={update}
                  placeholder="e.g. student@gmail.com"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            {role === "Student" && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Matric Number
                </label>
                <input
                  name="studentId"
                  value={form.studentId}
                  onChange={update}
                  placeholder="e.g. MOUAU/21/12345"
                  className={INPUT_CLASS}
                />
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  College / Institution
                </label>
                <select
                  name="college"
                  value={form.college}
                  onChange={(e) => {
                    const col = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      college: col,
                      department: COLLEGES_MAP[col]?.[0] || "",
                    }));
                  }}
                  className={INPUT_CLASS}
                >
                  {COLLEGES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Department / Category
                </label>
                <select
                  name="department"
                  value={form.department}
                  onChange={update}
                  className={INPUT_CLASS}
                >
                  {(COLLEGES_MAP[form.college] || []).map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Password
              </label>
              <div className="relative">
                <input
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={form.password}
                  onChange={update}
                  placeholder="Min. 6 characters"
                  className={`${INPUT_CLASS} pr-16`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:text-white"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              <div className="mt-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Password strength:</span>
                  <span className="font-medium text-slate-200">
                    {passwordStrength.label}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className={`h-full transition-all ${passwordStrength.color}`}
                    style={{ width: `${passwordStrength.score}%` }}
                  />
                </div>
              </div>
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-400">
              <input
                type="checkbox"
                checked={form.agreedTerms}
                onChange={(e) =>
                  setForm({ ...form, agreedTerms: e.target.checked })
                }
                className="mt-0.5 h-4 w-4 rounded accent-brand-600"
              />
              <span>
                I agree to the{" "}
                <strong className="font-medium text-slate-200">
                  MOUAU Connect Community Rules
                </strong>{" "}
                (no scams, honest listings, respect community privacy).
              </span>
            </label>
          </>
        )}

        {step === 2 && (
          <div className="space-y-4 rounded-xl border border-white/[0.08] bg-forest-950/70 p-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Verification Document Type
              </label>
              <select
                value={kycDocType}
                onChange={(e) => setKycDocType(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="MOUAU Student ID Card">MOUAU Student ID Card</option>
                <option value="Course Registration Form">Course Registration Form</option>
                <option value="MOUAU Admission Letter / School Fees Receipt">
                  MOUAU Admission Letter / School Fees Receipt
                </option>
              </select>
            </div>

            {kycPreview ? (
              <div className="overflow-hidden rounded-lg border border-brand-500/50">
                <img
                  src={kycPreview}
                  alt="Uploaded KYC preview"
                  className="h-40 w-full object-cover"
                />
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-white/[0.16] bg-white/[0.02] px-4 py-7 text-center transition hover:border-brand-500/60 hover:bg-white/[0.04]">
                <UploadIcon className="h-5 w-5 text-brand-400" />
                <span className="text-xs font-medium text-slate-200">
                  Upload ID Card or Course Form (JPG / PNG)
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleKycFile}
                  className="sr-only"
                />
              </label>
            )}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-300"
          >
            <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="btn-primary w-full py-2.5 text-sm"
        >
          <span>
            {loading
              ? "Processing…"
              : step === 1
              ? "Create Account & Continue"
              : "Finish Creating Account"}
          </span>
          {!loading && <ArrowRightIcon className="h-4 w-4" />}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-slate-400">
        Already have an account?{" "}
        <Link
          href={`/login?next=${encodeURIComponent(safeNext)}`}
          className="font-semibold text-brand-400 transition hover:text-brand-300 hover:underline"
        >
          Log In
        </Link>
      </p>
    </div>
  );
}
