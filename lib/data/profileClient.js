import { getSupabaseBrowserClient } from "@/lib/supabase/client";

const MAX_IMAGE_BYTES = 3 * 1024 * 1024; // 3MB
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export async function checkUsernameAvailability(username, currentUserId = null) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { available: true, error: null };

  try {
    if (currentUserId) {
      const { data: existing } = await supabase
        .from("profiles")
        .select("id")
        .ilike("username", username)
        .maybeSingle();
      if (existing && existing.id === currentUserId) {
        return { available: true, error: null };
      }
    }

    const { data, error } = await supabase.rpc("is_username_available", {
      candidate: username,
    });
    if (error) {
      // Fallback if RPC isn't migrated yet: check public_profiles view
      const { data: pub } = await supabase
        .from("public_profiles")
        .select("id")
        .ilike("username", username)
        .maybeSingle();
      if (pub && pub.id !== currentUserId) {
        return { available: false, error: null };
      }
      return { available: true, error: null };
    }
    return { available: Boolean(data), error: null };
  } catch (err) {
    return { available: true, error: err?.message || null };
  }
}

export async function fetchOwnProfile(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (error) return null;
  return data;
}

export async function logAccountActivity(userId, eventType, description, metadata = {}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return;

  try {
    await supabase.from("account_activities").insert({
      user_id: userId,
      event_type: eventType,
      description,
      metadata,
    });
  } catch {
    // Non-blocking if activity table is not yet migrated
  }
}

export async function fetchAccountActivities(userId, limit = 25) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return [];

  try {
    const { data, error } = await supabase
      .from("account_activities")
      .select("*")
      .eq("user_id", userId)
      .neq("event_type", "dating_profile_view")
      .neq("event_type", "dating_profile_view_token")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error || !Array.isArray(data)) return [];
    return data;
  } catch {
    return [];
  }
}

export async function uploadProfileImage(userId, file, bucket = "avatars") {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { url: null, error: "Storage service is not configured." };
  if (!userId || !file) return { url: null, error: "Invalid image upload request." };

  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return { url: null, error: "Please upload a JPG, PNG, or WebP image." };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { url: null, error: "Image must be smaller than 3MB." };
  }

  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const filePath = `${userId}/${unique}.${ext || "jpg"}`;

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(filePath, file, { upsert: true, contentType: file.type });

  if (uploadError) {
    return { url: null, error: uploadError.message };
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(filePath);
  return { url: data?.publicUrl || null, error: null };
}

export const VERIFICATION_CATEGORIES = [
  "Marketplace Seller",
  "MOUAU Student",
  "MOUAU Graduate/Alumni",
  "Business Owner",
  "Service Provider",
  "General Community Member",
];

export async function fetchVerificationRequests(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return [];

  try {
    const { data, error } = await supabase
      .from("verification_requests")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(5);
    if (error || !Array.isArray(data)) return [];
    return data;
  } catch {
    return [];
  }
}

export async function uploadVerificationDocument({ userId, file, kind = "id" }) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !file) {
    return { path: null, error: "Invalid verification file upload." };
  }

  const MAX_VERIF_BYTES = 5 * 1024 * 1024;
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return { path: null, error: "Upload a JPG, PNG, or WEBP image." };
  }
  if (file.size > MAX_VERIF_BYTES) {
    return { path: null, error: "Image must be 5MB or smaller." };
  }

  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const safeKind = kind === "face" ? "face" : "id";
  const filePath = `${userId}/${safeKind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from("verification-docs")
    .upload(filePath, file, { upsert: false, contentType: file.type });

  if (uploadError) {
    return { path: null, error: uploadError.message || "Could not upload verification image." };
  }
  return { path: filePath, error: null };
}

export async function submitVerificationRequest({
  userId,
  category,
  supportingInfo,
  applicantType = null,
  idDocumentType = null,
  idDocumentPath = null,
  facePhotoPath = null,
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) {
    return { data: null, error: "Authentication service is not configured." };
  }

  const cleanInfo = String(supportingInfo || "").trim();
  if (cleanInfo.length < 10) {
    return {
      data: null,
      error: "Please provide at least 10 characters of verification details.",
    };
  }

  const payload = {
    user_id: userId,
    category,
    supporting_info: cleanInfo,
    status: "pending",
  };
  if (applicantType) payload.applicant_type = applicantType;
  if (idDocumentType) payload.id_document_type = idDocumentType;
  if (idDocumentPath) payload.id_document_path = idDocumentPath;
  if (facePhotoPath) payload.face_photo_path = facePhotoPath;

  const { data, error } = await supabase
    .from("verification_requests")
    .insert(payload)
    .select("*")
    .single();

  if (error) {
    return { data: null, error: error.message };
  }

  await logAccountActivity(
    userId,
    "verification_requested",
    `Submitted ${applicantType === "student" ? "Student" : applicantType === "non_student" ? "Non-Student" : ""} verification request (${category}${idDocumentType ? ` · ${idDocumentType}` : ""})`.trim()
  );
  return { data, error: null };
}

export async function fetchPendingDeletionRequest(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) return null;

  try {
    const { data, error } = await supabase
      .from("account_deletion_requests")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "pending")
      .order("requested_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) return null;
    return data || null;
  } catch {
    return null;
  }
}

export async function submitDeletionRequest({ userId, reason = "" }) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) {
    return { data: null, error: "Authentication service is not configured." };
  }

  const { data, error } = await supabase
    .from("account_deletion_requests")
    .insert({
      user_id: userId,
      reason: String(reason || "").trim().slice(0, 500) || null,
      status: "pending",
    })
    .select("*")
    .single();

  if (error) {
    return { data: null, error: error.message };
  }

  await logAccountActivity(
    userId,
    "deletion_requested",
    "Submitted account deletion request"
  );
  return { data, error: null };
}

export async function cancelDeletionRequest({ userId, requestId }) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId || !requestId) {
    return { error: "Invalid request." };
  }

  const { error } = await supabase
    .from("account_deletion_requests")
    .update({ status: "cancelled" })
    .eq("id", requestId)
    .eq("user_id", userId)
    .eq("status", "pending");

  if (error) return { error: error.message };

  await logAccountActivity(
    userId,
    "deletion_cancelled",
    "Cancelled pending account deletion request"
  );
  return { error: null };
}

export async function fetchDashboardSummaryCounts(userId) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !userId) {
    return { savedCount: 0, listingsCount: 0, unreadNotifications: 0 };
  }

  const safeCount = async (fn) => {
    try {
      const { count, error } = await fn();
      return error || typeof count !== "number" ? 0 : count;
    } catch {
      return 0;
    }
  };

  const [savedCount, listingsCount, unreadNotifications] = await Promise.all([
    safeCount(() =>
      supabase
        .from("saved_items")
        .select("*", { count: "exact", head: true })
        .eq("user_id", userId)
    ),
    safeCount(() =>
      supabase
        .from("marketplace_listings")
        .select("*", { count: "exact", head: true })
        .eq("seller_id", userId)
    ),
    safeCount(() =>
      supabase
        .from("notifications")
        .select("*", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("is_read", false)
    ),
  ]);

  return { savedCount, listingsCount, unreadNotifications };
}
