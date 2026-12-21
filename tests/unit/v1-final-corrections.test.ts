import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  isTierAllowed,
  isVCardThemeAllowed,
  SUBSCRIPTION_TIERS,
  V1_FREE_BETA_ENABLED,
  VCARD_THEME_OPTIONS,
} from "@/features/cards/cards.types";
import {
  calculateProfileCompletion,
  getNextIncompleteProfileTarget,
} from "@/features/dashboard/dashboard.utils";
import { hasModulePermission } from "@/features/workspaces/permissions";
import {
  clearPendingResumeDraft,
  loadPendingResumeDraft,
  savePendingResumeDraft,
} from "@/features/onboarding/resume-draft";

const ROOT = process.cwd();

describe("AVTIVE V1 Final Corrections — Welcome Back, Onboarding, Completion, Workspace Bootstrap & Free Beta", () => {
  it("renders original Avtive hand illustration assets on Welcome Back with zero Team/Self radio gate", () => {
    const splitLayout = fs.readFileSync(
      path.join(ROOT, "src/features/auth/components/AuthSplitLayout.tsx"),
      "utf8"
    );
    const entry = fs.readFileSync(
      path.join(ROOT, "src/features/auth/components/AccountTypeEntry.tsx"),
      "utf8"
    );

    expect(splitLayout).toContain("/images/brand/lefthand.png");
    expect(splitLayout).toContain("/images/brand/righthand.png");
    expect(entry).toContain("showHandArtwork");
    expect(entry).toContain("showBackButton={false}");
    expect(entry).not.toMatch(/type="radio"|Who will be using Avtive/i);
    expect(
      fs.existsSync(path.join(ROOT, "public/images/brand/lefthand.png"))
    ).toBe(true);
    expect(
      fs.existsSync(path.join(ROOT, "public/images/brand/righthand.png"))
    ).toBe(true);
  });

  it("connects all 4 onboarding steps without timer-based auto-navigation in ResumeUploadModal", () => {
    expect(
      fs.existsSync(path.join(ROOT, "src/app/(workspace)/onboarding/style/page.tsx"))
    ).toBe(true);
    expect(
      fs.existsSync(path.join(ROOT, "src/app/(workspace)/onboarding/card/page.tsx"))
    ).toBe(true);
    expect(
      fs.existsSync(path.join(ROOT, "src/app/api/onboarding/draft/route.ts"))
    ).toBe(true);

    const modalSrc = fs.readFileSync(
      path.join(ROOT, "src/features/onboarding/components/ResumeUploadModal.tsx"),
      "utf8"
    );
    expect(modalSrc).not.toContain("navTimerRef");
    expect(modalSrc).toContain("Continue to Pick Your Style");
    expect(modalSrc).toContain("missing_info");
  });

  it("never reports 100% profile completion prematurely and points to the exact next missing field", () => {
    // Brand-new account with zero saved DB fields must be strictly 0%
    expect(
      calculateProfileCompletion({
        fullName: "",
        title: "",
        organization: "",
        about: "",
        avatarUrl: null,
        linksCount: 0,
        contactConfigured: false,
        skillsCount: 0,
      })
    ).toBe(0);

    // Account with only name + title + org must remain well below 100%
    const partial = calculateProfileCompletion({
      fullName: "Amina Khan",
      title: "Product Lead",
      organization: "Avtive",
      about: "",
      avatarUrl: null,
      linksCount: 0,
      contactConfigured: false,
      skillsCount: 0,
    });
    expect(partial).toBeGreaterThan(0);
    expect(partial).toBeLessThan(50);

    // Missing even a single required section caps strictly <= 99%
    const almostDone = calculateProfileCompletion({
      fullName: "Amina Khan",
      title: "Product Lead",
      organization: "Avtive",
      about: "Building networking products.",
      avatarUrl: "https://example.com/avatar.png",
      linksCount: 1,
      contactConfigured: true,
      skillsCount: 0,
    });
    expect(almostDone).toBeLessThan(100);
    expect(
      getNextIncompleteProfileTarget({
        fullName: "Amina Khan",
        title: "Product Lead",
        organization: "Avtive",
        about: "Building networking products.",
        avatarUrl: "https://example.com/avatar.png",
        linksCount: 1,
        contactConfigured: true,
        skillsCount: 0,
      })
    ).toEqual({ href: "/profile/expertise", label: "Add Skills & Expertise" });

    // Only all 8 persisted checks populated yields 100%
    expect(
      calculateProfileCompletion({
        fullName: "Amina Khan",
        title: "Product Lead",
        organization: "Avtive",
        about: "Building networking products.",
        avatarUrl: "https://example.com/avatar.png",
        linksCount: 1,
        contactConfigured: true,
        skillsCount: 2,
      })
    ).toBe(100);
  });

  it("unlocks all approved V1 Free-Beta card themes while keeping RBAC Viewer/Member permissions strictly enforced", () => {
    expect(V1_FREE_BETA_ENABLED).toBe(true);
    for (const tier of SUBSCRIPTION_TIERS) {
      expect(isTierAllowed(tier.id, "basic")).toBe(true);
    }
    for (const theme of VCARD_THEME_OPTIONS) {
      expect(isVCardThemeAllowed(theme.id, "basic")).toBe(true);
    }

    // Security exception: commercial unlock NEVER relaxes RBAC role boundaries
    expect(
      hasModulePermission({
        role: "viewer",
        module: "digital_cards",
        action: "edit",
      })
    ).toBe(false);
    expect(
      hasModulePermission({
        role: "viewer",
        module: "follow_ups",
        action: "create",
      })
    ).toBe(false);
    expect(
      hasModulePermission({
        role: "member",
        module: "workspace_settings",
        action: "manage_settings",
      })
    ).toBe(false);
  });

  it("recovers safely from corrupt resume draft JSON without returning stale cached user data", () => {
    const store = new Map<string, string>();
    const fakeWindow = {
      sessionStorage: {
        get length() {
          return store.size;
        },
        key: (index: number) => Array.from(store.keys())[index] ?? null,
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
      dispatchEvent: () => true,
    };

    const origWindow = globalThis.window;
    const origEvent = globalThis.Event;
    Object.defineProperty(globalThis, "window", { value: fakeWindow, configurable: true });
    Object.defineProperty(globalThis, "Event", { value: class {}, configurable: true });

    try {
      savePendingResumeDraft({
        userId: "u-1",
        fileName: "cv.pdf",
        fileType: "PDF",
        storagePath: null,
        warnings: [],
        parsed: {
          fullName: "User One",
          email: "u1@example.com",
          countryCode: "+1",
          phone: "",
          jobTitle: "Engineer",
          organization: "Avtive",
          about: "",
          websiteUrl: "",
          skills: [],
          services: [],
          socialLinks: [],
          portfolioLinks: [],
        },
        createdAt: "2026-12-21T00:00:00Z",
      });
      expect(loadPendingResumeDraft("u-1")?.parsed.fullName).toBe("User One");
      expect(loadPendingResumeDraft("u-2")).toBeNull();

      // Corrupt the stored payload directly and verify stale cache is NOT returned
      store.set("avtive_onboarding_resume_draft_v2:u-1", "{corrupt-json");
      expect(loadPendingResumeDraft("u-1")).toBeNull();

      clearPendingResumeDraft();
      expect(store.size).toBe(0);
    } finally {
      Object.defineProperty(globalThis, "window", { value: origWindow, configurable: true });
      Object.defineProperty(globalThis, "Event", { value: origEvent, configurable: true });
    }
  });

  it("verifies Migration #17 enforces atomic Personal Workspace bootstrap, invitee repair, workspace-scoped sharing, and Free-Beta theme triggers", () => {
    const sql = fs.readFileSync(
      path.join(
        ROOT,
        "supabase/migrations/20261221160000_v1_final_personal_bootstrap_scoping_free_beta.sql"
      ),
      "utf8"
    );

    expect(sql).toContain("create or replace function public.ensure_personal_workspace");
    expect(sql).toContain("pg_advisory_xact_lock(hashtext('avtive_personal_ws:'");
    expect(sql).toContain("revoke all on function public.ensure_personal_workspace(text) from public, anon;");
    expect(sql).toContain("grant execute on function public.ensure_personal_workspace(text) to authenticated, service_role;");
    expect(sql).toContain("public._bootstrap_personal_workspace_for_user(v_caller_id, null)");
    expect(sql).toContain("create table if not exists public.onboarding_resume_drafts");
    expect(sql).toContain("alter table public.onboarding_resume_drafts enable row level security");
    expect(sql).toContain("alter table public.sharing_configs");
    expect(sql).toContain("idx_sharing_configs_personal_user");
    expect(sql).toContain("idx_sharing_configs_workspace");
    expect(sql).toContain("contact_tags_update_scoped");
    expect(sql).toContain("lead_submissions_select_own");
    expect(sql).toContain("using errcode = '22023'");
    // Commercial 42501 paywall block must not exist in Migration #17 triggers
    expect(sql).not.toContain("using errcode = '42501'");
  });
});
