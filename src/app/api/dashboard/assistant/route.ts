import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserConnectionsAndMetrics } from "@/features/leads/leads.queries";
import { getFullUserProfile } from "@/features/profile/profile.queries";
import { getActiveAccountSuspension } from "@/features/auth/auth.queries";
import { hasModulePermission } from "@/features/workspaces/permissions";
import { resolveActiveWorkspaceContext } from "@/features/workspaces/workspaces.queries";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { generateAvtiveAssistantReply } from "@/lib/providers/ai";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const assistantRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Please enter a question for the Avtive assistant.")
    .max(4000, "Message must be 4,000 characters or fewer."),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(12000),
      })
    )
    .max(16)
    .default([]),
});

/**
 * Authenticated Avtive AI Assistant endpoint (`POST /api/dashboard/assistant`).
 * Supports general assistance and Avtive productivity grounded strictly in the
 * authenticated user's own active workspace records via RLS.
 */
export async function POST(request: NextRequest) {
  if (!isPublicSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase backend is not configured." },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Please sign in to use the Avtive assistant." },
      { status: 401 }
    );
  }
  const suspension = await getActiveAccountSuspension(user.id);
  if (suspension.suspended) {
    return NextResponse.json(
      { error: "Your account is currently suspended." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = assistantRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid message payload." },
      { status: 400 }
    );
  }

  const profile = await getFullUserProfile();
  const activeWs = profile.activeWorkspace;
  const wsCtx =
    activeWs && !activeWs.isPersonal && activeWs.role === "viewer"
      ? await resolveActiveWorkspaceContext(user.id)
      : null;
  if (
    activeWs &&
    !activeWs.isPersonal &&
    !hasModulePermission({
      role: activeWs.role,
      isPersonal: activeWs.isPersonal,
      module: "ai_assistant",
      action: "use_ai",
      moduleOverrides: activeWs.modulePermissions,
      viewerShares: wsCtx?.viewerShares,
    })
  ) {
    return NextResponse.json(
      {
        error:
          "You do not have AI Assistant permission in this workspace. Ask a Workspace Owner or Admin to grant access.",
      },
      { status: 403 }
    );
  }

  const scopedWorkspaceId =
    activeWs && !activeWs.isPersonal ? activeWs.id : null;
  const activeRole = activeWs && !activeWs.isPersonal ? activeWs.role : "owner";
  const activeDepartment =
    activeWs && !activeWs.isPersonal
      ? (activeWs.departmentName ?? "").trim().toLowerCase()
      : "";
  const isViewer = activeRole === "viewer";
  const viewerShares = wsCtx?.viewerShares ?? [];

  const isRowAllowedForRole = (
    rowUserId: string | null | undefined,
    rowDepartment: string | null | undefined,
    moduleKey: "contacts" | "smart_notes" | "follow_ups",
    rowId?: string | null
  ): boolean => {
    if (!scopedWorkspaceId) return true;
    if (activeRole === "owner" || activeRole === "admin") return true;
    if (activeRole === "member") return rowUserId === user.id;
    if (activeRole === "manager") {
      if (rowUserId === user.id) return true;
      const rowDept = (rowDepartment ?? "").trim().toLowerCase();
      return Boolean(activeDepartment && rowDept && rowDept === activeDepartment);
    }
    if (isViewer) {
      return viewerShares.some(
        (share) =>
          share.moduleKey === moduleKey &&
          !share.revokedAt &&
          share.allowedActions.includes("view") &&
          (share.recordId === null || (rowId ? share.recordId === rowId : false))
      );
    }
    return false;
  };

  const safeRecentReminders = async () => {
    try {
      const baseQuery = supabase
        .from("reminders")
        .select("id, user_id, assigned_to_user_id, department_name, person_name, title, remind_at, reminder_type")
        .eq("status", "scheduled");

      const scopedQuery = scopedWorkspaceId
        ? baseQuery.eq("workspace_id", scopedWorkspaceId)
        : baseQuery
            .or(`user_id.eq.${user.id},assigned_to_user_id.eq.${user.id}`)
            .is("workspace_id", null);

      const { data } = await scopedQuery
        .order("remind_at", { ascending: true })
        .limit(20);
      const filtered = (data ?? []).filter((r) =>
        isRowAllowedForRole(
          r.assigned_to_user_id === user.id ? user.id : r.user_id,
          (r as { department_name?: string | null }).department_name ?? null,
          "follow_ups",
          r.id
        )
      );
      return {
        count: filtered.length,
        items: filtered.slice(0, 5).map((r) => ({
          personName: r.person_name,
          title: r.title ?? "",
          remindAt: r.remind_at,
          type: r.reminder_type,
        })),
      };
    } catch {
      return { count: 0, items: [] };
    }
  };

  const safeRecentNotes = async () => {
    try {
      const baseQuery = supabase
        .from("meeting_notes")
        .select("id, user_id, department_name, title, meeting_date, structured_notes");

      const scopedQuery = scopedWorkspaceId
        ? baseQuery.eq("workspace_id", scopedWorkspaceId)
        : baseQuery.eq("user_id", user.id).is("workspace_id", null);

      const { data } = await scopedQuery
        .order("meeting_date", { ascending: false })
        .limit(25);
      const filtered = (data ?? []).filter((n) =>
        isRowAllowedForRole(n.user_id, n.department_name, "smart_notes", n.id)
      );
      return {
        count: filtered.length,
        items: filtered.slice(0, 5).map((n) => {
          const sn =
            n.structured_notes &&
            typeof n.structured_notes === "object" &&
            !Array.isArray(n.structured_notes)
              ? (n.structured_notes as Record<string, unknown>)
              : {};
          const actionItems = Array.isArray(sn.actionItems)
            ? sn.actionItems
                .filter((a): a is string => typeof a === "string")
                .slice(0, 5)
            : [];
          return {
            title: n.title,
            date: n.meeting_date,
            summary: typeof sn.summary === "string" ? sn.summary.slice(0, 260) : "",
            actionItems,
          };
        }),
      };
    } catch {
      return { count: 0, items: [] };
    }
  };

  const safeWorkspaceCounts = async () => {
    try {
      const contactsBase = supabase
        .from("contacts")
        .select("id, user_id, department_name")
        .eq("is_disconnected", false)
        .limit(200);
      const commitsBase = supabase
        .from("ai_action_items")
        .select("id, user_id")
        .in("status", ["suggested", "confirmed"])
        .limit(200);

      const [contactsRes, commitsRes] = await Promise.all([
        scopedWorkspaceId
          ? contactsBase.eq("workspace_id", scopedWorkspaceId)
          : contactsBase.eq("user_id", user.id).is("workspace_id", null),
        scopedWorkspaceId
          ? commitsBase.eq("workspace_id", scopedWorkspaceId)
          : commitsBase.eq("user_id", user.id).is("workspace_id", null),
      ]);
      const allowedContacts = (contactsRes.data ?? []).filter((c) =>
        isRowAllowedForRole(c.user_id, c.department_name, "contacts", c.id)
      );
      const allowedCommits = (commitsRes.data ?? []).filter((c) =>
        isRowAllowedForRole(c.user_id, null, "follow_ups", c.id)
      );
      return {
        totalContacts: allowedContacts.length,
        openCommitments: allowedCommits.length,
      };
    } catch {
      return { totalContacts: 0, openCommitments: 0 };
    }
  };

  const [connectionsBundle, remindersSummary, notesSummary, workspaceCounts] =
    await Promise.all([
      getUserConnectionsAndMetrics(user.id, scopedWorkspaceId).catch(() => ({
        connections: [],
        metrics: { daily: 0, weekly: 0, monthly: 0 },
        tablesReady: false,
      })),
      safeRecentReminders(),
      safeRecentNotes(),
      safeWorkspaceCounts(),
    ]);

  const result = await generateAvtiveAssistantReply({
    message: parsed.data.message,
    history: parsed.data.history,
    userContext: {
      name: profile.card.name,
      title: profile.card.title,
      organization: profile.card.organization,
      about: profile.card.about ?? "",
      location: profile.card.location ?? "",
      workspaceName: profile.activeWorkspace?.name ?? profile.workspaceName,
      workspaceRole: profile.activeWorkspace?.role ?? "owner",
      workspacesCount: profile.workspaces?.length ?? 1,
      cardTheme: profile.card.vcardTheme ?? "basic-classic",
      isPublic: profile.card.isPublic ?? true,
      socialLinksCount: profile.card.socialLinks?.length ?? 0,
      skillsCount: profile.card.expertise?.skills?.length ?? 0,
      servicesCount: profile.card.expertise?.services?.length ?? 0,
      profileCompletionPercent: profile.profileCompletionPercent,
      publicSlug: profile.card.usernameSlug,
      entitledTier: profile.entitledTier,
      totalConnections: connectionsBundle.connections.length,
      totalContacts: workspaceCounts.totalContacts,
      pendingConnectionsCount: connectionsBundle.connections.filter(
        (c) => c.status === "pending"
      ).length,
      upcomingRemindersCount: remindersSummary.count,
      openCommitmentsCount: workspaceCounts.openCommitments,
      savedNotesCount: notesSummary.count,
      recentConnections: connectionsBundle.connections.slice(0, 5).map((c) => ({
        name: c.contactName,
        source: c.source,
        status: c.status,
        date: c.meetingAt,
      })),
      recentNotes: notesSummary.items,
      upcomingReminders: remindersSummary.items,
    },
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.error,
        unconfigured: result.unconfigured,
      },
      { status: result.unconfigured ? 503 : 502 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      provider: result.provider,
      reply: result.reply,
    },
    { status: 200 }
  );
}
