import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockSendTransactionalEmail = vi.fn();
const mockIsEmailProviderConfigured = vi.fn(() => true);

vi.mock("@/lib/providers/email", () => ({
  isEmailProviderConfigured: () => mockIsEmailProviderConfigured(),
  sendTransactionalEmail: (req: unknown) => mockSendTransactionalEmail(req),
}));

import { getProfileSetupChecklist } from "@/features/dashboard/dashboard.utils";
import {
  __resetAuthNotificationDedupeCache,
  buildAuthNotificationEmail,
  describeBrowserDevice,
  sendAuthNotificationEmail,
} from "@/lib/auth/auth-notifications";
import {
  signActivityCookieValue,
  verifyActivityCookieValue,
} from "@/lib/auth/session-activity-server";
import {
  DEFAULT_SESSION_TIMEOUT_MINUTES,
  getSessionInactivityTimeoutMs,
  getSessionWarningThresholdMs,
  isActivityTimestampExpired,
  isProtectedWorkspacePath,
  SESSION_WARNING_LEAD_MS,
} from "@/lib/auth/session-timeout";

const ROOT = process.cwd();

describe("QA #1 — Official Avtive logo consistency", () => {
  it("uses one canonical transparent outlined vector logo across layouts and modals", () => {
    const logoSvg = fs.readFileSync(
      path.join(ROOT, "public/images/brand/avtive-full-logo.svg"),
      "utf8"
    );
    expect(logoSvg).not.toContain('fill="white"');
    expect(logoSvg).toContain("#F5B51B");
    expect(logoSvg).toContain("#0FB287");
    expect(logoSvg).toContain("#0A3E94");
    expect(logoSvg).toContain("#15363B");

    const logoComponent = fs.readFileSync(
      path.join(ROOT, "src/components/layout/AvtiveLogo.tsx"),
      "utf8"
    );
    expect(logoComponent).toContain('viewBox="30 70 8380 2120"');
    expect(logoComponent).not.toContain("<span\n          className={cn(");

    const authLayout = fs.readFileSync(
      path.join(ROOT, "src/features/auth/components/AuthSplitLayout.tsx"),
      "utf8"
    );
    expect(authLayout).not.toContain("scale-110");
    expect(authLayout).not.toContain("scale-125");

    for (const rel of [
      "src/features/marketing/components/AccessPopup.tsx",
      "src/features/marketing/components/SuccessModal.tsx",
      "src/features/marketing/components/UnsubscribeView.tsx",
    ]) {
      const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
      expect(src).toContain("<AvtiveLogo");
      expect(src).not.toContain('src="/full_logo.svg"');
      expect(src).not.toContain('src="/logo.svg"');
    }
  });
});

describe("QA #2 — Inactivity session timeout & signed activity cookie", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("defaults to 30 min timeout with 2 min warning lead and validates centrally", () => {
    expect(DEFAULT_SESSION_TIMEOUT_MINUTES).toBe(30);
    expect(SESSION_WARNING_LEAD_MS).toBe(2 * 60 * 1000);
    expect(getSessionInactivityTimeoutMs()).toBe(30 * 60 * 1000);
    expect(getSessionWarningThresholdMs()).toBe(28 * 60 * 1000);

    vi.stubEnv("NEXT_PUBLIC_SESSION_TIMEOUT_MINUTES", "45");
    expect(getSessionInactivityTimeoutMs()).toBe(45 * 60 * 1000);
    expect(getSessionWarningThresholdMs()).toBe(43 * 60 * 1000);

    vi.stubEnv("NEXT_PUBLIC_SESSION_TIMEOUT_MINUTES", "1"); // below min 5 -> fallback
    expect(getSessionInactivityTimeoutMs()).toBe(30 * 60 * 1000);
  });

  it("protects workspace routes while excluding public invite preview pages", () => {
    expect(isProtectedWorkspacePath("/dashboard")).toBe(true);
    expect(isProtectedWorkspacePath("/profile/contact")).toBe(true);
    expect(isProtectedWorkspacePath("/onboarding/details")).toBe(true);
    expect(isProtectedWorkspacePath("/workspaces")).toBe(true);
    expect(isProtectedWorkspacePath("/workspaces/invite/tok-123")).toBe(false);
    expect(isProtectedWorkspacePath("/login")).toBe(false);
    expect(isProtectedWorkspacePath("/privacy-policy")).toBe(false);
  });

  it("detects expired and tampered future activity timestamps", () => {
    const now = Date.now();
    const timeout = 30 * 60 * 1000;
    expect(isActivityTimestampExpired(now - 5 * 60 * 1000, now, timeout)).toBe(false);
    expect(isActivityTimestampExpired(now - 31 * 60 * 1000, now, timeout)).toBe(true);
    expect(isActivityTimestampExpired(now + 10 * 60 * 1000, now, timeout)).toBe(true);
  });

  it("signs and verifies HMAC activity cookies bound to userId", async () => {
    vi.stubEnv("SESSION_ACTIVITY_SECRET", "test-secret-key-for-unit-test");
    const ts = Date.now();
    const signed = await signActivityCookieValue("user-abc", ts);
    expect(await verifyActivityCookieValue(signed, "user-abc")).toBe(Math.floor(ts));
    // Replaying for another user fails verification
    expect(await verifyActivityCookieValue(signed, "user-xyz")).toBeNull();
    // Tampering timestamp fails verification
    expect(await verifyActivityCookieValue(`${ts + 1000}.${signed.split(".")[1]}`, "user-abc")).toBeNull();
  });
});

