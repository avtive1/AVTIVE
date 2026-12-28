import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildConnectionAcceptedContactEmail,
  buildNewConnectionOwnerEmail,
} from "@/features/notifications/connection-emails";

const ROOT = process.cwd();

describe("Connection Email Notifications & Minimal UI Feedback", () => {
  it("builds a complete, HTML-escaped New Connection Received owner email", () => {
    const email = buildNewConnectionOwnerEmail({
      visitorName: "Jane <Doe>",
      visitorEmail: "jane@example.com",
      visitorPhone: "+1 555-0100",
      connectionDate: "2026-12-28T10:00:00.000Z",
      source: "qr_code",
      connectionId: "conn-123",
      siteUrl: "https://www.avtive.app/",
    });

    expect(email.subject).toBe("You have a new connection on Avtive");
    expect(email.text).toContain("Jane <Doe>");
    expect(email.text).toContain("jane@example.com");
    expect(email.text).toContain("+1 555-0100");
    expect(email.text).toContain("QR code");
    expect(email.text).toContain("https://www.avtive.app/dashboard?connection=conn-123");
    expect(email.html).toContain("Jane &lt;Doe&gt;");
    expect(email.html).not.toContain("Jane <Doe>");
    expect(email.html).toContain("View Connection");
    expect(email.html).toContain("#335CFF");
  });

  it("builds a complete, HTML-escaped Connection Request Accepted contact email", () => {
    const email = buildConnectionAcceptedContactEmail({
      contactName: "Alex Rivera",
      ownerName: "Sara <Khan>",
      publicSlug: "sara-khan",
      siteUrl: "https://www.avtive.app",
    });

    expect(email.subject).toBe("Your connection request has been accepted on Avtive");
    expect(email.text).toContain("Hi Alex Rivera,");
    expect(email.text).toContain("Sara <Khan> has accepted your connection request on Avtive.");
    expect(email.text).toContain("https://www.avtive.app/p/sara-khan");
    expect(email.html).toContain("Sara &lt;Khan&gt;");
    expect(email.html).not.toContain("Sara <Khan>");
    expect(email.html).toContain("View Connection");

    const fallback = buildConnectionAcceptedContactEmail({
      contactName: "",
      ownerName: "",
      publicSlug: null,
      siteUrl: "https://www.avtive.app",
    });
    expect(fallback.text).toContain("https://www.avtive.app/login");
  });

  it("checks dispatch outcome in /api/public/leads without silently swallowing errors", () => {
    const leadsRoute = fs.readFileSync(
      path.join(ROOT, "src/app/api/public/leads/route.ts"),
      "utf8"
    );
    expect(leadsRoute).toContain("buildNewConnectionOwnerEmail");
    expect(leadsRoute).toContain("notificationEmailSent");
    expect(leadsRoute).not.toContain(".catch(() => {})");
  });

  it("enforces idempotent pending -> accepted transition and sends acceptance email in updateConnectionStatusAction", () => {
    const leadsActions = fs.readFileSync(
      path.join(ROOT, "src/features/leads/leads.actions.ts"),
      "utf8"
    );
    expect(leadsActions).toContain("buildConnectionAcceptedContactEmail");
    expect(leadsActions).toContain('updateConn = updateConn.eq("status", "pending")');
    expect(leadsActions).toContain("didTransitionToAccepted");
    expect(leadsActions).toContain("communication_consent === false");
  });

  it("returns structured email delivery diagnostics from dispatchUserNotification", () => {
    const serverSrc = fs.readFileSync(
      path.join(ROOT, "src/features/notifications/notifications.server.ts"),
      "utf8"
    );
    expect(serverSrc).toContain("emailMessageId");
    expect(serverSrc).toContain("emailSkippedReason");
    expect(serverSrc).toContain("emailError");
    expect(serverSrc).toContain("emailHtml");
  });

  it("uses minimal, neutral Alert styling with aria-live and loading support", () => {
    const alertSrc = fs.readFileSync(
      path.join(ROOT, "src/components/ui/alert.tsx"),
      "utf8"
    );
    expect(alertSrc).toContain("bg-transparent");
    expect(alertSrc).toContain("aria-live");
    expect(alertSrc).toContain("loading:");
    expect(alertSrc).not.toContain("bg-[var(--avtive-success-bg)]");
    expect(alertSrc).not.toContain("bg-[var(--avtive-error-bg)]");
    expect(alertSrc).not.toContain("bg-[var(--avtive-info-bg)]");

    for (const rel of [
      "src/features/notifications/components/NotificationPreferencesEditor.tsx",
      "src/features/leads/components/FollowUpMessageSection.tsx",
      "src/features/leads/components/FollowUpEmailSection.tsx",
    ]) {
      const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
      expect(src).toContain("<Alert");
      expect(src).not.toContain("border-emerald-200 bg-emerald-50 text-emerald-800");
    }
  });
});
