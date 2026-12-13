import { afterEach, describe, expect, it, vi } from "vitest";
import {
  generateAvtiveAssistantReply,
  type AiAssistantUserContext,
} from "@/lib/providers/ai";

const SAMPLE_CONTEXT: AiAssistantUserContext = {
  name: "Maya Patel",
  title: "Product Strategist",
  organization: "Northwind Studio",
  about: "Helping B2B teams launch intuitive onboarding flows.",
  workspaceName: "Advisory Workspace",
  workspaceRole: "owner",
  workspacesCount: 2,
  cardTheme: "basic-teal",
  isPublic: true,
  socialLinksCount: 3,
  skillsCount: 5,
  servicesCount: 2,
  profileCompletionPercent: 88,
  publicSlug: "maya-patel",
  entitledTier: "basic",
  totalConnections: 4,
  pendingConnectionsCount: 1,
  upcomingRemindersCount: 2,
  savedNotesCount: 3,
  recentConnections: [
    {
      name: "Jordan Lee",
      source: "qr_code",
      status: "pending",
      date: "2026-12-10T09:00:00Z",
    },
  ],
  recentNotes: [
    {
      title: "Q1 Design Sync",
      date: "2026-12-11T14:00:00Z",
      summary: "Reviewed onboarding KPIs.",
      actionItems: ["Send wireframes"],
    },
  ],
  upcomingReminders: [
    {
      personName: "Jordan Lee",
      title: "Follow up on pilot",
      remindAt: "2026-12-15T10:00:00Z",
      type: "personal",
    },
  ],
};

describe("Phase 10 — Versatile Avtive AI Assistant", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("includes general capabilities, Avtive workspace context, and safety guardrails in prompt", async () => {
    vi.stubEnv("AI_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "sk-test-123");

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [
          {
            message: {
              content:
                "Here is a concise 30-minute discovery agenda tailored to your meeting.",
            },
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await generateAvtiveAssistantReply({
      message: "Draft a 30-minute discovery meeting agenda",
      history: [{ role: "user", content: "Hi!" }],
      userContext: SAMPLE_CONTEXT,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.reply).toContain("discovery agenda");
    }

    const bodySent = JSON.parse(
      String(fetchMock.mock.calls[0]?.[1]?.body ?? "{}")
    ) as { messages: { role: string; content: string }[] };
    const systemMsg = bodySent.messages[0]?.content ?? "";

    expect(systemMsg).toContain("General Assistance");
    expect(systemMsg).toContain("Strict User & Workspace Isolation");
    expect(systemMsg).toContain("No Unconfirmed Mutations");
    expect(systemMsg).toContain("Advisory Workspace");
    expect(systemMsg).toContain("Q1 Design Sync");
    expect(systemMsg).toContain("Jordan Lee");
  });

  it("returns unconfigured error cleanly without fabricating replies when no AI keys exist", async () => {
    vi.stubEnv("AI_PROVIDER", "");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("OPENAI_API_KEY", "");

    const result = await generateAvtiveAssistantReply({
      message: "Explain how HTTPS works",
      history: [],
      userContext: SAMPLE_CONTEXT,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.unconfigured).toBe(true);
    }
  });
});
