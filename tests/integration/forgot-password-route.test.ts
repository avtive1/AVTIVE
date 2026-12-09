import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const mockResetPasswordForEmail = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      resetPasswordForEmail: mockResetPasswordForEmail,
    },
  })),
}));

import { POST } from "@/app/api/auth/forgot-password/route";

function jsonRequest(body: unknown) {
  return new NextRequest("http://localhost:3000/api/auth/forgot-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("POST /api/auth/forgot-password", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    mockResetPasswordForEmail.mockReset();
  });

  it("returns 400 on malformed JSON or invalid email", async () => {
    const badJson = await POST(jsonRequest("{bad"));
    expect(badJson.status).toBe(400);

    const badEmail = await POST(jsonRequest({ email: "invalid-email" }));
    expect(badEmail.status).toBe(400);
  });

  it("returns 503 when Supabase env configuration is missing", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");

    const response = await POST(jsonRequest({ email: "user@example.com" }));
    expect(response.status).toBe(503);
    const data = (await response.json()) as { error?: string };
    expect(data.error).toContain("not configured");
  });

  it("returns non-enumerating 200 response when Supabase reset succeeds", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://app.avtive.app");
    mockResetPasswordForEmail.mockResolvedValue({ error: null });

    const response = await POST(jsonRequest({ email: "User@Example.com" }));
    expect(response.status).toBe(200);
    expect(mockResetPasswordForEmail).toHaveBeenCalledWith("user@example.com", {
      redirectTo: "https://app.avtive.app/auth/callback?next=/update-password",
    });

    const data = (await response.json()) as { message?: string };
    expect(data.message).toContain("If an account exists");
  });

  it("maps provider rate limits cleanly", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
    mockResetPasswordForEmail.mockResolvedValue({
      error: { status: 429, message: "Rate limit exceeded" },
    });

    const response = await POST(jsonRequest({ email: "user@example.com" }));
    expect(response.status).toBe(429);
  });
});
