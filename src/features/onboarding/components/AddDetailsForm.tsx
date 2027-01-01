"use client";

import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/ui/phone-input";
import { SkillsPicker } from "@/components/ui/skills-picker";
import { sanitizeRedirectPath } from "@/features/auth/auth.schemas";
import type { AccountType } from "@/features/auth/auth.types";
import { saveReviewedOnboardingDetails } from "../onboarding.actions";
import { reviewedOnboardingSchema } from "../onboarding.schemas";
import type {
  ExtractedPortfolioLink,
  ExtractedSkillItem,
  ExtractedSocialLink,
  PendingResumeDraft,
} from "../onboarding.types";
import {
  clearPendingResumeDraft,
  loadPendingResumeDraft,
  savePendingResumeDraft,
  subscribePendingResumeDraft,
} from "../resume-draft";
import { OnboardingShell } from "./OnboardingShell";

type AddDetailsFormProps = {
  userId: string;
  fullName: string;
  initialEmail: string;
  accountType?: AccountType;
  teamPromptCompleted?: boolean;
  initial: string;
  avatarUrl?: string | null;
  initialTitle?: string;
  initialOrganization?: string;
  initialLocation?: string;
  initialAbout?: string;
  initialCountryCode?: string;
  initialPhone?: string;
  initialWebsite?: string;
  initialSkills?: ExtractedSkillItem[];
  initialServices?: string[];
  initialSocialLinks?: ExtractedSocialLink[];
  initialPortfolioLinks?: ExtractedPortfolioLink[];
  linkedinUrl?: string;
  serverDraft?: PendingResumeDraft | null;
  source?: string;
  nextPath?: string;
};

type SkillsEditorProps = {
  skills: ExtractedSkillItem[];
  setSkills: React.Dispatch<React.SetStateAction<ExtractedSkillItem[]>>;
  fromResume: boolean;
};

function OnboardingSkillsEditor({
  skills,
  setSkills,
  fromResume,
}: SkillsEditorProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label
          htmlFor="onboarding-add-skill"
          className="text-xs font-medium text-gray-700"
        >
          Skills ({skills.length}/20)
        </Label>
        <span className="text-[11px] text-gray-400">
          {fromResume
            ? "Review, edit, or choose from suggestions"
            : "Search suggestions or add custom skills"}
        </span>
      </div>

      <SkillsPicker
        inputId="onboarding-add-skill"
        skills={skills}
        onChange={(next) => setSkills(next)}
        maxSkills={20}
        maxFeatured={5}
        allowInlineEdit
        compact
      />
    </div>
  );
}

type ReviewedSectionProps = {
  draft: PendingResumeDraft;
  onDiscard: () => void;
  reviewedFullName: string;
  setReviewedFullName: (v: string) => void;
  reviewedEmail: string;
  setReviewedEmail: (v: string) => void;
  reviewedCountryCode: string;
  setReviewedCountryCode: (v: string) => void;
  reviewedPhone: string;
  setReviewedPhone: (v: string) => void;
  phoneError?: string;
  reviewedLocation: string;
  setReviewedLocation: (v: string) => void;
  locationError?: string;
  reviewedWebsite: string;
  setReviewedWebsite: (v: string) => void;
  reviewedAbout: string;
  setReviewedAbout: (v: string) => void;
  reviewedSkills: ExtractedSkillItem[];
  setReviewedSkills: React.Dispatch<React.SetStateAction<ExtractedSkillItem[]>>;
  reviewedServices: string[];
  setReviewedServices: React.Dispatch<React.SetStateAction<string[]>>;
  reviewedSocialLinks: ExtractedSocialLink[];
  setReviewedSocialLinks: React.Dispatch<
    React.SetStateAction<ExtractedSocialLink[]>
  >;
  reviewedPortfolioLinks: ExtractedPortfolioLink[];
  setReviewedPortfolioLinks: React.Dispatch<
    React.SetStateAction<ExtractedPortfolioLink[]>
  >;
};

