import {
  isEmailProviderConfigured,
  sendTransactionalEmail,
} from "@/lib/providers/email";

export type AuthNotificationEvent =
  | {
      type: "login";
      userId: string;
      email: string;
      userName?: string | null;
      provider?: string | null;
      userAgent?: string | null;
      dedupeKey?: string | null;
      timestamp?: Date;
    }
  | {
      type: "logout";
      userId: string;
      email: string;
      userName?: string | null;
      reason: "manual" | "inactivity_timeout";
      userAgent?: string | null;
      dedupeKey?: string | null;
      timestamp?: Date;
    };

export type AuthNotificationResult = {
  sent: boolean;
  deduped?: boolean;
  skippedReason?: string;
};

// Process-local short-TTL deduplication cache (prevents duplicate emails from
// double callbacks, retries, React StrictMode, or multi-tab logout races).
const DEDUPE_TTL_MS = 3 * 60 * 1000;
const recentEvents = new Map<string, number>();

function pruneDedupeCache(nowMs: number): void {
  if (recentEvents.size < 200) return;
  for (const [k, expiresAt] of recentEvents.entries()) {
    if (expiresAt <= nowMs) {
      recentEvents.delete(k);
    }
  }
}

function shouldSendOnce(key: string): boolean {
  const now = Date.now();
  pruneDedupeCache(now);
  const existing = recentEvents.get(key);
  if (existing && existing > now) {
    return false;
  }
  recentEvents.set(key, now + DEDUPE_TTL_MS);
  return true;
}

/**
 * Escapes untrusted strings before interpolation into HTML email templates.
 */
function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Derives a concise, human-readable browser/OS label from the real User-Agent
 * header without inventing details.
 */
