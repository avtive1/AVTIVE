import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const isAdminConfiguredMock = vi.fn(() => true);
const rpcMock = vi.fn();
const fromMock = vi.fn();
const sendEmailMock = vi.fn();
const validateEmailDeliverabilityMock = vi.fn(async (email: string) => {
  const normalized = email.trim().toLowerCase();
  const domain = normalized.split("@")[1] ?? "";
  if (domain === "abcemail.com") {
    return {
      ok: false as const,
      status: "null_mx" as const,
      normalizedEmail: normalized,
      domain,
      message:
        "This email domain does not accept incoming email. Please use an active email address.",
      mailboxVerified: false as const,
    };
  }
  return {
    ok: true as const,
    status: "deliverable" as const,
    normalizedEmail: normalized,
    domain,
    mxCount: 1,
    mailboxVerified: false as const,
  };
});

vi.mock("@/lib/env", () => ({
  isServerSupabaseAdminConfigured: () => isAdminConfiguredMock(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => ({
    rpc: rpcMock,
    from: fromMock,
  })),
}));

vi.mock("@/lib/providers/email", () => ({
  sendTransactionalEmail: (req: unknown) => sendEmailMock(req),
}));

vi.mock("@/lib/validation/email-domain", () => ({
  validateEmailDeliverability: (email: string) =>
    validateEmailDeliverabilityMock(email),
}));

import { POST as waitlistPost } from "@/app/api/marketing/waitlist/route";
import { POST as unsubscribePost } from "@/app/api/marketing/unsubscribe/route";
import { POST as legacyUnsubscribePost } from "@/app/api/unsubscribe/route";

function makePostRequest(url: string, body: unknown) {
  return new NextRequest(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-vercel-forwarded-for": "198.51.100.25",
    },
    body: JSON.stringify(body),
  });
}

