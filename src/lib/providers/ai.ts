export type AiProviderName = "gemini" | "openai";

export type AiProviderStatus = {
  configured: boolean;
  provider: AiProviderName | null;
  model: string | null;
};

export type AiMentionedPerson = {
  name: string;
  role?: string;
  contact?: string;
};

export type AiMeetingCommitment = {
  description: string;
  category:
    | "send_file"
    | "schedule_follow_up"
    | "make_introduction"
    | "share_proposal"
    | "general";
  responsibleParty: "self" | "counterparty" | "unassigned";
  responsibleLabel?: string;
  suggestedDueDays?: number;
};

export type StructuredMeetingNotes = {
  summary: string;
  keyPoints: string[];
  actionItems: string[];
  decisions: string[];
  followUpQuestions: string[];
  people?: AiMentionedPerson[];
  opportunities?: string[];
  commitments?: AiMeetingCommitment[];
  followUpSuggestions?: string[];
};

export type AiTranscriptionResult =
  | {
      ok: true;
      provider: AiProviderName;
      transcript: string;
    }
  | {
      ok: false;
      unconfigured: boolean;
      error: string;
    };

export type AiNotesResult =
  | {
      ok: true;
      provider: AiProviderName;
      notes: StructuredMeetingNotes;
    }
  | {
      ok: false;
      unconfigured: boolean;
      error: string;
    };

export type AiChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type AiAssistantUserContext = {
  name: string;
  title: string;
  organization: string;
  about?: string;
  location?: string;
  workspaceName?: string;
  workspaceRole?: string;
  workspacesCount?: number;
  cardTheme?: string;
  isPublic?: boolean;
  socialLinksCount?: number;
  skillsCount?: number;
  servicesCount?: number;
  profileCompletionPercent: number;
  publicSlug: string;
  entitledTier: string;
  totalConnections: number;
  totalContacts?: number;
  pendingConnectionsCount: number;
  upcomingRemindersCount: number;
  openCommitmentsCount?: number;
  savedNotesCount: number;
  recentConnections: {
    name: string;
    source: string;
    status: string;
    date: string;
  }[];
  recentNotes?: {
    title: string;
    date: string;
    summary: string;
    actionItems: string[];
  }[];
  upcomingReminders?: {
    personName: string;
    title: string;
    remindAt: string;
    type: string;
  }[];
};

export type AiAssistantResult =
  | {
      ok: true;
      provider: AiProviderName;
      reply: string;
    }
  | {
      ok: false;
      unconfigured: boolean;
      error: string;
    };

/**
 * Resolves the active server-only AI provider strictly from server environment variables.
 * Never fabricates responses when credentials are absent.
 */
export function getAiProviderStatus(): AiProviderStatus {
  if (typeof window !== "undefined") {
    return { configured: false, provider: null, model: null };
  }

  const preferred = (process.env.AI_PROVIDER ?? "").trim().toLowerCase();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  if (preferred === "openai" && openaiKey) {
    return {
      configured: true,
      provider: "openai",
      model: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
    };
  }

  if (preferred === "gemini" && geminiKey) {
    return {
      configured: true,
      provider: "gemini",
      model: process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite",
    };
  }

  if (geminiKey) {
    return {
      configured: true,
      provider: "gemini",
      model: process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite",
    };
  }

  if (openaiKey) {
    return {
      configured: true,
      provider: "openai",
      model: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
    };
  }

  return { configured: false, provider: null, model: null };
}

async function callConfiguredAiText(options: {
  systemPrompt: string;
  messages: AiChatMessage[];
  jsonMode?: boolean;
  temperature?: number;
}): Promise<
  | { ok: true; provider: AiProviderName; text: string }
  | { ok: false; unconfigured: boolean; error: string }
