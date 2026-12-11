"use client";

import { useState } from "react";
import { getJobResumeSignedUrl } from "@/lib/data/workflowsClient";

/**
 * Requests a short-lived signed URL for a private CV in job-resumes storage
 * and opens it in a new tab. Only succeeds for the applicant or job owner.
 */
export function SecureCvButton({
  application,
  label = "View CV ↗",
  className = "btn-secondary border-brand-500/35 px-3 py-1.5 text-[11px] text-brand-300",
  onError = null,
}) {
  const [opening, setOpening] = useState(false);

  if (!application?.cv_path && !application?.cv_url) return null;

  const handleOpen = async () => {
    setOpening(true);
    const { url, error } = await getJobResumeSignedUrl(application);
    setOpening(false);

    if (error || !url) {
      if (typeof onError === "function") {
        onError(error || "Unable to open CV.");
      }
      return;
    }

    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <button
      type="button"
      disabled={opening}
      onClick={handleOpen}
      className={className}
    >
      {opening ? "Opening CV…" : label}
    </button>
  );
}
