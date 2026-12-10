import { LinkedAccountsWorkspace } from "@/features/dashboard/components/LinkedAccountsWorkspace";
import { getLinkedAccountsBundle } from "@/features/dashboard/integrations.queries";

export const dynamic = "force-dynamic";

function resolveStatusBanner(params: {
  connected?: string;
  error?: string;
  provider?: string;
}): string | null {
  if (params.connected) {
    return `Successfully connected your ${params.connected} account.`;
  }
  if (params.error === "provider_unconfigured") {
    return `OAuth credentials for ${params.provider || "this platform"} are not configured on the server yet.`;
  }
  if (params.error === "oauth_state_mismatch") {
    return "OAuth authorization session expired or state mismatched. Please try connecting again.";
  }
  if (params.error === "oauth_exchange_failed" || params.error === "oauth_init_failed") {
    return `Could not complete OAuth verification for ${params.provider || "this platform"}.`;
  }
  return null;
}

export default async function DashboardLinkedAccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ connected?: string; error?: string; provider?: string }>;
}) {
  const [bundle, query] = await Promise.all([
    getLinkedAccountsBundle(),
    searchParams,
  ]);

  return (
    <LinkedAccountsWorkspace
      profile={bundle.profile}
      initialAccounts={bundle.accounts}
      tablesReady={bundle.tablesReady}
      notifications={bundle.notifications}
      statusBanner={resolveStatusBanner(query)}
    />
  );
}
