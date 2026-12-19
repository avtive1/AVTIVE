import { SmartNotesWorkspace } from "@/features/dashboard/components/SmartNotesWorkspace";
import { getSmartNotesBundle } from "@/features/dashboard/integrations.queries";

export const dynamic = "force-dynamic";

export default async function DashboardSmartNotesPage() {
  const bundle = await getSmartNotesBundle();

  return (
    <SmartNotesWorkspace
      profile={bundle.profile}
      initialNotes={bundle.notes}
      initialRecordings={bundle.recordings}
      connections={bundle.connections}
      aiStatus={bundle.aiStatus}
      otterStatus={bundle.otterStatus}
      tablesReady={bundle.tablesReady}
      notifications={bundle.notifications}
    />
  );
}
