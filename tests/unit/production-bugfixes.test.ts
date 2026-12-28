import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { preprocessImageForOcr } from "@/lib/ocr/preprocess-image";
import { normalizeInviteToken } from "@/features/workspaces/workspaces.queries";

const ROOT = process.cwd();

describe("Production Bug Fixes — Workspace Focus, White Logo, Inter, OAuth, Invite Links & OCR", () => {
  it("Priority 1: keeps useModalFocusTrap free of onClose dependency so typing never steals focus", () => {
    const hookSrc = fs.readFileSync(
      path.join(ROOT, "src/lib/accessibility/use-modal-focus.ts"),
      "utf8"
    );
    expect(hookSrc).toContain("onCloseRef");
    expect(hookSrc).toContain("}, [open, containerRef]);");
    expect(hookSrc).not.toContain("}, [open, containerRef, onClose]);");

    const wsMgr = fs.readFileSync(
      path.join(ROOT, "src/features/workspaces/components/WorkspacesManager.tsx"),
      "utf8"
    );
    expect(wsMgr).toContain("closeCreateModal");
    expect(wsMgr).toContain("closeInviteModal");
    expect(wsMgr).toContain("closeEditMemberModal");
  });

  it("Priority 2: uses crisp vector white logo and unwashed HD portrait in AuthSplitLayout", () => {
    const layoutSrc = fs.readFileSync(
      path.join(ROOT, "src/features/auth/components/AuthSplitLayout.tsx"),
      "utf8"
    );
    expect(layoutSrc).toContain("/images/brand/avtive-logo-white.svg");
    expect(layoutSrc).not.toContain("blur-[5px]");
    expect(layoutSrc).not.toContain("blur-[4px]");
    expect(layoutSrc).not.toContain("from-white/55");
    expect(layoutSrc).not.toContain("from-white/15");
    expect(
      fs.existsSync(path.join(ROOT, "public/images/brand/avtive-logo-white.svg"))
    ).toBe(true);
    const whiteSvg = fs.readFileSync(
      path.join(ROOT, "public/images/brand/avtive-logo-white.svg"),
      "utf8"
    );
    expect(whiteSvg).toContain("#FFFFFF");
    expect(whiteSvg).not.toContain("#15363B");
    expect(whiteSvg.length).toBeLessThan(10_000);
  });

  it("Priority 3: removes Lufga so Inter is the sole application font and standardizes dashboard tiles", () => {
    const rootLayout = fs.readFileSync(path.join(ROOT, "src/app/layout.tsx"), "utf8");
    const globalsCss = fs.readFileSync(path.join(ROOT, "src/app/globals.css"), "utf8");
    const betaSection = fs.readFileSync(
      path.join(ROOT, "src/features/marketing/components/BetaAccessSection.tsx"),
      "utf8"
    );
    const featureGrid = fs.readFileSync(
      path.join(ROOT, "src/features/dashboard/components/FeatureGrid.tsx"),
      "utf8"
    );

    expect(rootLayout).not.toMatch(/lufga/i);
    expect(globalsCss).not.toMatch(/lufga/i);
    expect(betaSection).not.toMatch(/lufga/i);
    expect(featureGrid).not.toMatch(/rose-500|violet-600|pink-600/);
    expect(featureGrid).toContain("#335CFF");
  });

  it("Priority 4: caches getUserWorkspacesState per request to avoid duplicate Supabase queries", () => {
    const wsQueries = fs.readFileSync(
      path.join(ROOT, "src/features/workspaces/workspaces.queries.ts"),
      "utf8"
    );
    expect(wsQueries).toContain("export const getUserWorkspacesState = cache(");
  });

  it("Priority 5: explicitly enforces email_confirmed_at across GIS, callback, and protected guards", () => {
    const authActions = fs.readFileSync(
      path.join(ROOT, "src/features/auth/auth.actions.ts"),
      "utf8"
    );
    const callbackRoute = fs.readFileSync(
      path.join(ROOT, "src/app/(auth)/auth/callback/route.ts"),
      "utf8"
    );
    const authQueries = fs.readFileSync(
      path.join(ROOT, "src/features/auth/auth.queries.ts"),
      "utf8"
    );
    expect(authActions).toContain("!data.user.email_confirmed_at");
    expect(callbackRoute).toContain("!data.user.email_confirmed_at");
    expect(authQueries).toContain("!user.email_confirmed_at");
  });

  it("Priority 6: preprocesses images cleanly for OCR (orientation, upscale, contrast, threshold retry)", async () => {
    const sample = await sharp({
      create: {
        width: 400,
        height: 220,
        channels: 3,
        background: { r: 245, g: 245, b: 245 },
      },
    })
      .png()
      .toBuffer();

    const prepared = await preprocessImageForOcr(sample);
    expect(prepared.preprocessed).toBe(true);
    expect(prepared.thresholded).not.toBeNull();
    const meta = await sharp(prepared.primary).metadata();
    expect(meta.width).toBeGreaterThanOrEqual(1200);
  });

  it("Priority 7: sends HTML + text workspace invitation emails and decodes invite tokens safely", () => {
    const wsActions = fs.readFileSync(
      path.join(ROOT, "src/features/workspaces/workspaces.actions.ts"),
      "utf8"
    );
    expect(wsActions).toContain("buildWorkspaceInviteEmailHtml");
    expect(wsActions).toContain("html: buildWorkspaceInviteEmailHtml");
    expect(normalizeInviteToken("abc_123-XYZ")).toBe("abc_123-XYZ");
    expect(normalizeInviteToken(encodeURIComponent("abc_123+XYZ"))).toBe(
      "abc_123+XYZ"
    );
  });
});
