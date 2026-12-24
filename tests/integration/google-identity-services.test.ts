import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockSignInWithIdToken = vi.fn();
const mockUpdateUser = vi.fn(async () => ({ data: {}, error: null }));
const mockSignInWithOAuth = vi.fn();

vi.mock("@/lib/supabase/client", () => ({
  createClient: vi.fn(() => ({
    auth: {
      signInWithIdToken: mockSignInWithIdToken,
      updateUser: mockUpdateUser,
      signInWithOAuth: mockSignInWithOAuth,
    },
  })),
}));

import { signInWithGoogleIdToken } from "@/features/auth/auth.actions";
import { resolvePostAuthDestination } from "@/features/auth/auth.schemas";
import {
  generateGoogleNoncePair,
  getGoogleButtonWidth,
  GOOGLE_GSI_SCRIPT_SRC,
} from "@/features/auth/google-identity";
import {
  getGoogleClientId,
  isGoogleIdentityServicesConfigured,
} from "@/lib/env";

const VALID_CLIENT_ID =
  "580225156522-exampleclient123.apps.googleusercontent.com";

describe("Google Identity Services (GIS) helpers & env config", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("generates a unique cryptographically random nonce and matching SHA-256 hex digest", async () => {
    const first = await generateGoogleNoncePair();
    const second = await generateGoogleNoncePair();

    expect(first.rawNonce.length).toBeGreaterThanOrEqual(40);
    expect(first.rawNonce).not.toBe(second.rawNonce);
    expect(first.hashedNonce).toMatch(/^[0-9a-f]{64}$/);
    expect(first.hashedNonce).not.toBe(first.rawNonce);

    const expectedHash = createHash("sha256")
      .update(first.rawNonce, "utf8")
      .digest("hex");
    expect(first.hashedNonce).toBe(expectedHash);
  });

  it("clamps Google button widths to [200, 400]", () => {
    expect(getGoogleButtonWidth(0)).toBe(320);
    expect(getGoogleButtonWidth(Number.NaN)).toBe(320);
    expect(getGoogleButtonWidth(120)).toBe(200);
    expect(getGoogleButtonWidth(360)).toBe(360);
    expect(getGoogleButtonWidth(640)).toBe(400);
  });

  it("validates NEXT_PUBLIC_GOOGLE_CLIENT_ID and gates GIS configuration properly", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");
    vi.stubEnv("NEXT_PUBLIC_AUTH_GOOGLE_ENABLED", "true");
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "");
    expect(getGoogleClientId()).toBeNull();
    expect(isGoogleIdentityServicesConfigured()).toBe(false);

    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "not-a-google-client-id");
    expect(getGoogleClientId()).toBeNull();
    expect(isGoogleIdentityServicesConfigured()).toBe(false);

    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", VALID_CLIENT_ID);
    expect(getGoogleClientId()).toBe(VALID_CLIENT_ID);
    expect(isGoogleIdentityServicesConfigured()).toBe(true);

    vi.stubEnv("NEXT_PUBLIC_AUTH_GOOGLE_ENABLED", "false");
    expect(isGoogleIdentityServicesConfigured()).toBe(false);
  });

  it("resolves post-auth destinations consistently and blocks open redirects", () => {
    expect(
      resolvePostAuthDestination(undefined, { onboarding_completed: false })
    ).toBe("/onboarding/photo");
    expect(
      resolvePostAuthDestination("/onboarding/photo", {
        onboarding_completed: false,
        avatar_url: "https://lh3.googleusercontent.com/a/avatar.png",
      })
    ).toBe("/onboarding/welcome");
    expect(
      resolvePostAuthDestination("/onboarding/photo", {
        onboarding_completed: true,
      })
    ).toBe("/dashboard");
    expect(
      resolvePostAuthDestination("//evil.example/phish", {
        onboarding_completed: true,
      })
    ).toBe("/dashboard");
    expect(
      resolvePostAuthDestination("/workspaces/invite/abc-123", {
        onboarding_completed: true,
      })
    ).toBe("/workspaces/invite/abc-123");
  });

  it("allows Google Identity Services in next.config.ts CSP and COOP headers", () => {
    const nextConfigSrc = fs.readFileSync(
      path.join(process.cwd(), "next.config.ts"),
      "utf8"
    );
    expect(GOOGLE_GSI_SCRIPT_SRC).toBe("https://accounts.google.com/gsi/client");
    expect(nextConfigSrc).toContain("https://accounts.google.com/gsi/client");
    expect(nextConfigSrc).toContain("https://accounts.google.com/gsi/style");
    expect(nextConfigSrc).toContain("frame-src 'self' https://accounts.google.com/gsi/");
    expect(nextConfigSrc).toContain("Cross-Origin-Opener-Policy");
    expect(nextConfigSrc).toContain("same-origin-allow-popups");
  });

  it("documents NEXT_PUBLIC_GOOGLE_CLIENT_ID without secrets in .env.example", () => {
    const envExample = fs.readFileSync(
      path.join(process.cwd(), ".env.example"),
      "utf8"
    );
    expect(envExample).toContain("NEXT_PUBLIC_GOOGLE_CLIENT_ID=");
    expect(envExample).not.toMatch(/NEXT_PUBLIC_GOOGLE_CLIENT_SECRET/);
  });
});

