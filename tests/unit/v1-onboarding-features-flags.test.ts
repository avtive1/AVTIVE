import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  isFeatureComingSoon,
  V1_FEATURE_STATUS,
} from "@/features/dashboard/v1-features";
import {
  getLanguageLocaleFlagIso,
  getUiTranslatedLanguageOptions,
} from "@/lib/validation/languages";

const ROOT = process.cwd();
const readSrc = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("V1 Onboarding Team Popup, Coming Soon Synchronization & Flags", () => {
  it("keeps Effortless Sharing active for Link/QR while pausing Linked Accounts, Auto-Reminder, and Smart Notes", () => {
    expect(V1_FEATURE_STATUS.effortlessSharing.status).toBe("active");
    expect(V1_FEATURE_STATUS.cardScanner.status).toBe("active");
    expect(V1_FEATURE_STATUS.chatbot.status).toBe("active");
    expect(isFeatureComingSoon("smartNotes")).toBe(true);
    expect(isFeatureComingSoon("autoReminder")).toBe(true);
    expect(isFeatureComingSoon("linkedAccounts")).toBe(true);
  });

  it("synchronizes Coming Soon across FeatureGrid, ConnectionHistoryWidget Follow-up, Header, Contacts, and direct routes", () => {
    const featureGrid = readSrc("src/features/dashboard/components/FeatureGrid.tsx");
    expect(featureGrid).toContain("V1_FEATURE_STATUS");
    expect(featureGrid).toContain("ComingSoonBadge");
    expect(featureGrid).toContain('aria-disabled="true"');

    const connHistory = readSrc(
      "src/features/dashboard/components/ConnectionHistoryWidget.tsx"
    );
    expect(connHistory).toContain("Follow-Up Automation Status");
    expect(connHistory).toContain("ComingSoonBadge");
    expect(connHistory).not.toContain("schedulePendingReminderAction");

    const header = readSrc("src/features/dashboard/components/DashboardHeader.tsx");
    expect(header).not.toContain('href="/dashboard/reminders"');

    const contacts = readSrc("src/features/contacts/components/ContactsWorkspace.tsx");
    expect(contacts).not.toContain('href="/dashboard/notes"');
    expect(contacts).not.toContain('href="/dashboard/reminders"');

    for (const rel of [
      "src/app/(workspace)/dashboard/notes/page.tsx",
      "src/app/(workspace)/dashboard/reminders/page.tsx",
      "src/app/(workspace)/dashboard/linked-accounts/page.tsx",
    ]) {
      expect(readSrc(rel)).toContain("Coming Soon");
    }
  });

  it("preserves My Team account_type intent across email OTP verification and Google sign-in", () => {
    const authActions = readSrc("src/features/auth/auth.actions.ts");
    expect(authActions).toContain("readPendingAccountType()");
    expect(authActions).toContain('account_type: "team"');
  });

  it("renders cross-platform CountryFlag images in PhoneInput and CityCountryFields", () => {
    const flag = readSrc("src/components/ui/country-flag.tsx");
    expect(flag).toContain("https://flagcdn.com/w40/");
    expect(flag).toContain("Globe");

    const phoneInput = readSrc("src/components/ui/phone-input.tsx");
    expect(phoneInput).toContain("<CountryFlag");
    expect(phoneInput).toContain("({opt.dialCode})");

    const cityCountry = readSrc("src/features/profile/components/CityCountryFields.tsx");
    expect(cityCountry).toContain("<CountryFlag");
  });

  it("maps explicit BCP-47 regional locales to flags and returns null for generic codes", () => {
    expect(getLanguageLocaleFlagIso("en-PK")).toBe("PK");
    expect(getLanguageLocaleFlagIso("en-US")).toBe("US");
    expect(getLanguageLocaleFlagIso("en-GB")).toBe("GB");
    expect(getLanguageLocaleFlagIso("ur-PK")).toBe("PK");
    expect(getLanguageLocaleFlagIso("es-ES")).toBe("ES");
    expect(getLanguageLocaleFlagIso("en")).toBeNull();
    expect(getLanguageLocaleFlagIso("ur")).toBeNull();
    expect(getLanguageLocaleFlagIso("")).toBeNull();

    const enPk = getUiTranslatedLanguageOptions().find((l) => l.code === "en-PK");
    expect(enPk?.label).toBe("English (Pakistan)");

    expect(readSrc("src/components/ui/language-combobox.tsx")).toContain(
      "getLanguageLocaleFlagIso"
    );
    expect(readSrc("src/features/auth/components/LanguageSelector.tsx")).toContain(
      "getLanguageLocaleFlagIso"
    );
  });

  it("applies high-impact loading-time optimizations (proxy fast-path, skipped paused queries, asset/bundle config)", () => {
    const proxy = readSrc("src/lib/supabase/proxy.ts");
    expect(proxy).toContain("hasSupabaseAuthCookie");
    expect(proxy).toContain("if (!isProtected && !hasSupabaseAuthCookie)");

    const dashQueries = readSrc("src/features/dashboard/dashboard.queries.ts");
    expect(dashQueries).toContain('!isFeatureComingSoon("smartNotes")');
    expect(dashQueries).toContain('!isFeatureComingSoon("autoReminder")');

    const hero = readSrc("src/features/marketing/components/HeroSection.tsx");
    expect(hero).not.toContain("/hero/icons/bell.svg");
    expect(hero).not.toContain("/animate-icons/error3.png");

    const nextCfg = readSrc("next.config.ts");
    expect(nextCfg).toContain("optimizePackageImports");
    expect(nextCfg).toContain("image/avif");
    expect(nextCfg).toContain("immutable");
  });
});
