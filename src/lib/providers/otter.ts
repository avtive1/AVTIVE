import { createHmac, timingSafeEqual } from "node:crypto";

export type OtterProviderStatus = {
  configured: boolean;
  webhookConfigured: boolean;
  enterpriseRequired: true;
  missingEnvVars: string[];
};

export type OtterTranscriptSegment = {
  speaker: string;
  timestamp: string;
  text: string;
};

export type OtterConversationDetail = {
  id: string;
  title: string;
  status: string;
  createdAt: string | null;
  transcriptText: string;
  segments: OtterTranscriptSegment[];
  summary: string;
  actionItems: string[];
  insights: string[];
};

export type OtterConversationListItem = {
  id: string;
  title: string;
  status: string;
  createdAt: string | null;
};

export type OtterApiResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      unconfigured: boolean;
      statusCode: number;
      error: string;
    };

const DEFAULT_OTTER_API_BASE = "https://api.otter.ai/v1";

/**
 * Checks whether server-side Otter.ai Enterprise Public API credentials are present.
 * Never fakes availability or exposes keys to browser code.
 */
export function getOtterProviderStatus(): OtterProviderStatus {
  if (typeof window !== "undefined") {
    return {
      configured: false,
      webhookConfigured: false,
      enterpriseRequired: true,
      missingEnvVars: ["OTTER_API_KEY", "OTTER_WEBHOOK_SECRET"],
    };
  }

  const apiKey = process.env.OTTER_API_KEY?.trim() ?? "";
  const webhookSecret = process.env.OTTER_WEBHOOK_SECRET?.trim() ?? "";
  const missing: string[] = [];
  if (!apiKey) missing.push("OTTER_API_KEY");
  if (!webhookSecret) missing.push("OTTER_WEBHOOK_SECRET");

  return {
    configured: Boolean(apiKey),
    webhookConfigured: Boolean(webhookSecret),
    enterpriseRequired: true,
    missingEnvVars: missing,
  };
}

function getOtterApiBase(): string {
  const custom = process.env.OTTER_API_BASE_URL?.trim();
  if (custom && /^https:\/\/[a-z0-9.-]+/i.test(custom)) {
    return custom.replace(/\/+$/, "");
  }
  return DEFAULT_OTTER_API_BASE;
}

/**
 * Checks whether an authenticated Avtive user is explicitly authorized to access
 * the shared server-wide Otter.ai Enterprise workspace API key.
 * Prevents cross-tenant meeting transcript exposure across unrelated SaaS accounts.
 */
export function isUserAuthorizedForOtterApi(userId: string): boolean {
  const allowedRaw = [
    process.env.OTTER_ALLOWED_USER_IDS ?? "",
    process.env.OTTER_DEFAULT_USER_ID ?? "",
  ]
    .join(",")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  if (allowedRaw.length === 0) {
    return false;
  }
  return allowedRaw.includes(userId);
}

/**
 * Validates that a recording URL submitted for Otter transcription is a public HTTPS URL
 * (blocks cleartext HTTP, IPv4/IPv6 loopback, link-local, CGNAT, private ranges, and internal hosts against SSRF).
 */
export function validateRecordingUrl(rawUrl: string): {
  ok: true;
  url: string;
} | {
  ok: false;
  error: string;
} {
  const trimmed = rawUrl.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") {
      return { ok: false, error: "Recording URL must use https." };
    }
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (
      !host ||
      host === "localhost" ||
      host === "0.0.0.0" ||
      host === "::" ||
      host === "::1" ||
      host.startsWith("127.") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host) ||
      /^::ffff:(?:127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|172\.(?:1[6-9]|2\d|3[01])\.)/.test(
        host
      ) ||
      /^(?:fc|fd)[0-9a-f]{2}:/.test(host) ||
      /^fe[89ab][0-9a-f]:/.test(host) ||
      host.endsWith(".local") ||
      host.endsWith(".internal")
    ) {
      return {
        ok: false,
        error: "Recording URL must be publicly reachable over HTTPS.",
      };
    }
    return { ok: true, url: parsed.toString() };
  } catch {
    return { ok: false, error: "Please enter a valid audio or video recording URL." };
  }
}

