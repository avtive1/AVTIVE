export type EmailAttachmentPayload = {
  filename: string;
  content: string; // Base64-encoded file content for Resend attachments API
  contentType?: string;
};

export type EmailSendRequest = {
  to: string[];
  cc?: string[];
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  attachments?: EmailAttachmentPayload[];
};

export type EmailSendResult =
  | {
    ok: true;
    provider: "resend";
    messageId: string;
  }
  | {
    ok: false;
    unconfigured: boolean;
    provider: "resend";
    error: string;
  };

function resolveEmailFrom(): string {
  return (
    process.env.EMAIL_FROM?.trim() ||
    process.env.RESEND_FROM_EMAIL?.trim() ||
    ""
  );
}

/**
 * Checks whether transactional email delivery (Resend) is configured on the server.
 * Never returns true without real server-side credentials.
 */
export function isEmailProviderConfigured(): boolean {
  if (typeof window !== "undefined") return false;
  return Boolean(process.env.RESEND_API_KEY?.trim() && resolveEmailFrom());
}

/**
 * Dispatches a real follow-up or notification email via Resend.
 * Never simulates email delivery when credentials are absent.
 */
export async function sendTransactionalEmail(
  request: EmailSendRequest
): Promise<EmailSendResult> {
  if (typeof window !== "undefined") {
    return {
      ok: false,
      unconfigured: true,
      provider: "resend",
      error: "Email delivery can only run on the server.",
    };
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = resolveEmailFrom();

  if (!apiKey || !from) {
    return {
      ok: false,
      unconfigured: true,
      provider: "resend",
      error:
        "Email provider is not configured. Add RESEND_API_KEY and EMAIL_FROM to server environment variables.",
    };
  }

  const recipients = request.to.map((item) => item.trim()).filter(Boolean);
  if (recipients.length === 0) {
    return {
      ok: false,
      unconfigured: false,
      provider: "resend",
      error: "No valid recipient email address was provided.",
    };
  }

  const ccList = (request.cc ?? []).map((item) => item.trim()).filter(Boolean);

  const attachments = (request.attachments ?? [])
    .filter((att) => Boolean(att.filename?.trim() && att.content?.trim()))
    .slice(0, 5)
    .map((att) => ({
      filename: att.filename.trim(),
      content: att.content,
      ...(att.contentType ? { content_type: att.contentType } : {}),
    }));

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: recipients,
        ...(ccList.length > 0 ? { cc: ccList } : {}),
        ...(request.replyTo?.trim() ? { reply_to: request.replyTo.trim() } : {}),
        ...(attachments.length > 0 ? { attachments } : {}),
        subject: request.subject,
        text: request.text,
        ...(request.html ? { html: request.html } : {}),
      }),
    });

    const data = (await response.json().catch(() => null)) as {
      id?: string;
      message?: string;
    } | null;

    if (!response.ok || !data?.id) {
      return {
        ok: false,
        unconfigured: false,
        provider: "resend",
        error:
          data?.message ||
          `Email provider responded with HTTP ${response.status}.`,
      };
    }

    return {
      ok: true,
      provider: "resend",
      messageId: data.id,
    };
  } catch (error) {
    return {
      ok: false,
      unconfigured: false,
      provider: "resend",
      error:
        error instanceof Error
          ? error.message
          : "Network error while contacting email provider.",
    };
  }
}
