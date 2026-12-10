import { afterEach, describe, expect, it } from "vitest";
import {
  buildCardScanDedupeKey,
  parseBusinessCardText,
} from "@/features/dashboard/card-scanner";
import {
  generateAvtiveAssistantReply,
  generateStructuredMeetingNotes,
  getAiProviderStatus,
} from "@/lib/providers/ai";
import {
  decryptOAuthToken,
  encryptOAuthToken,
} from "@/lib/security/token-crypto";

describe("Stage 5 Dashboard Integrations (Card Scanner, AI honesty, Token Encryption)", () => {
  const origEncKey = process.env.OAUTH_TOKEN_ENCRYPTION_KEY;
  const origGemini = process.env.GEMINI_API_KEY;
  const origOpenAi = process.env.OPENAI_API_KEY;

  afterEach(() => {
    if (origEncKey === undefined) delete process.env.OAUTH_TOKEN_ENCRYPTION_KEY;
    else process.env.OAUTH_TOKEN_ENCRYPTION_KEY = origEncKey;
    if (origGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = origGemini;
    if (origOpenAi === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = origOpenAi;
  });

  it("parses business card text conservatively without fabricating missing fields", () => {
    const sampleCard = [
      "Farah Qureshi",
      "Senior Product Designer",
      "Northstar Systems LLC",
      "farah.qureshi@northstar.io",
      "+1 (415) 555-0192",
      "www.northstar.io",
    ].join("\n");

    const parsed = parseBusinessCardText(sampleCard);
    expect(parsed.name).toBe("Farah Qureshi");
    expect(parsed.title).toBe("Senior Product Designer");
    expect(parsed.company).toBe("Northstar Systems LLC");
    expect(parsed.email).toBe("farah.qureshi@northstar.io");
    expect(parsed.phone).toContain("415");
    expect(parsed.website).toBe("https://www.northstar.io");

    // Sparse card keeps missing fields empty instead of hallucinating
    const minimal = parseBusinessCardText("Omar Farooq\nomar@example.com");
    expect(minimal.name).toBe("Omar Farooq");
    expect(minimal.email).toBe("omar@example.com");
    expect(minimal.phone).toBe("");
    expect(minimal.website).toBe("");
  });

  it("produces deterministic card scan deduplication keys", () => {
    expect(
      buildCardScanDedupeKey({
        name: "Farah Qureshi",
        email: "  FARAH@Example.com ",
      })
    ).toBe("card_scan:email:farah@example.com");

    expect(
      buildCardScanDedupeKey({
        name: "Farah Qureshi",
        phone: "+1 (415) 555-0192",
      })
    ).toBe("card_scan:phone:14155550192");

    expect(
      buildCardScanDedupeKey({
        name: "Farah Qureshi",
        company: "Northstar Labs",
      })
    ).toBe("card_scan:name:farah qureshi|northstar labs");
  });

  it("encrypts and decrypts OAuth tokens using AES-256-GCM and rejects tampering", () => {
    process.env.OAUTH_TOKEN_ENCRYPTION_KEY = "unit-test-encryption-secret-key-32bytes";

    const plaintext = "oauth2_access_token_sample_9911";
    const encrypted = encryptOAuthToken(plaintext);
    expect(encrypted).not.toContain(plaintext);
    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(decryptOAuthToken(encrypted)).toBe(plaintext);

    // Tampered ciphertext must throw on GCM auth tag failure
    const tampered = `${encrypted.slice(0, -2)}AA`;
    expect(() => decryptOAuthToken(tampered)).toThrow();
  });

  it("returns honest unconfigured status from Smart Notes and Chatbot when no AI key is set", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    expect(getAiProviderStatus().configured).toBe(false);

    const notesRes = await generateStructuredMeetingNotes({
      title: "Sync with Partner",
      rawInput: "Discussed Q1 roadmap and launch timelines.",
    });
    expect(notesRes.ok).toBe(false);
    if (!notesRes.ok) {
      expect(notesRes.unconfigured).toBe(true);
    }

    const chatRes = await generateAvtiveAssistantReply({
      message: "How do I download my QR code?",
      history: [],
      userContext: {
        name: "Alex",
        title: "Designer",
        organization: "Avtive",
        profileCompletionPercent: 90,
        publicSlug: "alex-a1b2c3",
        entitledTier: "basic",
        totalConnections: 1,
        pendingConnectionsCount: 1,
        upcomingRemindersCount: 0,
        savedNotesCount: 0,
        recentConnections: [],
      },
    });
    expect(chatRes.ok).toBe(false);
    if (!chatRes.ok) {
      expect(chatRes.unconfigured).toBe(true);
    }
  });
});
