import { getFullUserProfile } from "@/features/profile/profile.queries";
import { SupportWorkspace } from "@/features/support/components/SupportWorkspace";
import { getAiProviderStatus } from "@/lib/providers/ai";

export const dynamic = "force-dynamic";

export default async function SupportPage() {
  const profile = await getFullUserProfile();
  const aiStatus = getAiProviderStatus();

  return (
    <SupportWorkspace
      profile={profile}
      aiConfigured={aiStatus.configured}
    />
  );
}
