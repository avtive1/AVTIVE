import { LinkedAccountsWorkspace } from "@/features/dashboard/components/LinkedAccountsWorkspace";
import { getLinkedAccountsBundle } from "@/features/dashboard/integrations.queries";

export const dynamic = "force-dynamic";

const PLATFORM_LABELS: Record<string, string> = {
  google: "Google",
  linkedin: "LinkedIn",
  facebook: "Facebook",
  instagram: "Instagram",
  x: "X",
};

function safePlatformLabel(raw?: string): string | null {
  if (!raw) return null;
  return PLATFORM_LABELS[raw.trim().toLowerCase()] ?? null;
}

function resolveStatusBanner(params: {
  connected?: string;
  error?: string;
  provider?: string;
}): { type: "success" | "error"; text: string } | null {
  const connectedLabel = safePlatformLabel(params.connected);
  if (connectedLabel) {
    return {
      type: "success",
      text: `Successfully connected your ${connectedLabel} account.`,
    };
  }
  const providerLabel = safePlatformLabel(params.provider) ?? "this platform";
  if (params.error === "instagram_business_api_required") {
    return {
      type: "error",
      text: "Instagram OAuth requires Meta Instagram Graph Business API setup and is not yet enabled.",
    };
  }
  if (params.error === "provider_unconfigured") {
    return {
      type: "error",
      text: `OAuth credentials for ${providerLabel} are not configured on the server yet.`,
    };
  }
  if (params.error === "oauth_state_mismatch") {
    return {
      type: "error",
      text: "OAuth authorization session expired or state mismatched. Please try connecting again.",
    };
  }
  if (params.error === "oauth_exchange_failed" || params.error === "oauth_init_failed") {
    return {
      type: "error",
      text: `Could not complete OAuth verification for ${providerLabel}.`,
    };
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
