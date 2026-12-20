import { getFullUserProfile } from "@/features/profile/profile.queries";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import { getUserConnectionsAndMetrics } from "@/features/leads/leads.queries";
import type { ConnectionRecord } from "@/features/leads/leads.types";
import {
  getConfiguredOAuthProviders,
  isServerSupabaseAdminConfigured,
} from "@/lib/env";
import { resolveRequestSiteUrl } from "@/lib/site-url";
import {
  getAiProviderStatus,
  type AiProviderStatus,
  type StructuredMeetingNotes,
} from "@/lib/providers/ai";
import {
  getOtterProviderStatus,
  type OtterProviderStatus,
} from "@/lib/providers/otter";
import { isTokenEncryptionConfigured } from "@/lib/security/token-crypto";
import { createClient } from "@/lib/supabase/server";
import {
  LINKED_PLATFORM_CATALOG,
  type LinkedAccountDisplay,
  type LinkedPlatformId,
  type MeetingNoteRecord,
  type MeetingRecordingRecord,
  type NotificationRecord,
  type ReminderRecord,
} from "./integrations.types";

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    error.message?.includes("schema cache") === true
  );
}

function parseStructuredNotes(
  raw: unknown,
  extras?: {
    aiPeople?: unknown;
    aiOpportunities?: unknown;
    aiFollowUpSuggestions?: unknown;
  }
): StructuredMeetingNotes {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const list = (val: unknown) =>
    Array.isArray(val)
      ? val.map((v) => (typeof v === "string" ? v.trim() : "")).filter(Boolean)
      : [];
  const rawPeople = Array.isArray(extras?.aiPeople)
    ? extras?.aiPeople
    : Array.isArray(obj.people)
      ? obj.people
      : [];
  const people = rawPeople
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === "object"))
    .map((p) => ({
      name: typeof p.name === "string" ? p.name.trim() : "",
      role: typeof p.role === "string" && p.role.trim() ? p.role.trim() : undefined,
      contact:
        typeof p.contact === "string" && p.contact.trim()
          ? p.contact.trim()
          : undefined,
    }))
    .filter((p) => p.name);

  return {
    summary: typeof obj.summary === "string" ? obj.summary : "",
    keyPoints: list(obj.keyPoints),
    actionItems: list(obj.actionItems),
    decisions: list(obj.decisions),
    followUpQuestions: list(obj.followUpQuestions),
    people,
    opportunities: list(extras?.aiOpportunities ?? obj.opportunities),
    followUpSuggestions: list(
      extras?.aiFollowUpSuggestions ?? obj.followUpSuggestions
    ),
  };
}

export async function resolvePublicProfileUrl(slug: string): Promise<string> {
  const siteUrl = await resolveRequestSiteUrl();
  return `${siteUrl}/p/${encodeURIComponent(slug)}`;
}

export async function getUserNotifications(
  userId: string
): Promise<NotificationRecord[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .select("id, type, title, body, connection_id, read_at, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error || !data) {
    return [];
  }

  return data.map((row) => ({
    id: row.id,
    type: row.type as NotificationRecord["type"],
    title: row.title,
    body: row.body,
    connectionId: row.connection_id,
    readAt: row.read_at,
    createdAt: row.created_at,
  }));
}

