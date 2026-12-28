import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveActionButtonLabel } from "@/hooks/useActionFeedback";
import {
  formatCityCountry,
  splitLegacyLocation,
} from "@/lib/location/location-utils";

const ROOT = process.cwd();

describe("Separate City and Country location helpers", () => {
  it("formats city and country cleanly while preserving legacy location fallback", () => {
    expect(formatCityCountry("Lahore", "Pakistan")).toBe("Lahore, Pakistan");
    expect(formatCityCountry("  Karachi ", " Pakistan ")).toBe(
      "Karachi, Pakistan"
    );
    expect(formatCityCountry("Dubai", "")).toBe("Dubai");
    expect(formatCityCountry("", "United Kingdom")).toBe("United Kingdom");
    expect(formatCityCountry("", "", "Islamabad, Pakistan")).toBe(
      "Islamabad, Pakistan"
    );
    expect(formatCityCountry("", "", "")).toBe("");
  });

  it("splits legacy location strings gracefully without throwing", () => {
    expect(splitLegacyLocation("Lahore, Pakistan")).toEqual({
      city: "Lahore",
      country: "Pakistan",
    });
    expect(splitLegacyLocation("London")).toEqual({
      city: "London",
      country: "",
    });
    expect(splitLegacyLocation("")).toEqual({ city: "", country: "" });
  });

  it("keeps the database migration additive and preserves legacy location data", () => {
    const migration = fs.readFileSync(
      path.join(
        ROOT,
        "supabase/migrations/20261228120000_add_city_country_to_profiles_and_workspace_cards.sql"
      ),
      "utf8"
    );
    expect(migration).toContain("add column if not exists city text");
    expect(migration).toContain("add column if not exists country text");
    expect(migration).not.toMatch(/drop\s+column\s+location/i);
    expect(migration).not.toMatch(/update\s+public\.profiles\s+set\s+location/i);
    expect(migration).toContain("concat_ws(', '");
  });

  it("uses @countrystatecity/countries-browser via lazy client fetches and scoped CSP", () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(ROOT, "package.json"), "utf8")
    ) as { dependencies: Record<string, string> };
    expect(pkg.dependencies["@countrystatecity/countries-browser"]).toBeTruthy();

    const nextConfig = fs.readFileSync(
      path.join(ROOT, "next.config.ts"),
      "utf8"
    );
    expect(nextConfig).toContain(
      "https://cdn.jsdelivr.net/npm/@countrystatecity/"
    );

    const loader = fs.readFileSync(
      path.join(ROOT, "src/lib/location/countries-browser.ts"),
      "utf8"
    );
    expect(loader).toContain("@countrystatecity/countries-browser");
    expect(loader).toContain("getStatesOfCountry");
    expect(loader).toContain("getCitiesOfState");
    expect(loader).not.toContain("getAllCitiesInWorld");
  });
});

describe("Dynamic Save / Update / Apply / Upload button feedback", () => {
  it("resolves accurate labels for every async state", () => {
    const saveLabels = {
      idle: "Save",
      pending: "Saving...",
      saved: "Saved ✓",
      error: "Try Again",
    };
    expect(resolveActionButtonLabel("idle", saveLabels)).toBe("Save");
    expect(resolveActionButtonLabel("pending", saveLabels)).toBe("Saving...");
    expect(resolveActionButtonLabel("saved", saveLabels)).toBe("Saved ✓");
    expect(resolveActionButtonLabel("error", saveLabels)).toBe("Try Again");

    const updateLabels = {
      idle: "Update",
      pending: "Updating...",
      saved: "Updated ✓",
    };
    expect(resolveActionButtonLabel("pending", updateLabels)).toBe("Updating...");
    expect(resolveActionButtonLabel("saved", updateLabels)).toBe("Updated ✓");
    expect(resolveActionButtonLabel("error", updateLabels)).toBe("Update");

    const applyLabels = {
      idle: "Apply Changes",
      pending: "Applying...",
      saved: "Applied ✓",
    };
    expect(resolveActionButtonLabel("pending", applyLabels)).toBe("Applying...");
    expect(resolveActionButtonLabel("saved", applyLabels)).toBe("Applied ✓");
  });

  it("wires useActionFeedback across profile, settings, leads, sharing, notifications, and workspace forms", () => {
    const files = [
      "src/features/profile/components/UserInfoFormSection.tsx",
      "src/features/profile/components/ContactInfoFormSection.tsx",
      "src/features/profile/components/SocialLinksFormSection.tsx",
      "src/features/profile/components/ExpertiseSkillsFormSection.tsx",
      "src/features/cards/components/GeneralSettingsEditor.tsx",
      "src/features/notifications/components/NotificationPreferencesEditor.tsx",
      "src/features/leads/components/LeadCaptureSection.tsx",
      "src/features/leads/components/FollowUpMessageSection.tsx",
      "src/features/leads/components/FollowUpEmailSection.tsx",
      "src/features/sharing/components/QrCodeSection.tsx",
      "src/features/sharing/components/EventBadgeSection.tsx",
      "src/features/sharing/components/EmailSignatureSection.tsx",
      "src/features/sharing/components/VirtualBackgroundSection.tsx",
      "src/features/workspaces/components/WorkspacesManager.tsx",
    ];
    for (const relPath of files) {
      const src = fs.readFileSync(path.join(ROOT, relPath), "utf8");
      expect(src, `${relPath} should use useActionFeedback`).toContain(
        "useActionFeedback"
      );
    }
  });
});

describe("Uniform neutral input field borders & shared card location rendering", () => {
  it("neutralizes amber input borders while retaining accessible badges", () => {
    const badgeSrc = fs.readFileSync(
      path.join(ROOT, "src/features/profile/components/MissingFieldBadge.tsx"),
      "utf8"
    );
    expect(badgeSrc).toContain("border-gray-200 bg-white");
    expect(badgeSrc).not.toContain("border-amber-300 bg-amber-50/40");
    expect(badgeSrc).toContain("MissingFieldBadge");

    const userInfoSrc = fs.readFileSync(
      path.join(ROOT, "src/features/profile/components/UserInfoFormSection.tsx"),
      "utf8"
    );
    expect(userInfoSrc).toContain("CityCountryFields");
    expect(userInfoSrc).not.toContain("|| showMissingName");
    expect(userInfoSrc).not.toContain("|| showMissingTitle");

    const contactSrc = fs.readFileSync(
      path.join(
        ROOT,
        "src/features/profile/components/ContactInfoFormSection.tsx"
      ),
      "utf8"
    );
    expect(contactSrc).not.toContain("|| showMissingEmail");
  });

  it("renders formatted City, Country in shared CardLivePreview", () => {
    const cardSrc = fs.readFileSync(
      path.join(ROOT, "src/features/cards/components/CardLivePreview.tsx"),
      "utf8"
    );
    expect(cardSrc).toContain("formatCityCountry");
  });
});
