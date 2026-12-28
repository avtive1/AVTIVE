import type { AccountType } from "@/features/auth/auth.types";
import type {
  SubscriptionTier,
  VCardThemeId,
} from "@/features/cards/cards.types";
import type { ConnectionRecord } from "@/features/leads/leads.types";
import type { WorkspaceSummary } from "@/features/workspaces/workspaces.types";
import type { ProfileSetupStep } from "./dashboard.utils";
import type { NotificationRecord } from "./integrations.types";

export type DashboardLinkedNoteSummary = {
  id: string;
  connectionId: string | null;
  title: string;
  meetingDate: string;
  summary: string;
};

export type DashboardScheduledReminderSummary = {
  id: string;
  connectionId: string | null;
  title: string;
  dueAt: string;
  status: string;
  reminderType: string;
};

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
  teamPromptCompleted?: boolean;
  activeCardReady?: boolean;
  isVerified?: boolean;
  personalUserName?: string;
  personalAvatarUrl?: string | null;
  personalProfileCompletionPercent?: number;
  isPlatformAdmin?: boolean;
  profileCompletionPercent: number;
  profileSetupSteps?: ProfileSetupStep[];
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
  linkedNotes?: DashboardLinkedNoteSummary[];
  scheduledReminders?: DashboardScheduledReminderSummary[];
};

export type DashboardPeriod = "daily" | "weekly" | "monthly";
