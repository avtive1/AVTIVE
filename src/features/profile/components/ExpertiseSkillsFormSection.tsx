"use client";

import { useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SkillsPicker } from "@/components/ui/skills-picker";
import { Textarea } from "@/components/ui/textarea";
import type {
  ExtractedPortfolioLink,
  ExtractedSkillItem,
} from "@/features/onboarding/onboarding.types";
import { useActionFeedback } from "@/hooks/useActionFeedback";
import { saveExpertiseSkillsAction } from "../profile.actions";
import { PORTFOLIO_PLATFORMS } from "../profile.schemas";
import { MissingFieldBadge } from "./MissingFieldBadge";

export type ExpertiseFormValues = {
  services: string[];
  portfolioLinks: ExtractedPortfolioLink[];
  coverLetter: string;
  skills: ExtractedSkillItem[];
};

type ExpertiseSkillsFormSectionProps = {
  values: ExpertiseFormValues;
  savedValues: ExpertiseFormValues;
  missingSkills?: boolean;
  onChange: (next: ExpertiseFormValues) => void;
  onSaved: (saved: ExpertiseFormValues) => void;
};

/**
 * Profile Settings -> Expertise & Skills matching Avtive.pdf Page 40:
 * Services chips, Portfolio Links, Cover Letter (0/200), and Skills chips.
 */
