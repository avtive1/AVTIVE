import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const readSrc = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("Temporarily disabled Sharing features (Coming Soon)", () => {
  it("keeps Virtual Background, Email Signature, and Create Event Badge visible and disabled with Coming Soon in SharingWorkspaceShell", () => {
    const shell = readSrc(
      "src/features/sharing/components/SharingWorkspaceShell.tsx"
    );
    expect(shell).toContain("Generate QR Code");
    expect(shell).toContain("Create Event Badge");
    expect(shell).toContain("Virtual Background");
    expect(shell).toContain("Email Signature");
    expect(shell).toContain('id === "badge"');
    expect(shell).toContain('id === "virtual-background"');
    expect(shell).toContain('id === "email-signature"');
    expect(shell).toContain("tabIndex={-1}");
    expect(shell).toContain("Coming Soon");
  });

  it("preserves all three section components while disabling editing, saving, uploading, copying, and downloading", () => {
    for (const rel of [
      "src/features/sharing/components/EventBadgeSection.tsx",
      "src/features/sharing/components/VirtualBackgroundSection.tsx",
      "src/features/sharing/components/EmailSignatureSection.tsx",
    ]) {
      const src = readSrc(rel);
      expect(src).toContain("Coming Soon");
      expect(src).toContain("<fieldset");
      expect(src).toContain("aria-disabled=\"true\"");
    }

    const actions = readSrc("src/features/sharing/sharing.actions.ts");
    expect(actions).toContain("touchesComingSoonFeature");
    expect(actions).toContain("This sharing feature is coming soon.");
    // QR Code customization stays active
    expect(actions).toContain("if (data.qrColor !== undefined)");
  });
});
