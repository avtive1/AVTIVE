import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Disabled public connection response endpoint (`POST /api/public/connections/respond`).
 * Connection requests created through public Lead Capture must remain `pending`
 * until the authenticated profile owner explicitly accepts or rejects them from
 * the Avtive dashboard (`updateConnectionStatusAction`).
 */
export async function POST() {
  return NextResponse.json(
    {
      error:
        "Only the profile owner can accept or reject connection requests from their dashboard.",
    },
    { status: 403 }
  );
}
