import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sanitizeRedirectPath } from "@/features/auth/auth.schemas";
import { isExternalOAuthProviderConfigured } from "@/features/dashboard/integrations.queries";
import {
  isUserAuthorizedForOtterApi,
  validateRecordingUrl,
} from "@/lib/providers/otter";
import {
  decryptOAuthToken,
  encryptOAuthToken,
  isTokenEncryptionConfigured,
} from "@/lib/security/token-crypto";

const ROOT = process.cwd();

function collectSourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectSourceFiles(full, out);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe("Production QA security hardening regressions", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("blocks control characters, protocol-relative URLs, and callback/API loops in sanitizeRedirectPath", () => {
    expect(sanitizeRedirectPath("/\t/evil.com")).toBe("/dashboard");
    expect(sanitizeRedirectPath("/\n/evil.com")).toBe("/dashboard");
    expect(sanitizeRedirectPath("/\r/evil.com")).toBe("/dashboard");
    expect(sanitizeRedirectPath("/api/cron/process-jobs")).toBe("/dashboard");
    expect(sanitizeRedirectPath("/auth/callback?code=abc")).toBe("/dashboard");
    expect(sanitizeRedirectPath("/workspaces/invite/abc123")).toBe(
      "/workspaces/invite/abc123"
    );
  });

  it("enforces minimum 32-char OAUTH_TOKEN_ENCRYPTION_KEY and strict GCM IV/tag lengths", () => {
    vi.stubEnv("OAUTH_TOKEN_ENCRYPTION_KEY", "too-short");
    expect(isTokenEncryptionConfigured()).toBe(false);
    expect(() => encryptOAuthToken("secret-token")).toThrow(/at least 32/i);

    vi.stubEnv(
      "OAUTH_TOKEN_ENCRYPTION_KEY",
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    );
    expect(isTokenEncryptionConfigured()).toBe(true);
    const enc = encryptOAuthToken("oauth-access-token-xyz");
    expect(decryptOAuthToken(enc)).toBe("oauth-access-token-xyz");

    // Truncated auth tag must be rejected
    const parts = enc.split(":");
    const shortTag = Buffer.from("short").toString("base64url");
    expect(() => decryptOAuthToken(`v1:${parts[1]}:${shortTag}:${parts[3]}`)).toThrow(
      /Invalid encrypted token envelope/i
    );
  });

  it("blocks IPv6 loopback, ULA, link-local, CGNAT, and cleartext HTTP in validateRecordingUrl", () => {
    expect(validateRecordingUrl("https://[::1]/audio.mp3").ok).toBe(false);
    expect(validateRecordingUrl("https://[fc00::1]/audio.mp3").ok).toBe(false);
    expect(validateRecordingUrl("https://[fe80::1]/audio.mp3").ok).toBe(false);
    expect(validateRecordingUrl("https://0.0.0.0/audio.mp3").ok).toBe(false);
    expect(validateRecordingUrl("https://127.0.0.2/audio.mp3").ok).toBe(false);
    expect(validateRecordingUrl("https://100.64.0.1/audio.mp3").ok).toBe(false);
    expect(validateRecordingUrl("http://cdn.example.com/audio.mp3").ok).toBe(false);
    expect(validateRecordingUrl("https://cdn.example.com/audio.mp3").ok).toBe(true);
  });

  it("enforces explicit user allowlist for shared Otter Enterprise API access", () => {
    vi.stubEnv("OTTER_ALLOWED_USER_IDS", "");
    vi.stubEnv("OTTER_DEFAULT_USER_ID", "");
    expect(isUserAuthorizedForOtterApi("user-a")).toBe(false);

    vi.stubEnv("OTTER_ALLOWED_USER_IDS", "user-a, user-b");
    expect(isUserAuthorizedForOtterApi("user-a")).toBe(true);
    expect(isUserAuthorizedForOtterApi("user-c")).toBe(false);
  });

  it("ensures zero Client Components import server-only admin client or token crypto", () => {
    const files = collectSourceFiles(path.join(ROOT, "src"));
    const violations: string[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      const isClientComponent = /^\s*["']use client["'];?/m.test(content);
      if (!isClientComponent) continue;
      if (
        /from\s+["']@\/lib\/supabase\/admin["']/.test(content) ||
        /from\s+["']@\/lib\/security\/token-crypto["']/.test(content)
      ) {
        violations.push(path.relative(ROOT, file));
      }
    }

    expect(violations).toEqual([]);
  });

  it("validates .vercelignore root anchoring and Hobby-compatible vercel.json schedule", () => {
    const vercelIgnore = fs.readFileSync(path.join(ROOT, ".vercelignore"), "utf8");
    const lines = vercelIgnore.split(/\r?\n/).map((l) => l.trim());
    // Must root-anchor /supabase so src/lib/supabase/ is NEVER excluded
    expect(lines).toContain("/supabase");
    expect(lines).not.toContain("supabase");
    expect(lines).toContain("/docs");
    expect(lines).toContain("/tests");
    expect(lines).toContain("/.env*");

    const vercelConfig = JSON.parse(
      fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8")
    ) as {
      schedules?: Record<
        string,
        { schedule?: string; path?: string; requestMethod?: string }
      >;
    };
    const job = vercelConfig.schedules?.["process-scheduled-jobs"];
    expect(job?.path).toBe("/api/cron/process-jobs");
    expect(job?.schedule).toBe("*/15 * * * *");
    expect(job?.requestMethod).toBe("POST");
  });

  it("never reports Instagram OAuth as configured when only Facebook Meta credentials exist", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test_value_1234567890");
    vi.stubEnv(
      "OAUTH_TOKEN_ENCRYPTION_KEY",
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    );
    vi.stubEnv("META_APP_ID", "123456789");
    vi.stubEnv("META_APP_SECRET", "meta_secret_example");

    expect(isExternalOAuthProviderConfigured("facebook").configured).toBe(true);
    const instagram = isExternalOAuthProviderConfigured("instagram");
    expect(instagram.configured).toBe(false);
    expect(instagram.missing.join(" ")).toMatch(/Instagram Business/i);
  });
});
