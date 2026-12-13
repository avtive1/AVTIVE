import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockAdminExistingMaybeSingle = vi.fn();
const mockAdminInsertSingle = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
    },
  })),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => ({
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn(() => ({
            eq: vi.fn(() => ({
              maybeSingle: mockAdminExistingMaybeSingle,
            })),
          })),
        })),
      })),
      insert: vi.fn(() => ({
        select: vi.fn(() => ({
          single: mockAdminInsertSingle,
        })),
      })),
    })),
  })),
}));

import { POST as otterApiPost } from "@/app/api/dashboard/smart-notes/otter/route";
import { POST as otterWebhookPost } from "@/app/api/webhooks/otter/route";

describe("Phase 9 — Otter.ai API & Webhook routes", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    mockGetUser.mockReset();
    mockAdminExistingMaybeSingle.mockReset();
    mockAdminInsertSingle.mockReset();
  });

  it("returns 503 on authenticated Otter import when OTTER_API_KEY is not configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");
    vi.stubEnv("OTTER_API_KEY", "");
    mockGetUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });

    const req = new NextRequest(
      "http://localhost:3000/api/dashboard/smart-notes/otter",
      {
        method: "POST",
        body: JSON.stringify({
          action: "fetch_conversation",
          conversationId: "conv_123",
        }),
      }
    );
    const res = await otterApiPost(req);
    expect(res.status).toBe(503);
  });

  it("rejects forged Otter webhook signatures with 401 and deduplicates valid conversation.completed events", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test");
    vi.stubEnv("OTTER_API_KEY", "otter_key_123");
    vi.stubEnv("OTTER_WEBHOOK_SECRET", "whsec_test_999");

    const rawBody = JSON.stringify({
      event: "conversation.completed",
      conversation_id: "conv_dup_1",
      user_id: "11111111-1111-4111-8111-111111111111",
    });

    // 1. Invalid signature -> 401
    const badRes = await otterWebhookPost(
      new NextRequest("http://localhost:3000/api/webhooks/otter", {
        method: "POST",
        headers: { "x-otter-signature": "sha256=0000" },
        body: rawBody,
      })
    );
    expect(badRes.status).toBe(401);

    // 2. Valid signature -> fetches server-side transcript and prevents duplicate save
    const validSig = createHmac("sha256", "whsec_test_999")
      .update(rawBody, "utf8")
      .digest("hex");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          id: "conv_dup_1",
          title: "Partner Kickoff",
          status: "completed",
          abstract_summary: "Agreed on launch scope.",
          action_items: ["Share onboarding docs"],
          transcripts: [
            { speaker_name: "Sam", start_offset: 5, transcript: "Welcome everyone." },
          ],
        }),
      }))
    );

    mockAdminExistingMaybeSingle.mockResolvedValueOnce({
      data: { id: "existing-note-id" },
      error: null,
    });

    const dupRes = await otterWebhookPost(
      new NextRequest("http://localhost:3000/api/webhooks/otter", {
        method: "POST",
        headers: { "x-otter-signature": `sha256=${validSig}` },
        body: rawBody,
      })
    );
    expect(dupRes.status).toBe(200);
    const dupJson = (await dupRes.json()) as { ok: boolean; duplicate: boolean };
    expect(dupJson.ok).toBe(true);
    expect(dupJson.duplicate).toBe(true);
    expect(mockAdminInsertSingle).not.toHaveBeenCalled();
  });
});
