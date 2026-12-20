"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Crown,
  Diamond,
  Globe,
  Lock,
  Search,
  Smartphone,
  Sparkles,
  Star,
  WalletCards,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MyCardWorkspaceShell } from "@/features/profile/components/MyCardWorkspaceShell";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import { saveGeneralSettingsAction } from "../cards.actions";
import { normalizeLanguageCode, SUPPORTED_LANGUAGES } from "../cards.schemas";
import {
  isTierAllowed,
  isVCardThemeAllowed,
  SUBSCRIPTION_TIERS,
  VCARD_THEME_OPTIONS,
  type SubscriptionTier,
  type VCardThemeId,
} from "../cards.types";
import { CardThemeMiniThumbnail } from "./CardLivePreview";

type GeneralMenuSection = "subscription" | "vcard";

const TIER_ICON: Record<SubscriptionTier, typeof Star> = {
  basic: Star,
  standard: Sparkles,
  premium: Crown,
  platinum: Diamond,
};

type GeneralSettingsEditorProps = {
  initialProfile: UserProfileBundle;
};

/**
 * General Settings workspace matching Avtive.pdf Page 11 (Language + Subscription Theme)
 * and Page 24 (V-Card theme selection) with live preview, server entitlement locks, Save & Discard.
 */
export function GeneralSettingsEditor({
  initialProfile,
}: GeneralSettingsEditorProps) {
  const [section, setSection] = useState<GeneralMenuSection>("subscription");
  const langDropdownRef = useRef<HTMLDivElement | null>(null);

  const normalizedInitialLang = normalizeLanguageCode(
    initialProfile.settings.language
  );

  const [savedState, setSavedState] = useState({
    language: normalizedInitialLang,
    subscriptionTheme: initialProfile.settings.subscriptionTheme,
    vcardTheme: initialProfile.settings.vcardTheme,
  });

  const [language, setLanguage] = useState(savedState.language);
  const [subscriptionTheme, setSubscriptionTheme] = useState<SubscriptionTier>(
    savedState.subscriptionTheme
  );
  const [vcardTheme, setVCardTheme] = useState<VCardThemeId>(
    savedState.vcardTheme
  );

  const [langDropdownOpen, setLangDropdownOpen] = useState(false);
  const [langQuery, setLangQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const [prevSettingsKey, setPrevSettingsKey] = useState(
    `${initialProfile.settings.language}|${initialProfile.settings.subscriptionTheme}|${initialProfile.settings.vcardTheme}`
  );
  const currentSettingsKey = `${initialProfile.settings.language}|${initialProfile.settings.subscriptionTheme}|${initialProfile.settings.vcardTheme}`;
  if (prevSettingsKey !== currentSettingsKey) {
    setPrevSettingsKey(currentSettingsKey);
    const nextSaved = {
      language: normalizeLanguageCode(initialProfile.settings.language),
      subscriptionTheme: initialProfile.settings.subscriptionTheme,
      vcardTheme: initialProfile.settings.vcardTheme,
    };
    setSavedState(nextSaved);
    setLanguage(nextSaved.language);
    setSubscriptionTheme(nextSaved.subscriptionTheme);
    setVCardTheme(nextSaved.vcardTheme);
  }

  useEffect(() => {
    if (!langDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        langDropdownRef.current &&
        !langDropdownRef.current.contains(e.target as Node)
      ) {
        setLangDropdownOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLangDropdownOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [langDropdownOpen]);

  const entitledTier = initialProfile.entitledTier;

  const selectedLanguageObj = useMemo(
    () =>
      SUPPORTED_LANGUAGES.find((entry) => entry.code === language) ??
      SUPPORTED_LANGUAGES[0],
    [language]
  );

  const filteredLanguages = useMemo(() => {
    const q = langQuery.trim().toLowerCase();
    if (!q) return SUPPORTED_LANGUAGES;
    return SUPPORTED_LANGUAGES.filter(
      (entry) =>
        entry.label.toLowerCase().includes(q) ||
        entry.nativeName.toLowerCase().includes(q) ||
        entry.code.toLowerCase().includes(q)
    );
  }, [langQuery]);

  const hasUnsavedChanges =
    language !== savedState.language ||
    subscriptionTheme !== savedState.subscriptionTheme ||
    vcardTheme !== savedState.vcardTheme;

  const liveCard = useMemo(
    () => ({
      ...initialProfile.card,
      vcardTheme,
    }),
    [initialProfile.card, vcardTheme]
  );

  const handleDiscard = () => {
    setLanguage(savedState.language);
    setSubscriptionTheme(savedState.subscriptionTheme);
    setVCardTheme(savedState.vcardTheme);
    setErrorMessage("");
    setStatusMessage("Reverted unsaved changes to last saved settings.");
  };

  const handleSave = async () => {
    setSaving(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const result = await saveGeneralSettingsAction({
        language,
        subscriptionTheme,
        vcardTheme,
      });

      if (!result.ok) {
        setErrorMessage(result.formError);
        return;
      }

      setSavedState(result.saved);
      setStatusMessage("General settings saved successfully.");
    } catch {
      setErrorMessage("Network error while saving settings. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const schemaNotice = !initialProfile.schemaReady.entitlements
    ? "Some subscription entitlement features are temporarily unavailable. Basic settings still save cleanly."
    : null;

  return (
    <MyCardWorkspaceShell
      activeTab="general"
      fullName={initialProfile.card.name}
      email={initialProfile.authEmail}
      initial={initialProfile.initial}
      workspaceName={initialProfile.workspaceName}
      activeWorkspace={initialProfile.activeWorkspace}
      workspaces={initialProfile.workspaces}
      avatarUrl={initialProfile.card.avatarUrl}
      profileCompletionPercent={initialProfile.profileCompletionPercent}
      nextIncompleteProfileHref={initialProfile.nextIncompleteProfileHref}
      nextIncompleteProfileLabel={initialProfile.nextIncompleteProfileLabel}
      liveCard={liveCard}
      savedSlug={initialProfile.card.usernameSlug}
      notifications={initialProfile.notifications}
      isPlatformAdmin={initialProfile.isPlatformAdmin}
      schemaNotice={schemaNotice}
    >
      <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-12">
        {/* Left SELECT MENU card (Pages 11 & 24) */}
        <div className="min-w-0 md:col-span-4">
          <div className="rounded-2xl border border-gray-200 bg-white p-3 shadow-2xs sm:p-3.5">
            <p className="mb-2 px-1.5 text-[11px] font-semibold tracking-wider text-gray-400 uppercase md:px-2">
              Select Menu
            </p>
            <div className="grid grid-cols-2 gap-1.5 md:grid-cols-1 md:gap-1">
              <button
                type="button"
                onClick={() => setSection("subscription")}
                className={`flex min-w-0 w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors sm:text-sm md:gap-2.5 md:px-3 md:py-2.5 ${
                  section === "subscription"
                    ? "bg-[#F3F4F6] text-gray-900"
                    : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                }`}
              >
                <WalletCards
                  className={`size-4 shrink-0 ${
                    section === "subscription"
                      ? "text-[#335CFF]"
                      : "text-gray-400"
                  }`}
                />
                <span className="truncate">Subscription Theme</span>
              </button>

              <button
                type="button"
                onClick={() => setSection("vcard")}
                className={`flex min-w-0 w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors sm:text-sm md:gap-2.5 md:px-3 md:py-2.5 ${
                  section === "vcard"
                    ? "bg-[#F3F4F6] text-gray-900"
                    : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                }`}
              >
                <Smartphone
                  className={`size-4 shrink-0 ${
                    section === "vcard" ? "text-[#335CFF]" : "text-gray-400"
                  }`}
                />
                <span className="truncate">V-Card</span>
              </button>
            </div>
          </div>
        </div>

        {/* Center Editor Panel */}
        <div className="min-w-0 md:col-span-8">
          <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs sm:p-6">
            {section === "subscription" ? (
              <div className="space-y-6">
                {/* Searchable Language Registry Selector */}
                <div className="space-y-2">
                  <label
                    htmlFor="language-selector-trigger"
                    className="block text-sm font-medium text-gray-900"
                  >
                    Language <span className="text-[#335CFF]">*</span>
                  </label>

                  <div ref={langDropdownRef} className="relative">
                    <button
                      id="language-selector-trigger"
                      type="button"
                      onClick={() => setLangDropdownOpen((open) => !open)}
                      aria-expanded={langDropdownOpen}
                      aria-haspopup="listbox"
                      className="flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white px-3.5 text-sm text-gray-900 transition-colors hover:border-gray-300"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="inline-flex h-5 shrink-0 items-center rounded bg-blue-50 px-1.5 text-[10px] font-bold text-[#335CFF]">
                          {selectedLanguageObj.regionTag}
                        </span>
                        <span className="truncate font-medium">
                          {selectedLanguageObj.label}
                        </span>
                      </span>
                      <ChevronDown className="size-4 shrink-0 text-gray-400" />
                    </button>

                    {langDropdownOpen ? (
                      <div className="absolute z-30 mt-1.5 w-full rounded-xl border border-gray-200 bg-white p-2 shadow-lg">
                        <div className="relative mb-2">
                          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-gray-400" />
                          <Input
                            aria-label="Search languages"
                            value={langQuery}
                            onChange={(e) => setLangQuery(e.target.value)}
                            placeholder="Search language or locale..."
                            className="h-9 rounded-lg border-gray-200 pl-8 text-xs"
                          />
                        </div>
                        <ul
                          role="listbox"
                          aria-label="Available languages"
                          className="max-h-56 space-y-0.5 overflow-y-auto"
                        >
                          {filteredLanguages.map((entry) => {
                            const selected = entry.code === language;
                            return (
                              <li key={entry.code}>
                                <button
                                  type="button"
                                  role="option"
                                  aria-selected={selected}
                                  onClick={() => {
                                    setLanguage(entry.code);
                                    setLangDropdownOpen(false);
                                    setLangQuery("");
                                  }}
                                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                                    selected
                                      ? "bg-blue-50 font-semibold text-[#335CFF]"
                                      : "text-gray-700 hover:bg-gray-50"
                                  }`}
                                >
                                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                                    <span className="inline-flex w-7 shrink-0 justify-center rounded bg-gray-100 px-1 py-0.5 text-[10px] font-semibold text-gray-600">
                                      {entry.regionTag}
                                    </span>
                                    <span className="break-words">{entry.label}</span>
                                    <span className="break-words text-gray-400">
                                      ({entry.nativeName})
                                    </span>
                                  </span>
                                  {selected ? (
                                    <Check className="size-3.5 shrink-0 text-[#335CFF]" />
                                  ) : null}
                                </button>
                              </li>
                            );
                          })}
                          {filteredLanguages.length === 0 ? (
                            <li className="px-3 py-3 text-center text-xs text-gray-400">
                              No matching languages found.
                            </li>
                          ) : null}
                        </ul>
                      </div>
                    ) : null}
                  </div>

                  <p className="flex items-center gap-1.5 text-[11px] text-gray-500">
                    <Globe className="size-3 shrink-0 text-gray-400" />
                    <span>
                      Your preferred locale is saved to your account. Full
                      interface translations are currently available in English
                      only.
                    </span>
                  </p>
                </div>

                {/* Subscription Theme Selection (Page 11) */}
                <div className="space-y-3 border-t border-gray-100 pt-5">
                  <div>
                    <h2 className="text-base font-semibold text-gray-900">
                      Subscription Theme
                    </h2>
                    <p className="text-xs text-gray-500">
                      Pick theme to personalize experience. Active plan:{" "}
                      <span className="font-semibold text-gray-800 uppercase">
                        {entitledTier}
                      </span>
                      .
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    {SUBSCRIPTION_TIERS.map((tier) => {
                      const Icon = TIER_ICON[tier.id];
                      const allowed = isTierAllowed(tier.id, entitledTier);
                      const selected = subscriptionTheme === tier.id;

                      return (
                        <button
                          key={tier.id}
                          type="button"
                          disabled={!allowed}
                          aria-disabled={!allowed}
                          aria-pressed={selected}
                          onClick={() => {
                            if (!allowed) return;
                            setSubscriptionTheme(tier.id);
                          }}
                          className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-3 text-left transition-all sm:px-4 sm:py-3.5 ${
                            selected
                              ? "border-[#335CFF] bg-blue-50/20 ring-1 ring-[#335CFF]"
                              : allowed
                                ? "border-gray-200 bg-white hover:border-gray-300"
                                : "cursor-not-allowed border-gray-200 bg-gray-50/70 opacity-70"
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <span
                              className={`flex size-9 shrink-0 items-center justify-center rounded-full border ${
                                selected
                                  ? "border-blue-200 bg-blue-50 text-[#335CFF]"
                                  : "border-gray-200 bg-white text-gray-500"
                              }`}
                            >
                              <Icon className="size-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                                <span className="text-sm font-semibold text-gray-900">
                                  {tier.label}
                                </span>
                                {!allowed ? (
                                  <Badge variant="default" size="sm" className="text-[10px]">
                                    <Lock className="size-2.5" />
                                    <span>Locked</span>
                                  </Badge>
                                ) : null}
                              </div>
                              <p className="mt-0.5 text-xs leading-relaxed break-words text-gray-500">
                                {allowed
                                  ? tier.description
                                  : `Unavailable on your ${entitledTier.toUpperCase()} plan — upgrade required`}
                              </p>
                            </div>
                          </div>

                          <span
                            className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${
                              selected
                                ? "border-[#335CFF] bg-[#335CFF]"
                                : "border-gray-300 bg-white"
                            }`}
                          >
                            {selected ? (
                              <span className="size-2 rounded-full bg-white" />
                            ) : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              /* V-Card Templates Grid (PDF Page 24) */
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-gray-900">
                    V-Card Themes
                  </h2>
                  <p className="text-xs text-gray-500">
                    Choose an available theme for your{" "}
                    <span className="font-medium capitalize text-gray-700">
                      {entitledTier}
                    </span>{" "}
                    plan to update your live card preview immediately.
                    Higher-tier designs remain locked until your account
                    entitlement is upgraded.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {VCARD_THEME_OPTIONS.map((option) => {
                    const allowed = isVCardThemeAllowed(
                      option.id,
                      entitledTier
                    );
                    const selected = vcardTheme === option.id;

                    return (
                      <button
                        key={option.id}
                        type="button"
                        disabled={!allowed}
                        aria-disabled={!allowed}
                        aria-pressed={selected}
                        onClick={() => {
                          if (!allowed) return;
                          setVCardTheme(option.id);
                          setStatusMessage("");
                          setErrorMessage("");
                        }}
                        className={`text-left transition-transform ${
                          allowed
                            ? "cursor-pointer hover:-translate-y-0.5"
                            : "cursor-not-allowed"
                        }`}
                      >
                        <CardThemeMiniThumbnail
                          themeId={option.id}
                          name={initialProfile.card.name}
                          title={initialProfile.card.title}
                          locked={!allowed}
                          selected={selected}
                        />
                        <div className="mt-2 flex items-center justify-between px-1">
                          <div>
                            <p className="text-xs font-semibold text-gray-900">
                              {option.label}
                            </p>
                            <p className="text-[11px] text-gray-500 capitalize">
                              {option.requiredTier} plan
                            </p>
                          </div>
                          {selected ? (
                            <Badge variant="primary" size="sm" className="text-[10px]">
                              Active
                            </Badge>
                          ) : !allowed ? (
                            <Badge variant="default" size="sm" className="text-[10px]">
                              <Lock className="size-2.5" />
                              <span>Locked</span>
                            </Badge>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {errorMessage ? (
              <Alert variant="error" className="mt-5 text-xs">
                {errorMessage}
              </Alert>
            ) : null}

            {statusMessage ? (
              <Alert variant="success" className="mt-5 text-xs">
                {statusMessage}
              </Alert>
            ) : null}

            <div className="mt-6 grid grid-cols-1 gap-3 border-t border-gray-100 pt-5 min-[360px]:grid-cols-2">
              <Button
                type="button"
                variant="outline"
                size="xl"
                disabled={saving || !hasUnsavedChanges}
                onClick={handleDiscard}
              >
                Discard
              </Button>
              <Button
                type="button"
                size="xl"
                loading={saving}
                onClick={() => void handleSave()}
              >
                {saving ? "Saving..." : "Apply Changes"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </MyCardWorkspaceShell>
  );
}