function formatSecondsTimestamp(seconds: unknown): string {
  if (typeof seconds === "string" && seconds.trim()) return seconds.trim();
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) {
    return "";
  }
  const totalSec = Math.floor(seconds);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function extractStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (typeof item === "string") return item.trim();
      if (item && typeof item === "object") {
        const rec = item as Record<string, unknown>;
        const text =
          (typeof rec.text === "string" && rec.text) ||
          (typeof rec.description === "string" && rec.description) ||
          (typeof rec.title === "string" && rec.title) ||
          "";
        return text.trim();
      }
      return "";
    })
    .filter(Boolean)
    .slice(0, 20);
}

function normalizeConversationPayload(
  raw: Record<string, unknown>,
  fallbackId = ""
): OtterConversationDetail {
  const id = String(raw.id ?? raw.conversation_id ?? fallbackId);
  const title =
    (typeof raw.title === "string" && raw.title.trim()) ||
    "Otter Meeting Transcript";
  const status =
    (typeof raw.status === "string" && raw.status.trim().toLowerCase()) ||
    "completed";
  const createdAt =
    typeof raw.created_at === "string"
      ? raw.created_at
      : typeof raw.started_at === "string"
        ? raw.started_at
        : null;

  const rawTranscripts = Array.isArray(raw.transcripts)
    ? raw.transcripts
    : Array.isArray(raw.segments)
      ? raw.segments
      : [];

  const segments: OtterTranscriptSegment[] = [];
  for (const entry of rawTranscripts) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    const text =
      (typeof rec.transcript === "string" && rec.transcript.trim()) ||
      (typeof rec.text === "string" && rec.text.trim()) ||
      "";
    if (!text) continue;
    const speaker =
      (typeof rec.speaker_name === "string" && rec.speaker_name.trim()) ||
      (typeof rec.speaker === "string" && rec.speaker.trim()) ||
      "Speaker";
    const timestamp = formatSecondsTimestamp(
      rec.start_offset ?? rec.start_time ?? rec.timestamp
    );
    segments.push({ speaker, timestamp, text });
  }

  let transcriptText = "";
  if (segments.length > 0) {
    transcriptText = segments
      .map((seg) =>
        seg.timestamp
          ? `[${seg.timestamp}] ${seg.speaker}: ${seg.text}`
          : `${seg.speaker}: ${seg.text}`
      )
      .join("\n");
  } else if (typeof raw.transcript === "string" && raw.transcript.trim()) {
    transcriptText = raw.transcript.trim();
  } else if (typeof raw.text === "string" && raw.text.trim()) {
    transcriptText = raw.text.trim();
  }

  const summary =
    (typeof raw.abstract_summary === "string" && raw.abstract_summary.trim()) ||
    (typeof raw.summary === "string" && raw.summary.trim()) ||
    "";

  const actionItems = extractStringList(raw.action_items ?? raw.actionItems);
  const insights = extractStringList(
    raw.insights ?? raw.outline ?? raw.key_points
  );

  return {
    id,
    title,
    status,
    createdAt,
    transcriptText,
    segments,
    summary,
    actionItems,
    insights,
  };
}