export function ExpertiseSkillsFormSection({
  values,
  savedValues,
  missingSkills = false,
  onChange,
  onSaved,
}: ExpertiseSkillsFormSectionProps) {
  const showMissingSkillsOrServices =
    missingSkills ||
    (values.skills.length === 0 && values.services.length === 0);
  const [serviceDraft, setServiceDraft] = useState("");
  const formSignature = useMemo(() => JSON.stringify(values), [values]);
  const saveFeedback = useActionFeedback(formSignature);
  const saving = saveFeedback.isPending;
  const [formError, setFormError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const addService = () => {
    const clean = serviceDraft.trim();
    if (!clean || values.services.length >= 12) return;
    if (values.services.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setServiceDraft("");
      return;
    }
    onChange({ ...values, services: [...values.services, clean] });
    setServiceDraft("");
  };

  const handleChipKeyDown = (
    e: KeyboardEvent<HTMLInputElement>,
    handler: () => void
  ) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      handler();
    }
  };

  const addPortfolioRow = () => {
    if (values.portfolioLinks.length >= 10) return;
    onChange({
      ...values,
      portfolioLinks: [
        ...values.portfolioLinks,
        {
          id: `portfolio-${Date.now()}`,
          platform: "behance.net",
          username: "",
        },
      ],
    });
  };

  const handleDiscard = () => {
    saveFeedback.reset();
    onChange(savedValues);
    setFormError("");
    setStatusMessage("Restored last saved expertise and skills.");
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;
    setFormError("");
    setStatusMessage("");
    saveFeedback.start();

    try {
      const cleanedPortfolios = values.portfolioLinks.filter((item) =>
        item.username.trim()
      );
      const result = await saveExpertiseSkillsAction({
        ...values,
        portfolioLinks: cleanedPortfolios,
      });

      if (!result.ok) {
        setFormError(result.formError);
        saveFeedback.fail();
        return;
      }

      const nextSaved = {
        ...values,
        portfolioLinks: result.data?.portfolioLinks ?? cleanedPortfolios,
      };
      onSaved(nextSaved);
      saveFeedback.succeed(JSON.stringify(nextSaved));
      setStatusMessage(result.message);
    } catch {
      setFormError("Network error while saving expertise and skills. Please try again.");
      saveFeedback.fail();
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      <div className="border-b border-gray-100 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold text-gray-900">
            Expertise &amp; Skills
          </h2>
          {showMissingSkillsOrServices ? (
            <MissingFieldBadge label="Add at least 1 skill or service" />
          ) : null}
        </div>
        <p className="text-xs text-gray-500">
          Just a few details to showcase your expertise on your digital card.
        </p>
      </div>

      {/* Services Chips */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label
            htmlFor="add-service-input"
            className="text-xs font-medium text-gray-800"
          >
            Services ({values.services.length}/12)
          </Label>
          <span className="text-[11px] text-gray-400">
            {serviceDraft.length}/60
          </span>
        </div>
        <div className="flex gap-2">
          <Input
            id="add-service-input"
            maxLength={60}
            value={serviceDraft}
            onChange={(e) => setServiceDraft(e.target.value)}
            onKeyDown={(e) => handleChipKeyDown(e, addService)}
            placeholder="Add Services (press Enter)"
            className="h-11 min-w-0 flex-1 rounded-xl border-gray-200 bg-white text-sm"
          />
          <Button
            type="button"
            variant="outline"
            disabled={!serviceDraft.trim() || values.services.length >= 12}
            onMouseDown={(e) => e.preventDefault()}
            onClick={addService}
            className="h-10 min-w-[84px] shrink-0 gap-1.5 rounded-lg border-gray-200 px-4 text-xs font-semibold text-gray-800 hover:bg-gray-50"
          >
            <Plus className="size-3.5" />
            <span>Add</span>
          </Button>
        </div>

        {values.services.length > 0 ? (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {values.services.map((service) => (
              <span
                key={service}
                className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium break-words text-gray-700"
              >
                <span className="break-all sm:break-words">{service}</span>
                <button
                  type="button"
                  aria-label={`Remove service ${service}`}
                  onClick={() =>
                    onChange({
                      ...values,
                      services: values.services.filter((s) => s !== service),
                    })
                  }
                  className="text-gray-400 hover:text-red-600"
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {/* Portfolio Links */}
      <div className="space-y-2.5">
        <Label className="text-xs font-medium text-gray-800">
          Portfolio Links
        </Label>

        {values.portfolioLinks.map((row) => (
          <div
            key={row.id}
            className="flex flex-col gap-2 rounded-xl border border-gray-100 bg-gray-50/50 p-2.5 sm:flex-row sm:items-center sm:border-0 sm:bg-transparent sm:p-0"
          >
            <div className="flex items-center gap-2 sm:contents">
              <select
                aria-label="Portfolio platform"
                value={row.platform}
                onChange={(e) =>
                  onChange({
                    ...values,
                    portfolioLinks: values.portfolioLinks.map((item) =>
                      item.id === row.id
                        ? { ...item, platform: e.target.value }
                        : item
                    ),
                  })
                }
                className="h-10 min-w-0 flex-1 rounded-xl border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-700 outline-none focus:border-[#335CFF] sm:h-11 sm:w-auto sm:flex-none sm:bg-[#F9FAFB]"
              >
                {PORTFOLIO_PLATFORMS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
                {row.platform &&
                !PORTFOLIO_PLATFORMS.some((p) => p.id === row.platform) ? (
                  <option value={row.platform}>{row.platform}</option>
                ) : null}
              </select>
              <button
                type="button"
                aria-label={`Remove portfolio link ${row.username || row.platform}`}
                onClick={() =>
                  onChange({
                    ...values,
                    portfolioLinks: values.portfolioLinks.filter(
                      (item) => item.id !== row.id
                    ),
                  })
                }
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-400 hover:border-red-200 hover:text-red-600 sm:order-3"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
            <Input
              aria-label="Portfolio link URL"
              maxLength={250}
              value={row.username}
              onChange={(e) =>
                onChange({
                  ...values,
                  portfolioLinks: values.portfolioLinks.map((item) =>
                    item.id === row.id
                      ? { ...item, username: e.target.value }
                      : item
                  ),
                })
              }
              placeholder="https://behance.net/your-portfolio"
              className="h-11 min-w-0 flex-1 rounded-xl border-gray-200 bg-white text-sm sm:order-2"
            />
          </div>
        ))}

        {values.portfolioLinks.length < 10 ? (
          <Button
            type="button"
            variant="soft"
            size="md"
            onClick={addPortfolioRow}
            className="w-full text-xs font-semibold"
          >
            <Plus className="size-4" />
            <span>Add Additional Link</span>
          </Button>
        ) : null}
      </div>

      {/* Cover Letter (0/200) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label
            htmlFor="profile-cover-letter"
            className="text-xs font-medium text-gray-800"
          >
            Cover Letter
          </Label>
          <span className="text-[11px] text-gray-400">
            {values.coverLetter.length}/200
          </span>
        </div>
        <Textarea
          id="profile-cover-letter"
          rows={3}
          maxLength={200}
          value={values.coverLetter}
          onChange={(e) =>
            onChange({
              ...values,
              coverLetter: e.target.value.slice(0, 200),
            })
          }
          placeholder="Add your cover letter"
          className="rounded-xl border-gray-200 bg-white text-sm"
        />
      </div>

      {/* Skills Catalogue & Custom Chips */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label
            htmlFor="add-skill-input"
            className="text-xs font-medium text-gray-800"
          >
            Skills ({values.skills.length}/20)
          </Label>
        </div>
        <SkillsPicker
          inputId="add-skill-input"
          skills={values.skills}
          onChange={(nextSkills) => onChange({ ...values, skills: nextSkills })}
          maxSkills={20}
          maxFeatured={5}
        />
      </div>

      {formError ? (
        <Alert variant="error" className="text-xs">
          {formError}
        </Alert>
      ) : null}

      {statusMessage ? (
        <Alert variant="success" className="text-xs">
          {statusMessage}
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-3 border-t border-gray-100 pt-5 min-[360px]:grid-cols-2">
        <Button
          type="button"
          variant="outline"
          size="xl"
          disabled={saving}
          onClick={handleDiscard}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          size="xl"
          loading={saving}
        >
          {saveFeedback.getLabel({
            idle: "Update",
            pending: "Updating...",
            saved: "Updated ✓",
            error: "Try Again",
          })}
        </Button>
      </div>
    </form>
  );
}
