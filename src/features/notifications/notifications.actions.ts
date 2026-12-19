"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

const notificationPrefsSchema = z.object({
  inAppEnabled: z.boolean(),
  emailEnabled: z.boolean(),
  workspaceEventsInApp: z.boolean(),
  workspaceEventsEmail: z.boolean(),
  networkingEventsInApp: z.boolean(),
  networkingEventsEmail: z.boolean(),
});

export async function saveNotificationPreferencesAction(
  input: z.infer<typeof notificationPrefsSchema>
): Promise<{ ok: boolean; message: string }> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const parsed = notificationPrefsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid notification preferences." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }

  const d = parsed.data;
  const { error } = await supabase.from("notification_preferences").upsert(
    {
      user_id: user.id,
      in_app_enabled: d.inAppEnabled,
      email_enabled: d.emailEnabled,
      workspace_events_in_app: d.workspaceEventsInApp,
      workspace_events_email: d.workspaceEventsEmail,
      networking_events_in_app: d.networkingEventsInApp,
      networking_events_email: d.networkingEventsEmail,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );

  if (error) {
    return {
      ok: false,
      message:
        error.code === "PGRST205" || error.code === "42P01"
          ? "Notification preferences require applying the latest V1 database migration."
          : error.message,
    };
  }

  revalidatePath("/settings/notifications");
  return { ok: true, message: "Notification preferences updated." };
}