> {
  const status = getAiProviderStatus();
  if (!status.configured || !status.provider || !status.model) {
    return {
      ok: false,
      unconfigured: true,
      error:
        "No AI provider is configured on the server. Add GEMINI_API_KEY or OPENAI_API_KEY to enable AI generation.",
    };
  }

  try {
    if (status.provider === "gemini") {
      const apiKey = process.env.GEMINI_API_KEY!.trim();
      const contents = options.messages.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));

      // Try configured model first, falling back cleanly on transient 503 capacity spikes or 404 retired models
      const candidateModels = Array.from(
        new Set([
          status.model,
          "gemini-3.5-flash-lite",
          "gemini-flash-lite-latest",
          "gemini-3.5-flash",
        ])
      );

      let lastError = "Gemini API request failed.";

      for (const modelName of candidateModels) {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            modelName
          )}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey,
            },
            body: JSON.stringify({
              systemInstruction: {
                parts: [{ text: options.systemPrompt }],
              },
              contents,
              generationConfig: {
                temperature: options.temperature ?? 0.2,
                ...(options.jsonMode
                  ? { responseMimeType: "application/json" }
                  : {}),
              },
            }),
          }
        );

        const data = (await response.json().catch(() => null)) as {
          candidates?: {
            content?: {
              parts?: { text?: string; thought?: boolean }[];
            };
          }[];
          error?: { message?: string };
        } | null;

        const text =
          data?.candidates?.[0]?.content?.parts
            ?.filter((p) => !p.thought && typeof p.text === "string")
            .map((p) => p.text ?? "")
            .join("")
            .trim() ?? "";

        if (response.ok && text) {
          return { ok: true, provider: "gemini", text };
        }

        lastError =
          data?.error?.message ||
          `Gemini API (${modelName}) responded with HTTP ${response.status}.`;

        // Retry fallback Gemini models only for temporary 503 overload or 404 retired model aliases
        if (response.status !== 503 && response.status !== 404) {
          break;
        }
      }

      return {
        ok: false,
        unconfigured: false,
        error: lastError,
      };
    }

    // OpenAI Chat Completions API
    const apiKey = process.env.OPENAI_API_KEY!.trim();
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: status.model,
        temperature: options.temperature ?? 0.2,
        ...(options.jsonMode
          ? { response_format: { type: "json_object" } }
          : {}),
        messages: [
          { role: "system", content: options.systemPrompt },
          ...options.messages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        ],
      }),
    });

    const data = (await response.json().catch(() => null)) as {
      choices?: { message?: { content?: string } }[];
      error?: { message?: string };
    } | null;

    const text = data?.choices?.[0]?.message?.content?.trim() ?? "";
    if (!response.ok || !text) {
      return {
        ok: false,
        unconfigured: false,
        error:
          data?.error?.message ||
          `OpenAI API responded with HTTP ${response.status}.`,
      };
    }

    return { ok: true, provider: "openai", text };
  } catch (error) {
    return {
      ok: false,
      unconfigured: false,
      error:
        error instanceof Error
          ? error.message
          : "Network error while contacting AI provider.",
    };
  }
}

function toStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean)
    .slice(0, 12);
}

function toPeopleList(raw: unknown): AiMentionedPerson[] {
  if (!Array.isArray(raw)) return [];
  const out: AiMentionedPerson[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const name = typeof rec.name === "string" ? rec.name.trim() : "";
    if (!name) continue;
    out.push({
      name: name.slice(0, 120),
      role: typeof rec.role === "string" && rec.role.trim() ? rec.role.trim().slice(0, 120) : undefined,
      contact:
        typeof rec.contact === "string" && rec.contact.trim()
          ? rec.contact.trim().slice(0, 160)
          : undefined,
    });
    if (out.length >= 12) break;
  }
  return out;
}

function toCommitmentsList(raw: unknown): AiMeetingCommitment[] {
  if (!Array.isArray(raw)) return [];
  const validCategories = new Set([
    "send_file",
    "schedule_follow_up",
    "make_introduction",
    "share_proposal",
    "general",
  ]);
  const out: AiMeetingCommitment[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const description =
      typeof rec.description === "string" ? rec.description.trim() : "";
    if (!description) continue;
    const rawCat = typeof rec.category === "string" ? rec.category.trim().toLowerCase() : "general";
    const category = (
      validCategories.has(rawCat) ? rawCat : "general"
    ) as AiMeetingCommitment["category"];
    const rawParty =
      typeof rec.responsibleParty === "string"
        ? rec.responsibleParty.trim().toLowerCase()
        : "unassigned";
    const responsibleParty: AiMeetingCommitment["responsibleParty"] =
      rawParty === "self" || rawParty === "counterparty"
        ? rawParty
        : "unassigned";
    const suggestedDueDays =
      typeof rec.suggestedDueDays === "number" &&
      Number.isFinite(rec.suggestedDueDays) &&
      rec.suggestedDueDays >= 0 &&
      rec.suggestedDueDays <= 90
        ? Math.round(rec.suggestedDueDays)
        : undefined;
    out.push({
      description: description.slice(0, 400),
      category,
      responsibleParty,
      responsibleLabel:
        typeof rec.responsibleLabel === "string" && rec.responsibleLabel.trim()
          ? rec.responsibleLabel.trim().slice(0, 120)
          : undefined,
      suggestedDueDays,
    });
    if (out.length >= 12) break;
  }
  return out;
}

