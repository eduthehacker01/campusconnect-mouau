import { NextResponse } from "next/server";
import {
  findProfileByUsernameServer,
  findProfilesByIdsOrUsernamesServer,
  searchActiveProfilesServer,
} from "@/lib/server/publicProfiles";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const mode = (searchParams.get("mode") || "search").trim().toLowerCase();

  if (mode === "search") {
    const q = (searchParams.get("q") || "").trim();
    const limit = Math.min(Math.max(Number(searchParams.get("limit")) || 8, 1), 20);
    if (q.replace(/^@+/, "").length < 2) {
      return NextResponse.json({ profiles: [] });
    }
    const items = await searchActiveProfilesServer(q, limit);
    return NextResponse.json({
      profiles: items.map((p) => ({
        id: p.id,
        full_name: p.full_name,
        username: p.username,
        avatar_url: p.avatar_url || null,
        department: p.department || null,
        is_verified: Boolean(p.is_verified),
        kyc_status: p.is_verified ? "approved" : "unverified",
        is_verified_blogger: Boolean(p.is_verified_blogger),
        is_public: p.is_public !== false,
      })),
    });
  }

  if (mode === "resolve") {
    const username = (searchParams.get("username") || "").trim();
    if (username) {
      const profile = await findProfileByUsernameServer(username);
      return NextResponse.json({
        profiles: profile
          ? [
              {
                id: profile.id,
                full_name: profile.full_name,
                username: profile.username,
                avatar_url: profile.avatar_url || null,
                is_verified: Boolean(profile.is_verified),
                is_verified_blogger: Boolean(profile.is_verified_blogger),
                is_public: profile.is_public !== false,
              },
            ]
          : [],
      });
    }

    const ids = (searchParams.get("ids") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const usernames = (searchParams.get("usernames") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const profiles = await findProfilesByIdsOrUsernamesServer({ ids, usernames });
    return NextResponse.json({
      profiles: profiles.map((p) => ({
        id: p.id,
        full_name: p.full_name,
        username: p.username,
        avatar_url: p.avatar_url || null,
        is_verified: Boolean(p.is_verified),
        is_verified_blogger: Boolean(p.is_verified_blogger),
        is_public: p.is_public !== false,
      })),
    });
  }

  return NextResponse.json({ error: "Unsupported lookup mode." }, { status: 400 });
}
