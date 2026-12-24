"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowRight, Check, Loader2, Palette } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CardLivePreview,
  CardThemeMiniThumbnail,
} from "@/features/cards/components/CardLivePreview";
import {
  normalizeVCardTheme,
  VCARD_THEME_OPTIONS,
  type CardPreviewData,
  type VCardThemeId,
} from "@/features/cards/cards.types";
import { DEFAULT_CARD_VISIBILITY } from "@/features/profile/visibility";
import { saveOnboardingStyle } from "../onboarding.actions";
import type { OnboardingProfileState } from "../onboarding.types";
import { loadPendingResumeDraft, savePendingResumeDraft } from "../resume-draft";
import { OnboardingShell } from "./OnboardingShell";

type PickStyleStepProps = {
  state: OnboardingProfileState;
  source?: string;
  nextPath?: string;
};

/**
 * Onboarding Step 2 ("Pick Your Style"): lets the user preview and choose from
 * all 4 unlocked Free-Beta V1 digital card themes with live data from their
 * profile or extracted CV draft before advancing to Step 3 ("Add Details").
 */
export function PickStyleStep({
  state,
  source = "",
  nextPath = "",
}: PickStyleStepProps) {
  const router = useRouter();
  const t = useTranslations("onboarding");
  const tCommon = useTranslations("common");
  const themeGridRef = useRef<HTMLDivElement | null>(null);
  const clientDraft =
    typeof window !== "undefined" ? loadPendingResumeDraft(state.userId) : null;
  const activeDraft = clientDraft ?? state.serverDraft;

  const [selectedTheme, setSelectedTheme] = useState<VCardThemeId>(
    normalizeVCardTheme(activeDraft?.selectedTheme || state.selectedTheme)
  );
  const [saving, setSaving] = useState(false);
  const [goingBack, setGoingBack] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const previewCard = useMemo<CardPreviewData>(() => {
    const p = activeDraft?.parsed;
    const e = activeDraft?.edited;
    return {
      usernameSlug: "",
      isPublic: true,
      isVerified: false,
      name:
        (typeof e?.fullName === "string" && e.fullName.trim()) ||
        p?.fullName ||
        state.fullName,
      title:
        (typeof e?.jobTitle === "string" && e.jobTitle.trim()) ||
        p?.jobTitle ||
        state.title ||
        "Your Role / Title",
      organization:
        (typeof e?.organization === "string" && e.organization.trim()) ||
        p?.organization ||
        state.organization ||
        "Your Organization",
      location:
        (typeof e?.location === "string" && e.location.trim()) ||
        p?.location ||
        "",
      about:
        (typeof e?.about === "string" && e.about.trim()) ||
        p?.about ||
        state.about ||
        "Your short bio and networking summary will appear here.",
      avatarUrl: state.avatarUrl,
      coverUrl: null,
      vcardTheme: selectedTheme,
      visibilityConfig: DEFAULT_CARD_VISIBILITY,
      recommendations: [],
      contact: {
        email:
          (typeof e?.email === "string" && e.email.trim()) ||
          p?.email ||
          state.contactEmail ||
          state.email,
        countryCode: p?.countryCode || state.countryCode || "+1",
        phone:
          (typeof e?.phone === "string" && e.phone.trim()) ||
          p?.phone ||
          state.phone ||
          "",
        address: "",
        website:
          (typeof e?.websiteUrl === "string" && e.websiteUrl.trim()) ||
          p?.websiteUrl ||
          state.websiteUrl ||
          "",
        additionalEmails: [],
        additionalPhones: [],
      },
      socialLinks:
        (p?.socialLinks?.length ? p.socialLinks : state.socialLinks) ?? [],
      expertise: {
        services: (p?.services?.length ? p.services : state.services) ?? [],
        skills: (p?.skills?.length ? p.skills : state.skills) ?? [],
        portfolioLinks:
          (p?.portfolioLinks?.length
            ? p.portfolioLinks
            : state.portfolioLinks) ?? [],
        coverLetter: "",
      },
    };
  }, [activeDraft, selectedTheme, state]);

  const buildDetailsHref = () => {
    const params = new URLSearchParams();
    if (source) params.set("source", source);
    if (nextPath) params.set("next", nextPath);
    const qs = params.toString();
    return qs ? `/onboarding/details?${qs}` : "/onboarding/details";
  };

  const handleBack = () => {
    if (saving || goingBack) return;
    setGoingBack(true);
    router.push("/onboarding");
    window.setTimeout(() => setGoingBack(false), 3000);
  };

  const handleContinue = async () => {
    if (saving || goingBack) return;
    setSaving(true);
    setErrorMessage("");
    try {
      if (activeDraft) {
        savePendingResumeDraft({
          ...activeDraft,
          selectedTheme,
          updatedAt: new Date().toISOString(),
        });
      }

      const res = await saveOnboardingStyle(selectedTheme);
      if (!res.ok) {
        setErrorMessage(res.formError);
        setSaving(false);
        return;
      }

      router.push(buildDetailsHref());
      router.refresh();
      window.setTimeout(() => setSaving(false), 4000);
    } catch {
      setErrorMessage("Unable to save your selected card style. Please try again.");
      setSaving(false);
    }
  };

  return (
    <OnboardingShell
      currentStep={2}
      initial={state.initial}
      fullName={state.fullName}
      avatarUrl={state.avatarUrl}
      backFallbackHref="/onboarding"
      navigating={saving || goingBack}
      completedSteps={{
        1: Boolean(activeDraft?.fileName || state.linkedinUrl.trim()),
        2: Boolean(activeDraft?.selectedTheme || state.selectedTheme),
        3: Boolean(state.title.trim() && state.organization.trim()),
      }}
      source={source}
      nextPath={nextPath}
    >
      <div className="w-full max-w-[1040px]">
        <div className="mb-4 flex flex-col gap-1.5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-gray-900 sm:text-[26px]">
              {t("pickStyleTitle")}
            </h1>
            <p className="mt-0.5 text-sm text-gray-500">
              {t("pickStyleSubtitle")}
            </p>
          </div>
          {activeDraft?.fileName ? (
            <Badge variant="success" size="sm" className="self-start sm:self-auto">
              {activeDraft.fileName}
            </Badge>
          ) : null}
        </div>

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          {/* 2×2 Theme Chooser */}
          <div ref={themeGridRef} id="style-theme-chooser" className="lg:col-span-7">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {VCARD_THEME_OPTIONS.map((option) => {
                const selected = selectedTheme === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSelectedTheme(option.id)}
                    className={`group rounded-2xl border p-2.5 text-left transition-all ${
                      selected
                        ? "border-[#335CFF] bg-blue-50/20 ring-2 ring-[#335CFF]/25"
                        : "border-gray-200 bg-white hover:border-gray-300"
                    }`}
                  >
                    <CardThemeMiniThumbnail
                      themeId={option.id}
                      name={previewCard.name}
                      title={previewCard.title}
                      organization={previewCard.organization}
                      avatarUrl={previewCard.avatarUrl}
                      locked={false}
                      selected={selected}
                    />
                    <div className="mt-2 flex items-center justify-between gap-2 px-0.5">
                      <p className="text-sm font-semibold text-gray-900">
                        {option.label}
                      </p>
                      {selected ? (
                        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#335CFF] text-white">
                          <Check className="size-3.5" />
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Card Preview */}
          <div className="lg:col-span-5 lg:sticky lg:top-6">
            <div className="rounded-2xl border border-gray-200 bg-white p-3.5 shadow-2xs">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
                  {t("liveCardPreview")}
                </p>
                <div className="flex items-center gap-1.5">
                  <Badge variant="primary" size="sm">
                    {VCARD_THEME_OPTIONS.find((t) => t.id === selectedTheme)?.label}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => {
                      themeGridRef.current?.scrollIntoView({
                        behavior: "smooth",
                        block: "center",
                      });
                      const firstBtn =
                        themeGridRef.current?.querySelector<HTMLButtonElement>("button");
                      firstBtn?.focus();
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 text-[11px] font-medium text-gray-700 transition-colors hover:bg-gray-50 hover:text-gray-900"
                  >
                    <Palette className="size-3 text-[#335CFF]" />
                    <span>{t("changeStyle")}</span>
                  </button>
                </div>
              </div>
              <div className="mx-auto max-w-[310px]">
                <CardLivePreview card={previewCard} />
              </div>
            </div>
          </div>
        </div>

        {errorMessage ? (
          <Alert variant="error" className="mt-4 text-xs">
            {errorMessage}
          </Alert>
        ) : null}

        <div className="mt-5 flex flex-col-reverse gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <Button
            type="button"
            variant="outline"
            disabled={saving || goingBack}
            onClick={handleBack}
            className="h-11 gap-2 rounded-lg border-gray-200 bg-white px-5 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            {goingBack ? (
              <>
                <Loader2 className="size-4 animate-spin text-[#335CFF]" />
                <span>{tCommon("loading")}</span>
              </>
            ) : (
              <span>{tCommon("back")}</span>
            )}
          </Button>

          <Button
            type="button"
            disabled={saving || goingBack}
            onClick={() => void handleContinue()}
            className="h-11 gap-2 rounded-lg bg-[#335CFF] px-6 text-sm font-semibold text-white hover:bg-[#294EE0]"
          >
            {saving ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                <span>{tCommon("saving")}</span>
              </>
            ) : (
              <>
                <span>{t("continueToDetails")}</span>
                <ArrowRight className="size-4" />
              </>
            )}
          </Button>
        </div>
      </div>
    </OnboardingShell>
  );
}
