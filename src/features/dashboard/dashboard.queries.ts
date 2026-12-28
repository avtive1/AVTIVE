import { getUserConnectionsAndMetrics } from "@/features/leads/leads.queries";
import { getFullUserProfile } from "@/features/profile/profile.queries";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { isFeatureComingSoon } from "./v1-features";
import type {
  DashboardLinkedNoteSummary,
  DashboardOverview,
  DashboardScheduledReminderSummary,
} from "./dashboard.types";

/**
 * Loads authenticated individual user dashboard metrics, connections, notifications,
 * linked Smart Notes, scheduled reminders (including future dates), and card summary from Supabase.
 */
export async function getDashboardOverview(): Promise<DashboardOverview> {
  const profile = await getFullUserProfile();
  const scopedWorkspaceId = profile.activeWorkspace.isPersonal
    ? null
    : profile.activeWorkspace.id;

  const notifications = profile.notifications ?? [];

  let linkedNotes: DashboardLinkedNoteSummary[] = [];
  let scheduledReminders: DashboardScheduledReminderSummary[] = [];

  const connectionsPromise = getUserConnectionsAndMetrics(
    profile.userId,
    scopedWorkspaceId
  );

  // Skip querying Smart Notes and Auto-Reminder tables when paused in V1
  const loadNotes = !isFeatureComingSoon("smartNotes");
  const loadReminders = !isFeatureComingSoon("autoReminder");

  const supplementalPromise =
    isPublicSupabaseConfigured() && (loadNotes || loadReminders)
      ? (async () => {
          const supabase = await createClient();
          const notesBase = loadNotes
            ? supabase
                .from("meeting_notes")
                .select("id, connection_id, title, meeting_date, structured_notes")
                .order("meeting_date", { ascending: false })
                .limit(100)
            : null;
          const remBase = loadReminders
            ? supabase
                .from("reminders")
                .select(
                  "id, connection_id, title, person_name, remind_at, status, reminder_type"
                )
                .in("status", ["scheduled", "sent"])
                .order("remind_at", { ascending: true })
                .limit(100)
            : null;

          return Promise.all([
            notesBase
              ? scopedWorkspaceId
                ? notesBase.eq("workspace_id", scopedWorkspaceId)
                : notesBase.eq("user_id", profile.userId).is("workspace_id", null)
              : Promise.resolve({ data: null, error: null }),
            remBase
              ? scopedWorkspaceId
                ? remBase.eq("workspace_id", scopedWorkspaceId)
                : remBase
                    .or(
                      `user_id.eq.${profile.userId},assigned_to_user_id.eq.${profile.userId}`
                    )
                    .is("workspace_id", null)
              : Promise.resolve({ data: null, error: null }),
          ]);
        })()
      : Promise.resolve(null);

  const [{ connections, metrics, tablesReady }, supplemental] =
    await Promise.all([connectionsPromise, supplementalPromise]);

  if (supplemental) {
    const [notesRes, remRes] = supplemental;

    if (!notesRes.error && notesRes.data) {
      linkedNotes = notesRes.data.map((row) => {
        const structured =
          row.structured_notes && typeof row.structured_notes === "object"
            ? (row.structured_notes as Record<string, unknown>)
            : {};
        return {
          id: row.id,
          connectionId: row.connection_id,
          title: row.title,
          meetingDate: row.meeting_date,
          summary:
            typeof structured.summary === "string"
              ? structured.summary.trim()
              : "",
        };
      });
    }

    if (!remRes.error && remRes.data) {
      scheduledReminders = remRes.data.map((row) => ({
        id: row.id,
        connectionId: row.connection_id,
        title: row.title || `Follow up with ${row.person_name}`,
        dueAt: row.remind_at,
        status: row.status,
        reminderType: row.reminder_type,
      }));
    }
  }

  return {
    userId: profile.userId,
    email: profile.authEmail,
    fullName: profile.card.name,
    firstName: profile.firstName,
    initial: profile.initial,
    workspaceName: profile.workspaceName,
    activeWorkspace: profile.activeWorkspace,
    workspaces: profile.workspaces,
    workspacesReady: profile.workspacesReady,
    accountType: profile.accountType,
    title: profile.card.title,
    organization: profile.card.organization,
    about: profile.card.about,
    avatarUrl: profile.card.avatarUrl,
    publicSlug: profile.card.usernameSlug,
    vcardTheme: profile.card.vcardTheme,
    entitledTier: profile.entitledTier,
    onboardingCompleted: profile.onboardingCompleted,
    teamPromptCompleted: Boolean(profile.teamPromptCompleted),
    activeCardReady: profile.activeCardReady ?? profile.onboardingCompleted,
    isVerified: profile.card.isVerified,
    personalUserName: profile.personalUserName ?? profile.card.name,
    personalAvatarUrl: profile.personalAvatarUrl ?? profile.card.avatarUrl,
    personalProfileCompletionPercent:
      profile.personalProfileCompletionPercent ??
      profile.profileCompletionPercent,
    isPlatformAdmin: profile.isPlatformAdmin,
    profileCompletionPercent: profile.profileCompletionPercent,
    profileSetupSteps: profile.profileSetupSteps,
    nextIncompleteProfileHref: profile.nextIncompleteProfileHref,
    nextIncompleteProfileLabel: profile.nextIncompleteProfileLabel,
    connectionMetrics: metrics,
    connections,
    connectionsTableReady: tablesReady,
    notifications,
    linkedNotes,
    scheduledReminders,
  };
}
