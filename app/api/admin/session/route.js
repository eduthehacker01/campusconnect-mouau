import { NextResponse } from "next/server";
import {
  requireAuthenticatedUser,
  resolveAdminContext,
} from "@/lib/server/adminAuth";
import { ROLE_PERMISSIONS } from "@admin/constants/roles";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.error) {
    return NextResponse.json(
      { authorized: false, error: auth.error },
      { status: auth.status }
    );
  }

  const ctx = await resolveAdminContext(auth.user);
  if (!ctx.isAdmin || !ctx.role) {
    return NextResponse.json(
      {
        authorized: false,
        blockedStatus: ctx.blockedStatus || null,
        error: ctx.blockedStatus
          ? `Account is currently ${ctx.blockedStatus}.`
          : "Administrator access required.",
      },
      { status: 403 }
    );
  }

  return NextResponse.json({
    authorized: true,
    role: ctx.role,
    permissions: ROLE_PERMISSIONS[ctx.role] || [],
    provisionSource: ctx.provisionSource,
    admin: {
      id: auth.user.id,
      email: auth.user.email || "",
      full_name: ctx.profile?.full_name || "Administrator",
      username: ctx.profile?.username || "",
      avatar_url: ctx.profile?.avatar_url || null,
      account_status: ctx.profile?.account_status || "active",
    },
  });
}
