import { getLeadsWorkspaceBundle } from "@/features/leads/leads.queries";
import { FollowUpMessageSection } from "@/features/leads/components/FollowUpMessageSection";

export const dynamic = "force-dynamic";

export default async function FollowUpMessagePage() {
  const bundle = await getLeadsWorkspaceBundle();

  return (
    <FollowUpMessageSection
      profile={bundle.profile}
      publicProfileUrl={bundle.publicProfileUrl}
      initialConfig={bundle.followUp}
      scheduledJobs={bundle.scheduledJobs}
      tablesReady={bundle.tablesReady}
      providers={bundle.providers}
    />
  );
}
