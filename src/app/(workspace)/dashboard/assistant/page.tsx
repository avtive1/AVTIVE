import { ChatbotWorkspace } from "@/features/dashboard/components/ChatbotWorkspace";
import { getUserNotifications } from "@/features/dashboard/integrations.queries";
import { getFullUserProfile } from "@/features/profile/profile.queries";
import { getAiProviderStatus } from "@/lib/providers/ai";

export const dynamic = "force-dynamic";

export default async function DashboardAssistantPage() {
  const profile = await getFullUserProfile();
  const notifications = await getUserNotifications(profile.userId);
  const aiStatus = getAiProviderStatus();

  return (
    <ChatbotWorkspace
      profile={profile}
      aiStatus={aiStatus}
      notifications={notifications}
    />
  );
}
