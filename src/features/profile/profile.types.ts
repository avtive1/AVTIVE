import type { AccountType } from "@/features/auth/auth.types";
import type {
  CardPreviewData,
  SubscriptionTier,
  VCardThemeId,
} from "@/features/cards/cards.types";
import type {
  ProfileCompletionInput,
  ProfileSetupStep,
} from "@/features/dashboard/dashboard.utils";
import type { NotificationRecord } from "@/features/dashboard/integrations.types";
import type { WorkspaceSummary } from "@/features/workspaces/workspaces.types";

export type ProfileSettingsSection =
  | "user-info"
  | "contact"
  | "social-links"
  | "expertise";

export type UserProfileSettings = {
  language: string;
  subscriptionTheme: SubscriptionTier;
  vcardTheme: VCardThemeId;
  pendingConnectionReminderEnabled: boolean;
  pendingConnectionReminderDelayMinutes: number;
};

export type UserProfileBundle = {
  userId: string;
  authEmail: string;
  accountType: AccountType;
  firstName: string;
  initial: string;
  workspaceName: string;
  activeWorkspace: WorkspaceSummary;
  workspaces: WorkspaceSummary[];
  workspacesReady: boolean;
  card: CardPreviewData;
  settings: UserProfileSettings;
  entitledTier: SubscriptionTier;
  profileCompletionPercent: number;
  completionInput?: ProfileCompletionInput;
  profileSetupSteps?: ProfileSetupStep[];
  nextIncompleteProfileHref: string;
  nextIncompleteProfileLabel: string;
  personalProfileCompletionPercent?: number;
  personalNextIncompleteHref?: string;
  personalNextIncompleteLabel?: string;
  personalUserName?: string;
  personalAvatarUrl?: string | null;
  activeCardReady?: boolean;
  hasPersistedSlug?: boolean;
  onboardingCompleted: boolean;
  teamPromptCompleted?: boolean;
  isPlatformAdmin?: boolean;
  notifications?: NotificationRecord[];
  schemaReady: {
    profileExtensions: boolean;
    entitlements: boolean;
  };
};

export type ProfileActionResult<T = undefined> =
  | { ok: true; data?: T; message: string }
  | { ok: false; formError: string; fieldErrors?: Record<string, string> };
