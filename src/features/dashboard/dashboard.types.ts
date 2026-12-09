import type { AccountType } from "@/features/auth/auth.types";

export type DashboardOverview = {
  userId: string;
  email: string;
  fullName: string;
  firstName: string;
  initial: string;
  workspaceName: string;
  accountType: AccountType;
  title: string;
  organization: string;
  about: string;
  avatarUrl: string | null;
  vcardTheme: string;
  onboardingCompleted: boolean;
  profileCompletionPercent: number;
};

export type DashboardPeriod = "daily" | "weekly" | "monthly";
