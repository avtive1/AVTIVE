export const AVTIVE_EMAIL_LOGO_URL =
  "https://www.avtive.app/images/brand/avtive-logo-transparent.png";

export function buildAvtiveEmailLogoHtml(): string {
  return `<img src="${AVTIVE_EMAIL_LOGO_URL}" alt="Avtive" height="28" style="display:block;height:28px;width:auto;border:0;outline:none;text-decoration:none;" />`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatSourceLabel(rawSource?: string | null): string {
  const normalized = (rawSource ?? "").trim().toLowerCase();
  if (normalized === "qr" || normalized === "qr_code") return "QR code";
  if (normalized === "nfc" || normalized === "tap") return "NFC tap";
  if (normalized === "link" || normalized === "direct" || normalized === "share") {
    return "Shared link";
  }
  return normalized ? normalized.replace(/[_-]+/g, " ") : "Digital business card";
}

function formatConnectionDate(dateInput?: string | Date | null): string {
  const date = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(date.getTime())) {
    return new Date().toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  }
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function wrapAvtiveEmailShell(params: {
  heading: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
  footerNote?: string;
}): string {
  const safeHeading = escapeHtml(params.heading);
  const ctaBlock =
    params.ctaLabel && params.ctaUrl
      ? `<tr>
          <td style="padding:20px 0 8px 0;">
            <a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;background-color:#335CFF;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:11px 22px;border-radius:8px;">
              ${escapeHtml(params.ctaLabel)}
            </a>
          </td>
        </tr>
        <tr>
          <td style="font-size:12px;line-height:1.5;color:#6B7280;padding-top:8px;">
            If the button does not work, copy and paste this link:<br />
            <a href="${escapeHtml(params.ctaUrl)}" style="color:#335CFF;word-break:break-all;">${escapeHtml(params.ctaUrl)}</a>
          </td>
        </tr>`
      : "";

  const footerHtml = params.footerNote
    ? `<tr>
        <td style="font-size:12px;line-height:1.5;color:#6B7280;border-top:1px solid #F3F4F6;padding-top:16px;padding-bottom:0;">
          ${escapeHtml(params.footerNote)}
        </td>
      </tr>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:0;background-color:#F9FAFB;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:12px;padding:32px;">
            <tr>
              <td style="padding-bottom:20px;">${buildAvtiveEmailLogoHtml()}</td>
            </tr>
            <tr>
              <td style="font-size:20px;font-weight:600;line-height:1.3;color:#111827;padding-bottom:12px;">${safeHeading}</td>
            </tr>
            <tr>
              <td style="font-size:14px;line-height:1.6;color:#374151;">${params.bodyHtml}</td>
            </tr>
            ${ctaBlock}
            ${footerHtml}
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function buildNewConnectionOwnerEmail(params: {
  visitorName: string;
  visitorEmail?: string | null;
  visitorPhone?: string | null;
  connectionDate?: string | Date | null;
  source?: string | null;
  connectionId?: string | null;
  siteUrl: string;
}): { subject: string; text: string; html: string } {
  const baseOrigin = params.siteUrl.replace(/\/+$/, "");
  const dashboardUrl = params.connectionId
    ? `${baseOrigin}/dashboard?connection=${encodeURIComponent(params.connectionId)}`
    : `${baseOrigin}/dashboard`;

  const dateLabel = formatConnectionDate(params.connectionDate);
  const sourceLabel = formatSourceLabel(params.source);

  const detailRows: Array<{ label: string; value: string }> = [
    { label: "Name", value: params.visitorName.trim() || "New Contact" },
  ];
  if (params.visitorEmail?.trim()) {
    detailRows.push({ label: "Email", value: params.visitorEmail.trim() });
  }
  if (params.visitorPhone?.trim()) {
    detailRows.push({ label: "Phone", value: params.visitorPhone.trim() });
  }
  detailRows.push({ label: "Date", value: dateLabel });
  detailRows.push({ label: "Source", value: sourceLabel });

  const tableRowsHtml = detailRows
    .map(
      (row) => `<tr>
        <td style="padding:6px 12px 6px 0;font-size:13px;color:#6B7280;vertical-align:top;white-space:nowrap;">${escapeHtml(row.label)}</td>
        <td style="padding:6px 0;font-size:13px;font-weight:500;color:#111827;vertical-align:top;">${escapeHtml(row.value)}</td>
      </tr>`
    )
    .join("");

  const bodyHtml = `
    <p style="margin:0 0 16px 0;">A new person has shared their contact information with you through your Avtive digital card.</p>
    <table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;border-top:1px solid #F3F4F6;border-bottom:1px solid #F3F4F6;padding:10px 0;margin-bottom:4px;">
      ${tableRowsHtml}
    </table>
  `;

  const textLines = [
    "You have a new connection on Avtive.",
    "",
    "A new person has shared their contact information with you through your Avtive digital card:",
    "",
    ...detailRows.map((row) => `${row.label}: ${row.value}`),
    "",
    `View connection in your dashboard: ${dashboardUrl}`,
  ];

  return {
    subject: "You have a new connection on Avtive",
    text: textLines.join("\n"),
    html: wrapAvtiveEmailShell({
      heading: "You have a new connection on Avtive",
      bodyHtml,
      ctaLabel: "View Connection",
      ctaUrl: dashboardUrl,
      footerNote: "You received this email because networking email notifications are enabled in your Avtive account.",
    }),
  };
}

export function buildConnectionAcceptedContactEmail(params: {
  contactName: string;
  ownerName: string;
  publicSlug?: string | null;
  siteUrl: string;
}): { subject: string; text: string; html: string } {
  const baseOrigin = params.siteUrl.replace(/\/+$/, "");
  const cleanSlug = (params.publicSlug ?? "").trim().replace(/^\/+/, "");
  const targetUrl = cleanSlug
    ? `${baseOrigin}/p/${encodeURIComponent(cleanSlug)}`
    : `${baseOrigin}/login`;

  const safeContactName = params.contactName.trim() || "there";
  const safeOwnerName = params.ownerName.trim() || "An Avtive member";

  const bodyHtml = `
    <p style="margin:0 0 12px 0;">Hi ${escapeHtml(safeContactName)},</p>
    <p style="margin:0 0 12px 0;">Good news! <strong>${escapeHtml(safeOwnerName)}</strong> has accepted your connection request on Avtive.</p>
    <p style="margin:0 0 12px 0;">You are now connected and can continue building your professional relationship.</p>
    <p style="margin:0;">View their digital business card and continue your connection on Avtive.</p>
  `;

  const textLines = [
    `Hi ${safeContactName},`,
    "",
    `Good news! ${safeOwnerName} has accepted your connection request on Avtive.`,
    "",
    "You are now connected and can continue building your professional relationship.",
    "View their digital business card and continue your connection on Avtive.",
    "",
    `View Connection: ${targetUrl}`,
  ];

  return {
    subject: "Your connection request has been accepted on Avtive",
    text: textLines.join("\n"),
    html: wrapAvtiveEmailShell({
      heading: "Your connection request has been accepted",
      bodyHtml,
      ctaLabel: "View Connection",
      ctaUrl: targetUrl,
      footerNote: "Sent by Avtive regarding your recent connection request.",
    }),
  };
}
