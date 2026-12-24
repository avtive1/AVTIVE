import { z } from "zod";
import { validateEmailSyntaxAndStructure } from "@/lib/validation/email-syntax";
import type { PasswordStrengthChecks } from "./auth.types";

export const accountTypeSchema = z.enum(["self", "team"]).default("self");

export const emailSchema = z
  .string()
  .trim()
  .min(1, "Email address is required.")
  .email("Incorrect Email")
  .superRefine((value, ctx) => {
    const check = validateEmailSyntaxAndStructure(value);
    if (!check.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: check.reason === "syntax" ? "Incorrect Email" : check.message,
      });
    }
  });

export const passwordPolicySchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .regex(/[A-Z]/, "Password must contain at least 1 uppercase letter.")
  .regex(/[a-z]/, "Password must contain at least 1 lowercase letter.")
  .regex(/[0-9]/, "Password must contain at least 1 number.");

export const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Please enter your full name.")
    .max(100, "Full name must be 100 characters or fewer."),
  email: emailSchema,
  password: passwordPolicySchema,
  accountType: accountTypeSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Please enter your password."),
  keepLoggedIn: z.boolean().default(false),
});

export const verifyOtpSchema = z.object({
  email: emailSchema,
  token: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Please enter the complete 6-digit verification code."),
});

export const referralCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "Please enter the 4-digit referral code."),
});

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Please enter your email address.")
    .email("Please enter a valid email address.")
    .superRefine((value, ctx) => {
      const check = validateEmailSyntaxAndStructure(value);
      if (!check.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: check.message,
        });
      }
    }),
});

export const updatePasswordSchema = z
  .object({
    password: passwordPolicySchema,
    confirmPassword: z.string().min(1, "Please confirm your new password."),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

/**
 * Evaluates password strength against Avtive's policy synchronized with Supabase Auth
 * (`lower_upper_letters_digits`): 1 uppercase letter, 1 lowercase letter, 1 number, min 8 characters.
 */
export function evaluatePasswordStrength(
  password: string
): PasswordStrengthChecks {
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasMinLength = password.length >= 8;

  const metCount =
    Number(hasUppercase) +
    Number(hasLowercase) +
    Number(hasNumber) +
    Number(hasMinLength);

  return {
    hasUppercase,
    hasLowercase,
    hasNumber,
    hasMinLength,
    score: metCount as 0 | 1 | 2 | 3 | 4,
    isStrong: metCount === 4,
  };
}

/**
 * Validates that an OAuth or post-auth redirect target is a safe relative path,
 * blocking open-redirect vectors like //evil.com, control-character tricks (/\t/evil.com),
 * backslash confusion, external URLs, and API/callback redirect loops.
 */
export function sanitizeRedirectPath(
  next: string | null | undefined,
  fallback = "/dashboard"
): string {
  if (!next || typeof next !== "string") {
    return fallback;
  }

  // Reject any ASCII control characters (including \t, \r, \n) before trimming or parsing
  if (/[\u0000-\u001f\u007f]/.test(next)) {
    return fallback;
  }

  const trimmed = next.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }

  try {
    const base = "https://avtive.invalid";
    const resolved = new URL(trimmed, base);
    if (resolved.origin !== base) {
      return fallback;
    }
    if (
      resolved.pathname.startsWith("/api/") ||
      resolved.pathname === "/auth/callback" ||
      resolved.pathname.startsWith("/auth/callback/")
    ) {
      return fallback;
    }
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return fallback;
  }
}

/**
 * Resolves the post-authentication destination using the exact same rules
 * across OAuth callbacks, email verification, password login, and Google GIS
 * ID token sign-in.
 */
export function resolvePostAuthDestination(
  rawNext: string | null | undefined,
  userMetadata?: Record<string, unknown> | null,
  defaultNext = "/onboarding/photo"
): string {
  const nextPath = sanitizeRedirectPath(rawNext, defaultNext);
  const onboardingCompleted = Boolean(userMetadata?.onboarding_completed);
  const hasAvatar = Boolean(
    typeof userMetadata?.avatar_url === "string" &&
      userMetadata.avatar_url.trim()
  );
  const isOnboardingEntry =
    nextPath === "/onboarding/photo" || nextPath === "/onboarding/welcome";

  if (isOnboardingEntry && onboardingCompleted) {
    return "/dashboard";
  }
  if (nextPath === "/onboarding/photo" && hasAvatar) {
    return "/onboarding/welcome";
  }
  return nextPath;
}
