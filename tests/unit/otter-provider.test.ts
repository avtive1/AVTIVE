import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getOtterConversation,
  getOtterProviderStatus,
  parseOtterTranscriptText,
  submitOtterRecordingUrl,
  validateRecordingUrl,
  verifyOtterWebhookSignature,
} from "@/lib/providers/otter";

describe("Phase 9 — Otter.ai provider helpers, signature verification & manual fallback", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("reports unconfigured Enterprise API honestly when OTTER_API_KEY is absent", async () => {
    vi.stubEnv("OTTER_API_KEY", "");
    vi.stubEnv("OTTER_WEBHOOK_SECRET", "");

    const status = getOtterProviderStatus();
    expect(status.configured).toBe(false);
    expect(status.webhookConfigured).toBe(false);
    expect(status.enterpriseRequired).toBe(true);
    expect(status.missingEnvVars).toEqual([
      "OTTER_API_KEY",
      "OTTER_WEBHOOK_SECRET",
    ]);

    const res = await getOtterConversation("conv-123");
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.unconfigured).toBe(true);
      expect(res.statusCode).toBe(503);
    }
  });

  it("blocks private/localhost recording URLs against SSRF", () => {
    expect(validateRecordingUrl("http://127.0.0.1/secret.mp3").ok).toBe(false);
    expect(validateRecordingUrl("http://169.254.169.254/latest").ok).toBe(false);
    expect(validateRecordingUrl("file:///etc/passwd").ok).toBe(false);
    expect(
      validateRecordingUrl("https://cdn.example.com/recordings/call.mp3")
    ).toEqual({
      ok: true,
      url: "https://cdn.example.com/recordings/call.mp3",
    });
  });

  it("uses Bearer authentication to submit recordings and normalize Otter transcripts", async () => {
    vi.stubEnv("OTTER_API_KEY", "otter_test_enterprise_key");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 202,
      json: async () => ({ id: "conv_991", status: "processing" }),
    });

    const submitRes = await submitOtterRecordingUrl({
      audioUrl: "https://media.example.com/q4-sync.mp3",
      title: "Q4 Sync",
    });
    expect(submitRes).toEqual({
      ok: true,
      data: { conversationId: "conv_991", status: "processing" },
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.otter.ai/v1/conversations",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer otter_test_enterprise_key",
        }),
      })
    );

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        id: "conv_991",
        title: "Q4 Sync",
        status: "completed",
        created_at: "2026-12-12T10:00:00Z",
        abstract_summary: "Aligned on Q4 rollout timeline.",
        action_items: [{ text: "Send final deck by Friday" }],
        insights: ["Pricing tier confirmed"],
        transcripts: [
          {
            speaker_name: "Maya",
            start_offset: 14,
            transcript: "Let's finalize the timeline today.",
          },
          {
            speaker_name: "Liam",
            start_offset: 68,
            transcript: "I will send the deck by Friday.",
          },
        ],
      }),
    });

    const convRes = await getOtterConversation("conv_991");
    expect(convRes.ok).toBe(true);
    if (convRes.ok) {
      expect(convRes.data.title).toBe("Q4 Sync");
      expect(convRes.data.summary).toBe("Aligned on Q4 rollout timeline.");
      expect(convRes.data.actionItems).toEqual(["Send final deck by Friday"]);
      expect(convRes.data.transcriptText).toContain(
        "[00:14] Maya: Let's finalize the timeline today."
      );
      expect(convRes.data.transcriptText).toContain(
        "[01:08] Liam: I will send the deck by Friday."
      );
    }
  });

  it("verifies HMAC-SHA256 webhook signatures with timing-safe comparison", () => {
    vi.stubEnv("OTTER_WEBHOOK_SECRET", "whsec_test_secret_123");
    const payload = JSON.stringify({
      event: "conversation.completed",
      conversation_id: "conv_123",
    });
    const sig = createHmac("sha256", "whsec_test_secret_123")
      .update(payload, "utf8")
      .digest("hex");

    expect(verifyOtterWebhookSignature(payload, `sha256=${sig}`)).toBe(true);
    expect(verifyOtterWebhookSignature(payload, sig)).toBe(true);
    expect(verifyOtterWebhookSignature(payload, "sha256=deadbeef")).toBe(false);
    expect(verifyOtterWebhookSignature(payload, null)).toBe(false);
  });

  it("parses manual Otter TXT exports preserving speaker names and timestamps", () => {
    const rawExport = [
      "Client Discovery Call",
      "",
      "Maya Chen  0:12",
      "Thanks for making time to review our Q1 onboarding milestones.",
      "",
      "Alex Rivera  1:05",
      "Happy to help — let's share the revised schedule tomorrow.",
      "",
      "Transcribed by https://otter.ai",
    ].join("\n");

    const parsed = parseOtterTranscriptText(rawExport);
    expect(parsed.title).toBe("Client Discovery Call");
    expect(parsed.speakers).toEqual(["Maya Chen", "Alex Rivera"]);
    expect(parsed.segmentCount).toBe(2);
    expect(parsed.formattedTranscript).toContain(
      "[0:12] Maya Chen: Thanks for making time to review our Q1 onboarding milestones."
    );
    expect(parsed.formattedTranscript).toContain(
      "[1:05] Alex Rivera: Happy to help — let's share the revised schedule tomorrow."
    );
    expect(parsed.formattedTranscript).not.toContain("otter.ai");
  });
});