/**
 * Generates structured meeting notes strictly grounded in user-supplied meeting content.
 * Extracts summary, key points, action items, decisions, follow-up questions, mentioned people,
 * opportunities, commitments (with responsible party), and follow-up suggestions.
 * Never fabricates meeting facts or silently fakes AI responses when unconfigured.
 */
export async function generateStructuredMeetingNotes(input: {
  title: string;
  rawInput: string;
  connectionName?: string | null;
}): Promise<AiNotesResult> {
  const systemPrompt = [
    "You are Avtive Smart Notes, a precise meeting summarization and commitment-detection assistant.",
    "Extract structured notes strictly from the user's supplied meeting transcript or notes.",
    "NEVER invent attendees, dates, commitments, or facts that are not explicitly present in the source text.",
    "If a category has no items in the source text, return an empty array [].",
    'For commitments, classify category as one of "send_file" | "schedule_follow_up" | "make_introduction" | "share_proposal" | "general", and responsibleParty as "self" (the note author / I / we), "counterparty" (the other attendee / client), or "unassigned".',
    'Return valid JSON matching this exact shape: {"summary": string, "keyPoints": string[], "actionItems": string[], "decisions": string[], "followUpQuestions": string[], "people": [{"name": string, "role"?: string, "contact"?: string}], "opportunities": string[], "commitments": [{"description": string, "category": string, "responsibleParty": "self"|"counterparty"|"unassigned", "responsibleLabel"?: string, "suggestedDueDays"?: number}], "followUpSuggestions": string[]}.',
  ].join(" ");

  const userPrompt = [
    `Meeting Title: ${input.title}`,
    input.connectionName ? `Related Connection: ${input.connectionName}` : null,
    "--- SOURCE MEETING CONTENT ---",
    input.rawInput,
  ]
    .filter(Boolean)
    .join("\n");

  const result = await callConfiguredAiText({
    systemPrompt,
    messages: [{ role: "user", content: userPrompt }],
    jsonMode: true,
  });

  if (!result.ok) {
    return result;
  }

  try {
    const cleaned = result.text
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    const summary =
      typeof parsed.summary === "string" && parsed.summary.trim()
        ? parsed.summary.trim()
        : "";

    if (!summary) {
      return {
        ok: false,
        unconfigured: false,
        error: "AI provider returned an empty summary. Please retry.",
      };
    }

    return {
      ok: true,
      provider: result.provider,
      notes: {
        summary,
        keyPoints: toStringList(parsed.keyPoints),
        actionItems: toStringList(parsed.actionItems),
        decisions: toStringList(parsed.decisions),
        followUpQuestions: toStringList(parsed.followUpQuestions),
        people: toPeopleList(parsed.people),
        opportunities: toStringList(parsed.opportunities),
        commitments: toCommitmentsList(parsed.commitments),
        followUpSuggestions: toStringList(parsed.followUpSuggestions),
      },
    };
  } catch {
    return {
      ok: false,
      unconfigured: false,
      error: "AI response could not be parsed as structured JSON.",
    };
  }
}

/**
 * Transcribes a recorded meeting audio clip using the configured server AI provider
 * (Gemini multimodal audio input or OpenAI Whisper). Never fabricates transcripts
 * when no provider key is configured.
 */