export function describeBrowserDevice(userAgent?: string | null): string {
  const ua = (userAgent ?? "").trim();
  if (!ua) return "Unavailable";

  let browser = "Web Browser";
  if (/Edg\//i.test(ua)) browser = "Microsoft Edge";
  else if (/OPR\/|Opera/i.test(ua)) browser = "Opera";
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = "Chrome";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = "Safari";

  let os = "";
  if (/Windows NT/i.test(ua)) os = "Windows";
  else if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  return os ? `${browser} on ${os}` : browser;
}

function formatDateTime(date: Date): { dateLabel: string; timeLabel: string } {
  const dateLabel = date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
  const timeLabel = `${date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "UTC",
  })} UTC`;
  return { dateLabel, timeLabel };
}

function renderBrandedEmailShell(params: {
  heading: string;
  bodyHtml: string;
  footerNote: string;
}): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:24px;background-color:#F4F6FA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="padding:24px 28px 16px;border-bottom:1px solid #F3F4F6;background:#FFFFFF;">
        <span style="display:inline-block;font-size:22px;font-weight:800;letter-spacing:-0.03em;color:#15363B;">
          <span style="color:#F5B51B;">&#9670;</span><span style="color:#0FB287;">&#9670;</span><span style="color:#0A3E94;">&#9670;</span>&nbsp;avtive
        </span>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 28px;">
        <h1 style="margin:0 0 14px;font-size:20px;font-weight:700;color:#15363B;line-height:1.3;">${escapeHtml(params.heading)}</h1>
        ${params.bodyHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:16px 28px 22px;border-top:1px solid #F3F4F6;background:#F9FAFB;font-size:12px;color:#6B7280;line-height:1.5;">
        ${escapeHtml(params.footerNote)}<br/>
        &copy; ${new Date().getUTCFullYear()} Avtive (Private) Limited &middot; <a href="https://www.avtive.app" style="color:#335CFF;text-decoration:none;">www.avtive.app</a>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildAuthNotificationEmail(event: AuthNotificationEvent): {
  subject: string;
  text: string;
  html: string;
} {
  const safeName = (event.userName ?? "").trim() || event.email.split("@")[0] || "there";
  const now = event.timestamp ?? new Date();
  const { dateLabel, timeLabel } = formatDateTime(now);
  const deviceLabel = describeBrowserDevice(event.userAgent);

  if (event.type === "login") {
    const methodLabel =
      event.provider === "google"
        ? "Google Sign-In"
        : event.provider === "password"
          ? "Email & Password"
          : event.provider
            ? event.provider
            : "Avtive Sign-In";

    const subject = "New Login to Your Avtive Account";
    const text = [
      `Hello ${safeName},`,
      "",
      "Your Avtive account was successfully accessed.",
      "",
      "Login details:",
      `- Account: ${event.email}`,
      `- Method: ${methodLabel}`,
      `- Date: ${dateLabel}`,
      `- Time: ${timeLabel}`,
      `- Browser/Device: ${deviceLabel}`,
      "",
      "If you did not perform this login, please secure your account by changing your password immediately at https://www.avtive.app/forgot-password.",
      "",
      "Thank you,",
      "Avtive Security Team",
    ].join("\n");

    const html = renderBrandedEmailShell({
      heading: "New Login to Your Avtive Account",
      bodyHtml: `
        <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#374151;">Hello ${escapeHtml(safeName)},</p>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#374151;">Your Avtive account was successfully accessed.</p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 18px;background:#F9FAFB;border:1px solid #E5E7EB;border-radius:10px;">
          <tr><td style="padding:12px 16px;font-size:13px;line-height:1.7;color:#111827;">
            <strong>Account:</strong> ${escapeHtml(event.email)}<br/>
            <strong>Method:</strong> ${escapeHtml(methodLabel)}<br/>
            <strong>Date:</strong> ${escapeHtml(dateLabel)}<br/>
            <strong>Time:</strong> ${escapeHtml(timeLabel)}<br/>
            <strong>Browser/Device:</strong> ${escapeHtml(deviceLabel)}
          </td></tr>
        </table>
        <p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#4B5563;">
          If you did not perform this login, please secure your account by changing your password immediately.
        </p>
        <p style="margin:0 0 20px;">
          <a href="https://www.avtive.app/forgot-password" style="display:inline-block;padding:10px 18px;background:#0A3E94;color:#FFFFFF;font-size:13px;font-weight:600;border-radius:8px;text-decoration:none;">Secure Your Account</a>
        </p>
        <p style="margin:0;font-size:13px;color:#374151;">Thank you,<br/><strong>Avtive Security Team</strong></p>`,
      footerNote:
        "This is a security notification for your Avtive account. Security alerts are sent regardless of marketing email preferences.",
    });

    return { subject, text, html };
  }

  const reasonLabel =
    event.reason === "inactivity_timeout"
      ? "Inactivity Timeout"
      : "Manual Logout";

  const subject = "You Have Logged Out of Avtive";
  const text = [
    `Hello ${safeName},`,
    "",
    "You have successfully logged out of your Avtive account.",
    "",
    "Session details:",
    `- Account: ${event.email}`,
    `- Date: ${dateLabel}`,
    `- Time: ${timeLabel}`,
    `- Logout reason: ${reasonLabel}`,
    `- Browser/Device: ${deviceLabel}`,
    "",
    "Thank you,",
    "Avtive Team",
  ].join("\n");

  const html = renderBrandedEmailShell({
    heading: "You Have Logged Out of Avtive",
    bodyHtml: `
      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#374151;">Hello ${escapeHtml(safeName)},</p>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#374151;">You have successfully logged out of your Avtive account.</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 18px;background:#F9FAFB;border:1px solid #E5E7EB;border-radius:10px;">
        <tr><td style="padding:12px 16px;font-size:13px;line-height:1.7;color:#111827;">
          <strong>Account:</strong> ${escapeHtml(event.email)}<br/>
          <strong>Date:</strong> ${escapeHtml(dateLabel)}<br/>
          <strong>Time:</strong> ${escapeHtml(timeLabel)}<br/>
          <strong>Logout reason:</strong> ${escapeHtml(reasonLabel)}<br/>
          <strong>Browser/Device:</strong> ${escapeHtml(deviceLabel)}
        </td></tr>
      </table>
      <p style="margin:0;font-size:13px;color:#374151;">Thank you,<br/><strong>Avtive Team</strong></p>`,
    footerNote:
      "This is a security notification for your Avtive account. Security alerts are sent regardless of marketing email preferences.",
  });

  return { subject, text, html };
}

/**
 * Dispatches a deduplicated, fail-open login or logout security notification email
 * via the existing Resend transactional email provider. Never blocks auth flows.
 */
export async function sendAuthNotificationEmail(
  event: AuthNotificationEvent
): Promise<AuthNotificationResult> {
  if (!event.email || !event.email.includes("@")) {
    return { sent: false, skippedReason: "missing_email" };
  }

  const timeBucket = Math.floor((event.timestamp?.getTime() ?? Date.now()) / (60 * 1000));
  const key = event.dedupeKey?.trim()
    ? `${event.type}:${event.userId}:${event.dedupeKey.trim()}`
    : `${event.type}:${event.userId}:${event.type === "logout" ? event.reason : "login"}:${timeBucket}`;

  if (!shouldSendOnce(key)) {
    return { sent: false, deduped: true };
  }

  if (!isEmailProviderConfigured()) {
    console.warn("[auth-notifications] email provider not configured", {
      event: event.type,
    });
    return { sent: false, skippedReason: "unconfigured" };
  }

  try {
    const emailPayload = buildAuthNotificationEmail(event);
    const result = await sendTransactionalEmail({
      to: [event.email],
      subject: emailPayload.subject,
      text: emailPayload.text,
      html: emailPayload.html,
    });

    if (!result.ok) {
      console.error("[auth-notifications] delivery failed", {
        event: event.type,
        unconfigured: result.unconfigured,
        error: result.error,
      });
      return { sent: false, skippedReason: "provider_error" };
    }

    return { sent: true };
  } catch (err) {
    console.error("[auth-notifications] unexpected delivery error", {
      event: event.type,
      error: err instanceof Error ? err.message : "unknown_error",
    });
    return { sent: false, skippedReason: "exception" };
  }
}

/**
 * Test helper to clear the in-memory deduplication cache between unit tests.
 */
export function __resetAuthNotificationDedupeCache(): void {
  recentEvents.clear();
}
