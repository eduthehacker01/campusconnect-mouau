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
  const filePath = `${userId}/${Date.now()}.${ext || "jpg"}`;

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(filePath, file, { upsert: true, contentType: file.type });

  if (uploadError) {
    return { url: null, error: uploadError.message };
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(filePath);
  return { url: data?.publicUrl || null, error: null };
}
