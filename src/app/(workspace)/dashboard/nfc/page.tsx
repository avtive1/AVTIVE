import { EffortlessSharingWorkspace } from "@/features/dashboard/components/EffortlessSharingWorkspace";
import {
  getUserNotifications,
  resolvePublicProfileUrl,
} from "@/features/dashboard/integrations.queries";
import { getFullUserProfile } from "@/features/profile/profile.queries";

export const dynamic = "force-dynamic";

export default async function DashboardNfcPage() {
  const profile = await getFullUserProfile();
  const notifications = await getUserNotifications(profile.userId);
  const publicProfileUrl = await resolvePublicProfileUrl(
    profile.card.usernameSlug
  );

  return (
    <EffortlessSharingWorkspace
      profile={profile}
      publicProfileUrl={publicProfileUrl}
      notifications={notifications}
    />
  );
}
