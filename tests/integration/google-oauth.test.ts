import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const mockExchangeCodeForSession = vi.fn();
const mockVerifyOtp = vi.fn();
const mockUpdateUser = vi.fn(async () => ({ data: {}, error: null }));
const mockSignInWithOAuth = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      exchangeCodeForSession: mockExchangeCodeForSession,
      verifyOtp: mockVerifyOtp,
      updateUser: mockUpdateUser,
    },
  })),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: vi.fn(() => ({
    auth: {
      signInWithOAuth: mockSignInWithOAuth,
    },
  })),
}));

import { GET } from "@/app/(auth)/auth/callback/route";
import { signInWithOAuthProvider } from "@/features/auth/auth.actions";

describe("Google OAuth client action & callback route", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    mockExchangeCodeForSession.mockReset();
    mockVerifyOtp.mockReset();
    mockUpdateUser.mockReset();
    mockUpdateUser.mockResolvedValue({ data: {}, error: null });
    mockSignInWithOAuth.mockReset();
  });

  it("blocks Google OAuth safely when disabled in Supabase Auth settings", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");
    vi.stubEnv("NEXT_PUBLIC_AUTH_GOOGLE_ENABLED", "true");
    vi.stubGlobal("window", { location: { origin: "http://localhost:3000" } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ external: { google: false } }),
      }))
    );

    const result = await signInWithOAuthProvider("google");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toContain("not enabled in Supabase Auth yet");
    }
    expect(mockSignInWithOAuth).not.toHaveBeenCalled();
  });

  it("starts PKCE OAuth with http://localhost:3000/auth/callback when Google is enabled", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");
    vi.stubEnv("NEXT_PUBLIC_AUTH_GOOGLE_ENABLED", "true");
    vi.stubGlobal("window", { location: { origin: "http://localhost:3000" } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ external: { google: true } }),
      }))
    );
    mockSignInWithOAuth.mockResolvedValue({
      data: {
        provider: "google",
        url: "https://example.supabase.co/auth/v1/authorize?provider=google",
      },
      error: null,
    });

    const result = await signInWithOAuthProvider("google");
    expect(result).toEqual({
      ok: true,
      redirectTo:
        "https://example.supabase.co/auth/v1/authorize?provider=google",
    });
    expect(mockSignInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo:
          "http://localhost:3000/auth/callback?next=%2Fonboarding%2Fphoto",
      },
    });
  });

  it("exchanges OAuth code and routes new, avatar-bearing, and returning users correctly", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");

    mockExchangeCodeForSession.mockResolvedValueOnce({
      data: { user: { id: "u1", user_metadata: { onboarding_completed: false } } },
      error: null,
    });
    const newRes = await GET(
      new NextRequest(
        "http://localhost:3000/auth/callback?code=pkce-code&next=/onboarding/photo"
      )
    );
    expect(newRes.headers.get("location")).toBe(
      "http://localhost:3000/onboarding/photo"
    );

    mockExchangeCodeForSession.mockResolvedValueOnce({
      data: {
        user: {
          id: "u1b",
          user_metadata: {
            onboarding_completed: false,
            avatar_url: "https://lh3.googleusercontent.com/a/photo.png",
          },
        },
      },
      error: null,
    });
    const oauthWithAvatarRes = await GET(
      new NextRequest(
        "http://localhost:3000/auth/callback?code=pkce-code&next=/onboarding/photo"
      )
    );
    expect(oauthWithAvatarRes.headers.get("location")).toBe(
      "http://localhost:3000/onboarding/welcome"
    );

    mockExchangeCodeForSession.mockResolvedValueOnce({
      data: { user: { id: "u2", user_metadata: { onboarding_completed: true } } },
      error: null,
    });
    const returningRes = await GET(
      new NextRequest(
        "http://localhost:3000/auth/callback?code=pkce-code&next=//evil.com"
      )
    );
    expect(returningRes.headers.get("location")).toBe(
      "http://localhost:3000/dashboard"
    );
  });

  it("maps disabled-provider OAuth errors cleanly to /login", async () => {
    const errRes = await GET(
      new NextRequest(
        "http://localhost:3000/auth/callback?error=validation_failed&error_description=Unsupported+provider:+provider+is+not+enabled"
      )
    );
    expect(errRes.headers.get("location")).toBe(
      "http://localhost:3000/login?error=google_not_configured"
    );
  });

  it("blocks open redirect via spoofed x-forwarded-host and comma-chained proxy headers", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://avtive.app");
    const res = await GET(
      new NextRequest("http://localhost:3000/auth/callback?error=access_denied", {
        headers: {
          "x-forwarded-host": "evil.example.com, proxy.internal",
          "x-forwarded-proto": "https, http",
        },
      })
    );
    const loc = res.headers.get("location") ?? "";
    expect(loc).toBe("https://www.avtive.app/login?error=auth_callback_failed");
    expect(loc).not.toContain("evil.example.com");
  });

  it("preserves My Team / My Self accountType through OAuth sign-up without overwriting completed accounts", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");
    vi.stubEnv("NEXT_PUBLIC_AUTH_GOOGLE_ENABLED", "true");
    vi.stubGlobal("window", { location: { origin: "http://localhost:3000" } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ external: { google: true } }),
      }))
    );
    mockSignInWithOAuth.mockResolvedValue({
      data: {
        provider: "google",
        url: "https://example.supabase.co/auth/v1/authorize?provider=google",
      },
      error: null,
    });

    const startRes = await signInWithOAuthProvider("google", {
      accountType: "team",
    });
    expect(startRes.ok).toBe(true);
    expect(mockSignInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo:
          "http://localhost:3000/auth/callback?next=%2Fonboarding%2Fphoto&accountType=team",
      },
    });

    // New un-onboarded OAuth user receives persisted onboarding intent
    mockExchangeCodeForSession.mockResolvedValueOnce({
      data: {
        user: { id: "new-oauth-1", user_metadata: { onboarding_completed: false } },
      },
      error: null,
    });
    const newCb = await GET(
      new NextRequest(
        "http://localhost:3000/auth/callback?code=pkce-team&next=/onboarding/photo&accountType=team"
      )
    );
    expect(newCb.headers.get("location")).toBe(
      "http://localhost:3000/onboarding/photo"
    );
    expect(mockUpdateUser).toHaveBeenCalledWith({
      data: { account_type: "team" },
    });

    // Existing completed user is NEVER overwritten by callback query params
    mockUpdateUser.mockClear();
    mockExchangeCodeForSession.mockResolvedValueOnce({
      data: {
        user: { id: "existing-oauth-2", user_metadata: { onboarding_completed: true } },
      },
      error: null,
    });
    const returningCb = await GET(
      new NextRequest(
        "http://localhost:3000/auth/callback?code=pkce-ret&next=/onboarding/photo&accountType=team"
      )
    );
    expect(returningCb.headers.get("location")).toBe(
      "http://localhost:3000/dashboard"
    );
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });
});
