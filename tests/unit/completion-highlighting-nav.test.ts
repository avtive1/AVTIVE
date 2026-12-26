import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  calculateProfileCompletion,
  getNextIncompleteProfileTarget,
  getProfileMissingFields,
  getProfileSectionStatuses,
  getProfileSetupChecklist,
} from "@/features/dashboard/dashboard.utils";

const ROOT = process.cwd();

describe("Authoritative Profile Completion & Empty Field Highlighting", () => {
  it("reports 0%, all missing fields, and missing section states on an empty profile", () => {
    const empty = {
      fullName: "",
      title: "",
      organization: "",
      about: "",
      avatarUrl: null,
      linksCount: 0,
      contactConfigured: false,
      skillsCount: 0,
    };

    expect(calculateProfileCompletion(empty)).toBe(0);
    expect(getProfileMissingFields(empty)).toEqual({
      fullName: true,
      title: true,
      organization: true,
      about: true,
      avatarUrl: true,
      contact: true,
      socialLinks: true,
      skills: true,
    });
    expect(getProfileSectionStatuses(empty)).toEqual({
      "user-info": { state: "missing", missingCount: 5 },
      contact: { state: "missing", missingCount: 1 },
      "social-links": { state: "missing", missingCount: 1 },
      expertise: { state: "missing", missingCount: 1 },
    });
    expect(getProfileSetupChecklist(empty).every((s) => !s.completed)).toBe(true);
    expect(getNextIncompleteProfileTarget(empty).href).toBe("/profile");
  });

  it("never contradicts between percentage, checklist, and section statuses on a partial profile", () => {
    const partial = {
      fullName: "Amina Tariq",
      title: "Product Designer",
      organization: "",
      about: "",
      avatarUrl: "https://example.com/amina.png",
      linksCount: 0,
      contactConfigured: true,
      skillsCount: 0,
    };

    // 4 of 8 checks complete = 50%
    expect(calculateProfileCompletion(partial)).toBe(50);
    const statuses = getProfileSectionStatuses(partial);
    expect(statuses["user-info"]).toEqual({
      state: "attention",
      missingCount: 2,
    });
    expect(statuses.contact).toEqual({ state: "complete", missingCount: 0 });
    expect(statuses["social-links"]).toEqual({
      state: "missing",
      missingCount: 1,
    });
    expect(statuses.expertise).toEqual({ state: "missing", missingCount: 1 });
    expect(getNextIncompleteProfileTarget(partial).href).toBe("/profile");
  });

  it("reports 100% and all complete sections only when every required item is filled", () => {
    const full = {
      fullName: "Amina Tariq",
      title: "Product Designer",
      organization: "Avtive",
      about: "Designing intuitive digital networking cards.",
      avatarUrl: "https://example.com/amina.png",
      linksCount: 2,
      contactConfigured: true,
      skillsCount: 4,
    };

    expect(calculateProfileCompletion(full)).toBe(100);
    expect(getProfileSetupChecklist(full).every((s) => s.completed)).toBe(true);
    expect(
      Object.values(getProfileSectionStatuses(full)).every(
        (s) => s.state === "complete" && s.missingCount === 0
      )
    ).toBe(true);
  });

  it("isolates missing contact, social links, and skills targets accurately", () => {
    const base = {
      fullName: "Bilal",
      title: "Engineer",
      organization: "Avtive",
      about: "Full-stack builder.",
      avatarUrl: "https://example.com/bilal.png",
      linksCount: 1,
      contactConfigured: true,
      skillsCount: 2,
    };

    expect(
      getNextIncompleteProfileTarget({ ...base, contactConfigured: false }).href
    ).toBe("/profile/contact");
    expect(
      getNextIncompleteProfileTarget({ ...base, linksCount: 0 }).href
    ).toBe("/profile/social-links");
    expect(
      getNextIncompleteProfileTarget({ ...base, skillsCount: 0 }).href
    ).toBe("/profile/expertise");
  });

  it("wires authoritative persisted completionInput from profile.queries to ProfileSettingsEditor without fallback inflation", () => {
    const queriesSrc = fs.readFileSync(
      path.join(ROOT, "src/features/profile/profile.queries.ts"),
      "utf8"
    );
    const editorSrc = fs.readFileSync(
      path.join(ROOT, "src/features/profile/components/ProfileSettingsEditor.tsx"),
      "utf8"
    );

    expect(queriesSrc).toContain("completionInput,");
    expect(queriesSrc).toContain("Promise.all([wsCardPromise, recPromise])");
    expect(queriesSrc).toContain('socialLinks.filter((l) => l.username.trim()).length');
    expect(editorSrc).toContain("initialProfile.completionInput");
    expect(editorSrc).toContain("SectionStatusBadge");
    expect(editorSrc).toContain('searchParams.get("focus") === "missing"');
  });
});

describe("Shared Signup & Register Hero Image, Global Navigation Loader, and Perf", () => {
  it("shares the exact same uncropped hero image across /signup, /register, and /login", () => {
    const signupSrc = fs.readFileSync(
      path.join(ROOT, "src/features/auth/components/AccountTypeSelection.tsx"),
      "utf8"
    );
    const registerSrc = fs.readFileSync(
      path.join(ROOT, "src/features/auth/components/RegisterForm.tsx"),
      "utf8"
    );
    const loginSrc = fs.readFileSync(
      path.join(ROOT, "src/features/auth/components/LoginForm.tsx"),
      "utf8"
    );
    const layoutSrc = fs.readFileSync(
      path.join(ROOT, "src/features/auth/components/AuthSplitLayout.tsx"),
      "utf8"
    );

    expect(signupSrc).toContain("/images/marketing/auth-hero-portrait.png");
    expect(registerSrc).toContain("/images/marketing/auth-hero-portrait.png");
    expect(loginSrc).toContain("/images/marketing/auth-hero-portrait.png");
    expect(layoutSrc).toContain('data-testid="signup-hero-artwork"');
    expect(layoutSrc).toContain("object-contain");
    expect(layoutSrc).not.toContain("overflow-hidden rounded-2xl border border-white/70");
  });

  it("mounts global App Router NavigationProgressBar, route skeletons, and lazy-loaded onboarding modals", () => {
    const rootLayout = fs.readFileSync(
      path.join(ROOT, "src/app/layout.tsx"),
      "utf8"
    );
    const getStartedSrc = fs.readFileSync(
      path.join(ROOT, "src/features/onboarding/components/GetStartedView.tsx"),
      "utf8"
    );

    expect(rootLayout).toContain("NavigationProgressBar");
    expect(
      fs.existsSync(path.join(ROOT, "src/app/(workspace)/loading.tsx"))
    ).toBe(true);
    expect(
      fs.existsSync(path.join(ROOT, "src/app/(workspace)/dashboard/loading.tsx"))
    ).toBe(true);
    expect(
      fs.existsSync(path.join(ROOT, "src/app/(workspace)/profile/loading.tsx"))
    ).toBe(true);
    expect(getStartedSrc).toContain('dynamic(');
  });
});
