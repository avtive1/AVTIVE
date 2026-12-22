import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getAppEnvironment,
  getPublicSupabaseEnv,
  getServerSupabaseAdminEnv,
  getSiteUrl,
  isServerSupabaseAdminConfigured,
} from "@/lib/env";
import { AppError, toUserSafeError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";

describe("Stage 1 foundation: env validation", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("throws a clear error when public Supabase env vars are missing", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");

    expect(() => getPublicSupabaseEnv()).toThrow(
      "Invalid public Supabase configuration"
    );
  });

  it("reads validated public Supabase env vars", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");

    expect(getPublicSupabaseEnv()).toEqual({
      url: "https://example.supabase.co",
      publishableKey: "sb_publishable_test",
    });
  });

  it("prevents reading admin credentials when window is defined", () => {
    vi.stubGlobal("window", {});
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "secret-key");

    expect(() => getServerSupabaseAdminEnv()).toThrow(
      "cannot be accessed in the browser"
    );
    expect(() => createAdminClient()).toThrow(
      "cannot be accessed in the browser"
    );
  });

  it("rejects masked non-ASCII, whitespace-corrupted, or publishable keys as SUPABASE_SECRET_KEY", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");

    // Reproduces masked output from `supabase projects api-keys` without `--reveal`
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_abc123\u00b7\u00b7\u00b7\u00b7\u00b7\u00b7\u00b7\u00b7");
    expect(isServerSupabaseAdminConfigured()).toBe(false);
    expect(() => getServerSupabaseAdminEnv()).toThrow(/unmasked ASCII/i);

    // Rejects accidentally configured publishable key
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_publishable_1234567890abcdef");
    expect(isServerSupabaseAdminConfigured()).toBe(false);
    expect(() => getServerSupabaseAdminEnv()).toThrow(/not a publishable key/i);

    // Accepts genuine unmasked modern secret and legacy JWT service_role keys
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_validKey_1234567890abcdef");
    expect(isServerSupabaseAdminConfigured()).toBe(true);

    vi.stubEnv(
      "SUPABASE_SECRET_KEY",
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.sig123"
    );
    expect(isServerSupabaseAdminConfigured()).toBe(true);
  });

  it("validates site URL, normalizes bare apex avtive.app to www.avtive.app, and strips trailing slashes", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://www.avtive.app/");
    expect(getSiteUrl()).toBe("https://www.avtive.app");

    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://avtive.app/");
    expect(getSiteUrl()).toBe("https://www.avtive.app");

    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "not-a-url");
    expect(() => getSiteUrl()).toThrow("Invalid NEXT_PUBLIC_SITE_URL");
  });

  it("defaults app environment to development for unrecognized values", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_ENV", "staging");
    expect(getAppEnvironment()).toBe("staging");

    vi.stubEnv("NEXT_PUBLIC_APP_ENV", "unknown");
    expect(getAppEnvironment()).toBe("development");
  });
});

describe("Stage 1 foundation: error handling", () => {
  it("preserves user-safe messages for AppError instances", () => {
    const error = new AppError({
      code: "VALIDATION_ERROR",
      userMessage: "Please check your profile details.",
      message: "Internal Zod failure details",
    });

    expect(toUserSafeError(error)).toEqual({
      code: "VALIDATION_ERROR",
      message: "Please check your profile details.",
      statusCode: 400,
    });
  });

  it("masks unknown errors with a generic fallback message", () => {
    const error = new Error("postgres://user:secret@host/db failed");

    expect(toUserSafeError(error)).toEqual({
      code: "INTERNAL_ERROR",
      message: "Something went wrong. Please try again.",
      statusCode: 500,
    });
  });
});
