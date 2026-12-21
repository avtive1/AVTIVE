import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const signUpMock = vi.fn();
const signInWithPasswordMock = vi.fn();
const resetPasswordForEmailMock = vi.fn();
const verifyOtpMock = vi.fn();
const resendMock = vi.fn();

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      signUp: signUpMock,
      signInWithPassword: signInWithPasswordMock,
      resetPasswordForEmail: resetPasswordForEmailMock,
      verifyOtp: verifyOtpMock,
      resend: resendMock,
    },
  }),
}));

import {
  loginWithPassword,
  registerWithEmail,
  resendVerificationOtp,
  verifyEmailOtp,
} from "@/features/auth/auth.actions";

describe("Phase 2 — Registration duplicate email handling & auth safety", () => {
  beforeEach(() => {
    signUpMock.mockReset();
    signInWithPasswordMock.mockReset();
    resetPasswordForEmailMock.mockReset();
    verifyOtpMock.mockReset();
    resendMock.mockReset();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");
    vi.stubGlobal("window", {
      location: { origin: "http://localhost:3000" },
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("normalizes uppercase/whitespace email and handles explicit duplicate-email error without redirecting to verify-email", async () => {
    signUpMock.mockResolvedValue({
      data: { user: null, session: null },
      error: {
        code: "user_already_exists",
        message: "User already registered",
        status: 422,
      },
    });

    const result = await registerWithEmail({
      fullName: "Alex Rivera",
      email: "  Alex.Rivera@Example.COM  ",
      password: "Password1",
      accountType: "self",
    });

    expect(signUpMock).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "alex.rivera@example.com",
      })
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toBe(
        "We couldn't complete registration with this email. If you already have an account, please log in or use Forgot Password."
      );
      expect(result.showRecoveryLinks).toBe(true);
    }
  });

  it("handles Supabase obfuscated duplicate signup (empty identities, no session) without navigating to verify-email", async () => {
    signUpMock.mockResolvedValue({
      data: {
        user: { id: "fake-obfuscated-id", identities: [] },
        session: null,
      },
      error: null,
    });

    const result = await registerWithEmail({
      fullName: "Alex Rivera",
      email: "existing@example.com",
      password: "Password1",
      accountType: "self",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toBe(
        "We couldn't complete registration with this email. If you already have an account, please log in or use Forgot Password."
      );
      expect(result.showRecoveryLinks).toBe(true);
    }
  });

  it("navigates to verify-email when a genuinely new unconfirmed account is created", async () => {
    signUpMock.mockResolvedValue({
      data: {
        user: {
          id: "user-123",
          identities: [{ id: "identity-1", provider: "email" }],
        },
        session: null,
      },
      error: null,
    });

    const result = await registerWithEmail({
      fullName: "New Member",
      email: "New.Member@Example.com",
      password: "Password1",
      accountType: "self",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.redirectTo).toBe(
        "/verify-email?email=new.member%40example.com"
      );
    }
  });

  it("preserves My Team accountType selection through signUp metadata, email callback, and verify-email route", async () => {
    signUpMock.mockResolvedValue({
      data: {
        user: {
          id: "team-user-1",
          identities: [{ id: "identity-2", provider: "email" }],
        },
        session: null,
      },
      error: null,
    });

    const result = await registerWithEmail({
      fullName: "Team Founder",
      email: "founder@example.com",
      password: "Password1",
      accountType: "team",
    });

    expect(signUpMock).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "founder@example.com",
        options: expect.objectContaining({
          emailRedirectTo:
            "http://localhost:3000/auth/callback?next=%2Fonboarding%2Fphoto&accountType=team",
          data: {
            full_name: "Team Founder",
            account_type: "team",
          },
        }),
      })
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.redirectTo).toBe(
        "/verify-email?email=founder%40example.com&accountType=team"
      );
    }
  });

  it("hides raw technical Supabase errors during registration and shows safe copy", async () => {
    signUpMock.mockResolvedValue({
      data: { user: null, session: null },
      error: {
        code: "over_email_send_rate_limit",
        message: "For security purposes, you can only request this after 45 seconds.",
        status: 429,
      },
    });

    const result = await registerWithEmail({
      fullName: "New Member",
      email: "rate@example.com",
      password: "Password1",
      accountType: "self",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toBe(
        "Too many attempts right now. Please wait a moment and try again."
      );
      expect(result.showRecoveryLinks).toBeUndefined();
    }
  });

  it("returns explicit verification guidance when logging into an unverified account", async () => {
    signInWithPasswordMock.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: "Email not confirmed", status: 400 },
    });

    const result = await loginWithPassword({
      email: "UNVERIFIED@Example.com",
      password: "Password1",
      keepLoggedIn: true,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.needsVerificationEmail).toBe("unverified@example.com");
      expect(result.formError).toContain("verify your email");
    }
  });

  it("rejects passwords missing lowercase, uppercase, number, or 8+ chars before calling Supabase", async () => {
    const cases = [
      "Pass1", // < 8 chars
      "password123", // no uppercase
      "PASSWORD123", // no lowercase
      "PasswordOnly", // no number
    ];
    for (const password of cases) {
      const res = await registerWithEmail({
        fullName: "QA Tester",
        email: "qa@example.com",
        password,
        accountType: "self",
      });
      expect(res.ok).toBe(false);
    }
    expect(signUpMock).not.toHaveBeenCalled();
  });

  it("maps unauthorized recipient, SMTP failures, invalid redirects, and disabled signup cleanly", async () => {
    const errorMatrix: Array<{
      err: { code?: string; message?: string; status?: number };
      expectedSubstr: string;
    }> = [
      {
        err: {
          code: "email_address_not_authorized",
          message: "Email address not authorized",
          status: 400,
        },
        expectedSubstr: "not authorized to receive verification emails",
      },
      {
        err: {
          code: "unexpected_failure",
          message: "Error sending confirmation email via SMTP",
          status: 500,
        },
        expectedSubstr: "couldn't dispatch the verification email",
      },
      {
        err: {
          code: "email_provider_disabled",
          message: "Email logins are disabled",
          status: 400,
        },
        expectedSubstr: "currently unavailable",
      },
      {
        err: {
          code: "invalid_redirect_url",
          message: "Invalid redirect URL",
          status: 400,
        },
        expectedSubstr: "redirect is not allowed",
      },
    ];

    for (const item of errorMatrix) {
      signUpMock.mockResolvedValueOnce({
        data: { user: null, session: null },
        error: item.err,
      });
      const res = await registerWithEmail({
        fullName: "QA Tester",
        email: "qa@example.com",
        password: "Password1",
        accountType: "self",
      });
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.formError.toLowerCase()).toContain(item.expectedSubstr);
      }
    }
  });

  it("uses honest request-accepted copy on OTP resend instead of guaranteeing delivery", async () => {
    resendMock.mockResolvedValue({ error: null });
    const res = await resendVerificationOtp("QA@Example.com");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.message).toContain("Verification code requested");
      expect(res.message).not.toContain("has been sent");
    }
  });

  it("distinguishes expired OTP without burning a second verifyOtp call, and succeeds on valid OTP", async () => {
    verifyOtpMock.mockResolvedValueOnce({
      error: { code: "otp_expired", message: "Token has expired", status: 403 },
    });
    const expiredRes = await verifyEmailOtp({
      email: "qa@example.com",
      token: "123456",
    });
    expect(expiredRes.ok).toBe(false);
    expect(verifyOtpMock).toHaveBeenCalledTimes(1);
    if (!expiredRes.ok) {
      expect(expiredRes.formError.toLowerCase()).toContain("expired");
    }

    verifyOtpMock.mockResolvedValueOnce({ error: null });
    const okRes = await verifyEmailOtp({
      email: "qa@example.com",
      token: "654321",
    });
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.redirectTo).toBe("/onboarding/photo");
    }
  });
});
