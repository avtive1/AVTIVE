import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const signUpMock = vi.fn();
const signInWithPasswordMock = vi.fn();
const resetPasswordForEmailMock = vi.fn();

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      signUp: signUpMock,
      signInWithPassword: signInWithPasswordMock,
      resetPasswordForEmail: resetPasswordForEmailMock,
    },
  }),
}));

import { loginWithPassword, registerWithEmail } from "@/features/auth/auth.actions";

describe("Phase 2 — Registration duplicate email handling & auth safety", () => {
  beforeEach(() => {
    signUpMock.mockReset();
    signInWithPasswordMock.mockReset();
    resetPasswordForEmailMock.mockReset();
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
});