function ReviewedSectionPanel({
  draft,
  onDiscard,
  reviewedFullName,
  setReviewedFullName,
  reviewedEmail,
  setReviewedEmail,
  reviewedCountryCode,
  setReviewedCountryCode,
  reviewedPhone,
  setReviewedPhone,
  phoneError,
  reviewedLocation,
  setReviewedLocation,
  locationError,
  reviewedWebsite,
  setReviewedWebsite,
  reviewedAbout,
  setReviewedAbout,
  reviewedSkills,
  setReviewedSkills,
  reviewedServices,
  setReviewedServices,
  reviewedSocialLinks,
  setReviewedSocialLinks,
  reviewedPortfolioLinks,
  setReviewedPortfolioLinks,
}: ReviewedSectionProps) {
  const [newService, setNewService] = useState("");
  const [serviceError, setServiceError] = useState("");

  const handleAddService = () => {
    setServiceError("");
    const cleaned = newService.trim().replace(/\s+/g, " ");
    if (!cleaned) return;
    if (cleaned.length > 60) {
      setServiceError("Service name must be 60 characters or fewer.");
      return;
    }
    if (reviewedServices.length >= 12) {
      setServiceError("You can add up to 12 services.");
      return;
    }
    if (
      reviewedServices.some(
        (item) => item.trim().toLowerCase() === cleaned.toLowerCase()
      )
    ) {
      setServiceError(`"${cleaned}" is already listed.`);
      return;
    }
    setReviewedServices((prev) => [...prev, cleaned]);
    setNewService("");
  };

  return (
    <section
      aria-label="Review extracted resume details"
      className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
        <div className="flex items-center gap-2">
          <FileText className="size-4 text-[#335CFF]" />
          <div>
            <h2 className="text-sm font-semibold text-gray-900">
              Review Extracted Resume Details
            </h2>
            <p className="text-xs text-gray-500">
              From <span className="font-medium">{draft.fileName}</span>. Edit,
              add, or remove fields before saving.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/onboarding/resume"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw className="size-3.5" />
            <span>Replace Resume</span>
          </Link>
          <Button
            type="button"
            variant="outline"
            onClick={onDiscard}
            className="h-9 gap-1.5 rounded-lg border-gray-200 px-3 text-xs font-semibold text-gray-600 hover:text-red-600"
          >
            <Trash2 className="size-3.5" />
            <span>Discard</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <Label
              htmlFor="reviewed-full-name"
              className="text-xs font-medium text-gray-700"
            >
              Full Name
            </Label>
            <div className="flex items-center gap-1.5">
              {draft.parsed.fullName ? (
                reviewedFullName.trim() !== draft.parsed.fullName.trim() ? (
                  <Badge variant="primary" size="sm" className="text-[10px]">
                    Edited
                  </Badge>
                ) : (
                  <Badge variant="success" size="sm" className="text-[10px]">
                    Extracted
                  </Badge>
                )
              ) : !reviewedFullName.trim() ? (
                <Badge variant="warning" size="sm" className="text-[10px]">
                  Missing
                </Badge>
              ) : null}
              <span className="text-[11px] text-gray-400">
                {reviewedFullName.length}/100
              </span>
            </div>
          </div>
          <Input
            id="reviewed-full-name"
            maxLength={100}
            value={reviewedFullName}
            onChange={(e) => setReviewedFullName(e.target.value)}
            placeholder="Full name"
            className="h-10 rounded-lg border-gray-200 bg-white text-sm"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <Label
              htmlFor="reviewed-email"
              className="text-xs font-medium text-gray-700"
            >
              Contact Email
            </Label>
            {draft.parsed.email ? (
              reviewedEmail.trim() !== draft.parsed.email.trim() ? (
                <Badge variant="primary" size="sm" className="text-[10px]">
                  Edited
                </Badge>
              ) : (
                <Badge variant="success" size="sm" className="text-[10px]">
                  Extracted
                </Badge>
              )
            ) : !reviewedEmail.trim() ? (
              <Badge variant="warning" size="sm" className="text-[10px]">
                Missing
              </Badge>
            ) : null}
          </div>
          <Input
            id="reviewed-email"
            type="email"
            maxLength={160}
            value={reviewedEmail}
            onChange={(e) => setReviewedEmail(e.target.value)}
            placeholder="Work email"
            className="h-10 rounded-lg border-gray-200 bg-white text-sm"
          />
        </div>

        <div className="space-y-1">
          <Label
            htmlFor="reviewed-phone"
            className="text-xs font-medium text-gray-700"
          >
            Phone Number
          </Label>
          <PhoneInput
            id="reviewed-phone"
            size="md"
            countryCode={reviewedCountryCode || "+1"}
            phone={reviewedPhone}
            error={phoneError}
            onChange={({ countryCode, phone }) => {
              setReviewedCountryCode(countryCode);
              setReviewedPhone(phone);
            }}
            placeholder="Phone number"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <Label
              htmlFor="reviewed-location"
              className="text-xs font-medium text-gray-700"
            >
              Location
            </Label>
            {draft.parsed.location ? (
              reviewedLocation.trim() !== draft.parsed.location.trim() ? (
                <Badge variant="primary" size="sm" className="text-[10px]">
                  Edited
                </Badge>
              ) : (
                <Badge variant="success" size="sm" className="text-[10px]">
                  Extracted
                </Badge>
              )
            ) : !reviewedLocation.trim() ? (
              <Badge variant="warning" size="sm" className="text-[10px]">
                Missing
              </Badge>
            ) : null}
          </div>
          <Input
            id="reviewed-location"
            maxLength={120}
            value={reviewedLocation}
            onChange={(e) => setReviewedLocation(e.target.value)}
            placeholder="City, Country"
            aria-invalid={Boolean(locationError)}
            className="h-10 rounded-lg border-gray-200 bg-white text-sm"
          />
          {locationError ? (
            <p role="alert" className="text-xs font-medium text-red-600">
              {locationError}
            </p>
          ) : null}
        </div>

        <div className="space-y-1 sm:col-span-2">
          <Label
            htmlFor="reviewed-website"
            className="text-xs font-medium text-gray-700"
          >
            Website
          </Label>
          <Input
            id="reviewed-website"
            maxLength={250}
            value={reviewedWebsite}
            onChange={(e) => setReviewedWebsite(e.target.value)}
            placeholder="https://company.com"
            className="h-10 rounded-lg border-gray-200 bg-white text-sm"
          />
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <Label
            htmlFor="reviewed-about"
            className="text-xs font-medium text-gray-700"
          >
            About / Professional Summary
          </Label>
          <span className="text-[11px] text-gray-400">
            {reviewedAbout.length}/200
          </span>
        </div>
        <textarea
          id="reviewed-about"
          rows={3}
          maxLength={200}
          value={reviewedAbout}
          onChange={(e) => setReviewedAbout(e.target.value)}
          placeholder="Short professional bio"
          className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-[#335CFF]"
        />
      </div>

      <OnboardingSkillsEditor
        skills={reviewedSkills}
        setSkills={setReviewedSkills}
        fromResume
      />

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label
            htmlFor="onboarding-add-service"
            className="text-xs font-medium text-gray-700"
          >
            Services ({reviewedServices.length}/12)
          </Label>
        </div>
        <div className="flex gap-2">
          <Input
            id="onboarding-add-service"
            value={newService}
            maxLength={60}
            onChange={(e) => {
              setNewService(e.target.value);
              if (serviceError) setServiceError("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddService();
              }
            }}
            placeholder="Add a service you offer (optional)"
            className="h-10 flex-1 rounded-lg border-gray-200 bg-white text-sm"
          />
          <Button
            type="button"
            variant="outline"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleAddService}
            disabled={!newService.trim() || reviewedServices.length >= 12}
            className="h-10 min-w-[84px] shrink-0 gap-1.5 rounded-lg border-gray-200 px-4 text-xs font-semibold text-gray-800 hover:bg-gray-50"
          >
            <Plus className="size-3.5" />
            <span>Add</span>
          </Button>
        </div>
        {serviceError ? (
          <p role="alert" className="text-xs font-medium text-red-600">
            {serviceError}
          </p>
        ) : null}
        {reviewedServices.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {reviewedServices.map((service) => (
              <span
                key={service}
                className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-xs text-[#335CFF]"
              >
                <span>{service}</span>
                <button
                  type="button"
                  aria-label={`Remove service ${service}`}
                  onClick={() =>
                    setReviewedServices((prev) =>
                      prev.filter((item) => item !== service)
                    )
                  }
                  className="text-[#335CFF]/70 hover:text-red-600"
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {reviewedSocialLinks.length > 0 ? (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-gray-700">Social Links</p>
          <div className="space-y-1.5">
            {reviewedSocialLinks.map((link) => (
              <div
                key={link.platform}
                className="flex items-center gap-2 rounded-lg border border-gray-100 bg-gray-50 px-2.5 py-1.5 text-xs"
              >
                <span className="w-20 shrink-0 font-semibold uppercase text-gray-700">
                  {link.platform}
                </span>
                <Input
                  aria-label={`Edit ${link.platform} URL`}
                  maxLength={250}
                  value={link.username}
                  onChange={(e) =>
                    setReviewedSocialLinks((prev) =>
                      prev.map((item) =>
                        item.platform === link.platform
                          ? { ...item, username: e.target.value }
                          : item
                      )
                    )
                  }
                  className="h-8 flex-1 rounded-md border-gray-200 bg-white text-xs"
                />
                <button
                  type="button"
                  aria-label={`Remove ${link.platform} link`}
                  onClick={() =>
                    setReviewedSocialLinks((prev) =>
                      prev.filter((item) => item.platform !== link.platform)
                    )
                  }
                  className="text-gray-400 hover:text-red-600"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {reviewedPortfolioLinks.length > 0 ? (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-gray-700">Portfolio Links</p>
          <div className="space-y-1.5">
            {reviewedPortfolioLinks.map((link) => (
              <div
                key={link.id}
                className="flex items-center gap-2 rounded-lg border border-gray-100 bg-gray-50 px-2.5 py-1.5 text-xs"
              >
                <Input
                  aria-label={`Edit portfolio link ${link.platform}`}
                  maxLength={250}
                  value={link.username}
                  onChange={(e) =>
                    setReviewedPortfolioLinks((prev) =>
                      prev.map((item) =>
                        item.id === link.id
                          ? { ...item, username: e.target.value }
                          : item
                      )
                    )
                  }
                  className="h-8 flex-1 rounded-md border-gray-200 bg-white text-xs"
                />
                <button
                  type="button"
                  aria-label={`Remove portfolio link ${link.username}`}
                  onClick={() =>
                    setReviewedPortfolioLinks((prev) =>
                      prev.filter((item) => item.id !== link.id)
                    )
                  }
                  className="text-gray-400 hover:text-red-600"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}

/**
 * Step 3 onboarding work details form matching Avtive.pdf Page 7 ("Where do you work?")
 * with an explicit review-before-save panel for parsed resume fields and full manual skills management.
 */
export function AddDetailsForm({
  userId,
  fullName: initialFullName,
  initialEmail,
  accountType = "self",
  teamPromptCompleted = false,
  initial,
  avatarUrl,
  initialTitle = "",
  initialOrganization = "",
  initialLocation = "",
  initialAbout = "",
  initialCountryCode = "+1",
  initialPhone = "",
  initialWebsite = "",
  initialSkills = [],
  initialServices = [],
  initialSocialLinks = [],
  initialPortfolioLinks = [],
  linkedinUrl = "",
  serverDraft = null,
  source = "",
  nextPath = "",
}: AddDetailsFormProps) {
  // Keep unused props accepted for backward-compatible server page wiring
  void accountType;
  void teamPromptCompleted;
  const router = useRouter();
  const [serverDraftDismissed, setServerDraftDismissed] = useState(false);
  const clientDraft = useSyncExternalStore(
    subscribePendingResumeDraft,
    () => loadPendingResumeDraft(userId),
    () => null
  );
  const draft = clientDraft ?? (serverDraftDismissed ? null : serverDraft);
  const hasResumeDraft = Boolean(draft && draft.fileName);

  const edited = draft?.edited;
  const preferResume = source === "resume" || hasResumeDraft;

  const [titleInput, setTitleInput] = useState<string | null>(
    typeof edited?.jobTitle === "string" ? edited.jobTitle : null
  );
  const [organizationInput, setOrganizationInput] = useState<string | null>(
    typeof edited?.organization === "string" ? edited.organization : null
  );

  const effectiveTitle =
    titleInput !== null
      ? titleInput
      : preferResume
        ? draft?.parsed.jobTitle || initialTitle || ""
        : initialTitle || draft?.parsed.jobTitle || "";
  const effectiveOrganization =
    organizationInput !== null
      ? organizationInput
      : preferResume
        ? draft?.parsed.organization || initialOrganization || ""
        : initialOrganization || draft?.parsed.organization || "";

  const draftKey = draft?.createdAt ?? "";
  const [editsKey, setEditsKey] = useState<string>(draftKey);
  const [reviewedFullName, setReviewedFullName] = useState(
    (typeof edited?.fullName === "string" ? edited.fullName : "") ||
      draft?.parsed.fullName ||
      initialFullName
  );
  const [reviewedEmail, setReviewedEmail] = useState(
    (typeof edited?.email === "string" ? edited.email : "") ||
      draft?.parsed.email ||
      initialEmail ||
      ""
  );
  const [reviewedCountryCode, setReviewedCountryCode] = useState(
    (typeof edited?.countryCode === "string" ? edited.countryCode : "") ||
      draft?.parsed.countryCode ||
      initialCountryCode ||
      "+1"
  );
  const [reviewedPhone, setReviewedPhone] = useState(
    (typeof edited?.phone === "string" ? edited.phone : "") ||
      draft?.parsed.phone ||
      initialPhone ||
      ""
  );
  const [reviewedLocation, setReviewedLocation] = useState(
    (typeof edited?.location === "string" ? edited.location : "") ||
      draft?.parsed.location ||
      initialLocation ||
      ""
  );
  const [reviewedWebsite, setReviewedWebsite] = useState(
    (typeof edited?.websiteUrl === "string" ? edited.websiteUrl : "") ||
      draft?.parsed.websiteUrl ||
      initialWebsite ||
      ""
  );
  const [reviewedAbout, setReviewedAbout] = useState(
    (typeof edited?.about === "string" ? edited.about : "") ||
      draft?.parsed.about ||
      initialAbout ||
      ""
  );
  const [reviewedSkills, setReviewedSkills] = useState<ExtractedSkillItem[]>(
    Array.isArray(edited?.skills)
      ? edited.skills
      : draft?.parsed.skills?.length
        ? draft.parsed.skills
        : initialSkills
  );
  const [reviewedServices, setReviewedServices] = useState<string[]>(
    Array.isArray(edited?.services)
      ? edited.services
      : draft?.parsed.services?.length
        ? draft.parsed.services
        : initialServices
  );
  const [reviewedSocialLinks, setReviewedSocialLinks] = useState<
    ExtractedSocialLink[]
  >(
    Array.isArray(edited?.socialLinks)
      ? edited.socialLinks
      : draft?.parsed.socialLinks?.length
        ? draft.parsed.socialLinks
        : initialSocialLinks
  );
  const [reviewedPortfolioLinks, setReviewedPortfolioLinks] = useState<
    ExtractedPortfolioLink[]
  >(
    Array.isArray(edited?.portfolioLinks)
      ? edited.portfolioLinks
      : draft?.parsed.portfolioLinks?.length
        ? draft.parsed.portfolioLinks
        : initialPortfolioLinks
  );

  if (draft && editsKey !== draftKey) {
    setEditsKey(draftKey);
    const e = draft.edited;
    setTitleInput(typeof e?.jobTitle === "string" ? e.jobTitle : null);
    setOrganizationInput(
      typeof e?.organization === "string" ? e.organization : null
    );
    setReviewedFullName(
      (typeof e?.fullName === "string" ? e.fullName : "") ||
        draft.parsed.fullName ||
        initialFullName
    );
    setReviewedEmail(
      (typeof e?.email === "string" ? e.email : "") ||
        draft.parsed.email ||
        initialEmail ||
        ""
    );
    setReviewedCountryCode(
      (typeof e?.countryCode === "string" ? e.countryCode : "") ||
        draft.parsed.countryCode ||
        initialCountryCode ||
        "+1"
    );
    setReviewedPhone(
      (typeof e?.phone === "string" ? e.phone : "") ||
        draft.parsed.phone ||
        initialPhone
    );
    setReviewedLocation(
      (typeof e?.location === "string" ? e.location : "") ||
        draft.parsed.location ||
        initialLocation ||
        ""
    );
    setReviewedWebsite(
      (typeof e?.websiteUrl === "string" ? e.websiteUrl : "") ||
        draft.parsed.websiteUrl ||
        initialWebsite
    );
    setReviewedAbout(
      (typeof e?.about === "string" ? e.about : "") ||
        draft.parsed.about ||
        initialAbout
    );
    setReviewedSkills(
      Array.isArray(e?.skills) ? e.skills : draft.parsed.skills
    );
    setReviewedServices(
      Array.isArray(e?.services) ? e.services : draft.parsed.services
    );
    setReviewedSocialLinks(
      Array.isArray(e?.socialLinks) ? e.socialLinks : draft.parsed.socialLinks
    );
    setReviewedPortfolioLinks(
      Array.isArray(e?.portfolioLinks)
        ? e.portfolioLinks
        : draft.parsed.portfolioLinks
    );
  }

  // Persist reviewed edits to user-scoped sessionStorage + DB draft so refresh/navigation never loses work
  useEffect(() => {
    const timer = setTimeout(() => {
      const editedSnapshot = {
        fullName: reviewedFullName,
        jobTitle: effectiveTitle,
        organization: effectiveOrganization,
        email: reviewedEmail,
        countryCode: reviewedCountryCode,
        phone: reviewedPhone,
        websiteUrl: reviewedWebsite,
        about: reviewedAbout,
        location: reviewedLocation,
        skills: reviewedSkills,
        services: reviewedServices,
        socialLinks: reviewedSocialLinks,
        portfolioLinks: reviewedPortfolioLinks,
        experienceHighlights:
          (Array.isArray(draft?.edited?.experienceHighlights)
            ? draft.edited.experienceHighlights
            : draft?.parsed.experienceHighlights) ?? [],
        educationHighlights:
          (Array.isArray(draft?.edited?.educationHighlights)
            ? draft.edited.educationHighlights
            : draft?.parsed.educationHighlights) ?? [],
      };

      if (draft) {
        savePendingResumeDraft({
          ...draft,
          edited: editedSnapshot,
          updatedAt: new Date().toISOString(),
        });
      }

      if (
        effectiveTitle.trim() ||
        effectiveOrganization.trim() ||
        reviewedPhone.trim() ||
        reviewedLocation.trim() ||
        reviewedAbout.trim() ||
        reviewedSkills.length > 0
      ) {
        void fetch("/api/onboarding/draft", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            source: hasResumeDraft
              ? "resume"
              : source === "linkedin"
                ? "linkedin"
                : "manual",
            editedFields: editedSnapshot,
          }),
        }).catch(() => {});
      }
    }, 650);

    return () => clearTimeout(timer);
  }, [
    draft,
    hasResumeDraft,
    source,
    reviewedFullName,
    effectiveTitle,
    effectiveOrganization,
    reviewedEmail,
    reviewedCountryCode,
    reviewedPhone,
    reviewedLocation,
    reviewedWebsite,
    reviewedAbout,
    reviewedSkills,
    reviewedServices,
    reviewedSocialLinks,
    reviewedPortfolioLinks,
  ]);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);
  const [goingBack, setGoingBack] = useState(false);

  const handleDiscardDraft = () => {
    setServerDraftDismissed(true);
    clearPendingResumeDraft(userId);
    setTitleInput(initialTitle);
    setOrganizationInput(initialOrganization);
    setReviewedFullName(initialFullName);
    setReviewedEmail(initialEmail);
    setReviewedCountryCode(initialCountryCode);
    setReviewedPhone(initialPhone);
    setReviewedLocation(initialLocation);
    setReviewedWebsite(initialWebsite);
    setReviewedAbout(initialAbout);
    setReviewedSkills(initialSkills);
    setReviewedServices(initialServices);
    setReviewedSocialLinks(initialSocialLinks);
    setReviewedPortfolioLinks(initialPortfolioLinks);
    void fetch("/api/onboarding/draft", { method: "DELETE" }).catch(() => {});
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError("");

    const cleanedSocialLinks = reviewedSocialLinks.filter(
      (l) => l.username.trim().length > 0
    );
    if (
      linkedinUrl.trim() &&
      !cleanedSocialLinks.some((l) => l.platform.toLowerCase() === "linkedin")
    ) {
      cleanedSocialLinks.push({
        platform: "linkedin",
        username: linkedinUrl.trim(),
      });
    }
    const cleanedPortfolioLinks = reviewedPortfolioLinks.filter(
      (l) => l.username.trim().length > 0
    );

    const payload = {
      title: effectiveTitle,
      organization: effectiveOrganization,
      fullName: reviewedFullName,
      email: reviewedEmail,
      countryCode: reviewedCountryCode,
      phone: reviewedPhone,
      location: reviewedLocation,
      about: reviewedAbout,
      websiteUrl: reviewedWebsite,
      ...(reviewedSkills.length > 0 ? { skills: reviewedSkills.slice(0, 20) } : {}),
      ...(reviewedServices.length > 0
        ? { services: reviewedServices.slice(0, 12) }
        : {}),
      ...(cleanedSocialLinks.length > 0
        ? { socialLinks: cleanedSocialLinks.slice(0, 12) }
        : {}),
      ...(cleanedPortfolioLinks.length > 0
        ? { portfolioLinks: cleanedPortfolioLinks.slice(0, 10) }
        : {}),
    };

    const parsed = reviewedOnboardingSchema.safeParse(payload);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      const nonPrimaryIssue = parsed.error.issues.find(
        (issue) =>
          issue.path[0] !== "title" &&
          issue.path[0] !== "organization" &&
          issue.path[0] !== "phone"
      );
      if (nonPrimaryIssue) {
        setFormError(nonPrimaryIssue.message);
      }
      return;
    }

    setLoading(true);
    try {
      const result = await saveReviewedOnboardingDetails(parsed.data);
      if (!result.ok) {
        setFieldErrors(result.fieldErrors ?? {});
        setFormError(result.formError);
        setLoading(false);
        return;
      }

      clearPendingResumeDraft(userId);
      // Route straight to /dashboard (or preserved workspace invite ?next=) after saving details
      let resolvedNext = nextPath ? sanitizeRedirectPath(nextPath, "") : "";
      if (!resolvedNext) {
        try {
          const storedNext = window.sessionStorage.getItem(
            "avtive_pending_invite_next"
          );
          resolvedNext = storedNext
            ? sanitizeRedirectPath(storedNext, "")
            : "";
        } catch {
          // Ignore storage read errors
        }
      }

      const targetUrl = resolvedNext || result.redirectTo;
      // Team owners are always routed straight to /dashboard (never stuck on onboarding),
      // where DashboardShell automatically opens the sequential "Create Your Team" popup.
      router.push(targetUrl);
      router.refresh();
      window.setTimeout(() => setLoading(false), 4500);
    } catch {
      setFormError("Unable to save your details right now. Please try again.");
      setLoading(false);
    }
  };

  const handleBackToStyle = () => {
    if (loading || goingBack) return;
    setGoingBack(true);
    router.push("/onboarding/style");
    window.setTimeout(() => setGoingBack(false), 3000);
  };

  return (
    <OnboardingShell
      currentStep={3}
      initial={initial}
      fullName={initialFullName}
      avatarUrl={avatarUrl}
      backFallbackHref="/onboarding/style"
      navigating={loading || goingBack}
      completedSteps={{
        1: Boolean(hasResumeDraft || linkedinUrl.trim()),
        2: Boolean(draft?.selectedTheme),
        3: Boolean(initialTitle.trim() && initialOrganization.trim()),
      }}
      source={source}
      nextPath={nextPath}
    >
      <div className="w-full max-w-[700px]">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 sm:text-[26px]">
            {hasResumeDraft
              ? "Review & Complete Your Details"
              : "Add Your Profile Details"}
          </h1>
          <p className="text-sm text-gray-500">
            {hasResumeDraft
              ? "Verify extracted resume values, fill in any missing fields, and continue to preview your digital business card."
              : "Add your role, organization, contact details, and skills to personalize your digital business card."}
          </p>
        </div>

        {linkedinUrl ? (
          <div className="mt-4 rounded-lg border border-blue-100 bg-blue-50/70 px-3 py-2 text-xs text-blue-800">
            LinkedIn URL saved:{" "}
            <span className="font-medium break-words">{linkedinUrl}</span>{" "}
            — automated LinkedIn scraping is disabled, so confirm your role,
            organization, and details below.
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label
                  htmlFor="onboarding-title"
                  className="text-xs font-medium text-gray-800"
                >
                  Title / Role <span className="text-[#335CFF]">*</span>
                </Label>
                {hasResumeDraft ? (
                  draft?.parsed.jobTitle ? (
                    <Badge variant="success" size="sm" className="text-[10px]">
                      Extracted
                    </Badge>
                  ) : (
                    <Badge variant="warning" size="sm" className="text-[10px]">
                      Manual input needed
                    </Badge>
                  )
                ) : (
                  <span className="text-[11px] text-gray-400">
                    {effectiveTitle.length}/120
                  </span>
                )}
              </div>
              <Input
                id="onboarding-title"
                type="text"
                maxLength={120}
                placeholder="Enter your job title or role"
                value={effectiveTitle}
                onChange={(e) => {
                  setTitleInput(e.target.value);
                  if (fieldErrors.title) {
                    setFieldErrors((prev) => ({ ...prev, title: "" }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.title)}
                className={`h-11 rounded-lg bg-white text-sm ${
                  fieldErrors.title
                    ? "border-red-500 focus-visible:ring-red-200"
                    : "border-gray-200 focus-visible:ring-blue-100"
                }`}
              />
              {fieldErrors.title ? (
                <p role="alert" className="text-xs font-medium text-red-600">
                  {fieldErrors.title}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label
                  htmlFor="onboarding-organization"
                  className="text-xs font-medium text-gray-800"
                >
                  Organization / Company <span className="text-[#335CFF]">*</span>
                </Label>
                {hasResumeDraft ? (
                  draft?.parsed.organization ? (
                    <Badge variant="success" size="sm" className="text-[10px]">
                      Extracted
                    </Badge>
                  ) : (
                    <Badge variant="warning" size="sm" className="text-[10px]">
                      Manual input needed
                    </Badge>
                  )
                ) : (
                  <span className="text-[11px] text-gray-400">
                    {effectiveOrganization.length}/120
                  </span>
                )}
              </div>
              <Input
                id="onboarding-organization"
                type="text"
                maxLength={120}
                placeholder="Enter company or organization name"
                value={effectiveOrganization}
                onChange={(e) => {
                  setOrganizationInput(e.target.value);
                  if (fieldErrors.organization) {
                    setFieldErrors((prev) => ({ ...prev, organization: "" }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.organization)}
                className={`h-11 rounded-lg bg-white text-sm ${
                  fieldErrors.organization
                    ? "border-red-500 focus-visible:ring-red-200"
                    : "border-gray-200 focus-visible:ring-blue-100"
                }`}
              />
              {fieldErrors.organization ? (
                <p role="alert" className="text-xs font-medium text-red-600">
                  {fieldErrors.organization}
                </p>
              ) : null}
            </div>
          </div>

          {hasResumeDraft && draft ? (
            <ReviewedSectionPanel
              draft={draft}
              onDiscard={handleDiscardDraft}
              reviewedFullName={reviewedFullName}
              setReviewedFullName={setReviewedFullName}
              reviewedEmail={reviewedEmail}
              setReviewedEmail={setReviewedEmail}
              reviewedCountryCode={reviewedCountryCode}
              setReviewedCountryCode={setReviewedCountryCode}
              reviewedPhone={reviewedPhone}
              setReviewedPhone={setReviewedPhone}
              phoneError={fieldErrors.phone}
              reviewedLocation={reviewedLocation}
              setReviewedLocation={setReviewedLocation}
              locationError={fieldErrors.location}
              reviewedWebsite={reviewedWebsite}
              setReviewedWebsite={setReviewedWebsite}
              reviewedAbout={reviewedAbout}
              setReviewedAbout={setReviewedAbout}
              reviewedSkills={reviewedSkills}
              setReviewedSkills={setReviewedSkills}
              reviewedServices={reviewedServices}
              setReviewedServices={setReviewedServices}
              reviewedSocialLinks={reviewedSocialLinks}
              setReviewedSocialLinks={setReviewedSocialLinks}
              reviewedPortfolioLinks={reviewedPortfolioLinks}
              setReviewedPortfolioLinks={setReviewedPortfolioLinks}
            />
          ) : (
            <div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs sm:p-5">
              <div>
                <h2 className="text-sm font-semibold text-gray-900">
                  Personal &amp; Contact Information
                </h2>
                <p className="mt-0.5 text-xs text-gray-500">
                  Add your contact details, summary, and skills now (optional
                  fields can also be completed later).
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label
                    htmlFor="manual-full-name"
                    className="text-xs text-gray-700"
                  >
                    Full Name
                  </Label>
                  <Input
                    id="manual-full-name"
                    value={reviewedFullName}
                    maxLength={100}
                    onChange={(e) => setReviewedFullName(e.target.value)}
                    placeholder="Your full name"
                    className="h-10 bg-white text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <Label
                    htmlFor="manual-email"
                    className="text-xs text-gray-700"
                  >
                    Business Email
                  </Label>
                  <Input
                    id="manual-email"
                    type="email"
                    value={reviewedEmail}
                    onChange={(e) => setReviewedEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="h-10 bg-white text-sm"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label
                    htmlFor="manual-phone"
                    className="text-xs text-gray-700"
                  >
                    Phone Number
                  </Label>
                  <PhoneInput
                    id="manual-phone"
                    size="md"
                    countryCode={reviewedCountryCode || "+1"}
                    phone={reviewedPhone}
                    onChange={({ countryCode, phone }) => {
                      setReviewedCountryCode(countryCode);
                      setReviewedPhone(phone);
                    }}
                    error={fieldErrors.phone}
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label
                    htmlFor="manual-location"
                    className="text-xs text-gray-700"
                  >
                    Location
                  </Label>
                  <Input
                    id="manual-location"
                    maxLength={120}
                    value={reviewedLocation}
                    onChange={(e) => setReviewedLocation(e.target.value)}
                    placeholder="City, Country"
                    className="h-10 bg-white text-sm"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label
                    htmlFor="manual-website"
                    className="text-xs text-gray-700"
                  >
                    Website
                  </Label>
                  <Input
                    id="manual-website"
                    type="url"
                    value={reviewedWebsite}
                    onChange={(e) => setReviewedWebsite(e.target.value)}
                    placeholder="https://yourwebsite.com"
                    className="h-10 bg-white text-sm"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <Label
                      htmlFor="manual-about"
                      className="text-xs text-gray-700"
                    >
                      About / Short Bio
                    </Label>
                    <span className="text-[11px] text-gray-400">
                      {reviewedAbout.length}/300
                    </span>
                  </div>
                  <textarea
                    id="manual-about"
                    rows={3}
                    maxLength={300}
                    value={reviewedAbout}
                    onChange={(e) => setReviewedAbout(e.target.value)}
                    placeholder="Briefly describe what you do and how people can work with you"
                    className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-[#335CFF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="border-t border-gray-100 pt-4">
                <OnboardingSkillsEditor
                  skills={reviewedSkills}
                  setSkills={setReviewedSkills}
                  fromResume={false}
                />
              </div>
            </div>
          )}

          {formError ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {formError}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3 pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={loading || goingBack}
              onClick={handleBackToStyle}
              className="h-11 w-full gap-2 rounded-lg border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              {goingBack ? (
                <>
                  <Loader2 className="size-4 animate-spin text-[#335CFF]" />
                  <span>Opening...</span>
                </>
              ) : (
                <span>Back to Style</span>
              )}
            </Button>

            <Button
              type="submit"
              disabled={loading || goingBack}
              className="h-11 w-full gap-2 rounded-lg bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0]"
            >
              {loading ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save &amp; Go to Dashboard</span>
              )}
            </Button>
          </div>
        </form>
      </div>
    </OnboardingShell>
  );
}
