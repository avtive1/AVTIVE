import { getFullUserProfile } from "@/features/profile/profile.queries";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import { isEmailProviderConfigured } from "@/lib/providers/email";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export type NotificationPreferencesState = {
  inAppEnabled: boolean;
  emailEnabled: boolean;
  workspaceEventsInApp: boolean;
  workspaceEventsEmail: boolean;
  networkingEventsInApp: boolean;
  networkingEventsEmail: boolean;
};

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferencesState = {
  inAppEnabled: true,
  emailEnabled: true,
  workspaceEventsInApp: true,
  workspaceEventsEmail: true,
  networkingEventsInApp: true,
  networkingEventsEmail: true,
};

export async function getNotificationPreferencesBundle(): Promise<{
  profile: UserProfileBundle;
  preferences: NotificationPreferencesState;
  emailProviderConfigured: boolean;
  tablesReady: boolean;
}> {
  const profile = await getFullUserProfile();
  const emailProviderConfigured = isEmailProviderConfigured();

  if (!isPublicSupabaseConfigured()) {
    return {
      profile,
      preferences: DEFAULT_NOTIFICATION_PREFS,
      emailProviderConfigured,
      tablesReady: false,
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notification_preferences")
    .select(
      "in_app_enabled, email_enabled, workspace_events_in_app, workspace_events_email, networking_events_in_app, networking_events_email"
    )
    .eq("user_id", profile.userId)
    .maybeSingle();

  if (
    error &&
    (error.code === "PGRST205" ||
      error.code === "42P01" ||
      error.message?.includes("schema cache"))
  ) {
    return {
      profile,
      preferences: DEFAULT_NOTIFICATION_PREFS,
      emailProviderConfigured,
      tablesReady: false,
    };
  }

  return {
    profile,
    preferences: data
      ? {
          inAppEnabled: data.in_app_enabled,
          emailEnabled: data.email_enabled,
          workspaceEventsInApp: data.workspace_events_in_app,
          workspaceEventsEmail: data.workspace_events_email,
          networkingEventsInApp: data.networking_events_in_app,
          networkingEventsEmail: data.networking_events_email,
        }
      : DEFAULT_NOTIFICATION_PREFS,
    emailProviderConfigured,
    tablesReady: true,
  };
}
