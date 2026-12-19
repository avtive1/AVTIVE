import { getNotificationPreferencesBundle } from "@/features/notifications/notifications.queries";
import { NotificationPreferencesEditor } from "@/features/notifications/components/NotificationPreferencesEditor";

export const dynamic = "force-dynamic";

export default async function NotificationPreferencesPage() {
  const bundle = await getNotificationPreferencesBundle();

  return (
    <NotificationPreferencesEditor
      profile={bundle.profile}
      initialPreferences={bundle.preferences}
      emailProviderConfigured={bundle.emailProviderConfigured}
      tablesReady={bundle.tablesReady}
    />
  );
}