export async function getSmartNotesBundle(): Promise<{
  profile: UserProfileBundle;
  notes: MeetingNoteRecord[];
  recordings: MeetingRecordingRecord[];
  connections: ConnectionRecord[];
  aiStatus: AiProviderStatus;
  otterStatus: OtterProviderStatus;
  tablesReady: boolean;
  notifications: NotificationRecord[];
}> {
  const profile = await getFullUserProfile();
  const supabase = await createClient();
  const scopedWorkspaceId = profile.activeWorkspace.isPersonal
    ? null
    : profile.activeWorkspace.id;

  const baseNotesQuery = supabase
    .from("meeting_notes")
    .select(
      "id, connection_id, title, meeting_date, raw_input, structured_notes, ai_people, ai_opportunities, ai_follow_up_suggestions, provider_used, created_at, updated_at"
    );

  const notesPromise = (
    scopedWorkspaceId
      ? baseNotesQuery.eq("workspace_id", scopedWorkspaceId)
      : baseNotesQuery.eq("user_id", profile.userId).is("workspace_id", null)
  )
    .order("meeting_date", { ascending: false })
    .limit(50);

  const baseRecsQuery = supabase
    .from("meeting_recordings")
    .select(
      "id, mime_type, file_size_bytes, duration_seconds, consent_confirmed_at, status, retention_expires_at, transcript, created_at"
    );

  const recsPromise = (
    scopedWorkspaceId
      ? baseRecsQuery.eq("workspace_id", scopedWorkspaceId)
      : baseRecsQuery.eq("user_id", profile.userId).is("workspace_id", null)
  )
    .order("created_at", { ascending: false })
    .limit(20);

  const [notesRes, recsRes, connectionsBundle, notifications] = await Promise.all([
    notesPromise,
    recsPromise,
    getUserConnectionsAndMetrics(profile.userId, scopedWorkspaceId),
    getUserNotifications(profile.userId),
  ]);

  let notesData: Array<{
    id: string;
    connection_id: string | null;
    title: string;
    meeting_date: string;
    raw_input: string;
    structured_notes: unknown;
    ai_people?: unknown;
    ai_opportunities?: unknown;
    ai_follow_up_suggestions?: unknown;
    provider_used: string | null;
    created_at: string;
    updated_at: string;
  }> | null = notesRes.data;
  let notesError = notesRes.error;

  if (
    notesError &&
    (notesError.code === "42703" ||
      notesError.message?.includes("workspace_id") ||
      notesError.message?.includes("ai_people"))
  ) {
    if (scopedWorkspaceId) {
      notesData = [];
      notesError = null;
    } else {
      const legacyNotes = await supabase
        .from("meeting_notes")
        .select(
          "id, connection_id, title, meeting_date, raw_input, structured_notes, provider_used, created_at, updated_at"
        )
        .eq("user_id", profile.userId)
        .order("meeting_date", { ascending: false })
        .limit(50);
      notesData = legacyNotes.data;
      notesError = legacyNotes.error;
    }
  }

  const connectionNameById = new Map(
    connectionsBundle.connections.map((c) => [c.id, c.contactName])
  );

  const notes: MeetingNoteRecord[] = (notesData ?? []).map((row) => ({
    id: row.id,
    connectionId: row.connection_id,
    connectionName: row.connection_id
      ? connectionNameById.get(row.connection_id) ?? null
      : null,
    title: row.title,
    meetingDate: row.meeting_date,
    rawInput: row.raw_input,
    structuredNotes: parseStructuredNotes(row.structured_notes, {
      aiPeople: row.ai_people,
      aiOpportunities: row.ai_opportunities,
      aiFollowUpSuggestions: row.ai_follow_up_suggestions,
    }),
    providerUsed: row.provider_used,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const recordings: MeetingRecordingRecord[] =
    !recsRes.error && recsRes.data
      ? recsRes.data.map((row) => ({
          id: row.id,
          mimeType: row.mime_type,
          fileSizeBytes: row.file_size_bytes,
          durationSeconds: row.duration_seconds,
          consentConfirmedAt: row.consent_confirmed_at,
          status: row.status,
          retentionExpiresAt: row.retention_expires_at,
          transcript: row.transcript,
          createdAt: row.created_at,
        }))
      : [];

  return {
    profile,
    notes,
    recordings,
    connections: connectionsBundle.connections,
    aiStatus: getAiProviderStatus(),
    otterStatus: getOtterProviderStatus(),
    tablesReady: !isMissingTableError(notesError),
    notifications,
  };
}

export async function getAutoReminderBundle(): Promise<{
  profile: UserProfileBundle;
  reminders: ReminderRecord[];
  pendingConnections: ConnectionRecord[];
  pendingEnabled: boolean;
  pendingDelayMinutes: number;
  cronConfigured: boolean;
  tablesReady: boolean;
  notifications: NotificationRecord[];
}> {
  const profile = await getFullUserProfile();
  const supabase = await createClient();
  const scopedWorkspaceId = profile.activeWorkspace.isPersonal
    ? null
    : profile.activeWorkspace.id;

  const baseRemindersQuery = supabase
    .from("reminders")
    .select(
      "id, reminder_type, connection_id, source_note_id, commitment_category, assigned_to_user_id, completed_at, person_name, title, remind_at, status, error_message, created_at"
    );

  const remindersPromise = (
    scopedWorkspaceId
      ? baseRemindersQuery.eq("workspace_id", scopedWorkspaceId)
      : baseRemindersQuery
          .or(`user_id.eq.${profile.userId},assigned_to_user_id.eq.${profile.userId}`)
          .is("workspace_id", null)
  )
    .order("remind_at", { ascending: true })
    .limit(50);

  const [remindersRes, settingsRes, connectionsBundle, notifications] =
    await Promise.all([
      remindersPromise,
      supabase
        .from("user_settings")
        .select(
          "pending_connection_reminder_enabled, pending_connection_reminder_delay_minutes"
        )
        .eq("user_id", profile.userId)
        .maybeSingle(),
      getUserConnectionsAndMetrics(profile.userId, scopedWorkspaceId),
      getUserNotifications(profile.userId),
    ]);

  let remindersData: Array<{
    id: string;
    reminder_type: string;
    connection_id: string | null;
    source_note_id?: string | null;
    commitment_category?: string | null;
    assigned_to_user_id?: string | null;
    completed_at?: string | null;
    person_name: string;
    title: string | null;
    remind_at: string;
    status: string;
    error_message: string | null;
    created_at: string;
  }> | null = remindersRes.data;
  let remindersError = remindersRes.error;

  if (
    remindersError &&
    (remindersError.code === "42703" ||
      remindersError.message?.includes("workspace_id") ||
      remindersError.message?.includes("source_note_id"))
  ) {
    if (scopedWorkspaceId) {
      remindersData = [];
      remindersError = null;
    } else {
      const legacyReminders = await supabase
        .from("reminders")
        .select(
          "id, reminder_type, connection_id, person_name, title, remind_at, status, error_message, created_at"
        )
        .eq("user_id", profile.userId)
        .order("remind_at", { ascending: true })
        .limit(50);
      remindersData = legacyReminders.data;
      remindersError = legacyReminders.error;
    }
  }

  const reminders: ReminderRecord[] = (remindersData ?? []).map((row) => ({
    id: row.id,
    reminderType: row.reminder_type as ReminderRecord["reminderType"],
    connectionId: row.connection_id,
    sourceNoteId: row.source_note_id ?? null,
    commitmentCategory: row.commitment_category ?? null,
    assignedToUserId: row.assigned_to_user_id ?? null,
    completedAt: row.completed_at ?? null,
    personName: row.person_name,
    title: row.title,
    remindAt: row.remind_at,
    status: row.status as ReminderRecord["status"],
    errorMessage: row.error_message,
    createdAt: row.created_at,
  }));

  return {
    profile,
    reminders,
    pendingConnections: connectionsBundle.connections.filter(
      (c) => c.status === "pending"
    ),
    pendingEnabled: settingsRes.data?.pending_connection_reminder_enabled ?? true,
    pendingDelayMinutes:
      settingsRes.data?.pending_connection_reminder_delay_minutes ?? 30,
    cronConfigured: Boolean(process.env.CRON_SECRET?.trim()),
    tablesReady: !isMissingTableError(remindersError),
    notifications,
  };
}

export function isExternalOAuthProviderConfigured(
  provider: LinkedPlatformId
): { configured: boolean; missing: string[] } {
  if (provider === "google") {
    const authProviders = getConfiguredOAuthProviders();
    return {
      configured: authProviders.google,
      missing: authProviders.google ? [] : ["NEXT_PUBLIC_AUTH_GOOGLE_ENABLED"],
    };
  }

  if (provider === "instagram") {
    return {
      configured: false,
      missing: ["Meta Instagram Business Login app approval"],
    };
  }

  const missing: string[] = [];
  if (!isTokenEncryptionConfigured()) missing.push("OAUTH_TOKEN_ENCRYPTION_KEY");
  if (!isServerSupabaseAdminConfigured()) missing.push("SUPABASE_SECRET_KEY");

  if (provider === "linkedin") {
    if (!process.env.LINKEDIN_CLIENT_ID?.trim()) missing.push("LINKEDIN_CLIENT_ID");
    if (!process.env.LINKEDIN_CLIENT_SECRET?.trim()) {
      missing.push("LINKEDIN_CLIENT_SECRET");
    }
  } else if (provider === "facebook") {
    if (!process.env.META_APP_ID?.trim()) missing.push("META_APP_ID");
    if (!process.env.META_APP_SECRET?.trim()) missing.push("META_APP_SECRET");
  } else if (provider === "x") {
    if (!process.env.X_CLIENT_ID?.trim()) missing.push("X_CLIENT_ID");
    if (!process.env.X_CLIENT_SECRET?.trim()) missing.push("X_CLIENT_SECRET");
  }

  return { configured: missing.length === 0, missing };
}

export async function getLinkedAccountsBundle(): Promise<{
  profile: UserProfileBundle;
  accounts: LinkedAccountDisplay[];
  tablesReady: boolean;
  notifications: NotificationRecord[];
}> {
  const profile = await getFullUserProfile();
  const supabase = await createClient();

  const [authUserRes, linkedRes, notifications] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("linked_accounts")
      .select("provider, account_handle, profile_url, status, connected_at")
      .eq("user_id", profile.userId),
    getUserNotifications(profile.userId),
  ]);

  const identities = authUserRes.data.user?.identities ?? [];
  const totalIdentities = identities.length;
  const linkedByProvider = new Map(
    (linkedRes.data ?? [])
      .filter((row) => row.status === "connected")
      .map((row) => [row.provider, row])
  );

  const accounts: LinkedAccountDisplay[] = LINKED_PLATFORM_CATALOG.map(
    (entry) => {
      const oauthConfig = isExternalOAuthProviderConfigured(entry.provider);
      const linkedRow = linkedByProvider.get(entry.provider);
      const supabaseIdentity = identities.find(
        (id) =>
          id.provider === entry.provider ||
          (entry.provider === "linkedin" && id.provider === "linkedin_oidc")
      );

      const connected = Boolean(linkedRow || supabaseIdentity);
      const identityData =
        supabaseIdentity?.identity_data &&
        typeof supabaseIdentity.identity_data === "object"
          ? (supabaseIdentity.identity_data as Record<string, unknown>)
          : null;

      const identityHandle =
        typeof identityData?.email === "string"
          ? identityData.email
          : typeof identityData?.user_name === "string"
            ? identityData.user_name
            : typeof identityData?.full_name === "string"
              ? identityData.full_name
              : null;

      return {
        provider: entry.provider,
        label: entry.label,
        description: entry.description,
        connected,
        verifiedSource: linkedRow
          ? "oauth_link"
          : supabaseIdentity
            ? "supabase_identity"
            : null,
        accountHandle: linkedRow?.account_handle || identityHandle,
        profileUrl: linkedRow?.profile_url || entry.defaultUrl,
        connectedAt:
          linkedRow?.connected_at || supabaseIdentity?.created_at || null,
        oauthConfigured: oauthConfig.configured,
        missingEnvVars: oauthConfig.missing,
        canDisconnect: Boolean(
          linkedRow || (supabaseIdentity && totalIdentities > 1)
        ),
      };
    }
  );

  return {
    profile,
    accounts,
    tablesReady: !isMissingTableError(linkedRes.error),
    notifications,
  };
}
