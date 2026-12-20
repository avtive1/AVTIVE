import { getFullUserProfile } from "@/features/profile/profile.queries";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export type AccountLifecycleRequestSummary = {
  id: string;
  requestType: "deactivation" | "deletion";
  reason: string | null;
  status: string;
  requestedAt: string;
};

export async function getAccountSettingsBundle(): Promise<{
  profile: UserProfileBundle;
  lifecycleRequests: AccountLifecycleRequestSummary[];
  tablesReady: boolean;
}> {
  const profile = await getFullUserProfile();

  if (!isPublicSupabaseConfigured()) {
    return { profile, lifecycleRequests: [], tablesReady: false };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("account_lifecycle_requests")
    .select("id, request_type, reason, status, requested_at")
    .eq("user_id", profile.userId)
    .order("requested_at", { ascending: false })
    .limit(10);

  if (
    error &&
    (error.code === "PGRST205" ||
      error.code === "42P01" ||
      error.message?.includes("schema cache"))
  ) {
    return { profile, lifecycleRequests: [], tablesReady: false };
  }

  const lifecycleRequests: AccountLifecycleRequestSummary[] = (data ?? []).map(
    (row) => ({
      id: row.id,
      requestType:
        row.request_type === "delete" || row.request_type === "deletion"
          ? "deletion"
          : "deactivation",
      reason: row.reason,
      status: row.status,
      requestedAt: row.requested_at,
    })
  );

  return { profile, lifecycleRequests, tablesReady: true };
}
