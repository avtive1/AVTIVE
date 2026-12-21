"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Sparkles } from "lucide-react";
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
  const clientDraft =
    typeof window !== "undefined" ? loadPendingResumeDraft(state.userId) : null;
  const activeDraft = clientDraft ?? state.serverDraft;

  const [selectedTheme, setSelectedTheme] = useState<VCardThemeId>(
    normalizeVCardTheme(activeDraft?.selectedTheme || state.selectedTheme)
  );
  const [saving, setSaving] = useState(false);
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
      location: "",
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

  const handleContinue = async () => {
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
        return;
      }

      router.push(buildDetailsHref());
      router.refresh();
    } catch {
      setErrorMessage("Unable to save your selected card style. Please try again.");
    } finally {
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
    >
      <div className="w-full max-w-[960px]">
        <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-blue-100 bg-blue-50/70 px-3 py-1 text-xs font-medium text-[#335CFF]">
              <Sparkles className="size-3.5" />
              <span>All V1 Card Themes Unlocked in Free Beta</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-gray-900 sm:text-[28px]">
              Pick Your Digital Card Style
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              Choose the layout you like best — you can switch themes anytime
              without losing your profile information.
            </p>
          </div>
          {activeDraft?.fileName ? (
            <Badge variant="success" size="sm" className="self-start sm:self-auto">
              Draft ready: {activeDraft.fileName}
            </Badge>
          ) : null}
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* 2×2 Theme Chooser matching Figma General settings_Vcard (936:33774) */}
          <div className="lg:col-span-7">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {VCARD_THEME_OPTIONS.map((option) => {
                const selected = selectedTheme === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSelectedTheme(option.id)}
                    className={`group rounded-2xl border p-3 text-left transition-all ${
                      selected
                        ? "border-[#335CFF] bg-blue-50/20 ring-2 ring-[#335CFF]/25"
                        : "border-gray-200 bg-white hover:border-gray-300"
                    }`}
                  >
                    <CardThemeMiniThumbnail
                      themeId={option.id}
                      name={previewCard.name}
                      title={previewCard.title}
                      locked={false}
                      selected={selected}
                    />
                    <div className="mt-2.5 flex items-start justify-between gap-2 px-0.5">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-900">
                          {option.label}
                        </p>
                        <p className="mt-0.5 text-xs leading-snug text-gray-500">
                          {option.description}
                        </p>
                      </div>
                      {selected ? (
                        <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-[#335CFF] text-white">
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
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">
                  Live Card Preview
                </p>
                <Badge variant="primary" size="sm">
                  {VCARD_THEME_OPTIONS.find((t) => t.id === selectedTheme)?.label}
                </Badge>
              </div>
              <div className="mx-auto max-w-[320px]">
                <CardLivePreview card={previewCard} />
              </div>
            </div>
          </div>
        </div>

        {errorMessage ? (
          <Alert variant="error" className="mt-5 text-xs">
            {errorMessage}
          </Alert>
        ) : null}

        <div className="mt-6 flex flex-col-reverse gap-3 border-t border-gray-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <Link
            href="/onboarding"
            className="inline-flex h-11 items-center justify-center rounded-lg border border-gray-200 bg-white px-5 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Back to Import Options
          </Link>

          <Button
            type="button"
            disabled={saving}
            onClick={() => void handleContinue()}
            className="h-11 rounded-lg bg-[#335CFF] px-6 text-sm font-semibold text-white hover:bg-[#294EE0]"
          >
            <span>{saving ? "Saving Style..." : "Continue to Add Details"}</span>
            <ArrowRight className="size-4" />
          </Button>
        </div>
      </div>
    </OnboardingShell>
  );
}
