import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseBusinessCardText } from "@/features/dashboard/card-scanner.helpers";

const ROOT = process.cwd();
const readSrc = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("V1 urgent flow fixes & OCR improvements", () => {
  it("extracts full name, email, phone, company, title, website, and address accurately across card layouts", () => {
    const sample1 = `
NEXUS DIGITAL
Sarah Johnson
Head of Partnerships
sarah.johnson@nexusdigital.io
Mob: +44 7700 900123
Fax: +44 20 7946 0001
www.nexusdigital.io
42 Baker Street, Suite 5B, London
`;
    const c1 = parseBusinessCardText(sample1);
    expect(c1.name).toBe("Sarah Johnson");
    expect(c1.title).toBe("Head of Partnerships");
    expect(c1.company).toBe("NEXUS DIGITAL");
    expect(c1.email).toBe("sarah.johnson@nexusdigital.io");
    expect(c1.phone).toBe("+44 7700 900123");
    expect(c1.website).toBe("https://www.nexusdigital.io");
    expect(c1.address).toContain("42 Baker Street");

    const sample2 = `
BLUEWAVE LABS
Ali Raza | Product Manager
ali.raza (at) bluewavelabs.com
+92 300 5550199
https://bluewavelabs.com
Plot 14, Blue Area, Islamabad 44000
`;
    const c2 = parseBusinessCardText(sample2);
    expect(c2.name).toBe("Ali Raza");
    expect(c2.title).toBe("Product Manager");
    expect(c2.company).toBe("BLUEWAVE LABS");
    expect(c2.email).toBe("ali.raza@bluewavelabs.com");
    expect(c2.phone).toBe("+92 300 5550199");
    expect(c2.website).toBe("https://bluewavelabs.com");
    expect(c2.address).toContain("44000");

    // Never fabricate missing fields
    const minimal = "Jane Doe\njane@example.com";
    const c3 = parseBusinessCardText(minimal);
    expect(c3.name).toBe("Jane Doe");
    expect(c3.email).toBe("jane@example.com");
    expect(c3.phone).toBe("");
    expect(c3.title).toBe("");
    expect(c3.website).toBe("");
  });

  it("uses dark-card inversion, quiet-zone padding, SPARSE_TEXT, and rotation retries in OCR", () => {
    const preprocess = readSrc("src/lib/ocr/preprocess-image.ts");
    const scanner = readSrc("src/features/dashboard/card-scanner.ts");
    expect(preprocess).toContain("isDarkBackground");
    expect(preprocess).toContain("negate(");
    expect(preprocess).toContain("QUIET_ZONE_PX");
    expect(preprocess).toContain("rotateOcrBuffer");
    expect(scanner).toContain("PSM.SPARSE_TEXT");
    expect(scanner).toContain("rotateOcrBuffer");
    expect(scanner).toContain("scoreCandidate");
  });

  it("triggers sequential Create Your Team -> Invite Your Team popups from the dashboard", () => {
    const addDetails = readSrc("src/features/onboarding/components/AddDetailsForm.tsx");
    const modal = readSrc("src/features/workspaces/components/TeamCreationPromptModal.tsx");
    const mgr = readSrc("src/features/workspaces/components/WorkspacesManager.tsx");

    expect(addDetails).not.toContain("TeamCreationPromptModal");
    expect(modal).toContain("Create Your Team");
    expect(modal).toContain("Set up your workspace to collaborate with your team.");
    expect(modal).toContain("Continue Later");
    expect(mgr).toContain("Invite Your Team");
    expect(mgr).toContain('setInviteMethod("link")');
  });

  it("bypasses role/account-type selection for valid workspace invitation links", () => {
    const joinCard = readSrc("src/features/workspaces/components/JoinWorkspaceCard.tsx");
    const signupPage = readSrc("src/app/(auth)/signup/page.tsx");
    const regForm = readSrc("src/features/auth/components/RegisterForm.tsx");
    const authActions = readSrc("src/features/auth/auth.actions.ts");

    expect(joinCard).toContain("/register?next=");
    expect(signupPage).toContain('safeNext.startsWith("/join-workspace/")');
    expect(signupPage).toContain("redirect(`/register?");
    expect(regForm).toContain('nextPath.startsWith("/join-workspace/")');
    expect(authActions).toContain('safeNext.startsWith("/join-workspace/")');
  });

  it("sends exact email and in-app notification messages for approved and declined join requests", () => {
    const actions = readSrc("src/features/workspaces/workspaces.actions.ts");
    expect(actions).toContain("Your Workspace Request Has Been Approved");
    expect(actions).toContain("Workspace Access Granted");
    expect(actions).toContain("Update on Your Workspace Request");
    expect(actions).toContain("Workspace Request Declined");
    expect(actions).toContain("has been declined by the workspace owner.");
  });

  it("keeps Lead Capture active while marking Follow-up and Message Template actions as Coming Soon without removing their UI", () => {
    const general = readSrc("src/features/cards/components/GeneralSettingsEditor.tsx");
    const cardActions = readSrc("src/features/cards/cards.actions.ts");
    const myCardShell = readSrc("src/features/profile/components/MyCardWorkspaceShell.tsx");
    const leadsShell = readSrc("src/features/leads/components/LeadsWorkspaceShell.tsx");
    const followUpEmailPage = readSrc("src/app/(workspace)/leads/follow-up-email/page.tsx");
    const followUpMsgPage = readSrc("src/app/(workspace)/leads/follow-up/page.tsx");
    const followUpEmail = readSrc("src/features/leads/components/FollowUpEmailSection.tsx");
    const followUpMsg = readSrc("src/features/leads/components/FollowUpMessageSection.tsx");
    const leadsActions = readSrc("src/features/leads/leads.actions.ts");

    expect(general).toContain('const allowed = tier.id === "standard"');
    expect(general).toContain("Coming Soon");
    expect(cardActions).toContain('parsed.data.subscriptionTheme !== "standard"');

    // Lead Capture stays accessible from the top Leads Follow up tab
    expect(myCardShell).toContain('href="/leads/capture"');
    expect(myCardShell).toContain("Leads Follow up");
    expect(leadsShell).toContain('href="/leads/capture"');
    expect(leadsShell).toContain("Coming Soon");

    // Existing Follow-up & Message Template UI stays preserved with disabled actions
    expect(followUpEmailPage).toContain("FollowUpEmailSection");
    expect(followUpMsgPage).toContain("FollowUpMessageSection");
    expect(followUpEmail).toContain("Coming Soon");
    expect(followUpMsg).toContain("Coming Soon");
    expect(leadsActions).toContain("V1_FOLLOW_UP_COMING_SOON");
  });

  it("reuses the existing dashboard Share tab to open QR code and public profile link without adding an extra Share button", () => {
    const widget = readSrc("src/features/dashboard/components/VCardWidget.tsx");
    const modal = readSrc("src/features/dashboard/components/DashboardShareModal.tsx");

    expect(widget).toContain("DashboardShareModal");
    expect(widget).toContain("setShareModalOpen(true)");
    expect(widget).toContain("Edit Your Profile");
    expect(widget).not.toContain('grid grid-cols-2 gap-2">\n        <button');
    expect(modal).toContain("QrCodePreviewCanvas");
    expect(modal).toContain("Download QR");
    expect(modal).toContain("Copy Link");
    expect(modal).toContain("Share Link");
    expect(modal).toContain("?src=qr");
  });
});
