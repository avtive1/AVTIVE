import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const authUserState = { user: null as { id: string; email: string } | null };
const storageUploadMock = vi.fn();

vi.mock("@/lib/env", () => ({
  isPublicSupabaseConfigured: () => true,
  isServerSupabaseAdminConfigured: () => false,
  getConfiguredOAuthProviders: () => ({ google: true, apple: false, linkedin: false }),
  getSiteUrl: () => "http://localhost:3000",
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: async () => ({ data: { user: authUserState.user }, error: null }),
    },
    storage: {
      from: () => ({
        upload: storageUploadMock,
      }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => Promise.resolve({ count: 0, error: null }),
          order: () => ({ limit: async () => ({ data: [], error: null }) }),
          maybeSingle: async () => ({ data: null, error: null }),
        }),
      }),
    }),
  })),
}));

vi.mock("@/features/profile/profile.queries", () => ({
  getFullUserProfile: vi.fn(async () => ({
    userId: "user-1",
    authEmail: "alex@avtive.app",
    firstName: "Alex",
    initial: "A",
    workspaceName: "Alex's Workspace",
    accountType: "self",
    onboardingCompleted: true,
    profileCompletionPercent: 80,
    entitledTier: "basic",
    card: {
      usernameSlug: "alex-a1b2c3",
      name: "Alex",
      title: "Designer",
      organization: "Avtive",
    },
  })),
}));

import { POST as cardScanPost } from "@/app/api/dashboard/card-scan/route";
import { POST as smartNotesPost } from "@/app/api/dashboard/smart-notes/route";
import { POST as assistantPost } from "@/app/api/dashboard/assistant/route";
import { GET as linkedAccountConnectGet } from "@/app/api/linked-accounts/[provider]/connect/route";
import { resolveLocalOcrAssets } from "@/features/onboarding/resume-ocr";

describe("Stage 5 Dashboard Integration API Routes", () => {
  const origGemini = process.env.GEMINI_API_KEY;
  const origOpenAi = process.env.OPENAI_API_KEY;
  const origLinkedIn = process.env.LINKEDIN_CLIENT_ID;

  beforeEach(() => {
    authUserState.user = null;
    storageUploadMock.mockReset();
    storageUploadMock.mockResolvedValue({ error: null });
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.LINKEDIN_CLIENT_ID;
  });

  afterEach(() => {
    if (origGemini !== undefined) process.env.GEMINI_API_KEY = origGemini;
    if (origOpenAi !== undefined) process.env.OPENAI_API_KEY = origOpenAi;
    if (origLinkedIn !== undefined) process.env.LINKEDIN_CLIENT_ID = origLinkedIn;
  });

  it("rejects unauthenticated requests to card-scan, smart-notes, and assistant with 401", async () => {
    const scanRes = await cardScanPost(
      new NextRequest("http://localhost:3000/api/dashboard/card-scan", {
        method: "POST",
      })
    );
    expect(scanRes.status).toBe(401);

    const notesRes = await smartNotesPost(
      new NextRequest("http://localhost:3000/api/dashboard/smart-notes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: "Sync", rawInput: "Notes content here..." }),
      })
    );
    expect(notesRes.status).toBe(401);

    const chatRes = await assistantPost(
      new NextRequest("http://localhost:3000/api/dashboard/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: "Hello" }),
      })
    );
    expect(chatRes.status).toBe(401);
  });

  it("rejects spoofed/SVG uploads on card-scan with 400", async () => {
    authUserState.user = { id: "user-1", email: "alex@avtive.app" };
    const form = new FormData();
    form.append(
      "file",
      new File(["<svg><script>alert(1)</script></svg>"], "evil.png", {
        type: "image/png",
      })
    );
    const req = new NextRequest("http://localhost:3000/api/dashboard/card-scan", {
      method: "POST",
      body: form,
    });

    const res = await cardScanPost(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/Unsupported image format/i);
  });

  it("returns honest 503 unconfigured status on Smart Notes and Assistant when AI keys are absent", async () => {
    authUserState.user = { id: "user-1", email: "alex@avtive.app" };

    const notesRes = await smartNotesPost(
      new NextRequest("http://localhost:3000/api/dashboard/smart-notes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: "Client Sync",
          rawInput: "Met with Fatima to finalize launch dates and follow-up deliverables.",
        }),
      })
    );
    expect(notesRes.status).toBe(503);
    const notesJson = await notesRes.json();
    expect(notesJson.unconfigured).toBe(true);

    const chatRes = await assistantPost(
      new NextRequest("http://localhost:3000/api/dashboard/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: "How do I share my card?" }),
      })
    );
    expect(chatRes.status).toBe(503);
    const chatJson = await chatRes.json();
    expect(chatJson.unconfigured).toBe(true);
  });

  it("redirects Linked Accounts connect honestly when external OAuth provider is unconfigured", async () => {
    authUserState.user = { id: "user-1", email: "alex@avtive.app" };
    const res = await linkedAccountConnectGet(
      new NextRequest("http://localhost:3000/api/linked-accounts/linkedin/connect"),
      { params: Promise.resolve({ provider: "linkedin" }) }
    );
    expect(res.status).toBe(307);
    const loc = res.headers.get("location") ?? "";
    expect(loc).toContain("/dashboard/linked-accounts");
    expect(loc).toContain("error=provider_unconfigured");
    expect(loc).toContain("provider=linkedin");
  });

  it("uploads valid PNG to private card-scans storage and runs local OCR independently of SUPABASE_SECRET_KEY", async () => {
    expect(resolveLocalOcrAssets()).not.toBeNull();
    authUserState.user = { id: "user-1", email: "alex@avtive.app" };

    // Valid minimal 1x1 PNG (blank image — should store cleanly and return 422 OCR_EMPTY rather than 500)
    const minimalPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64"
    );
    const form = new FormData();
    form.append("file", new File([minimalPng], "blank-card.png", { type: "image/png" }));

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const res = await cardScanPost(
        new NextRequest("http://localhost:3000/api/dashboard/card-scan", {
          method: "POST",
          body: form,
        })
      );

      expect(storageUploadMock).toHaveBeenCalledTimes(1);
      expect(storageUploadMock.mock.calls[0]?.[0]).toMatch(/^user-1\/\d+-blank-card\.png$/);
      expect(res.status).toBe(422);
      const json = await res.json();
      expect(json.reason).toBe("OCR_EMPTY");
      expect(json.storagePath).toMatch(/^user-1\/\d+-blank-card\.png$/);
    } finally {
      errorSpy.mockRestore();
    }
  }, 15_000);
});
