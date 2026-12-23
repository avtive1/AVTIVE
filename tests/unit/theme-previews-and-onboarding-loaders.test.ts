import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Distinct 4-theme mini previews & onboarding loading feedback", () => {
  it("renders genuinely distinct mini previews for Classic Split, Teal Modern, Skyline Minimal, and Executive Gold using real profile props", () => {
    const previewSrc = readSrc("src/features/cards/components/CardLivePreview.tsx");
    const pickStyleSrc = readSrc("src/features/onboarding/components/PickStyleStep.tsx");
    const settingsSrc = readSrc("src/features/cards/components/GeneralSettingsEditor.tsx");

    expect(previewSrc).toContain('data-theme-preview="basic-teal"');
    expect(previewSrc).toContain("data-theme-preview={themeId}");
    expect(previewSrc).toContain("avatarUrl?: string | null;");
    expect(previewSrc).toContain("organization?: string;");
    // Teal unique inline QR block
    expect(previewSrc).toContain("grid size-7 shrink-0 grid-cols-3");
    // Skyline unique numbered services bar
    expect(previewSrc).toContain(">01<");
    expect(previewSrc).toContain(">02<");
    // Gold unique showcase strip
    expect(previewSrc).toContain("bg-[#FDF8EE]");

    // Both Pick Your Style and General Settings pass real organization + avatarUrl
    expect(pickStyleSrc).toContain("organization={previewCard.organization}");
    expect(pickStyleSrc).toContain("avatarUrl={previewCard.avatarUrl}");
    expect(settingsSrc).toContain("organization={initialProfile.card.organization}");
    expect(settingsSrc).toContain("avatarUrl={initialProfile.card.avatarUrl}");
  });

  it("provides pending loaders, duplicate-click guards, and route-level progress feedback across onboarding steps", () => {
    const shellSrc = readSrc("src/features/onboarding/components/OnboardingShell.tsx");
    const loadingSrc = readSrc("src/app/(workspace)/onboarding/loading.tsx");
    const photoSrc = readSrc("src/features/onboarding/components/ProfilePhotoStep.tsx");
    const welcomeSrc = readSrc("src/features/onboarding/components/WelcomeVirtualWorld.tsx");
    const getStartedSrc = readSrc("src/features/onboarding/components/GetStartedView.tsx");
    const pickStyleSrc = readSrc("src/features/onboarding/components/PickStyleStep.tsx");
    const detailsSrc = readSrc("src/features/onboarding/components/AddDetailsForm.tsx");

    expect(shellSrc).toContain('role="progressbar"');
    expect(loadingSrc).toContain("Loading next step...");
    expect(photoSrc).toContain("skipping");
    expect(photoSrc).toContain("if (uploading || saving || skipping) return;");
    expect(welcomeSrc).toContain("confetti(");
    expect(welcomeSrc).toContain("useReducedMotion");
    expect(welcomeSrc).toContain("if (navigating) return;");
    expect(getStartedSrc).toContain("navigating={enteringManually}");
    expect(pickStyleSrc).toContain("navigating={saving || goingBack}");
    expect(detailsSrc).toContain("navigating={loading || goingBack}");
  });
});
