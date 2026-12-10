import { AutoReminderWorkspace } from "@/features/dashboard/components/AutoReminderWorkspace";
import { getAutoReminderBundle } from "@/features/dashboard/integrations.queries";

export const dynamic = "force-dynamic";

export default async function DashboardAutoReminderPage() {
  const bundle = await getAutoReminderBundle();

  return (
    <AutoReminderWorkspace
      profile={bundle.profile}
      initialReminders={bundle.reminders}
      pendingConnections={bundle.pendingConnections}
      initialPendingEnabled={bundle.pendingEnabled}
      initialPendingDelayMinutes={bundle.pendingDelayMinutes}
      cronConfigured={bundle.cronConfigured}
      tablesReady={bundle.tablesReady}
      notifications={bundle.notifications}
    />
  );
}