describe("Marketing Waitlist & Unsubscribe API routes (hardened)", () => {
  beforeEach(() => {
    isAdminConfiguredMock.mockReset();
    isAdminConfiguredMock.mockReturnValue(true);
    rpcMock.mockReset();
    fromMock.mockReset();
    sendEmailMock.mockReset();
    rpcMock.mockResolvedValue({
      data: { allowed: true, hits: 1, limit: 8 },
      error: null,
    });
    sendEmailMock.mockResolvedValue({
      ok: true,
      provider: "resend",
      messageId: "re_msg_123",
    });
  });

  it("rejects invalid payloads, honeypot traps, and Null-MX domains with 400 before touching database", async () => {
    const invalidRes = await waitlistPost(
      makePostRequest("http://localhost:3000/api/marketing/waitlist", {
        name: "",
        email: "bad-email",
        phone: "123",
        role: "",
      })
    );
    expect(invalidRes.status).toBe(400);
    expect(fromMock).not.toHaveBeenCalled();

    const honeypotRes = await waitlistPost(
      makePostRequest("http://localhost:3000/api/marketing/waitlist", {
        name: "Spam Bot",
        email: "bot@example.com",
        phone: "+1 415 555 0199",
        role: "Other",
        website: "https://spam.example",
      })
    );
    expect(honeypotRes.status).toBe(400);
    expect(fromMock).not.toHaveBeenCalled();
    expect(sendEmailMock).not.toHaveBeenCalled();

    const nullMxRes = await waitlistPost(
      makePostRequest("http://localhost:3000/api/marketing/waitlist", {
        name: "Test Person",
        email: "person@abcemail.com",
        phone: "+1 415 555 0199",
        role: "Employee",
      })
    );
    expect(nullMxRes.status).toBe(400);
    const nullMxJson = await nullMxRes.json();
    expect(nullMxJson.fieldErrors?.email).toMatch(/does not accept incoming email/i);
    expect(fromMock).not.toHaveBeenCalled();
  });

  it("returns 503 when server admin key is unconfigured and 429 when rate limited", async () => {
    isAdminConfiguredMock.mockReturnValue(false);
    const unconfiguredRes = await waitlistPost(
      makePostRequest("http://localhost:3000/api/marketing/waitlist", {
        name: "Jane Doe",
        email: "jane@example.com",
        phone: "+1 415 555 0199",
        role: "Employee",
      })
    );
    expect(unconfiguredRes.status).toBe(503);

    isAdminConfiguredMock.mockReturnValue(true);
    rpcMock.mockResolvedValueOnce({
      data: { allowed: false, hits: 9, limit: 8 },
      error: null,
    });
    const limitedRes = await waitlistPost(
      makePostRequest("http://localhost:3000/api/marketing/waitlist", {
        name: "Jane Doe",
        email: "jane@example.com",
        phone: "+1 415 555 0199",
        role: "Employee",
      })
    );
    expect(limitedRes.status).toBe(429);
    expect(fromMock).not.toHaveBeenCalled();
  });

  it("returns 503 when Migration #18 table is not yet applied (PGRST205)", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      fromMock.mockReturnValueOnce({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: null,
              error: {
                code: "PGRST205",
                message:
                  "Could not find the table 'public.marketing_waitlist_leads' in the schema cache",
              },
            }),
          }),
        }),
      });

      const res = await waitlistPost(
        makePostRequest("http://localhost:3000/api/marketing/waitlist", {
          name: "Jane Doe",
          email: "jane@example.com",
          phone: "+1 415 555 0199",
          role: "Employee",
        })
      );
      expect(res.status).toBe(503);
      expect(sendEmailMock).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("returns 409 on duplicate email or phone and 201 with Resend welcome email on valid submission", async () => {
    // Duplicate email -> 409
    fromMock.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { id: "lead-existing" }, error: null }),
        }),
      }),
    });
    const dupEmailRes = await waitlistPost(
      makePostRequest("http://localhost:3000/api/marketing/waitlist", {
        name: "Jane Doe",
        email: "jane@example.com",
        phone: "+1 415 555 0199",
        role: "Employee",
      })
    );
    expect(dupEmailRes.status).toBe(409);
    expect((await dupEmailRes.json()).fieldErrors?.email).toBeTruthy();

    // Valid new signup -> 201
    const insertedPayloads: Array<Record<string, unknown>> = [];
    fromMock
      .mockReturnValueOnce({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      })
      .mockReturnValueOnce({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      })
      .mockReturnValueOnce({
        insert: (row: Record<string, unknown>) => {
          insertedPayloads.push(row);
          return {
            select: () => ({
              single: async () => ({ data: { id: "lead-new-1" }, error: null }),
            }),
          };
        },
      });

    const okRes = await waitlistPost(
      makePostRequest("http://localhost:3000/api/marketing/waitlist", {
        name: "Jane Doe",
        email: "Jane.Doe@Example.com",
        phone: "+1 (415) 555-0199",
        role: "Business Owner / Founder",
        consentSource: "marketing_navbar_waitlist",
        utmSource: "linkedin",
      })
    );

    expect(okRes.status).toBe(201);
    const okJson = await okRes.json();
    expect(okJson).toEqual({ ok: true, id: "lead-new-1", emailSent: true });
    const insertedPayload = insertedPayloads[0];
    expect(insertedPayload).toMatchObject({
      full_name: "Jane Doe",
      email: "Jane.Doe@Example.com",
      email_normalized: "jane.doe@example.com",
      phone: "+1 (415) 555-0199",
      phone_normalized: "+14155550199",
      source_system: "web_marketing",
      utm_source: "linkedin",
      is_subscribed: true,
    });
    expect(String(insertedPayload?.unsubscribe_token_hash ?? "")).toMatch(
      /^[a-f0-9]{64}$/
    );
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    expect(sendEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: ["jane.doe@example.com"],
        subject: "Welcome to Avtive Early Access!",
        html: expect.stringContaining("/unsubscribe?token="),
      })
    );
  });

  it("handles signed-token unsubscribe, legacy userId alias /api/unsubscribe, and idempotent repeat requests", async () => {
    expect(legacyUnsubscribePost).toBe(unsubscribePost);

    // 1. Valid signed token unsubscribe
    const updateEqMock = vi.fn(async () => ({ error: null }));
    fromMock
      .mockReturnValueOnce({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { id: "lead-1", is_subscribed: true },
              error: null,
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        update: (vals: Record<string, unknown>) => {
          expect(vals.is_subscribed).toBe(false);
          expect(vals.unsubscribe_reason).toBe("No longer needed");
          return { eq: updateEqMock };
        },
      });

    const tokenRes = await unsubscribePost(
      makePostRequest("http://localhost:3000/api/marketing/unsubscribe", {
        token: "a".repeat(48),
        reason: "No longer needed",
      })
    );
    expect(tokenRes.status).toBe(200);
    expect(await tokenRes.json()).toMatchObject({
      ok: true,
      alreadyUnsubscribed: false,
    });
    expect(updateEqMock).toHaveBeenCalledWith("id", "lead-1");

    // 2. Legacy Firestore userId via /api/unsubscribe alias (already unsubscribed -> idempotent 200)
    fromMock.mockReturnValueOnce({
      select: () => ({
        eq: (col: string, val: string) => {
          expect(col).toBe("legacy_source_id");
          expect(val).toBe("legacyDocAbc123");
          return {
            maybeSingle: async () => ({
              data: { id: "lead-legacy-1", is_subscribed: false },
              error: null,
            }),
          };
        },
      }),
    });

    const legacyRes = await legacyUnsubscribePost(
      makePostRequest("http://localhost:3000/api/unsubscribe", {
        userId: "legacyDocAbc123",
      })
    );
    expect(legacyRes.status).toBe(200);
    expect(await legacyRes.json()).toMatchObject({
      ok: true,
      alreadyUnsubscribed: true,
    });

    // 3. Unknown token -> 404
    fromMock.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: null, error: null }),
        }),
      }),
    });
    const missingRes = await unsubscribePost(
      makePostRequest("http://localhost:3000/api/marketing/unsubscribe", {
        token: "b".repeat(48),
      })
    );
    expect(missingRes.status).toBe(404);
  });
});
