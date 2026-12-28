import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { getServiceClient } from "@/lib/server/datingPayments";
import {
  fetchDatingProfileViews,
  recordDatingProfileView,
} from "@/lib/server/datingViews";

export const dynamic = "force-dynamic";

async function authenticateViewer(request) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return { error: "Please log in first.", status: 401 };

  const anon = getSupabaseServerClient();
  if (!anon) return { error: "Auth service not configured.", status: 503 };

  const { data, error } = await anon.auth.getUser(token);
  if (error || !data?.user) {
    return { error: "Your session has expired. Log in again.", status: 401 };
  }
  return { user: data.user };
}

export async function GET(request) {
  const auth = await authenticateViewer(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const service = getServiceClient();
  if (!service) {
    return NextResponse.json({ error: "Service unavailable." }, { status: 503 });
  }

  const { views, error } = await fetchDatingProfileViews(service, auth.user.id);
  if (error) {
    return NextResponse.json({ error }, { status: 500 });
  }

  return NextResponse.json({ views });
}

export async function POST(request) {
  const auth = await authenticateViewer(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const service = getServiceClient();
  if (!service) {
    return NextResponse.json({ error: "Service unavailable." }, { status: 503 });
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const result = await recordDatingProfileView(service, {
    viewerId: auth.user.id,
    viewedId: typeof body.viewedId === "string" ? body.viewedId.trim() : "",
    visitId: typeof body.visitId === "string" ? body.visitId : "",
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error || "Could not record profile view." },
      { status: result.status || 400 }
    );
  }

  return NextResponse.json(result);
}
