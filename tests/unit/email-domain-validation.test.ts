import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearOtpResendCooldown,
  getRemainingOtpCooldownSeconds,
  OTP_RESEND_COOLDOWN_SECONDS,
  startOtpResendCooldown,
} from "@/features/auth/otp-cooldown";
import {
  normalizeEmailAddress,
  validateEmailSyntaxAndStructure,
} from "@/lib/validation/email-syntax";

const mockResolveMx = vi.fn();
const mockResolve4 = vi.fn();
const mockResolve6 = vi.fn();

vi.mock("node:dns", () => ({
  default: {
    promises: {
      resolveMx: (...args: unknown[]) => mockResolveMx(...args),
      resolve4: (...args: unknown[]) => mockResolve4(...args),
      resolve6: (...args: unknown[]) => mockResolve6(...args),
    },
  },
  promises: {
    resolveMx: (...args: unknown[]) => mockResolveMx(...args),
    resolve4: (...args: unknown[]) => mockResolve4(...args),
    resolve6: (...args: unknown[]) => mockResolve6(...args),
  },
}));

import { validateEmailDeliverability } from "@/lib/validation/email-domain";
import { POST as validateEmailRoute } from "@/app/api/auth/validate-email/route";

describe("Email Syntax, Domain DNS/MX & RFC 7505 Null MX Validation", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    mockResolveMx.mockReset();
    mockResolve4.mockReset();
    mockResolve6.mockReset();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("normalizes and validates syntax + domain structure without false positives on custom domains", () => {
    expect(normalizeEmailAddress("  Founder.Name+QA@Acme-Corp.CO.UK  ")).toBe(
      "founder.name+qa@acme-corp.co.uk"
    );

    expect(
      validateEmailSyntaxAndStructure("founder@acme-studio.co.uk").valid
    ).toBe(true);
    expect(validateEmailSyntaxAndStructure("user+1@sub.domain.io").valid).toBe(
      true
    );

    expect(validateEmailSyntaxAndStructure("").valid).toBe(false);
    expect(validateEmailSyntaxAndStructure("not-an-email").valid).toBe(false);
    expect(validateEmailSyntaxAndStructure("user@localhost").valid).toBe(false);
    expect(validateEmailSyntaxAndStructure("user@test.invalid").valid).toBe(
      false
    );
    expect(validateEmailSyntaxAndStructure("user..name@gmail.com").valid).toBe(
      false
    );
    expect(validateEmailSyntaxAndStructure("user@-bad.com").valid).toBe(false);
  });

  it("rejects abcemail.com via RFC 7505 Null MX (MX 0 .) from Node DNS without any hardcoded domain blocklist", async () => {
    const result = await validateEmailDeliverability("qa@abcemail.com", {
      bypassCache: true,
      resolveMx: async () => [{ exchange: "", priority: 0 }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe("null_mx");
      expect(result.message).toMatch(/does not accept incoming email/i);
    }
  });

  it("falls back to DNS-over-HTTPS when local UDP DNS fails and still catches RFC 7505 Null MX on abcemail.com", async () => {
    const connErr = Object.assign(new Error("queryMx ECONNREFUSED"), {
      code: "ECONNREFUSED",
    });

    const result = await validateEmailDeliverability("user@abcemail.com", {
      bypassCache: true,
      resolveMx: async () => {
        throw connErr;
      },
      fetchFn: (async () =>
        new Response(
          JSON.stringify({
            Status: 0,
            Answer: [{ type: 15, data: "0 ." }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )) as typeof fetch,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe("null_mx");
    }
  });

  it("rejects non-existent (ENOTFOUND / NXDOMAIN) domains and domains with neither MX nor A/AAAA records", async () => {
    const nxErr = Object.assign(new Error("ENOTFOUND"), { code: "ENOTFOUND" });
    const nxRes = await validateEmailDeliverability(
      "nobody@definitely-not-a-real-domain-9999.com",
      {
        bypassCache: true,
        resolveMx: async () => {
          throw nxErr;
        },
        resolve4: async () => {
          throw nxErr;
        },
        resolve6: async () => {
          throw nxErr;
        },
      }
    );
    expect(nxRes.ok).toBe(false);
    if (!nxRes.ok) {
      expect(nxRes.status).toBe("domain_not_found");
    }

    const noDataErr = Object.assign(new Error("ENODATA"), { code: "ENODATA" });
    const noMailRes = await validateEmailDeliverability("test@no-records.org", {
      bypassCache: true,
      resolveMx: async () => {
        throw noDataErr;
      },
      resolve4: async () => {
        throw noDataErr;
      },
      resolve6: async () => {
        throw noDataErr;
      },
    });
    expect(noMailRes.ok).toBe(false);
    if (!noMailRes.ok) {
      expect(noMailRes.status).toBe("no_mail_records");
    }
  });

  it("accepts domains with valid MX records or A-record fallback, and fails open on transient DNS outage", async () => {
    const mxOk = await validateEmailDeliverability("alex@avtive.app", {
      bypassCache: true,
      resolveMx: async () => [
        { exchange: "aspmx.l.google.com", priority: 1 },
      ],
    });
    expect(mxOk.ok).toBe(true);
    if (mxOk.ok) {
      expect(mxOk.status).toBe("deliverable");
    }

    const aFallbackOk = await validateEmailDeliverability(
      "contact@custom-a-only.org",
      {
        bypassCache: true,
        resolveMx: async () => {
          throw Object.assign(new Error("ENODATA"), { code: "ENODATA" });
        },
        resolve4: async () => ["93.184.216.34"],
      }
    );
    expect(aFallbackOk.ok).toBe(true);
    if (aFallbackOk.ok) {
      expect(aFallbackOk.status).toBe("deliverable_a_fallback");
    }

    // Transient DNS outage on both Node DNS and DoH must NOT block legitimate users
    const transientOk = await validateEmailDeliverability(
      "founder@legitimate-custom-company.co",
      {
        bypassCache: true,
        resolveMx: async () => {
          throw Object.assign(new Error("ETIMEDOUT"), { code: "ETIMEDOUT" });
        },
        fetchFn: (async () => {
          throw new Error("network timeout");
        }) as typeof fetch,
      }
    );
    expect(transientOk.ok).toBe(true);
    if (transientOk.ok) {
      expect(transientOk.status).toBe("dns_unavailable_allowed");
    }
  });

  it("POST /api/auth/validate-email rejects Null MX domains (400) and allows valid domains (200)", async () => {
    mockResolveMx.mockResolvedValue([{ exchange: "", priority: 0 }]);

    const badReq = new NextRequest(
      "http://localhost:3000/api/auth/validate-email",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "203.0.113.42",
        },
        body: JSON.stringify({ email: "Test@nullmx-route-test.com" }),
      }
    );
    const badRes = await validateEmailRoute(badReq);
    expect(badRes.status).toBe(400);
    const badJson = (await badRes.json()) as { ok: boolean; status?: string };
    expect(badJson.ok).toBe(false);
    expect(badJson.status).toBe("null_mx");

    mockResolveMx.mockResolvedValue([
      { exchange: "mail.route-ok-test.app", priority: 10 },
    ]);
    const okReq = new NextRequest(
      "http://localhost:3000/api/auth/validate-email",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "203.0.113.43",
        },
        body: JSON.stringify({ email: "  User@Route-Ok-Test.App  " }),
      }
    );
    const okRes = await validateEmailRoute(okReq);
    expect(okRes.status).toBe(200);
    const okJson = (await okRes.json()) as {
      ok: boolean;
      normalizedEmail?: string;
    };
    expect(okJson.ok).toBe(true);
    expect(okJson.normalizedEmail).toBe("user@route-ok-test.app");
  });
});

describe("OTP Resend Cooldown Persistence", () => {
  const store = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (k: string) => {
      store.delete(k);
    },
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  beforeEach(() => {
    store.clear();
    vi.stubGlobal("window", {
      localStorage: mockStorage,
      sessionStorage: mockStorage,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("persists 60-second cooldown across simulated page reloads and clears on verification", () => {
    const t0 = 1_700_000_000_000;
    startOtpResendCooldown("User@Avtive.App", OTP_RESEND_COOLDOWN_SECONDS, t0);

    // Immediately after reload (25s later), 35s remains
    expect(
      getRemainingOtpCooldownSeconds("user@avtive.app", t0 + 25_000)
    ).toBe(35);

    // Unrelated email has no cooldown
    expect(
      getRemainingOtpCooldownSeconds("other@avtive.app", t0 + 25_000)
    ).toBe(0);

    // After 61 seconds, cooldown expires automatically
    expect(
      getRemainingOtpCooldownSeconds("user@avtive.app", t0 + 61_000)
    ).toBe(0);

    // Explicit clear removes cooldown immediately
    startOtpResendCooldown("user@avtive.app", 60, t0);
    clearOtpResendCooldown("user@avtive.app");
    expect(getRemainingOtpCooldownSeconds("user@avtive.app", t0 + 1_000)).toBe(
      0
    );
  });
});
