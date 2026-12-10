import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  followUpEmailSchema,
  followUpMessageSchema,
  leadCaptureConfigSchema,
  publicLeadSubmitSchema,
} from "@/features/leads/leads.schemas";
import {
  createDefaultLeadCaptureConfig,
  formatDelayClock,
  normalizePublicLeadSource,
  renderFollowUpTemplate,
} from "@/features/leads/leads.types";
import {
  enqueueOfflineLead,
  flushOfflineLeadQueue,
  readOfflineLeadQueue,
  type QueuedLeadSubmission,
} from "@/features/leads/offline-queue";
import { sendTransactionalEmail } from "@/lib/providers/email";
import { sendFollowUpMessage } from "@/lib/providers/messaging";

describe("Stage 4 Leads schemas, templates, offline queue, and provider honesty", () => {
  it("validates Lead Capture config including field uniqueness and enabled guard", () => {
    const valid = createDefaultLeadCaptureConfig("Alex Rivera");
    expect(leadCaptureConfigSchema.safeParse(valid).success).toBe(true);

    const allDisabled = {
      ...valid,
      fields: valid.fields.map((f) => ({ ...f, enabled: false })),
    };
    expect(leadCaptureConfigSchema.safeParse(allDisabled).success).toBe(false);

    const dupKeys = {
      ...valid,
      fields: [valid.fields[0], { ...valid.fields[1], key: valid.fields[0].key }],
    };
    expect(leadCaptureConfigSchema.safeParse(dupKeys).success).toBe(false);
  });

  it("enforces Follow Up Message and Email 200-char limits and CC email syntax", () => {
    expect(
      followUpMessageSchema.safeParse({
        messageEnabled: true,
        messagePlatform: "whatsapp",
        messageFromHeader: "Alex Rivera",
        messageBody: "Hi {{lead_name}}, great meeting you!",
        messageCta: "WhatsApp/Call",
        messageDelayMinutes: 90,
        messageExtraFields: ["{{lead_name}}"],
      }).success
    ).toBe(true);

    expect(
      followUpMessageSchema.safeParse({
        messageEnabled: true,
        messagePlatform: "whatsapp",
        messageFromHeader: "Alex Rivera",
        messageBody: "x".repeat(201),
        messageCta: "WhatsApp/Call",
        messageDelayMinutes: 0,
        messageExtraFields: [],
      }).success
    ).toBe(false);

    expect(
      followUpEmailSchema.safeParse({
        emailEnabled: true,
        emailTo: "{{lead_email}}",
        emailCc: "team@example.com, invalid-email",
        emailSubject: "Intro",
        emailBody: "Hello {{lead_name}}",
        emailDelayMinutes: 15,
        emailExtraFields: [],
      }).success
    ).toBe(false);

    expect(
      followUpEmailSchema.safeParse({
        emailEnabled: true,
        emailTo: "{{lead_email}}",
        emailCc: "team@example.com, assistant@example.com",
        emailSubject: "Intro",
        emailBody: "Hello {{lead_name}}",
        emailDelayMinutes: 15,
        emailExtraFields: [],
      }).success
    ).toBe(true);
  });

  it("renders dynamic follow-up tokens, normalizes lead sources, and formats HH:MM delays", () => {
    expect(
      renderFollowUpTemplate("Hi {{owner_name}} & {{lead_name}} ({{lead_email}})", {
        ownerName: "Alex",
        leadName: "Jordan",
        leadEmail: "jordan@example.com",
      })
    ).toBe("Hi Alex & Jordan (jordan@example.com)");

    expect(normalizePublicLeadSource("qr")).toBe("qr_code");
    expect(normalizePublicLeadSource("nfc")).toBe("nfc");
    expect(normalizePublicLeadSource("link")).toBe("shared_link");
    expect(normalizePublicLeadSource(undefined)).toBe("shared_link");
    expect(formatDelayClock(135)).toBe("02:15");
    expect(formatDelayClock(0)).toBe("00:00");
  });

  it("validates public lead submission payload cleanly", () => {
    expect(
      publicLeadSubmitSchema.safeParse({
        slug: "alex-rivera-a1b2c3",
        source: "qr",
        clientSubmissionId: "12345678-1234-4123-8123-1234567890ab",
        visitorName: "Jordan Blake",
        visitorEmail: "jordan@example.com",
        visitorPhone: "+1 555-0100",
        customFields: { Company: "Northstar Labs" },
        communicationConsent: true,
      }).success
    ).toBe(true);

    expect(
      publicLeadSubmitSchema.safeParse({
        slug: "INVALID SLUG!",
        source: "qr",
        clientSubmissionId: "short",
        visitorName: "",
      }).success
    ).toBe(false);
  });

  describe("Offline lead queue deduplication and sync recovery", () => {
    const store = new Map<string, string>();

    beforeEach(() => {
      store.clear();
      vi.stubGlobal("window", {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => store.set(k, v),
          removeItem: (k: string) => store.delete(k),
        },
      });
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    const sampleLead: QueuedLeadSubmission = {
      clientSubmissionId: "offline-uuid-1001",
      slug: "alex-rivera",
      source: "qr_code",
      visitorName: "Jordan Blake",
      visitorEmail: "jordan@example.com",
      visitorPhone: "+1 555-0100",
      location: "Austin, TX",
      customFields: {},
      communicationConsent: true,
      submittedOfflineAt: "2026-12-10T10:00:00.000Z",
    };

    it("deduplicates queued items by clientSubmissionId and flushes cleanly when connectivity returns", async () => {
      enqueueOfflineLead(sampleLead);
      enqueueOfflineLead(sampleLead);
      expect(readOfflineLeadQueue("alex-rivera")).toHaveLength(1);

      // Simulate transient 503 failure first — entry MUST stay queued
      const failedFetch = vi.fn().mockResolvedValue(new Response(null, { status: 503 }));
      const failRes = await flushOfflineLeadQueue("alex-rivera", failedFetch);
      expect(failRes.failedIds).toEqual(["offline-uuid-1001"]);
      expect(failRes.remainingCount).toBe(1);
      expect(readOfflineLeadQueue("alex-rivera")).toHaveLength(1);

      // Simulate reconnect returning 201 Created — entry synced & removed
      const okFetch = vi.fn().mockResolvedValue(new Response(null, { status: 201 }));
      const okRes = await flushOfflineLeadQueue("alex-rivera", okFetch);
      expect(okRes.syncedIds).toEqual(["offline-uuid-1001"]);
      expect(okRes.remainingCount).toBe(0);
      expect(readOfflineLeadQueue("alex-rivera")).toHaveLength(0);
    });

    it("handles idempotent 200 duplicate responses on retry without error", async () => {
      enqueueOfflineLead(sampleLead);
      const dupFetch = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
      const res = await flushOfflineLeadQueue("alex-rivera", dupFetch);
      expect(res.duplicateIds).toEqual(["offline-uuid-1001"]);
      expect(res.remainingCount).toBe(0);
    });
  });

  it("never simulates email or messaging delivery when provider credentials are missing", async () => {
    const origResend = process.env.RESEND_API_KEY;
    const origFrom = process.env.EMAIL_FROM;
    const origWaToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const origWaId = process.env.WHATSAPP_PHONE_NUMBER_ID;

    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_FROM;
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;

    try {
      const emailRes = await sendTransactionalEmail({
        to: ["visitor@example.com"],
        subject: "Test",
        text: "Hello",
      });
      expect(emailRes.ok).toBe(false);
      if (!emailRes.ok) {
        expect(emailRes.unconfigured).toBe(true);
      }

      const msgRes = await sendFollowUpMessage({
        platform: "whatsapp",
        toPhone: "+15550100123",
        text: "Hello",
      });
      expect(msgRes.ok).toBe(false);
      if (!msgRes.ok) {
        expect(msgRes.unconfigured).toBe(true);
      }
    } finally {
      if (origResend !== undefined) process.env.RESEND_API_KEY = origResend;
      if (origFrom !== undefined) process.env.EMAIL_FROM = origFrom;
      if (origWaToken !== undefined) process.env.WHATSAPP_ACCESS_TOKEN = origWaToken;
      if (origWaId !== undefined) process.env.WHATSAPP_PHONE_NUMBER_ID = origWaId;
    }
  });
});
