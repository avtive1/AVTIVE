import { NextRequest, NextResponse } from "next/server";
import { getUserNotifications } from "@/features/dashboard/integrations.queries";
import {
  getOwnedConnectionById,
  getUserConnectionsAndMetrics,
} from "@/features/leads/leads.queries";
import { resolveActiveWorkspaceContext } from "@/features/workspaces/workspaces.queries";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

/**
 * Authenticated live-sync endpoint for incoming connections, custom Lead Capture fields,
 * period metrics, and user notifications (`GET /api/dashboard/incoming`).
 * Strictly uses the caller's SSR Supabase session and RLS policies.
 */
export async function GET(request: NextRequest) {
  if (!isPublicSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase backend is not configured." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const url = new URL(request.url);
  const notificationsOnly = url.searchParams.get("notificationsOnly") === "1";

  if (notificationsOnly) {
    const notifications = await getUserNotifications(user.id);
    return NextResponse.json(
      { notifications },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  const requestedConnectionId =
    url.searchParams.get("connectionId")?.trim() || null;

  const workspaceCtx = await resolveActiveWorkspaceContext(user.id);
  const [{ connections, metrics, tablesReady }, notifications] =
    await Promise.all([
      getUserConnectionsAndMetrics(user.id, workspaceCtx.workspaceId),
      getUserNotifications(user.id),
    ]);

  let focusedConnection = null;
  if (
    requestedConnectionId &&
    !connections.some((conn) => conn.id === requestedConnectionId)
  ) {
    focusedConnection = await getOwnedConnectionById(
      user.id,
      requestedConnectionId
    );
  }

  return NextResponse.json(
    {
      activeWorkspaceId: workspaceCtx.workspaceId,
      connections,
      connectionMetrics: metrics,
      connectionsTableReady: tablesReady,
      notifications,
      focusedConnection,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
