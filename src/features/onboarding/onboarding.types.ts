import type { AccountType } from "@/features/auth/auth.types";

export type OnboardingStep = 1 | 2 | 3 | 4;

export type OnboardingProfileState = {
  userId: string;
  email: string;
  fullName: string;
  firstName: string;
  initial: string;
  avatarUrl: string | null;
  accountType: AccountType;
  title: string;
  organization: string;
  linkedinUrl: string;
  onboardingCompleted: boolean;
};

export type ValidatedResumeFile = {
  name: string;
  size: number;
  type: string;
  extensionLabel: string;
};

export type ResumeValidationResult =
  | { ok: true; file: ValidatedResumeFile }
  | { ok: false; error: string };

export type OnboardingActionResult =
  | { ok: true; redirectTo: string; notice?: string }
  | { ok: false; fieldErrors?: Record<string, string>; formError: string };
