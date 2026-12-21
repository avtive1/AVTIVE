import type { FollowUpPlatform } from "@/features/leads/leads.types";

/**
 * Meta WhatsApp Cloud API default Graph API version.
 * Upgraded from v21.0 (which sunsets Jan 21, 2027) to v25.0 and configurable via
 * `WHATSAPP_GRAPH_API_VERSION` without code changes.
 */
export const DEFAULT_WHATSAPP_GRAPH_API_VERSION = "v25.0";

const GRAPH_VERSION_REGEX = /^v\d+\.\d+$/;

export function resolveWhatsAppGraphApiVersion(
  envOverride: string | undefined = process.env.WHATSAPP_GRAPH_API_VERSION
): string {
  const cleaned = envOverride?.trim() ?? "";
  if (cleaned && GRAPH_VERSION_REGEX.test(cleaned)) {
    return cleaned;
  }
  return DEFAULT_WHATSAPP_GRAPH_API_VERSION;
}

export type MessagingSendRequest = {
  platform: FollowUpPlatform;
  toPhone?: string | null;
  text: string;
};

export type MessagingSendResult =
  | {
      ok: true;
      provider: string;
      messageId: string;
      apiVersion: string;
      deliveryState: "accepted_by_provider";
    }
  | {
      ok: false;
      unconfigured: boolean;
      provider: string;
      error: string;
    };

/**
 * Checks whether automated messaging credentials are configured on the server.
 */
export function isMessagingProviderConfigured(
  platform: FollowUpPlatform = "whatsapp"
): boolean {
  if (typeof window !== "undefined") return false;
  if (platform === "whatsapp") {
    return Boolean(
      process.env.WHATSAPP_ACCESS_TOKEN?.trim() &&
        process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
    );
  }
  return false;
}

function normalizePhoneDigits(raw: string): string {
  return raw.replace(/[^\d]/g, "");
}

/**
 * Dispatches an authorized automated follow-up message (Meta WhatsApp Cloud API).
 * Never fakes message delivery when credentials or platform API authorization are absent.
 */
export async function sendFollowUpMessage(
  request: MessagingSendRequest
): Promise<MessagingSendResult> {
  if (typeof window !== "undefined") {
    return {
      ok: false,
      unconfigured: true,
      provider: request.platform,
      error: "Messaging delivery can only run on the server.",
    };
  }

  if (request.platform !== "whatsapp") {
    return {
      ok: false,
      unconfigured: true,
      provider: request.platform,
      error: `Automated ${request.platform.toUpperCase()} messaging provider is not configured.`,
    };
  }

  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();

  if (!accessToken || !phoneNumberId) {
    return {
      ok: false,
      unconfigured: true,
      provider: "whatsapp",
      error:
        "WhatsApp Cloud API is not configured. Add WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID to server environment variables.",
    };
  }

  const recipientDigits = normalizePhoneDigits(request.toPhone ?? "");
  if (recipientDigits.length < 7) {
    return {
      ok: false,
      unconfigured: false,
      provider: "whatsapp",
      error: "Lead does not have a valid phone number for WhatsApp delivery.",
    };
  }

  try {
    const apiVersion = resolveWhatsAppGraphApiVersion();
    const response = await fetch(
      `https://graph.facebook.com/${apiVersion}/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: recipientDigits,
          type: "text",
          text: {
            preview_url: false,
            body: request.text,
          },
        }),
      }
    );

    const data = (await response.json().catch(() => null)) as {
      messages?: { id?: string }[];
      error?: { message?: string };
    } | null;

    const messageId = data?.messages?.[0]?.id;
    if (!response.ok || !messageId) {
      return {
        ok: false,
        unconfigured: false,
        provider: "whatsapp",
        error:
          data?.error?.message ||
          `WhatsApp API responded with HTTP ${response.status}.`,
      };
    }

    return {
      ok: true,
      provider: "whatsapp",
      messageId,
      apiVersion,
      deliveryState: "accepted_by_provider",
    };
  } catch (error) {
    return {
      ok: false,
      unconfigured: false,
      provider: "whatsapp",
      error:
        error instanceof Error
          ? error.message
          : "Network error while contacting WhatsApp Cloud API.",
    };
  }
}