async function otterFetch<T>(
  path: string,
  init?: RequestInit
): Promise<OtterApiResult<T>> {
  const status = getOtterProviderStatus();
  if (!status.configured) {
    return {
      ok: false,
      unconfigured: true,
      statusCode: 503,
      error:
        "Otter.ai Public API is not configured. Direct API access requires an Otter Enterprise workspace with OTTER_API_KEY configured on the server.",
    };
  }

  const apiKey = process.env.OTTER_API_KEY!.trim();
  try {
    const response = await fetch(`${getOtterApiBase()}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...(init?.headers ?? {}),
      },
    });

    const json = (await response.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;

    if (response.status === 429) {
      return {
        ok: false,
        unconfigured: false,
        statusCode: 429,
        error: "Otter.ai API rate limit reached. Please wait a moment and try again.",
      };
    }

    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        unconfigured: false,
        statusCode: response.status,
        error:
          "Otter.ai rejected the API credentials. Verify your Otter Enterprise workspace admin API key.",
      };
    }

    if (!response.ok || !json) {
      const apiMsg =
        typeof json?.message === "string"
          ? json.message
          : typeof json?.error === "string"
            ? json.error
            : `Otter.ai API responded with HTTP ${response.status}.`;
      return {
        ok: false,
        unconfigured: false,
        statusCode: response.status >= 400 ? response.status : 502,
        error: apiMsg,
      };
    }

    return { ok: true, data: json as unknown as T };
  } catch (err) {
    return {
      ok: false,
      unconfigured: false,
      statusCode: 502,
      error:
        err instanceof Error
          ? err.message
          : "Network error contacting Otter.ai API.",
    };
  }
}

/**
 * Submits an accessible audio/video recording URL to Otter.ai's Public API for transcription.
 */
export async function submitOtterRecordingUrl(input: {
  audioUrl: string;
  title?: string;
}): Promise<OtterApiResult<{ conversationId: string; status: string }>> {
  const urlCheck = validateRecordingUrl(input.audioUrl);
  if (!urlCheck.ok) {
    return {
      ok: false,
      unconfigured: false,
      statusCode: 400,
      error: urlCheck.error,
    };
  }

  const res = await otterFetch<Record<string, unknown>>("/conversations", {
    method: "POST",
    body: JSON.stringify({
      audio_url: urlCheck.url,
      ...(input.title?.trim() ? { title: input.title.trim() } : {}),
    }),
  });

  if (!res.ok) return res;

  const conversationId = String(
    res.data.id ?? res.data.conversation_id ?? ""
  ).trim();
  if (!conversationId) {
    return {
      ok: false,
      unconfigured: false,
      statusCode: 502,
      error: "Otter.ai did not return a conversation ID.",
    };
  }

  return {
    ok: true,
    data: {
      conversationId,
      status: String(res.data.status ?? "processing"),
    },
  };
}

/**
 * Fetches a single Otter.ai conversation including status, transcript, summary, action items, and insights.
 */
export async function getOtterConversation(
  conversationId: string
): Promise<OtterApiResult<OtterConversationDetail>> {
  const cleanId = conversationId.trim();
  if (!cleanId || !/^[a-zA-Z0-9_-]{3,128}$/.test(cleanId)) {
    return {
      ok: false,
      unconfigured: false,
      statusCode: 400,
      error: "Invalid Otter conversation ID format.",
    };
  }

  const res = await otterFetch<Record<string, unknown>>(
    `/conversations/${encodeURIComponent(cleanId)}`,
    { method: "GET" }
  );

  if (!res.ok) return res;

  return {
    ok: true,
    data: normalizeConversationPayload(res.data, cleanId),
  };
}

/**
 * Lists recent Otter.ai conversations available to the configured Enterprise API key.
 */
export async function listOtterConversations(
  limit = 15
): Promise<OtterApiResult<OtterConversationListItem[]>> {
  const clamped = Math.max(1, Math.min(50, Math.floor(limit)));
  const res = await otterFetch<Record<string, unknown>>(
    `/conversations?limit=${clamped}`,
    { method: "GET" }
  );

  if (!res.ok) return res;

  const rawList = Array.isArray(res.data.conversations)
    ? res.data.conversations
    : Array.isArray(res.data.data)
      ? res.data.data
      : [];

  const items: OtterConversationListItem[] = rawList
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === "object")
    )
    .map((rec) => ({
      id: String(rec.id ?? rec.conversation_id ?? ""),
      title:
        (typeof rec.title === "string" && rec.title.trim()) ||
        "Untitled Otter Conversation",
      status: String(rec.status ?? "completed").toLowerCase(),
      createdAt:
        typeof rec.created_at === "string"
          ? rec.created_at
          : typeof rec.started_at === "string"
            ? rec.started_at
            : null,
    }))
    .filter((item) => Boolean(item.id));

  return { ok: true, data: items };
}

/**
 * Verifies an Otter.ai webhook HMAC-SHA256 signature using constant-time comparison.
 * Always rejects when `OTTER_WEBHOOK_SECRET` is absent or signature does not match.
 */
export function verifyOtterWebhookSignature(
  rawBody: string,
  signatureHeader: string | null
): boolean {
  const secret = process.env.OTTER_WEBHOOK_SECRET?.trim();
  if (!secret || !signatureHeader) return false;

  const cleanSig = signatureHeader
    .trim()
    .replace(/^sha256=/i, "")
    .toLowerCase();

  if (!/^[a-f0-9]{64}$/.test(cleanSig)) {
    return false;
  }

  const expectedHex = createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("hex");

  try {
    return timingSafeEqual(
      Buffer.from(cleanSig, "hex"),
      Buffer.from(expectedHex, "hex")
    );
  } catch {
    return false;
  }
}

/**
 * Parses manually uploaded or pasted Otter.ai TXT transcripts while preserving
 * speaker names, timestamps, and optional meeting metadata headers.
 */
export function parseOtterTranscriptText(rawText: string): {
  title: string;
  formattedTranscript: string;
  speakers: string[];
  segmentCount: number;
} {
  const lines = rawText.replace(/\r\n/g, "\n").split("\n");
  let detectedTitle = "";
  const speakers = new Set<string>();
  const outputLines: string[] = [];
  let segmentCount = 0;

  let currentSpeaker = "";
  let currentTimestamp = "";

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;

    // Otter TXT footer line
    if (/^transcribed by https?:\/\/otter\.ai/i.test(trimmed)) {
      continue;
    }

    // Optional first-line title before first speaker timestamp block
    if (
      i === 0 &&
      !trimmed.match(/\d{1,2}:\d{2}/) &&
      trimmed.length <= 120 &&
      lines.some((l) => /\d{1,2}:\d{2}/.test(l))
    ) {
      detectedTitle = trimmed;
      continue;
    }

    // Pattern A: "Speaker Name  0:12" or "Speaker Name  00:01:23"
    const headerMatch = trimmed.match(
      /^([A-Za-z][A-Za-z0-9 .,'-]{0,48}?)\s{2,}(\d{1,2}:\d{2}(?::\d{2})?)$/
    );
    if (headerMatch) {
      currentSpeaker = headerMatch[1].trim();
      currentTimestamp = headerMatch[2].trim();
      speakers.add(currentSpeaker);
      continue;
    }

    // Pattern B: "[00:12] Speaker Name: spoken text"
    const bracketMatch = trimmed.match(
      /^\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*([^:]{1,48}):\s*(.+)$/
    );
    if (bracketMatch) {
      const ts = bracketMatch[1].trim();
      const spk = bracketMatch[2].trim();
      const body = bracketMatch[3].trim();
      speakers.add(spk);
      outputLines.push(`[${ts}] ${spk}: ${body}`);
      segmentCount += 1;
      currentSpeaker = "";
      currentTimestamp = "";
      continue;
    }

    if (currentSpeaker) {
      outputLines.push(
        currentTimestamp
          ? `[${currentTimestamp}] ${currentSpeaker}: ${trimmed}`
          : `${currentSpeaker}: ${trimmed}`
      );
      segmentCount += 1;
      currentSpeaker = "";
      currentTimestamp = "";
    } else {
      outputLines.push(trimmed);
    }
  }

  return {
    title: detectedTitle,
    formattedTranscript: outputLines.join("\n").trim(),
    speakers: Array.from(speakers),
    segmentCount,
  };
}
