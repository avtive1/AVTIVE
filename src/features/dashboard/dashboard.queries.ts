import { getUserConnectionsAndMetrics } from "@/features/leads/leads.queries";
import { getFullUserProfile } from "@/features/profile/profile.queries";
import type { DashboardOverview } from "./dashboard.types";

/**
 * Loads authenticated individual user dashboard metrics, connections, and card summary from Supabase.
 */
export async function getDashboardOverview(): Promise<DashboardOverview> {
  const profile = await getFullUserProfile();
  const { connections, metrics, tablesReady } =
    await getUserConnectionsAndMetrics(profile.userId);

  return {
    userId: profile.userId,
    email: profile.authEmail,
    fullName: profile.card.name,
    firstName: profile.firstName,
    initial: profile.initial,
    workspaceName: profile.workspaceName,
    accountType: profile.accountType,
    title: profile.card.title,
    organization: profile.card.organization,
    about: profile.card.about,
    avatarUrl: profile.card.avatarUrl,
    publicSlug: profile.card.usernameSlug,
    vcardTheme: profile.card.vcardTheme,
    entitledTier: profile.entitledTier,
    onboardingCompleted: profile.onboardingCompleted,
    profileCompletionPercent: profile.profileCompletionPercent,
    connectionMetrics: metrics,
    connections,
    connectionsTableReady: tablesReady,
  };
}