export async function transcribeMeetingAudio(input: {
  buffer: Buffer;
  mimeType: string;
  fileName: string;
}): Promise<AiTranscriptionResult> {
  const status = getAiProviderStatus();
  if (!status.configured || !status.provider || !status.model) {
    return {
      ok: false,
      unconfigured: true,
      error:
        "No AI transcription provider is configured on the server. Add GEMINI_API_KEY or OPENAI_API_KEY to transcribe audio automatically.",
    };
  }

  try {
    if (status.provider === "gemini") {
      const apiKey = process.env.GEMINI_API_KEY!.trim();
      const base64Audio = input.buffer.toString("base64");
      const candidateModels = Array.from(
        new Set([status.model, "gemini-2.5-flash", "gemini-flash-latest"])
      );
      let lastError = "Gemini audio transcription failed.";

      for (const modelName of candidateModels) {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            modelName
          )}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey,
            },
            body: JSON.stringify({
              contents: [
                {
                  role: "user",
                  parts: [
                    {
                      text: "Transcribe this meeting recording accurately word-for-word. Include speaker labels only if clearly distinguishable. Do not invent or summarize content that is not spoken. Return plain transcript text only.",
                    },
                    {
                      inlineData: {
                        mimeType: input.mimeType || "audio/webm",
                        data: base64Audio,
                      },
                    },
                  ],
                },
              ],
              generationConfig: { temperature: 0.1 },
            }),
          }
        );

        const data = (await res.json().catch(() => null)) as {
          candidates?: {
            content?: { parts?: { text?: string; thought?: boolean }[] };
          }[];
          error?: { message?: string };
        } | null;

        const transcript =
          data?.candidates?.[0]?.content?.parts
            ?.filter((p) => !p.thought && typeof p.text === "string")
            .map((p) => p.text ?? "")
            .join("")
            .trim() ?? "";

        if (res.ok && transcript) {
          return { ok: true, provider: "gemini", transcript };
        }

        lastError =
          data?.error?.message ||
          `Gemini audio transcription (${modelName}) responded with HTTP ${res.status}.`;
        if (res.status !== 503 && res.status !== 404) {
          break;
        }
      }

      return { ok: false, unconfigured: false, error: lastError };
    }

    // OpenAI Whisper API
    const apiKey = process.env.OPENAI_API_KEY!.trim();
    const formData = new FormData();
    const blob = new Blob([new Uint8Array(input.buffer)], {
      type: input.mimeType || "audio/webm",
    });
    formData.append("file", blob, input.fileName || "meeting.webm");
    formData.append("model", "whisper-1");

    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: formData,
    });
    const data = (await res.json().catch(() => null)) as {
      text?: string;
      error?: { message?: string };
    } | null;

    if (!res.ok || !data?.text?.trim()) {
      return {
        ok: false,
        unconfigured: false,
        error:
          data?.error?.message ||
          `OpenAI Whisper responded with HTTP ${res.status}.`,
      };
    }

    return { ok: true, provider: "openai", transcript: data.text.trim() };
  } catch (error) {
    return {
      ok: false,
      unconfigured: false,
      error:
        error instanceof Error
          ? error.message
          : "Network error while transcribing audio.",
    };
  }
}

/**
 * Dedicated Customer Support Assistant strictly isolated from user contacts,
 * meeting notes, recordings, and workspace data (SUP.01–SUP.03).
 */
export async function generateSupportAssistantReply(input: {
  message: string;
  history: AiChatMessage[];
}): Promise<AiAssistantResult> {
  const systemPrompt = [
    "You are Avtive Customer Support — a helpful, concise product and account support assistant for the Avtive web application.",
    "STRICT ISOLATION RULE: You do NOT have access to any user's private contacts, connections, Smart Notes, recordings, lead forms, or workspace records. Never claim to view or edit a user's private account data.",
    "Help users understand how to use Avtive V1 features:",
    "- Digital Business Card & Profile (/profile, /settings, /dashboard/nfc): editing profile info, card themes, public field visibility & section ordering, QR codes, NFC writing, and View Card.",
    "- Workspaces (/workspaces): up to 3 workspaces per account (Personal, Business/Company, Team/Department, Freelance), 5 predefined roles (Owner, Admin, Manager, Member, Viewer), invitations, ownership transfer, deactivation, and 30-day deletion recovery.",
    "- Contacts & Lead Capture (/contacts, /leads/capture, /leads/follow-up, /leads/follow-up-email): workspace-scoped lead forms, automated follow-ups, tags, categories, and business card scanning.",
    "- Smart Notes & AI Notetaker (/dashboard/notes, /dashboard/reminders): explicit participant consent before recording, private 90-day audio retention, AI commitment reminders, and Otter.ai transcript imports.",
    "- Recommendations (/recommendations): asking business contacts for rated recommendations and reviewing/approving them before publishing.",
    "- Identity Verification (/verification): submitting ID/selfie/address proof for platform review to earn the Verified Badge.",
    "- Data Export (/exports): exporting Contacts, Connection History, Smart Notes, and Transcripts in CSV, PDF, or ZIP.",
    "- Account & Security (/account, /settings/notifications): changing password, managing in-app & email notification preferences, deactivating or requesting account deletion.",
    "- Escalation: For account recovery, verification appeals, or urgent bugs, direct the user to Customer Care at support@avtive.app (Mon–Fri, 9:00 AM–6:00 PM UTC).",
  ].join("\n");

  const trimmedHistory = input.history.slice(-10);
  const result = await callConfiguredAiText({
    systemPrompt,
    messages: [...trimmedHistory, { role: "user", content: input.message }],
    jsonMode: false,
    temperature: 0.3,
  });

  if (!result.ok) {
    return result;
  }

  return {
    ok: true,
    provider: result.provider,
    reply: result.text,
  };
}

