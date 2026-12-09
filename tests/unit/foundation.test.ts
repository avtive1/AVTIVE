import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getAppEnvironment,
  getPublicSupabaseEnv,
  getServerSupabaseAdminEnv,
  getSiteUrl,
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

  it("validates site URL and strips trailing slashes", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://app.avtive.app/");
    expect(getSiteUrl()).toBe("https://app.avtive.app");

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
