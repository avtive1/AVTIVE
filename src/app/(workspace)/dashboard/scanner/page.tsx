import { CardScannerWorkspace } from "@/features/dashboard/components/CardScannerWorkspace";
import { getUserNotifications } from "@/features/dashboard/integrations.queries";
import { getFullUserProfile } from "@/features/profile/profile.queries";

export const dynamic = "force-dynamic";

export default async function DashboardCardScannerPage() {
  const profile = await getFullUserProfile();
  const notifications = await getUserNotifications(profile.userId);

  return (
    <CardScannerWorkspace profile={profile} notifications={notifications} />
  );
}