describe("QA #3 — Login & logout security email notifications", () => {
  beforeEach(() => {
    __resetAuthNotificationDedupeCache();
    mockSendTransactionalEmail.mockReset();
    mockIsEmailProviderConfigured.mockReturnValue(true);
    mockSendTransactionalEmail.mockResolvedValue({
      ok: true,
      provider: "resend",
      messageId: "msg_123",
    });
  });

  it("parses browser/device labels cleanly and builds escaped HTML templates", () => {
    expect(
      describeBrowserDevice(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"
      )
    ).toBe("Chrome on Windows");
    expect(
      describeBrowserDevice(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1"
      )
    ).toBe("Safari on iOS");
    expect(describeBrowserDevice("")).toBe("Unavailable");

    const loginEmail = buildAuthNotificationEmail({
      type: "login",
      userId: "u1",
      email: "user@example.com",
      userName: "<script>alert(1)</script>",
      provider: "google",
      userAgent: "Chrome/131.0 Windows NT 10.0",
      timestamp: new Date("2026-12-24T08:00:00Z"),
    });
    expect(loginEmail.subject).toBe("New Login to Your Avtive Account");
    expect(loginEmail.html).not.toContain("<script>");
    expect(loginEmail.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(loginEmail.text).toContain("Google Sign-In");

    const logoutEmail = buildAuthNotificationEmail({
      type: "logout",
      userId: "u1",
      email: "user@example.com",
      userName: "Ayesha",
      reason: "inactivity_timeout",
      timestamp: new Date("2026-12-24T08:30:00Z"),
    });
    expect(logoutEmail.subject).toBe("You Have Logged Out of Avtive");
    expect(logoutEmail.text).toContain("Inactivity Timeout");
    expect(logoutEmail.html).toContain("Inactivity Timeout");
  });

  it("deduplicates repeated events and fails open when email provider errors", async () => {
    const first = await sendAuthNotificationEmail({
      type: "login",
      userId: "u1",
      email: "user@example.com",
      dedupeKey: "session-xyz",
    });
    const second = await sendAuthNotificationEmail({
      type: "login",
      userId: "u1",
      email: "user@example.com",
      dedupeKey: "session-xyz",
    });
    expect(first.sent).toBe(true);
    expect(second.sent).toBe(false);
    expect(second.deduped).toBe(true);
    expect(mockSendTransactionalEmail).toHaveBeenCalledTimes(1);

    mockSendTransactionalEmail.mockResolvedValueOnce({
      ok: false,
      unconfigured: false,
      provider: "resend",
      error: "Transient 500",
    });
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const failed = await sendAuthNotificationEmail({
      type: "logout",
      userId: "u1",
      email: "user@example.com",
      reason: "manual",
      dedupeKey: "logout-err-1",
    });
    expect(failed.sent).toBe(false);
    expect(failed.skippedReason).toBe("provider_error");
    errSpy.mockRestore();
  });
});

describe("QA #4, #5 & #6 — Compact dashboard setup, clickable onboarding, and OCR review popup", () => {
  it("computes honest profile setup checklist steps matching completion fields", () => {
    const checklist = getProfileSetupChecklist({
      fullName: "Sara Khan",
      title: "Designer",
      organization: "Avtive",
      about: "Building clean networking tools.",
      avatarUrl: "https://example.com/avatar.png",
      linksCount: 0,
      contactConfigured: false,
      skillsCount: 3,
    });
    expect(checklist.map((s) => [s.id, s.completed, s.href])).toEqual([
      ["photo", true, "/profile"],
      ["details", true, "/profile"],
      ["social", false, "/profile/social-links"],
      ["contact", false, "/profile/contact"],
      ["skills", true, "/profile/expertise"],
    ]);
  });

  it("renders all three onboarding steps as clickable controls with real completion flags", () => {
    const stepperSrc = fs.readFileSync(
      path.join(ROOT, "src/features/onboarding/components/OnboardingStepper.tsx"),
      "utf8"
    );
    expect(stepperSrc).toContain("?modal=resume");
    expect(stepperSrc).toContain("/onboarding/style");
    expect(stepperSrc).toContain("/onboarding/details");
    expect(stepperSrc).toContain("completedSteps?.[step.number]");
  });

  it("exposes full editable OCR review popup with all parser fields, badges, and overwrite warning", () => {
    const modalSrc = fs.readFileSync(
      path.join(ROOT, "src/features/onboarding/components/ResumeUploadModal.tsx"),
      "utf8"
    );
    expect(modalSrc).toContain("Review Your Extracted Information");
    expect(modalSrc).toContain("Extracted ✓");
    expect(modalSrc).toContain("Missing");
    expect(modalSrc).toContain("Confirm &amp; Continue");
    expect(modalSrc).toContain("Edit Later");
    expect(modalSrc).toContain("Replace Resume");
    expect(modalSrc).toContain("Replacing this resume will discard");
    expect(modalSrc).toContain("PhoneInput");
    expect(modalSrc).toContain("SkillsPicker");
    expect(modalSrc).toContain("location");
    expect(modalSrc).toContain("experienceHighlights");
    expect(modalSrc).toContain("educationHighlights");
    expect(modalSrc).toContain("portfolioLinks");
    expect(modalSrc).toContain("linkedinUrl");
  });
});
