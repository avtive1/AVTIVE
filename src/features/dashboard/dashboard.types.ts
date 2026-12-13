import type { AccountType } from "@/features/auth/auth.types";
import type {
  SubscriptionTier,
  VCardThemeId,
} from "@/features/cards/cards.types";
import type { ConnectionRecord } from "@/features/leads/leads.types";
import type { WorkspaceSummary } from "@/features/workspaces/workspaces.types";
import type { NotificationRecord } from "./integrations.types";

export type DashboardOverview = {
  userId: string;
  email: string;
  fullName: string;
  firstName: string;
  initial: string;
  workspaceName: string;
  activeWorkspace: WorkspaceSummary;
  workspaces: WorkspaceSummary[];
  workspacesReady: boolean;
  accountType: AccountType;
  title: string;
  organization: string;
  about: string;
  avatarUrl: string | null;
  publicSlug: string;
  vcardTheme: VCardThemeId;
  entitledTier: SubscriptionTier;
  onboardingCompleted: boolean;
  profileCompletionPercent: number;
  nextIncompleteProfileHref: string;
  nextIncompleteProfileLabel: string;
  connectionMetrics: {
    daily: number;
    weekly: number;
    monthly: number;
  };
  connections: ConnectionRecord[];
  connectionsTableReady: boolean;
  notifications: NotificationRecord[];
};

export type DashboardPeriod = "daily" | "weekly" | "monthly";
