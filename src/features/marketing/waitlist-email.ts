function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildEarlyAccessWelcomeEmail(params: {
  name: string;
  role?: string | null;
  baseUrl: string;
  unsubscribeUrl: string;
  appRegisterUrl: string;
}): { subject: string; text: string; html: string } {
  const safeName = escapeHtml(params.name.trim() || "there");
  const safeRole = params.role?.trim() ? escapeHtml(params.role.trim()) : "";
  const cleanBase = params.baseUrl.replace(/\/+$/, "");
  const safeBase = escapeHtml(cleanBase);
  const safeUnsubscribe = escapeHtml(params.unsubscribeUrl);
  const safeRegister = escapeHtml(params.appRegisterUrl);

  const subject = "Welcome to Avtive Early Access!";

  const text = [
    `Hi ${params.name.trim() || "there"},`,
    "",
    "Thank you for signing up for Avtive Early Access! We're thrilled to have you on board.",
    params.role?.trim() ? `Role: ${params.role.trim()}` : "",
    "",
    "Avtive helps you share your digital business card instantly via NFC, QR, or link, and stay on top of every connection with smart follow-ups.",
    "",
    `Ready to create your Avtive account? Visit: ${params.appRegisterUrl}`,
    "",
    "The Avtive Team",
    "NSTP, Islamabad, Pakistan",
    "",
    `Unsubscribe from waitlist emails: ${params.unsubscribeUrl}`,
  ]
    .filter((line, idx, arr) => !(line === "" && arr[idx - 1] === ""))
    .join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  </head>
  <body style="margin:0;padding:0;font-family:Arial,sans-serif;background-color:#ffffff;color:#000000;">
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:720px;margin:0 auto;background-color:#ffffff;">
      <tr>
        <td style="background-color:#e8f3e9;padding:28px 32px 0 32px;">
          <img src="${safeBase}/newsletter/logo.png" alt="Avtive logo" width="180" style="display:block;height:auto;max-width:180px;margin-bottom:16px;" />
          <img src="${safeBase}/newsletter/connect.png" alt="Avtive networking" width="656" style="display:block;width:100%;height:auto;" />
        </td>
      </tr>
      <tr>
        <td style="padding:32px;">
          <h1 style="margin:0 0 16px 0;font-size:28px;line-height:1.2;color:#0a3e94;">Welcome to Avtive Early Access!</h1>
          <p style="margin:0 0 12px 0;font-size:14px;line-height:1.6;">Hi <strong>${safeName}</strong>,</p>
          <p style="margin:0 0 12px 0;font-size:14px;line-height:1.6;">Thank you for signing up for <strong>Avtive Early Access</strong>! We're thrilled to have you on board.</p>
          ${safeRole ? `<p style="margin:0 0 12px 0;font-size:14px;line-height:1.6;"><strong>Role:</strong> ${safeRole}</p>` : ""}
          <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;">Avtive is your AI-powered relationship assistant, designed to make professional networking effortless with smart digital business cards, instant sharing, and automated follow-ups.</p>
          <p style="margin:0 0 24px 0;">
            <a href="${safeRegister}" style="display:inline-block;background-color:#335CFF;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 22px;border-radius:8px;">Create Your Avtive Account</a>
          </p>
          <p style="margin:0 0 6px 0;font-size:14px;font-weight:700;">The Avtive Team</p>
          <p style="margin:0 0 20px 0;font-size:13px;color:#535862;">NSTP, Islamabad, Pakistan</p>
          <hr style="border:none;border-top:1px solid #e5e7eb;margin:20px 0;" />
          <p style="margin:0;font-size:12px;color:#535862;">
            You received this email because you joined the Avtive waitlist.
            <a href="${safeUnsubscribe}" style="color:#0a3e94;text-decoration:underline;">Unsubscribe</a>
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}
