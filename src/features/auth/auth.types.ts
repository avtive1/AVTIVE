export type AccountType = "self" | "team";

export type OAuthProvider = "google" | "apple" | "linkedin_oidc";

export type PasswordStrengthChecks = {
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasNumber: boolean;
  hasMinLength: boolean;
  score: 0 | 1 | 2 | 3 | 4;
  isStrong: boolean;
};

export type AuthActionResult =
  | { ok: true; redirectTo: string; message?: string }
  | {
      ok: false;
      fieldErrors?: Record<string, string>;
      formError: string;
      needsVerificationEmail?: string;
      showRecoveryLinks?: boolean;
    };
