import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";

export const metadata = {
  title: "Set New Password",
  description: "Set a new password for your MOUAU Connect account.",
};

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="py-6 text-center text-xs text-slate-400">Loading…</div>}>
      <ResetPasswordForm />
    </Suspense>
  );
}
