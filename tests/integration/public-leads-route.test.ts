import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const rpcMock = vi.fn();

vi.mock("@/lib/env", () => ({
  isPublicSupabaseConfigured: () => true,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    rpc: rpcMock,
  })),
}));

import { POST as submitLeadPost } from "@/app/api/public/leads/route";
import { POST as respondConnectionPost } from "@/app/api/public/connections/respond/route";

function makeJsonRequest(url: string, body: unknown, ip = "203.0.113.10") {
  return new NextRequest(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

describe("Public Leads & Connection Response API routes", () => {
  beforeEach(() => {
    rpcMock.mockReset();
  });

  it("creates a pending connection with response URL and normalizes qr source", async () => {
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
        slug: "alex-rivera-a1b2c3",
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

    expect(rpcMock).toHaveBeenCalledWith(
      "submit_public_lead",
      expect.objectContaining({
        p_slug: "alex-rivera-a1b2c3",
        p_source: "qr_code",
        p_client_submission_id: "client-sub-0001",
        p_visitor_name: "Taylor Morgan",
      })
    );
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

  it("records recipient Accept / Reject decisions via hashed token RPC", async () => {
    rpcMock.mockResolvedValueOnce({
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
      "respond_to_connection",
      expect.objectContaining({
        p_decision: "accepted",
        p_token_hash: expect.stringMatching(/^[a-f0-9]{64}$/),
      })
    );
  });
});
