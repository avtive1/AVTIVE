import { z } from "zod";

const publicSupabaseEnvSchema = z.object({
  url: z
    .string()
    .trim()
    .url("NEXT_PUBLIC_SUPABASE_URL must be a valid URL."),
  publishableKey: z
    .string()
    .trim()
    .min(
      1,
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY) is required."
    ),
});

const serverAdminEnvSchema = z.object({
  url: z
    .string()
    .trim()
    .url("NEXT_PUBLIC_SUPABASE_URL must be a valid URL."),
  secretKey: z
    .string()
    .trim()
    .min(1, "SUPABASE_SECRET_KEY is required on the server.")
    .regex(
      /^[A-Za-z0-9._-]+$/,
      "SUPABASE_SECRET_KEY must be an unmasked ASCII secret or service_role key without spaces or mask characters."
    )
    .refine(
      (val) => !val.startsWith("sb_publishable_"),
      "SUPABASE_SECRET_KEY must be a server secret/service_role key, not a publishable key."
    ),
});

const siteUrlSchema = z
  .string()
  .trim()
  .url("NEXT_PUBLIC_SITE_URL must be a valid URL.");

const appEnvSchema = z
  .enum(["development", "staging", "production"])
  .default("development");

const googleClientIdSchema = z
  .string()
  .trim()
  .min(
    1,
    "NEXT_PUBLIC_GOOGLE_CLIENT_ID is required for Google Identity Services."
  )
  .regex(
    /\.apps\.googleusercontent\.com$/,
    "NEXT_PUBLIC_GOOGLE_CLIENT_ID must be a valid Google OAuth Web Client ID ending in .apps.googleusercontent.com."
  );

export type PublicSupabaseEnv = z.infer<typeof publicSupabaseEnvSchema>;
export type ServerSupabaseAdminEnv = z.infer<typeof serverAdminEnvSchema>;
export type AppEnvironment = z.infer<typeof appEnvSchema>;

export type ConfiguredOAuthProviders = {
  google: boolean;
  apple: boolean;
  linkedin: boolean;
};

/**
 * Returns the validated public Google Web OAuth Client ID used by Google
 * Identity Services (`signInWithIdToken`), or null when not configured.
 * Uses a literal `process.env.NEXT_PUBLIC_*` lookup for Next.js browser inlining.
 */
export function getGoogleClientId(): string | null {
  const parsed = googleClientIdSchema.safeParse(
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? ""
  );
  return parsed.success ? parsed.data : null;
}

/**
 * Returns whether Google Identity Services ID token sign-in is fully configured
 * (Supabase public config + Google provider flag + valid Web Client ID).
 */
export function isGoogleIdentityServicesConfigured(): boolean {
  return (
    isPublicSupabaseConfigured() &&
    process.env.NEXT_PUBLIC_AUTH_GOOGLE_ENABLED === "true" &&
    getGoogleClientId() !== null
  );
}

/**
 * Returns whether public Supabase URL and publishable/anon key are configured
 * without throwing, allowing auth UI to degrade gracefully in unconfigured envs.
 */
export function isPublicSupabaseConfigured(): boolean {
  return publicSupabaseEnvSchema.safeParse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    publishableKey:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      "",
  }).success;
}

/**
 * Returns whether server-only Supabase admin credentials are configured.
 */
export function isServerSupabaseAdminConfigured(): boolean {
  if (typeof window !== "undefined") {
    return false;
  }

  return serverAdminEnvSchema.safeParse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    secretKey: process.env.SUPABASE_SECRET_KEY ?? "",
  }).success;
}

/**
 * Returns OAuth provider availability based on explicit configuration flags
 * and an active Supabase configuration.
 */
export function getConfiguredOAuthProviders(): ConfiguredOAuthProviders {
  const supabaseReady = isPublicSupabaseConfigured();
  if (!supabaseReady) {
    return { google: false, apple: false, linkedin: false };
  }

  return {
    google: process.env.NEXT_PUBLIC_AUTH_GOOGLE_ENABLED === "true",
    apple: process.env.NEXT_PUBLIC_AUTH_APPLE_ENABLED === "true",
    linkedin: process.env.NEXT_PUBLIC_AUTH_LINKEDIN_ENABLED === "true",
  };
}

/**
 * Reads and validates public Supabase configuration using literal property
 * lookups so Next.js can inline NEXT_PUBLIC_* values in browser bundles.
 */
export function getPublicSupabaseEnv(): PublicSupabaseEnv {
  const parsed = publicSupabaseEnvSchema.safeParse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    publishableKey:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      "",
  });

  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => issue.message).join(" ");
    throw new Error(`Invalid public Supabase configuration: ${details}`);
  }

  return parsed.data;
}

/**
 * Reads and validates server-only Supabase admin credentials.
 * Throws if invoked from a browser environment.
 */
export function getServerSupabaseAdminEnv(): ServerSupabaseAdminEnv {
  if (typeof window !== "undefined") {
    throw new Error(
      "Server-only Supabase admin credentials cannot be accessed in the browser."
    );
  }

  const parsed = serverAdminEnvSchema.safeParse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    secretKey: process.env.SUPABASE_SECRET_KEY ?? "",
  });

  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => issue.message).join(" ");
    throw new Error(`Invalid server Supabase configuration: ${details}`);
  }

  return parsed.data;
}

/**
 * Returns the validated canonical site URL used for auth callbacks and public sharing.
 */
export function getSiteUrl(): string {
  const parsed = siteUrlSchema.safeParse(process.env.NEXT_PUBLIC_SITE_URL ?? "");

  if (!parsed.success) {
    throw new Error("Invalid NEXT_PUBLIC_SITE_URL configuration.");
  }

  const normalized = parsed.data.replace(/\/+$/, "");
  try {
    const url = new URL(normalized);
    if (url.hostname.toLowerCase() === "avtive.app") {
      return "https://www.avtive.app";
    }
    return url.origin;
  } catch {
    return normalized;
  }
}

/**
 * Returns the active deployment environment tier.
 */
export function getAppEnvironment(): AppEnvironment {
  const raw = process.env.NEXT_PUBLIC_APP_ENV || "development";
  const parsed = appEnvSchema.safeParse(raw);
  return parsed.success ? parsed.data : "development";
}
