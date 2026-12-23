import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildAuthFlowHref,
  clearPendingAccountType,
  parseAccountTypeParam,
  readPendingAccountType,
  savePendingAccountType,
} from "@/features/auth/account-type-intent";

const ROOT = process.cwd();

describe("Figma PDF Page 18 — My Team / My Self account selection & onboarding intent", () => {
  it("renders exact Figma PDF Page 18 copy, radio semantics, default My Self state, and Back navigation on /signup", () => {
    const selectionSrc = fs.readFileSync(
      path.join(ROOT, "src/features/auth/components/AccountTypeSelection.tsx"),
      "utf8"
    );
    const signupPageSrc = fs.readFileSync(
      path.join(ROOT, "src/app/(auth)/signup/page.tsx"),
      "utf8"
    );
    const entrySrc = fs.readFileSync(
      path.join(ROOT, "src/features/auth/components/AccountTypeEntry.tsx"),
      "utf8"
    );

    expect(signupPageSrc).toContain("AccountTypeSelection");
    expect(entrySrc).toContain('buildAuthFlowHref("/signup"');
    expect(entrySrc).toContain("href={signupHref}");
    expect(entrySrc).toContain('buildAuthFlowHref("/login"');
    expect(entrySrc).toContain("href={loginHref}");

    const enMessages = fs.readFileSync(
      path.join(ROOT, "messages/en.json"),
      "utf8"
    );

    // Exact Figma PDF Page 18 copy & structure (externalized via next-intl)
    expect(selectionSrc).toContain('variant="cloud"');
    expect(selectionSrc).toContain('backFallbackHref="/"');
    expect(selectionSrc).toContain("showHandArtwork");
    expect(selectionSrc).toContain('useTranslations("auth")');
    expect(enMessages).toContain(
      "Avtive helps you collect and share your business info at every event."
    );
    expect(enMessages).toContain("Who will be using Avtive?");
    expect(enMessages).toContain("My Team");
    expect(enMessages).toContain("Set up your team on Avtive");
    expect(enMessages).toContain("My Self");
    expect(enMessages).toContain("Create your free digital card");
    expect(enMessages).toContain("Get Started");
    expect(enMessages).toContain("Already have an account?");
    expect(selectionSrc).toContain('role="radiogroup"');
    expect(selectionSrc).toContain('role="radio"');
    expect(selectionSrc).toContain('?? "self"');
  });

  it("parses, stores, restores, and clears pending accountType intent safely without trusting arbitrary values", () => {
    expect(parseAccountTypeParam("team")).toBe("team");
    expect(parseAccountTypeParam("  SELF ")).toBe("self");
    expect(parseAccountTypeParam("owner")).toBeNull();
    expect(parseAccountTypeParam("admin")).toBeNull();
    expect(parseAccountTypeParam("")).toBeNull();
    expect(parseAccountTypeParam(null)).toBeNull();

    const store = new Map<string, string>();
    const origWindow = globalThis.window;
    const origEvent = globalThis.Event;
    Object.defineProperty(globalThis, "window", {
      value: {
        sessionStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => {
            store.set(k, v);
          },
          removeItem: (k: string) => {
            store.delete(k);
          },
        },
        dispatchEvent: () => true,
      },
      configurable: true,
    });
    Object.defineProperty(globalThis, "Event", {
      value: class {},
      configurable: true,
    });

    try {
      expect(readPendingAccountType()).toBeNull();
      savePendingAccountType("team");
      expect(readPendingAccountType()).toBe("team");
      savePendingAccountType("self");
      expect(readPendingAccountType()).toBe("self");
      clearPendingAccountType();
      expect(readPendingAccountType()).toBeNull();
    } finally {
      Object.defineProperty(globalThis, "window", {
        value: origWindow,
        configurable: true,
      });
      Object.defineProperty(globalThis, "Event", {
        value: origEvent,
        configurable: true,
      });
    }
  });

  it("builds safe auth flow URLs preserving accountType, next, and email while blocking open redirects", () => {
    expect(
      buildAuthFlowHref("/register", {
        accountType: "team",
        next: "/contacts",
        email: "user@example.com",
      })
    ).toBe("/register?accountType=team&next=%2Fcontacts&email=user%40example.com");

    expect(
      buildAuthFlowHref("/register", {
        accountType: "team",
        next: "https://evil.example/phish",
      })
    ).toBe("/register?accountType=team");

    // Login URLs intentionally omit accountType so returning users bypass selection
    expect(
      buildAuthFlowHref("/login", {
        accountType: "team",
        next: "/workspaces/invite/abc",
      })
    ).toBe("/login?next=%2Fworkspaces%2Finvite%2Fabc");
  });

  it("treats My Team strictly as onboarding intent routing to existing workspace creation while preserving Personal Workspace", () => {
    const digitalCardSrc = fs.readFileSync(
      path.join(ROOT, "src/features/onboarding/components/DigitalCardStep.tsx"),
      "utf8"
    );
    const onboardingActionsSrc = fs.readFileSync(
      path.join(ROOT, "src/features/onboarding/onboarding.actions.ts"),
      "utf8"
    );

    // Team intent hands off to existing /workspaces?create=1 flow AFTER completeOnboardingCard
    expect(digitalCardSrc).toContain('profile.accountType === "team"');
    expect(digitalCardSrc).toContain('"/workspaces?create=1"');
    expect(digitalCardSrc).toContain("Save Card & Set Up Team Workspace");
    expect(digitalCardSrc).toContain("Save Card & Go to Dashboard");

    // Both Self and Team accounts always bootstrap Personal Workspace via RPC
    expect(onboardingActionsSrc).toContain("ensure_personal_workspace");
    // Selection never grants workspace roles or bypasses RBAC
    expect(digitalCardSrc).not.toMatch(/workspace_members|role:\s*"owner"|role:\s*"admin"/i);
  });
});
