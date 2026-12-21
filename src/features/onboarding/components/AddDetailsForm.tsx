"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Briefcase,
  Check,
  FileText,
  GraduationCap,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/ui/phone-input";
import { sanitizeRedirectPath } from "@/features/auth/auth.schemas";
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
  subscribePendingResumeDraft,
} from "../resume-draft";
import { OnboardingShell } from "./OnboardingShell";

type AddDetailsFormProps = {
  userId: string;
  fullName: string;
  initialEmail: string;
  initial: string;
  avatarUrl?: string | null;
  initialTitle?: string;
  initialOrganization?: string;
  linkedinUrl?: string;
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
  const [newSkill, setNewSkill] = useState("");
  const [skillError, setSkillError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState("");

  const handleAddSkill = () => {
    setSkillError("");
    const cleaned = newSkill.trim().replace(/\s+/g, " ");
    if (!cleaned) return;
    if (cleaned.length > 50) {
      setSkillError("Skill name must be 50 characters or fewer.");
      return;
    }
    if (skills.length >= 20) {
      setSkillError("You can add up to 20 skills.");
      return;
    }
    if (
      skills.some((item) => item.name.trim().toLowerCase() === cleaned.toLowerCase())
    ) {
      setSkillError(`"${cleaned}" is already in your skills list.`);
      return;
    }

    setSkills((prev) => [
      ...prev,
      {
        id: `manual-skill-${Date.now()}-${prev.length}`,
        name: cleaned,
        featured: prev.length < 5,
      },
    ]);
    setNewSkill("");
  };

  const handleSaveEdit = (id: string) => {
    setSkillError("");
    const cleaned = editingValue.trim().replace(/\s+/g, " ");
    if (!cleaned) {
      setSkillError("Skill name cannot be empty.");
      return;
    }
    if (cleaned.length > 50) {
      setSkillError("Skill name must be 50 characters or fewer.");
      return;
    }
    if (
      skills.some(
        (item) =>
          item.id !== id &&
          item.name.trim().toLowerCase() === cleaned.toLowerCase()
      )
    ) {
      setSkillError(`"${cleaned}" is already in your skills list.`);
      return;
    }
    setSkills((prev) =>
      prev.map((item) => (item.id === id ? { ...item, name: cleaned } : item))
    );
    setEditingId(null);
    setEditingValue("");
  };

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
          Add, edit, or remove skills before saving
        </span>
      </div>

      <div className="flex gap-2">
        <Input
          id="onboarding-add-skill"
          value={newSkill}
          maxLength={50}
          onChange={(e) => {
            setNewSkill(e.target.value);
            if (skillError) setSkillError("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAddSkill();
            }
          }}
          placeholder="Add a skill (e.g., Product Strategy, TypeScript)"
          className="h-9 flex-1 rounded-lg border-gray-200 bg-white text-xs"
        />
        <Button
          type="button"
          variant="outline"
          onClick={handleAddSkill}
          disabled={!newSkill.trim() || skills.length >= 20}
          className="h-9 shrink-0 gap-1 rounded-lg border-gray-200 px-3 text-xs font-medium text-gray-700 hover:bg-gray-50"
        >
          <Plus className="size-3.5" />
          <span>Add Skill</span>
        </Button>
      </div>

      {skillError ? (
        <p role="alert" className="text-xs font-medium text-red-600">
          {skillError}
        </p>
      ) : null}

      {skills.length === 0 ? (
        <p className="rounded-lg border border-dashed border-gray-200 bg-gray-50/70 px-3 py-2 text-xs text-gray-500">
          {fromResume
            ? "No skills were extracted from your resume. Add any key skills manually above."
            : "No skills added yet. Add your key skills so contacts know your strengths."}
        </p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {skills.map((skill) =>
            editingId === skill.id ? (
              <div
                key={skill.id}
                className="inline-flex items-center gap-1 rounded-full border border-[#335CFF] bg-blue-50/40 px-2 py-0.5"
              >
                <input
                  type="text"
                  aria-label={`Edit skill ${skill.name}`}
                  maxLength={50}
                  value={editingValue}
                  onChange={(e) => setEditingValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleSaveEdit(skill.id);
                    } else if (e.key === "Escape") {
                      setEditingId(null);
                      setEditingValue("");
                    }
                  }}
                  className="w-28 bg-transparent text-xs text-gray-900 outline-none"
                  autoFocus
                />
                <button
                  type="button"
                  aria-label={`Save skill ${skill.name}`}
                  onClick={() => handleSaveEdit(skill.id)}
                  className="text-emerald-600 hover:text-emerald-700"
                >
                  <Check className="size-3" />
                </button>
                <button
                  type="button"
                  aria-label="Cancel editing skill"
                  onClick={() => {
                    setEditingId(null);
                    setEditingValue("");
                  }}
                  className="text-gray-400 hover:text-gray-700"
                >
                  <X className="size-3" />
                </button>
              </div>
            ) : (
              <span
                key={skill.id}
                className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs text-gray-700"
              >
                <span>{skill.name}</span>
                <button
                  type="button"
                  aria-label={`Edit skill ${skill.name}`}
                  onClick={() => {
                    setEditingId(skill.id);
                    setEditingValue(skill.name);
                    setSkillError("");
                  }}
                  className="text-gray-400 hover:text-[#335CFF]"
                >
                  <Pencil className="size-3" />
                </button>
                <button
                  type="button"
                  aria-label={`Remove skill ${skill.name}`}
                  onClick={() =>
                    setSkills((prev) =>
                      prev.filter((item) => item.id !== skill.id)
                    )
                  }
                  className="text-gray-400 hover:text-red-600"
                >
                  <X className="size-3" />
                </button>
              </span>
            )
          )}
        </div>
      )}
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

  const experienceHighlights = draft.parsed.experienceHighlights ?? [];
  const educationHighlights = draft.parsed.educationHighlights ?? [];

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
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw className="size-3.5" />
            <span>Replace Resume</span>
          </Link>
          <Button
            type="button"
            variant="outline"
            onClick={onDiscard}
            className="h-8 gap-1 rounded-lg border-gray-200 px-2.5 text-xs text-gray-600 hover:text-red-600"
          >
            <Trash2 className="size-3.5" />
            <span>Discard</span>
          </Button>
        </div>
      </div>

      {draft.warnings.length > 0 ? (
        <div className="space-y-1 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-800">
          {draft.warnings.map((warning, idx) => (
            <p key={idx}>{warning}</p>
          ))}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <Label
              htmlFor="reviewed-full-name"
              className="text-xs font-medium text-gray-700"
            >
              Full Name
            </Label>
            <span className="text-[11px] text-gray-400">
              {reviewedFullName.length}/100
            </span>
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
          <Label
            htmlFor="reviewed-email"
            className="text-xs font-medium text-gray-700"
          >
            Contact Email
          </Label>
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
            className="h-9 flex-1 rounded-lg border-gray-200 bg-white text-xs"
          />
          <Button
            type="button"
            variant="outline"
            onClick={handleAddService}
            disabled={!newService.trim() || reviewedServices.length >= 12}
            className="h-9 shrink-0 gap-1 rounded-lg border-gray-200 px-3 text-xs font-medium text-gray-700 hover:bg-gray-50"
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

      {experienceHighlights.length > 0 || educationHighlights.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-gray-100 bg-gray-50/70 p-3 sm:grid-cols-2">
          {experienceHighlights.length > 0 ? (
            <div className="space-y-1">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-gray-700">
                <Briefcase className="size-3.5 text-[#335CFF]" />
                <span>Detected Experience</span>
              </p>
              <ul className="space-y-1 text-xs text-gray-600">
                {experienceHighlights.map((line, i) => (
                  <li key={i} className="truncate" title={line}>
                    • {line}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {educationHighlights.length > 0 ? (
            <div className="space-y-1">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-gray-700">
                <GraduationCap className="size-3.5 text-[#335CFF]" />
                <span>Detected Education</span>
              </p>
              <ul className="space-y-1 text-xs text-gray-600">
                {educationHighlights.map((line, i) => (
                  <li key={i} className="truncate" title={line}>
                    • {line}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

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
  initial,
  avatarUrl,
  initialTitle = "",
  initialOrganization = "",
  linkedinUrl = "",
  nextPath = "",
}: AddDetailsFormProps) {
  const router = useRouter();
  const draft = useSyncExternalStore(
    subscribePendingResumeDraft,
    () => loadPendingResumeDraft(userId),
    () => null
  );

  // Manual overrides stay independent of draft so discarding never erases manual input
  const [titleInput, setTitleInput] = useState<string | null>(null);
  const [organizationInput, setOrganizationInput] = useState<string | null>(
    null
  );

  const effectiveTitle =
    titleInput !== null ? titleInput : initialTitle || draft?.parsed.jobTitle || "";
  const effectiveOrganization =
    organizationInput !== null
      ? organizationInput
      : initialOrganization || draft?.parsed.organization || "";

  // Draft review edits tracked by draft key
  const draftKey = draft?.createdAt ?? "";
  const [editsKey, setEditsKey] = useState<string>("");
  const [reviewedFullName, setReviewedFullName] = useState(initialFullName);
  const [reviewedEmail, setReviewedEmail] = useState(initialEmail);
  const [reviewedCountryCode, setReviewedCountryCode] = useState("+1");
  const [reviewedPhone, setReviewedPhone] = useState("");
  const [reviewedWebsite, setReviewedWebsite] = useState("");
  const [reviewedAbout, setReviewedAbout] = useState("");
  const [reviewedSkills, setReviewedSkills] = useState<ExtractedSkillItem[]>([]);
  const [reviewedServices, setReviewedServices] = useState<string[]>([]);
  const [reviewedSocialLinks, setReviewedSocialLinks] = useState<
    ExtractedSocialLink[]
  >([]);
  const [reviewedPortfolioLinks, setReviewedPortfolioLinks] = useState<
    ExtractedPortfolioLink[]
  >([]);

  if (draft && editsKey !== draftKey) {
    setEditsKey(draftKey);
    setReviewedFullName(draft.parsed.fullName || initialFullName);
    setReviewedEmail(draft.parsed.email || initialEmail || "");
    setReviewedCountryCode(draft.parsed.countryCode || "+1");
    setReviewedPhone(draft.parsed.phone);
    setReviewedWebsite(draft.parsed.websiteUrl);
    setReviewedAbout(draft.parsed.about);
    setReviewedSkills(draft.parsed.skills);
    setReviewedServices(draft.parsed.services);
    setReviewedSocialLinks(draft.parsed.socialLinks);
    setReviewedPortfolioLinks(draft.parsed.portfolioLinks);
  }

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleDiscardDraft = () => {
    clearPendingResumeDraft();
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
      ...(reviewedSkills.length > 0 ? { skills: reviewedSkills.slice(0, 20) } : {}),
      ...(draft
        ? {
            fullName: reviewedFullName,
            email: reviewedEmail,
            countryCode: reviewedCountryCode,
            phone: reviewedPhone,
            about: reviewedAbout,
            websiteUrl: reviewedWebsite,
            skills: reviewedSkills.slice(0, 20),
            services: reviewedServices.slice(0, 12),
            socialLinks: cleanedSocialLinks.slice(0, 12),
            portfolioLinks: cleanedPortfolioLinks.slice(0, 10),
          }
        : cleanedSocialLinks.length > 0
          ? { socialLinks: cleanedSocialLinks.slice(0, 12) }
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
        return;
      }

      clearPendingResumeDraft();
      let resolvedDestination = result.redirectTo;
      const safePropNext = nextPath ? sanitizeRedirectPath(nextPath, "") : "";
      if (safePropNext) {
        resolvedDestination = safePropNext;
      } else {
        try {
          const storedNext = window.sessionStorage.getItem(
            "avtive_pending_invite_next"
          );
          const safeStored = storedNext
            ? sanitizeRedirectPath(storedNext, "")
            : "";
          if (safeStored) {
            resolvedDestination = safeStored;
          }
        } catch {
          // Ignore storage read errors
        }
      }
      if (resolvedDestination.startsWith("/workspaces/invite/")) {
        try {
          window.sessionStorage.removeItem("avtive_pending_invite_next");
        } catch {
          // Ignore storage cleanup errors
        }
      }
      router.push(resolvedDestination);
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <OnboardingShell
      currentStep={3}
      initial={initial}
      fullName={initialFullName}
      avatarUrl={avatarUrl}
      backFallbackHref="/onboarding"
    >
      <div className={`w-full ${draft ? "max-w-[700px]" : "max-w-[440px]"}`}>
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 sm:text-[26px]">
            Where do you work?
          </h1>
          <p className="text-sm text-gray-500">
            Add your role, organization, and skills to personalize your digital business card.
          </p>
        </div>

        {linkedinUrl ? (
          <div className="mt-4 rounded-lg border border-blue-100 bg-blue-50/70 px-3 py-2 text-xs text-blue-800">
            LinkedIn URL saved:{" "}
            <span className="font-medium break-words">{linkedinUrl}</span>{" "}
            — complete your role and organization below.
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
          <div
            className={
              draft ? "grid grid-cols-1 gap-4 sm:grid-cols-2" : "space-y-4"
            }
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label
                  htmlFor="onboarding-title"
                  className="text-xs font-medium text-gray-800"
                >
                  Title / Role <span className="text-[#335CFF]">*</span>
                </Label>
                <span className="text-[11px] text-gray-400">
                  {effectiveTitle.length}/120
                </span>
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
              <div className="flex items-center justify-between">
                <Label
                  htmlFor="onboarding-organization"
                  className="text-xs font-medium text-gray-800"
                >
                  Organization / Company <span className="text-[#335CFF]">*</span>
                </Label>
                <span className="text-[11px] text-gray-400">
                  {effectiveOrganization.length}/120
                </span>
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

          {draft ? (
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
            <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
              <OnboardingSkillsEditor
                skills={reviewedSkills}
                setSkills={setReviewedSkills}
                fromResume={false}
              />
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
            <Link href="/onboarding" className="w-full">
              <Button
                type="button"
                variant="outline"
                className="h-11 w-full rounded-lg border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </Button>
            </Link>

            <Button
              type="submit"
              disabled={loading}
              className="h-11 w-full rounded-lg bg-[#335CFF] text-sm font-medium text-white hover:bg-[#294EE0]"
            >
              {loading ? "Saving..." : "Save & Continue"}
            </Button>
          </div>
        </form>
      </div>
    </OnboardingShell>
  );
}
