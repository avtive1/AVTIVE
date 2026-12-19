import { getAccountSettingsBundle } from "@/features/account/account.queries";
import { AccountSettingsWorkspace } from "@/features/account/components/AccountSettingsWorkspace";

export const dynamic = "force-dynamic";

export default async function AccountSettingsPage() {
  const bundle = await getAccountSettingsBundle();

  return (
    <AccountSettingsWorkspace
      profile={bundle.profile}
      initialRequests={bundle.lifecycleRequests}
      tablesReady={bundle.tablesReady}
    />
  );
}
