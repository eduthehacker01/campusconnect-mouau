import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";

export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawSlug = typeof body?.slug === "string" ? body.slug.trim() : "";

    revalidateTag("jobs");
    revalidatePath("/jobs");
    revalidatePath("/");

    if (rawSlug && /^[a-z0-9-]+$/i.test(rawSlug)) {
      revalidatePath(`/jobs/${rawSlug}`);
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
