import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockFrom = vi.fn();
const mockStorageFrom = vi.fn();
const mockAdminRpc = vi.fn();
const mockAdminFrom = vi.fn();
const mockGetFullUserProfile = vi.fn();
const mockResolveActiveWorkspaceContext = vi.fn();
const mockGetPlatformAdminRecord = vi.fn();
const mockGenerateSupportReply = vi.fn();

vi.mock("@/lib/env", () => ({
  isPublicSupabaseConfigured: () => true,
  isServerSupabaseAdminConfigured: () => true,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
    storage: { from: mockStorageFrom },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: mockAdminRpc,
    from: mockAdminFrom,
    storage: { from: mockStorageFrom },
  }),
}));

vi.mock("@/features/profile/profile.queries", () => ({
  getFullUserProfile: (...args: unknown[]) => mockGetFullUserProfile(...args),
}));

vi.mock("@/features/workspaces/workspaces.queries", () => ({
  resolveActiveWorkspaceContext: (...args: unknown[]) =>
    mockResolveActiveWorkspaceContext(...args),
}));

vi.mock("@/features/auth/auth.queries", () => ({
  getPlatformAdminRecord: (...args: unknown[]) =>
    mockGetPlatformAdminRecord(...args),
  getActiveAccountSuspension: async () => ({ suspended: false, reason: null }),
}));

vi.mock("@/lib/providers/ai", () => ({
  transcribeMeetingAudio: vi.fn().mockResolvedValue({
    ok: false,
    unconfigured: true,
    error: "Not configured",
  }),
  generateAvtiveAssistantReply: vi.fn().mockResolvedValue({
    ok: true,
    provider: "gemini",
    reply: "Hello from assistant",
  }),
  generateSupportAssistantReply: (...args: unknown[]) =>
    mockGenerateSupportReply(...args),
}));

import { GET as adminDocGet } from "@/app/api/admin/verification-doc/route";
import { POST as assistantPost } from "@/app/api/dashboard/assistant/route";
import { POST as recordingsPost } from "@/app/api/dashboard/smart-notes/recordings/route";
import { POST as exportsPost } from "@/app/api/exports/route";
import { POST as recommendationsPost } from "@/app/api/public/recommendations/route";
import { POST as reportsPost } from "@/app/api/public/reports/route";
import { POST as supportPost } from "@/app/api/support/chat/route";

describe("AVTIVE V1 — API Route Authorization, Consent & Isolation Checks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks AI Notetaker recording upload when explicit participant consent is missing", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u-1" } } });
    mockResolveActiveWorkspaceContext.mockResolvedValue({
      workspaceId: null,
      role: "owner",
      modulePermissions: null,
    });

    const formData = new FormData();
    formData.append("consentConfirmed", "false");
    formData.append(
      "file",
      new File([new Uint8Array([1, 2, 3])], "clip.webm", { type: "audio/webm" })
    );

    const req = new NextRequest(
      "http://localhost/api/dashboard/smart-notes/recordings",
      { method: "POST", body: formData }
    );
    const res = await recordingsPost(req);
    expect(res.status).toBe(400);
    const json = (await res.json()) as { error?: string };
    expect(json.error).toMatch(/consent/i);
  });

  it("denies Networking Chatbot to workspace Viewers without AI share permission (403)", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u-viewer" } } });
    mockGetFullUserProfile.mockResolvedValue({
      userId: "u-viewer",
      activeWorkspace: {
        id: "ws-2",
        isPersonal: false,
        role: "viewer",
        modulePermissions: null,
      },
      card: { name: "Viewer", usernameSlug: "viewer-1" },
    });

    const req = new NextRequest("http://localhost/api/dashboard/assistant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Show me team leads", history: [] }),
    });
    const res = await assistantPost(req);
    expect(res.status).toBe(403);
  });

  it("isolates Customer Support Chatbot from user workspace tables", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u-1" } } });
    mockGenerateSupportReply.mockResolvedValue({
      ok: true,
      provider: "gemini",
      reply: "Visit /exports to download your workspace data.",
    });

    const req = new NextRequest("http://localhost/api/support/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "How do I export contacts?", history: [] }),
    });
    const res = await supportPost(req);
    expect(res.status).toBe(200);
    // Support chat MUST NOT query user contacts, notes, or workspace tables
    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockGetFullUserProfile).not.toHaveBeenCalled();
  });

  it("blocks Data Export for workspace Viewers without contacts:export permission (403)", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u-viewer" } } });
    mockResolveActiveWorkspaceContext.mockResolvedValue({
      workspaceId: "ws-2",
      role: "viewer",
      modulePermissions: null,
    });

    const req = new NextRequest("http://localhost/api/exports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modules: ["contacts"], format: "csv" }),
    });
    const res = await exportsPost(req);
    expect(res.status).toBe(403);
  });

  it("blocks non-admin authenticated users from accessing private verification evidence (403)", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u-regular" } } });
    mockGetPlatformAdminRecord.mockResolvedValue({
      isAdmin: false,
      adminRole: null,
    });

    const req = new NextRequest(
      "http://localhost/api/admin/verification-doc?id=11111111-1111-4111-8111-111111111111&slot=document_front"
    );
    const res = await adminDocGet(req);
    expect(res.status).toBe(403);
  });

  it("validates public recommendation and public profile report payloads strictly", async () => {
    const badRecReq = new NextRequest(
      "http://localhost/api/public/recommendations",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: "short",
          recommenderName: "A",
          recommenderPosition: "B",
          rating: 7,
          content: "too short",
        }),
      }
    );
    const recRes = await recommendationsPost(badRecReq);
    expect(recRes.status).toBe(400);

    const badReportReq = new NextRequest("http://localhost/api/public/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: "bad slug!", reason: "invalid_reason" }),
    });
    const repRes = await reportsPost(badReportReq);
    expect(repRes.status).toBe(400);
  });
});