describe("signInWithGoogleIdToken Supabase integration", () => {
  beforeEach(() => {
    mockSignInWithIdToken.mockReset();
    mockUpdateUser.mockReset();
    mockUpdateUser.mockResolvedValue({ data: {}, error: null });
    mockSignInWithOAuth.mockReset();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");
    vi.stubEnv("NEXT_PUBLIC_AUTH_GOOGLE_ENABLED", "true");
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", VALID_CLIENT_ID);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("passes raw nonce to Supabase signInWithIdToken and persists team intent for new users", async () => {
    const { rawNonce } = await generateGoogleNoncePair();
    mockSignInWithIdToken.mockResolvedValueOnce({
      data: {
        user: {
          id: "gis-new-team",
          user_metadata: { onboarding_completed: false },
        },
        session: { access_token: "token" },
      },
      error: null,
    });

    const result = await signInWithGoogleIdToken({
      credential: "eyJhbGciOiJSUzI1NiJ9.payload.sig",
      nonce: rawNonce,
      accountType: "team",
    });

    expect(mockSignInWithIdToken).toHaveBeenCalledWith({
      provider: "google",
      token: "eyJhbGciOiJSUzI1NiJ9.payload.sig",
      nonce: rawNonce,
    });
    expect(mockUpdateUser).toHaveBeenCalledWith({
      data: { account_type: "team" },
    });
    expect(result).toEqual({
      ok: true,
      redirectTo: "/onboarding/photo",
    });
  });

  it("persists self intent for new self sign-up and routes avatar-bearing users to /onboarding/welcome", async () => {
    const { rawNonce } = await generateGoogleNoncePair();
    mockSignInWithIdToken.mockResolvedValueOnce({
      data: {
        user: {
          id: "gis-new-self",
          user_metadata: {
            onboarding_completed: false,
            avatar_url: "https://lh3.googleusercontent.com/a/photo.png",
          },
        },
        session: { access_token: "token" },
      },
      error: null,
    });

    const result = await signInWithGoogleIdToken({
      credential: "header.payload.signature",
      nonce: rawNonce,
      accountType: "self",
    });

    expect(mockUpdateUser).toHaveBeenCalledWith({
      data: { account_type: "self" },
    });
    expect(result).toEqual({
      ok: true,
      redirectTo: "/onboarding/welcome",
    });
  });

  it("never overwrites account_type for existing completed users and routes them to /dashboard", async () => {
    const { rawNonce } = await generateGoogleNoncePair();
    mockSignInWithIdToken.mockResolvedValueOnce({
      data: {
        user: {
          id: "gis-returning",
          user_metadata: {
            onboarding_completed: true,
            account_type: "self",
            avatar_url: "https://lh3.googleusercontent.com/a/existing.png",
          },
        },
        session: { access_token: "token" },
      },
      error: null,
    });

    const result = await signInWithGoogleIdToken({
      credential: "header.payload.signature",
      nonce: rawNonce,
      accountType: "team",
      next: "/onboarding/photo",
    });

    expect(mockUpdateUser).not.toHaveBeenCalled();
    expect(result).toEqual({
      ok: true,
      redirectTo: "/dashboard",
    });
  });

  it("preserves workspace invite nextPath and sanitizes open redirects", async () => {
    const { rawNonce } = await generateGoogleNoncePair();
    mockSignInWithIdToken.mockResolvedValueOnce({
      data: {
        user: {
          id: "gis-invite",
          user_metadata: { onboarding_completed: true },
        },
      },
      error: null,
    });

    const inviteRes = await signInWithGoogleIdToken({
      credential: "header.payload.signature",
      nonce: rawNonce,
      next: "/workspaces/invite/tok-123",
    });
    expect(inviteRes).toEqual({
      ok: true,
      redirectTo: "/workspaces/invite/tok-123",
    });

    mockSignInWithIdToken.mockResolvedValueOnce({
      data: {
        user: {
          id: "gis-evil",
          user_metadata: { onboarding_completed: true },
        },
      },
      error: null,
    });
    const evilRes = await signInWithGoogleIdToken({
      credential: "header.payload.signature",
      nonce: rawNonce,
      next: "https://evil.example/steal",
    });
    expect(evilRes).toEqual({
      ok: true,
      redirectTo: "/dashboard",
    });
  });

  it("handles cancelled empty credential, missing nonce, and Supabase nonce mismatch errors safely", async () => {
    const emptyCred = await signInWithGoogleIdToken({
      credential: "   ",
      nonce: "abc",
    });
    expect(emptyCred.ok).toBe(false);
    expect(mockSignInWithIdToken).not.toHaveBeenCalled();

    const missingNonce = await signInWithGoogleIdToken({
      credential: "header.payload.sig",
      nonce: "",
    });
    expect(missingNonce.ok).toBe(false);
    expect(mockSignInWithIdToken).not.toHaveBeenCalled();

    mockSignInWithIdToken.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { message: "Passed nonce and nonce in id_token should either both exist or not.", status: 400 },
    });
    const nonceFail = await signInWithGoogleIdToken({
      credential: "header.payload.sig",
      nonce: "wrong-nonce",
    });
    expect(nonceFail.ok).toBe(false);
    if (!nonceFail.ok) {
      expect(nonceFail.formError.toLowerCase()).toContain("security check failed");
    }
  });
});
