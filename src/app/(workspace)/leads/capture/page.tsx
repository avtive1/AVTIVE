import { getLeadsWorkspaceBundle } from "@/features/leads/leads.queries";
import { LeadCaptureSection } from "@/features/leads/components/LeadCaptureSection";

export const dynamic = "force-dynamic";

export default async function LeadCapturePage() {
  const bundle = await getLeadsWorkspaceBundle();

  return (
    <LeadCaptureSection
      profile={bundle.profile}
      initialConfig={bundle.leadCapture}
      followUp={bundle.followUp}
      tablesReady={bundle.tablesReady}
    />
  );
}
