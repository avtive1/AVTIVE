import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const rpcMock = vi.fn();
const isAdminConfiguredMock = vi.fn(() => true);
const serverCreateClientMock = vi.fn();

vi.mock("@/lib/env", () => ({
  isPublicSupabaseConfigured: () => true,
  isServerSupabaseAdminConfigured: () => isAdminConfiguredMock(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => ({
    rpc: rpcMock,
  })),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: serverCreateClientMock,
}));

import { POST as submitLeadPost } from "@/app/api/public/leads/route";
import { POST as respondConnectionPost } from "@/app/api/public/connections/respond/route";
import { extractTrustedClientIp } from "@/lib/security/client-ip";

function makeJsonRequest(
  url: string,
  body: unknown,
  headers: Record<string, string> = { "x-vercel-forwarded-for": "203.0.113.10" }
) {
  return new NextRequest(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

describe("Public Leads & Connection Response API routes (hardened)", () => {
  beforeEach(() => {
    rpcMock.mockReset();
    serverCreateClientMock.mockReset();
    isAdminConfiguredMock.mockReset();
    isAdminConfiguredMock.mockReturnValue(true);
  });

  it("extracts trusted validated client IPs and rejects spoofed/malformed values", () => {
    const reqVercel = makeJsonRequest("http://localhost:3000/api/public/leads", {}, {
      "x-vercel-forwarded-for": "198.51.100.7",
      "x-forwarded-for": "1.1.1.1, 2.2.2.2",
    });
    expect(extractTrustedClientIp(reqVercel)).toBe("198.51.100.7");

    const reqSpoofed = makeJsonRequest("http://localhost:3000/api/public/leads", {}, {
      "x-forwarded-for": "not-an-ip-spoof;drop-table",
    });
    expect(extractTrustedClientIp(reqSpoofed)).toBe("unknown");

    const reqIpv6 = makeJsonRequest("http://localhost:3000/api/public/leads", {}, {
      "x-real-ip": "[2001:db8::1]:443",
    });
    expect(extractTrustedClientIp(reqIpv6)).toBe("2001:db8::1");

    const reqMapped = makeJsonRequest("http://localhost:3000/api/public/leads", {}, {
      "x-real-ip": "::ffff:203.0.113.42",
    });
    expect(extractTrustedClientIp(reqMapped)).toBe("203.0.113.42");
  });

  it("returns 503 when SUPABASE_SECRET_KEY is not configured and never falls back to anon client", async () => {
    isAdminConfiguredMock.mockReturnValue(false);

    const res = await submitLeadPost(
      makeJsonRequest("http://localhost:3000/api/public/leads", {
        slug: "alex-rivera-a1b2c3",
        source: "qr",
        clientSubmissionId: "client-sub-0001",
        visitorName: "Taylor Morgan",
      })
    );

    expect(res.status).toBe(503);
    expect(serverCreateClientMock).not.toHaveBeenCalled();
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("creates a pending connection via service_role admin client and accepts 51-60 char workspace slugs", async () => {
    const workspaceSlug = "enterprise-summit-team-card-slug-2026-avtive-workspace1"; // 55 chars
    expect(workspaceSlug.length).toBeGreaterThan(50);
    expect(workspaceSlug.length).toBeLessThanOrEqual(60);

    rpcMock.mockResolvedValueOnce({
      data: {
        status: "created",
        submission_id: "sub-1",
        connection_id: "conn-1",
        follow_up_scheduled: true,
      },
      error: null,
    });

    const res = await submitLeadPost(
      makeJsonRequest("http://localhost:3000/api/public/leads", {
        slug: workspaceSlug,
        source: "qr",
        clientSubmissionId: "client-sub-0001",
        visitorName: "Taylor Morgan",
        visitorEmail: "taylor@example.com",
        communicationConsent: true,
      })
    );

    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.status).toBe("created");
    expect(json.connectionId).toBe("conn-1");
    expect(json.followUpScheduled).toBe(true);
    expect(json.responseUrl).toMatch(/^\/c\/[a-f0-9]{48}$/);
    expect(serverCreateClientMock).not.toHaveBeenCalled();

    expect(rpcMock).toHaveBeenCalledWith(
      "submit_public_lead",
      expect.objectContaining({
        p_slug: workspaceSlug,
        p_source: "qr_code",
        p_client_submission_id: "client-sub-0001",
        p_visitor_name: "Taylor Morgan",
        p_rate_key: expect.stringMatching(new RegExp(`^lead:${workspaceSlug}:[a-f0-9]{24}$`)),
      })
    );
  });

  it("rejects invalid payloads with 400 before touching database", async () => {
    const res = await submitLeadPost(
      makeJsonRequest("http://localhost:3000/api/public/leads", {
        slug: "bad slug!!",
        source: "qr",
        clientSubmissionId: "short",
        visitorName: "",
      })
    );

    expect(res.status).toBe(400);
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("returns 200 duplicate on idempotent retry and 429 when rate-limited", async () => {
    rpcMock.mockResolvedValueOnce({
      data: { status: "duplicate", submission_id: "sub-1", connection_id: "conn-1" },
      error: null,
    });

    const dupRes = await submitLeadPost(
      makeJsonRequest("http://localhost:3000/api/public/leads", {
        slug: "alex-rivera-a1b2c3",
        source: "nfc",
        clientSubmissionId: "client-sub-0001",
        visitorName: "Taylor Morgan",
      })
    );
    expect(dupRes.status).toBe(200);

    rpcMock.mockResolvedValueOnce({
      data: { status: "rate_limited" },
      error: null,
    });

    const limitedRes = await submitLeadPost(
      makeJsonRequest("http://localhost:3000/api/public/leads", {
        slug: "alex-rivera-a1b2c3",
        source: "link",
        clientSubmissionId: "client-sub-0002",
        visitorName: "Taylor Morgan",
      })
    );
    expect(limitedRes.status).toBe(429);
  });

  it("rejects private/missing cards with 404 and disabled capture with 403", async () => {
    rpcMock.mockResolvedValueOnce({ data: { status: "not_found" }, error: null });
    const notFoundRes = await submitLeadPost(
      makeJsonRequest("http://localhost:3000/api/public/leads", {
        slug: "private-profile-99",
        source: "link",
        clientSubmissionId: "client-sub-0003",
        visitorName: "Taylor Morgan",
      })
    );
    expect(notFoundRes.status).toBe(404);

    rpcMock.mockResolvedValueOnce({ data: { status: "disabled" }, error: null });
    const disabledRes = await submitLeadPost(
      makeJsonRequest("http://localhost:3000/api/public/leads", {
        slug: "alex-rivera-a1b2c3",
        source: "link",
        clientSubmissionId: "client-sub-0004",
        visitorName: "Taylor Morgan",
      })
    );
    expect(disabledRes.status).toBe(403);
  });

  it("records recipient Accept / Reject via service_role RPC, blocks replay (409), expiry (410), and rate limit (429)", async () => {
    rpcMock
      .mockResolvedValueOnce({ data: { allowed: true, hits: 1, limit: 20 }, error: null })
      .mockResolvedValueOnce({
        data: {
          status: "updated",
          decision: "accepted",
          owner_name: "Alex Rivera",
          contact_name: "Taylor Morgan",
        },
        error: null,
      });

    const res = await respondConnectionPost(
      makeJsonRequest("http://localhost:3000/api/public/connections/respond", {
        token: "a".repeat(48),
        decision: "accepted",
      })
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.decision).toBe("accepted");
    expect(rpcMock).toHaveBeenCalledWith(
      "check_public_rate_limit",
      expect.objectContaining({
        p_bucket_key: expect.stringMatching(/^conn-respond:[a-f0-9]{24}$/),
      })
    );
    expect(rpcMock).toHaveBeenCalledWith(
      "respond_to_connection",
      expect.objectContaining({
        p_decision: "accepted",
        p_token_hash: expect.stringMatching(/^[a-f0-9]{64}$/),
      })
    );

    // Replay blocked (409)
    rpcMock
      .mockResolvedValueOnce({ data: { allowed: true, hits: 2, limit: 20 }, error: null })
      .mockResolvedValueOnce({
        data: { status: "already_responded", decision: "accepted" },
        error: null,
      });
    const replayRes = await respondConnectionPost(
      makeJsonRequest("http://localhost:3000/api/public/connections/respond", {
        token: "a".repeat(48),
        decision: "rejected",
      })
    );
    expect(replayRes.status).toBe(409);

    // Expired link (410)
    rpcMock
      .mockResolvedValueOnce({ data: { allowed: true, hits: 3, limit: 20 }, error: null })
      .mockResolvedValueOnce({ data: { status: "expired" }, error: null });
    const expiredRes = await respondConnectionPost(
      makeJsonRequest("http://localhost:3000/api/public/connections/respond", {
        token: "b".repeat(48),
        decision: "accepted",
      })
    );
    expect(expiredRes.status).toBe(410);

    // Rate limited (429)
    rpcMock.mockResolvedValueOnce({ data: { allowed: false, hits: 21, limit: 20 }, error: null });
    const limitedRes = await respondConnectionPost(
      makeJsonRequest("http://localhost:3000/api/public/connections/respond", {
        token: "c".repeat(48),
        decision: "accepted",
      })
    );
    expect(limitedRes.status).toBe(429);
  });
});
