"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { LOCALE_COOKIE_NAME, resolveUiLocale } from "@/i18n/config";
import { useActionFeedback } from "@/hooks/useActionFeedback";
import {
  Crown,
  Diamond,
  Globe,
  Lock,
  Smartphone,
  Sparkles,
  Star,
  WalletCards,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LanguageCombobox } from "@/components/ui/language-combobox";
import { MyCardWorkspaceShell } from "@/features/profile/components/MyCardWorkspaceShell";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import { saveGeneralSettingsAction } from "../cards.actions";
import { normalizeLanguageCode } from "../cards.schemas";
import {
  isTierAllowed,
  isVCardThemeAllowed,
  SUBSCRIPTION_TIERS,
  V1_FREE_BETA_ENABLED,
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
  const router = useRouter();
  const t = useTranslations("settings");
  const tCommon = useTranslations("common");
  const [section, setSection] = useState<GeneralMenuSection>("subscription");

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

  const formSignature = useMemo(
    () =>
      JSON.stringify({
        language,
        subscriptionTheme,
        vcardTheme,
      }),
    [language, subscriptionTheme, vcardTheme]
  );
  const saveFeedback = useActionFeedback(formSignature);
  const saving = saveFeedback.isPending;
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

  const entitledTier = initialProfile.entitledTier;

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
    saveFeedback.reset();
    setLanguage(savedState.language);
    setSubscriptionTheme(savedState.subscriptionTheme);
    setVCardTheme(savedState.vcardTheme);
    setErrorMessage("");
    setStatusMessage(t("discardedNotice"));
  };

  const handleSave = async () => {
    if (saving) return;
    saveFeedback.start();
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
        saveFeedback.fail();
        return;
      }

      const uiLocale = resolveUiLocale(result.saved.language);
      try {
        document.cookie = `${LOCALE_COOKIE_NAME}=${encodeURIComponent(uiLocale)}; Path=/; Max-Age=31536000; SameSite=Lax`;
        window.localStorage.setItem("avtive_ui_language", result.saved.language);
      } catch {
        // Ignore storage errors
      }
      setSavedState(result.saved);
      saveFeedback.succeed(
        JSON.stringify({
          language: result.saved.language,
          subscriptionTheme: result.saved.subscriptionTheme,
          vcardTheme: result.saved.vcardTheme,
        })
      );
      setStatusMessage(t("savedSuccess"));
      router.refresh();
    } catch {
      setErrorMessage("Network error while saving settings. Please try again.");
      saveFeedback.fail();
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
              {t("selectMenu")}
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
                <span className="truncate">{t("subscriptionTheme")}</span>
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
                <span className="truncate">{t("vCard")}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Center Editor Panel */}
        <div className="min-w-0 md:col-span-8">
          <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs sm:p-6">
            {section === "subscription" ? (
              <div className="space-y-6">
                {/* Searchable Standardized ISO 639-1 Language Selector */}
                <div className="space-y-2">
                  <label
                    htmlFor="language-selector-trigger"
                    className="block text-sm font-medium text-gray-900"
                  >
                    {t("languageLabel")} <span className="text-[#335CFF]">*</span>
                  </label>

                  <LanguageCombobox
                    id="language-selector-trigger"
                    value={language}
                    onChange={(nextCode) => setLanguage(nextCode)}
                    disabled={saving}
                    onlyTranslated
                  />

                  <p className="flex items-center gap-1.5 text-[11px] text-gray-500">
                    <Globe className="size-3 shrink-0 text-gray-400" />
                    <span>{t("languageHint")}</span>
                  </p>
                </div>

                {/* Subscription Theme Selection (Page 11) */}
                <div className="space-y-3 border-t border-gray-100 pt-5">
                  <div>
                    <h2 className="text-base font-semibold text-gray-900">
                      Subscription Theme
                    </h2>
                    <p className="text-xs text-gray-500">
                      {V1_FREE_BETA_ENABLED ? (
                        <>
                          Pick any theme to personalize your experience —{" "}
                          <span className="font-semibold text-[#335CFF]">
                            all V1 themes are unlocked in Free Beta
                          </span>
                          .
                        </>
                      ) : (
                        <>
                          Pick theme to personalize experience. Active plan:{" "}
                          <span className="font-semibold text-gray-800 uppercase">
                            {entitledTier}
                          </span>
                          .
                        </>
                      )}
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
                    {V1_FREE_BETA_ENABLED ? (
                      <>
                        Choose any V1 card design to update your live card
                        preview immediately —{" "}
                        <span className="font-medium text-[#335CFF]">
                          all themes are included free during Beta
                        </span>
                        .
                      </>
                    ) : (
                      <>
                        Choose an available theme for your{" "}
                        <span className="font-medium capitalize text-gray-700">
                          {entitledTier}
                        </span>{" "}
                        plan to update your live card preview immediately.
                      </>
                    )}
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
                          organization={initialProfile.card.organization}
                          avatarUrl={initialProfile.card.avatarUrl}
                          locked={!allowed}
                          selected={selected}
                        />
                        <div className="mt-2 flex items-center justify-between px-1">
                          <div>
                            <p className="text-xs font-semibold text-gray-900">
                              {option.label}
                            </p>
                            <p className="text-[11px] text-gray-500 capitalize">
                              {V1_FREE_BETA_ENABLED
                                ? "Included in Free Beta"
                                : `${option.requiredTier} plan`}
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
                {tCommon("discard")}
              </Button>
              <Button
                type="button"
                size="xl"
                loading={saving}
                onClick={() => void handleSave()}
              >
                {saveFeedback.getLabel({
                  idle: tCommon("applyChanges"),
                  pending: "Applying...",
                  saved: "Applied ✓",
                  error: "Try Again",
                })}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </MyCardWorkspaceShell>
  );
}
