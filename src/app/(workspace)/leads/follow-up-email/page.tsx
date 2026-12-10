import { getLeadsWorkspaceBundle } from "@/features/leads/leads.queries";
import { FollowUpEmailSection } from "@/features/leads/components/FollowUpEmailSection";

export const dynamic = "force-dynamic";

export default async function FollowUpEmailPage() {
  const bundle = await getLeadsWorkspaceBundle();

  return (
    <FollowUpEmailSection
      profile={bundle.profile}
      publicProfileUrl={bundle.publicProfileUrl}
      initialConfig={bundle.followUp}
      scheduledJobs={bundle.scheduledJobs}
      tablesReady={bundle.tablesReady}
      providers={bundle.providers}
    />
  );
}
