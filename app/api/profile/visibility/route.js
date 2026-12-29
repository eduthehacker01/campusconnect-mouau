import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { requireAuthenticatedUser } from "@/lib/server/adminAuth";
import { getServiceClient } from "@/lib/server/datingPayments";
import { createClient } from "@supabase/supabase-js";

function createUserTokenClient(token) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon || !token) return null;
  return createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

export async function POST(request) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (typeof body?.is_public !== "boolean") {
    return NextResponse.json(
      { error: "is_public must be a boolean." },
      { status: 400 }
    );
  }

  const nextPublic = body.is_public;
  const db = getServiceClient() || createUserTokenClient(auth.token);
  if (!db) {
    return NextResponse.json(
      { error: "Database connection unavailable." },
      { status: 503 }
    );
  }

  const { data: currentProfile } = await db
    .from("profiles")
    .select("account_status, username")
    .eq("id", auth.user.id)
    .maybeSingle();

  const status = String(currentProfile?.account_status || "active").toLowerCase();
  if (status !== "active") {
    return NextResponse.json(
      { error: "Account status does not permit changing profile visibility." },
      { status: 403 }
    );
  }

  const { error: updateErr } = await db
    .from("profiles")
    .update({
      is_public: nextPublic,
      updated_at: new Date().toISOString(),
    })
    .eq("id", auth.user.id);

  if (updateErr) {
    return NextResponse.json(
      { error: updateErr.message || "Could not update visibility." },
      { status: 400 }
    );
  }

  if (!body?.skip_log) {
    try {
      await db.from("account_activities").insert({
        user_id: auth.user.id,
        event_type: "preferences_updated",
        description: `Set profile visibility to ${nextPublic ? "Public" : "Private"}`,
        metadata: { is_public: nextPublic },
      });
    } catch {
      // Non-blocking audit insert
    }
  }

  try {
    revalidateTag("public-profiles");
    revalidatePath("/people");
    revalidatePath("/search");
    if (currentProfile?.username) {
      revalidatePath(`/people/${currentProfile.username}`);
    }
  } catch {
    // Best-effort cache invalidation
  }

  return NextResponse.json({ ok: true, is_public: nextPublic });
}