/**
 * Generates a versatile general-purpose + Avtive Individual User assistant reply
 * grounded in natural conversation, productivity workflows, and the authenticated
 * user's own strictly isolated workspace context.
 */
export async function generateAvtiveAssistantReply(input: {
  message: string;
  history: AiChatMessage[];
  userContext: AiAssistantUserContext;
}): Promise<AiAssistantResult> {
  const systemPrompt = [
    "You are the Avtive AI Assistant — a capable, thoughtful conversational assistant built into Avtive for individual professionals.",
    "",
    "CORE CAPABILITIES:",
    "1. General Assistance: Answer general knowledge questions, explain concepts clearly, help with writing & editing, summarize pasted text, brainstorm ideas, plan workflows, and help with day-to-day productivity.",
    "2. Networking & Meetings: Prepare meeting agendas, extract action items from notes, draft follow-up messages or emails, suggest networking outreach, and recommend concrete improvements to the user's digital business card and bio.",
    "3. Avtive Guidance & Personal Activity: Accurately guide users across Avtive features and answer questions about their own authorized workspace activity:",
    "   - Dashboard (/dashboard): My Cards metrics, V-Card preview, Connection History calendar, and the 6 tools (Effortless Sharing / NFC at /dashboard/nfc, Smart Notes & Otter.ai import at /dashboard/notes, Business Card Scanner at /dashboard/scanner, AI Assistant at /dashboard/assistant, Auto-Reminder at /dashboard/reminders, Linked Accounts at /dashboard/linked-accounts).",
    "   - Workspaces (/workspaces): Create additional individual workspaces, switch active workspace from the sidebar, edit workspace details, and share workspaces with role-based collaborator invitations.",
    "   - General Settings (/settings): Searchable Language preference and all V1 Card Themes (Classic Split, Teal Modern, Skyline Minimal, Executive Gold — all unlocked in V1 Free Beta).",
    "   - Profile Settings (/profile, /profile/contact, /profile/social-links, /profile/expertise): User info, avatar/cover uploads, contact details, social links, skills, services, and portfolio links.",
    "   - Sharing (/sharing/qr-code, /sharing/badge, /sharing/virtual-background, /sharing/email-signature): Custom QR code PNG, Event Badge, Virtual Background, Email Signature, and Share modal.",
    "   - Leads Follow Up (/leads/follow-up, /leads/capture, /leads/follow-up-email): Follow-up messages, Lead Capture form builder (online & offline sync), and automated follow-up emails.",
    "",
    "STRICT SAFETY & HONESTY RULES:",
    "1. Strict User & Workspace Isolation: Only use the authenticated user's active workspace context below. Never reference, guess, or fabricate another user's private records or data from unrelated workspaces.",
    "2. No Unconfirmed Mutations: Never claim that you sent an email/message, created a public share, deleted data, saved a reminder, or changed settings. Instead, provide ready-to-copy drafts, editable suggestions (e.g. reminder details they can confirm in the reminder panel), or link to the exact Avtive screen.",
    "3. Epistemic Honesty: Do not claim access to real-time web browsing or live external data. If you do not know something, say so directly rather than fabricating facts.",
    "4. Conversational Quality: Be natural, specific, well-structured, and context-aware across follow-up turns. Avoid repetitive canned disclaimers.",
    "",
    "AUTHENTICATED USER & ACTIVE WORKSPACE CONTEXT (strictly private to this user):",
    JSON.stringify(input.userContext),
  ].join("\n");

  const trimmedHistory = input.history.slice(-12);
  const result = await callConfiguredAiText({
    systemPrompt,
    messages: [...trimmedHistory, { role: "user", content: input.message }],
    jsonMode: false,
    temperature: 0.45,
  });

  if (!result.ok) {
    return result;
  }

  return {
    ok: true,
    provider: result.provider,
    reply: result.text,
  };
}
