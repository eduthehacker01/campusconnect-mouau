import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { requireAuthenticatedUser } from "@/lib/server/adminAuth";
import { getServiceClient } from "@/lib/server/datingPayments";
import { validateUsername } from "@/lib/utils/auth";

export async function POST(request) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const service = getServiceClient();
  if (!service) {
    return NextResponse.json(
      { error: "Service configuration unavailable." },
      { status: 503 }
    );
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const usernameCheck = validateUsername(body?.username || "");
  if (!usernameCheck.valid) {
    return NextResponse.json(
      { error: usernameCheck.error || "Invalid username." },
      { status: 400 }
    );
  }
  const nextUsername = usernameCheck.value;
  const nextFullName = String(body?.full_name || "").trim();

  const { data: currentProfile, error: profErr } = await service
    .from("profiles")
    .select("id, username, full_name, account_status")
    .eq("id", auth.user.id)
    .maybeSingle();

  if (profErr || !currentProfile) {
    return NextResponse.json(
      { error: "Could not load your current profile." },
      { status: 400 }
    );
  }

  if (String(currentProfile.account_status || "active").toLowerCase() !== "active") {
    return NextResponse.json(
      { error: "Account status does not permit username changes." },
      { status: 403 }
    );
  }

  const { data: clash } = await service
    .from("profiles")
    .select("id")
    .ilike("username", nextUsername)
    .neq("id", auth.user.id)
    .maybeSingle();

  if (clash?.id) {
    return NextResponse.json(
      { error: "That username is already taken. Please choose another." },
      { status: 409 }
    );
  }

  const oldUsername = String(currentProfile.username || "").trim().toLowerCase();
  if (oldUsername === nextUsername) {
    return NextResponse.json({ ok: true, username: nextUsername, migratedFollowers: 0 });
  }

  const { error: updateErr } = await service
    .from("profiles")
    .update({
      username: nextUsername,
      updated_at: new Date().toISOString(),
    })
    .eq("id", auth.user.id);

  if (updateErr) {
    return NextResponse.json(
      { error: updateErr.message || "Could not update username." },
      { status: 400 }
    );
  }

  let migratedCount = 0;
  if (oldUsername) {
    // Migrate existing followers safely without hitting (follower_id, lower(target_username)) uniqueness conflicts
    const [oldFollowsRes, existingNewFollowsRes] = await Promise.all([
      service
        .from("user_follows")
        .select("id, follower_id")
        .ilike("target_username", oldUsername),
      service
        .from("user_follows")
        .select("follower_id")
        .ilike("target_username", nextUsername),
    ]);

    const oldRows = Array.isArray(oldFollowsRes?.data) ? oldFollowsRes.data : [];
    const alreadyFollowingNew = new Set(
      (Array.isArray(existingNewFollowsRes?.data) ? existingNewFollowsRes.data : [])
        .map((r) => r.follower_id)
        .filter(Boolean)
    );

    const duplicateIds = [];
    const updateIds = [];
    for (const row of oldRows) {
      if (!row?.id) continue;
      if (row.follower_id && alreadyFollowingNew.has(row.follower_id)) {
        duplicateIds.push(row.id);
      } else {
        updateIds.push(row.id);
      }
    }

    if (duplicateIds.length > 0) {
      await service.from("user_follows").delete().in("id", duplicateIds);
    }

    if (updateIds.length > 0) {
      const followPatch = { target_username: nextUsername };
      if (nextFullName || currentProfile.full_name) {
        followPatch.target_name = nextFullName || currentProfile.full_name;
      }
      const { error: migErr } = await service
        .from("user_follows")
        .update(followPatch)
        .in("id", updateIds);
      if (!migErr) migratedCount = updateIds.length;
    }

    await Promise.all([
      service
        .from("blog_articles")
        .update({ author_username: nextUsername })
        .eq("author_id", auth.user.id),
      service
        .from("marketplace_listings")
        .update({ seller_username: nextUsername })
        .eq("seller_id", auth.user.id),
    ]);
  }

  try {
    revalidateTag("public-profiles");
    revalidatePath("/people");
    revalidatePath("/search");
    if (oldUsername) revalidatePath(`/people/${oldUsername}`);
    revalidatePath(`/people/${nextUsername}`);
  } catch {
    // Non-blocking cache invalidation
  }

  return NextResponse.json({
    ok: true,
    username: nextUsername,
    migratedFollowers: migratedCount,
  });
}
