import { afterEach, describe, expect, it, vi } from "vitest";
import {
  evaluatePasswordStrength,
  forgotPasswordSchema,
  loginSchema,
  referralCodeSchema,
  registerSchema,
  sanitizeRedirectPath,
  updatePasswordSchema,
  verifyOtpSchema,
} from "@/features/auth/auth.schemas";
import {
  getConfiguredOAuthProviders,
  isPublicSupabaseConfigured,
  isServerSupabaseAdminConfigured,
} from "@/lib/env";

describe("Auth schemas and validation", () => {
  it("validates registerSchema matching PDF password policy", () => {
    const valid = registerSchema.safeParse({
      fullName: "Syed Mesum Raza",
      email: "syed@example.com",
      password: "Password1",
      accountType: "self",
    });
    expect(valid.success).toBe(true);

    const weak = registerSchema.safeParse({
      fullName: "Syed",
      email: "not-an-email",
      password: "weak",
      accountType: "team",
    });
    expect(weak.success).toBe(false);
  });

  it("evaluates password strength checks accurately", () => {
    expect(evaluatePasswordStrength("")).toEqual({
      hasUppercase: false,
      hasLowercase: false,
      hasNumber: false,
      hasMinLength: false,
      score: 0,
      isStrong: false,
    });

    expect(evaluatePasswordStrength("abcdefg")).toEqual({
      hasUppercase: false,
      hasLowercase: true,
      hasNumber: false,
      hasMinLength: false,
      score: 1,
      isStrong: false,
    });

    // Uppercase + digits without lowercase must fail (matches Supabase lower_upper_letters_digits)
    expect(evaluatePasswordStrength("PASSWORD123")).toEqual({
      hasUppercase: true,
      hasLowercase: false,
      hasNumber: true,
      hasMinLength: true,
      score: 3,
      isStrong: false,
    });

    expect(evaluatePasswordStrength("Abcdefg1")).toEqual({
      hasUppercase: true,
      hasLowercase: true,
      hasNumber: true,
      hasMinLength: true,
      score: 4,
      isStrong: true,
    });
  });

  it("validates login, OTP, referral, forgot-password, and update-password schemas", () => {
    expect(
      loginSchema.safeParse({
        email: "user@example.com",
        password: "secret",
        keepLoggedIn: true,
      }).success
    ).toBe(true);

    expect(
      verifyOtpSchema.safeParse({
        email: "user@example.com",
        token: "123456",
      }).success
    ).toBe(true);

    expect(
      verifyOtpSchema.safeParse({
        email: "user@example.com",
        token: "1234",
      }).success
    ).toBe(false);

    expect(referralCodeSchema.safeParse({ code: "1234" }).success).toBe(true);
    expect(referralCodeSchema.safeParse({ code: "12a4" }).success).toBe(false);

    expect(
      forgotPasswordSchema.safeParse({ email: "reset@example.com" }).success
    ).toBe(true);

    expect(
      updatePasswordSchema.safeParse({
        password: "Password1",
        confirmPassword: "Password2",
      }).success
    ).toBe(false);
  });

  it("sanitizes post-auth redirect paths against open redirects", () => {
    expect(sanitizeRedirectPath("/onboarding/welcome")).toBe(
      "/onboarding/welcome"
    );
    expect(sanitizeRedirectPath("https://evil.com")).toBe("/dashboard");
    expect(sanitizeRedirectPath("//evil.com/phish")).toBe("/dashboard");
    expect(sanitizeRedirectPath("/\\evil.com")).toBe("/dashboard");
    expect(sanitizeRedirectPath(undefined, "/onboarding")).toBe("/onboarding");
  });
});

describe("Auth provider and backend configuration helpers", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reports Supabase unconfigured when required public vars are absent", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    vi.stubEnv("SUPABASE_SECRET_KEY", "");

    expect(isPublicSupabaseConfigured()).toBe(false);
    expect(isServerSupabaseAdminConfigured()).toBe(false);
  });

  it("enables social providers only when explicit env flags and Supabase public vars exist", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");
    vi.stubEnv("NEXT_PUBLIC_AUTH_GOOGLE_ENABLED", "true");
    vi.stubEnv("NEXT_PUBLIC_AUTH_APPLE_ENABLED", "false");
    vi.stubEnv("NEXT_PUBLIC_AUTH_LINKEDIN_ENABLED", "true");

    expect(getConfiguredOAuthProviders()).toEqual({
      google: true,
      apple: false,
      linkedin: true,
    });
  });
});
