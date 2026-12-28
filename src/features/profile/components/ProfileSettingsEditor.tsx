"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Award, Contact, Share2, UserCircle2 } from "lucide-react";
import { formatCityCountry } from "@/lib/location/location-utils";
import type { CardPreviewData } from "@/features/cards/cards.types";
import {
  calculateProfileCompletion,
  getNextIncompleteProfileTarget,
  getProfileMissingFields,
  getProfileSectionStatuses,
  type ProfileCompletionInput,
} from "@/features/dashboard/dashboard.utils";
import type { ExtractedSocialLink } from "@/features/onboarding/onboarding.types";
import type {
  ProfileSettingsSection,
  UserProfileBundle,
} from "../profile.types";
import {
  ContactInfoFormSection,
  type ContactFormValues,
} from "./ContactInfoFormSection";
import {
  ExpertiseSkillsFormSection,
  type ExpertiseFormValues,
} from "./ExpertiseSkillsFormSection";
import { SectionStatusBadge } from "./MissingFieldBadge";
import { MyCardWorkspaceShell } from "./MyCardWorkspaceShell";
import { SocialLinksFormSection } from "./SocialLinksFormSection";
import {
  UserInfoFormSection,
  type UserInfoFormValues,
} from "./UserInfoFormSection";

type ProfileSettingsEditorProps = {
  initialProfile: UserProfileBundle;
  initialSection?: ProfileSettingsSection;
};

const PROFILE_NAV_ITEMS: {
  id: ProfileSettingsSection;
  label: string;
  href: string;
  Icon: typeof UserCircle2;
}[] = [
  { id: "user-info", label: "User Info", href: "/profile", Icon: UserCircle2 },
  {
    id: "contact",
    label: "Contact Information",
    href: "/profile/contact",
    Icon: Contact,
  },
  {
    id: "social-links",
    label: "Social Links",
    href: "/profile/social-links",
    Icon: Share2,
  },
  {
    id: "expertise",
    label: "Expertise & Skills",
    href: "/profile/expertise",
    Icon: Award,
  },
];

/**
 * Profile Settings workspace coordinating all four sections (Pages 12, 25, 35, 40)
 * alongside a continuously synchronized Card Live Preview.
 */
export function ProfileSettingsEditor({
  initialProfile,
  initialSection = "user-info",
}: ProfileSettingsEditorProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const focusMissing = searchParams.get("focus") === "missing";
  const activeSection = initialSection;

  // Saved snapshots per section for accurate Discard/Cancel rollback
  const [savedUserInfo, setSavedUserInfo] = useState<UserInfoFormValues>({
    name: initialProfile.card.name,
    title: initialProfile.card.title,
    organization: initialProfile.card.organization,
    city: initialProfile.card.city ?? "",
    country: initialProfile.card.country ?? "",
    location: initialProfile.card.location,
    about: initialProfile.card.about,
    usernameSlug: initialProfile.card.usernameSlug,
    isPublic: initialProfile.card.isPublic,
    avatarUrl: initialProfile.card.avatarUrl,
    coverUrl: initialProfile.card.coverUrl,
  });
  const [userInfo, setUserInfo] = useState<UserInfoFormValues>(savedUserInfo);

  const [savedContact, setSavedContact] = useState<ContactFormValues>(
    initialProfile.card.contact
  );
  const [contact, setContact] = useState<ContactFormValues>(savedContact);

  const [savedSocialLinks, setSavedSocialLinks] = useState<
    ExtractedSocialLink[]
  >(initialProfile.card.socialLinks);
  const [socialLinks, setSocialLinks] =
    useState<ExtractedSocialLink[]>(savedSocialLinks);

  const [savedExpertise, setSavedExpertise] = useState<ExpertiseFormValues>(
    initialProfile.card.expertise
  );
  const [expertise, setExpertise] =
    useState<ExpertiseFormValues>(savedExpertise);

  const [prevInitialCard, setPrevInitialCard] = useState(initialProfile.card);
  if (prevInitialCard !== initialProfile.card) {
    setPrevInitialCard(initialProfile.card);
    const nextUserInfo: UserInfoFormValues = {
      name: initialProfile.card.name,
      title: initialProfile.card.title,
      organization: initialProfile.card.organization,
      city: initialProfile.card.city ?? "",
      country: initialProfile.card.country ?? "",
      location: initialProfile.card.location,
      about: initialProfile.card.about,
      usernameSlug: initialProfile.card.usernameSlug,
      isPublic: initialProfile.card.isPublic,
      avatarUrl: initialProfile.card.avatarUrl,
      coverUrl: initialProfile.card.coverUrl,
    };
    setSavedUserInfo(nextUserInfo);
    setUserInfo(nextUserInfo);
    setSavedContact(initialProfile.card.contact);
    setContact(initialProfile.card.contact);
    setSavedSocialLinks(initialProfile.card.socialLinks);
    setSocialLinks(initialProfile.card.socialLinks);
    setSavedExpertise(initialProfile.card.expertise);
    setExpertise(initialProfile.card.expertise);
  }

  const liveCard = useMemo<CardPreviewData>(
    () => ({
      usernameSlug: userInfo.usernameSlug || initialProfile.card.usernameSlug,
      isPublic: userInfo.isPublic,
      name: userInfo.name,
      title: userInfo.title,
      organization: userInfo.organization,
      city: userInfo.city,
      country: userInfo.country,
      location: formatCityCountry(
        userInfo.city,
        userInfo.country,
        userInfo.location
      ),
      about: userInfo.about,
      avatarUrl: userInfo.avatarUrl,
      coverUrl: userInfo.coverUrl,
      vcardTheme: initialProfile.card.vcardTheme,
      contact,
      socialLinks: socialLinks.filter((l) => l.username.trim()),
      expertise,
      visibilityConfig: initialProfile.card.visibilityConfig,
      isVerified: initialProfile.card.isVerified,
      recommendations: initialProfile.card.recommendations,
    }),
    [
      userInfo,
      contact,
      socialLinks,
      expertise,
      initialProfile.card.usernameSlug,
      initialProfile.card.vcardTheme,
      initialProfile.card.visibilityConfig,
      initialProfile.card.isVerified,
      initialProfile.card.recommendations,
    ]
  );

  // Authoritative persisted completion snapshot seeded strictly from server
  // `initialProfile.completionInput` (no metadata/workspace-name fallback inflation!)
  // so Dashboard and Profile Settings ALWAYS display the exact same percentage.
  const [persistedCompletion, setPersistedCompletion] =
    useState<ProfileCompletionInput>(
      () =>
        initialProfile.completionInput ?? {
          fullName: initialProfile.card.name,
          title: initialProfile.card.title,
          organization: initialProfile.card.organization,
          about: initialProfile.card.about,
          avatarUrl: initialProfile.card.avatarUrl,
          linksCount: initialProfile.card.socialLinks.filter((l) =>
            l.username.trim()
          ).length,
          contactConfigured: Boolean(
            initialProfile.card.contact.email.trim() &&
              (initialProfile.card.contact.phone.trim() ||
                initialProfile.card.contact.address.trim())
          ),
          skillsCount:
            initialProfile.card.expertise.skills.length +
            initialProfile.card.expertise.services.length,
        }
    );

  const [prevInitialCompletion, setPrevInitialCompletion] = useState(
    initialProfile.completionInput
  );
  if (
    initialProfile.completionInput &&
    prevInitialCompletion !== initialProfile.completionInput
  ) {
    setPrevInitialCompletion(initialProfile.completionInput);
    setPersistedCompletion(initialProfile.completionInput);
  }

  const liveCompletionPercent = useMemo(
    () => calculateProfileCompletion(persistedCompletion),
    [persistedCompletion]
  );

  const missingFields = useMemo(
    () => getProfileMissingFields(persistedCompletion),
    [persistedCompletion]
  );

  const sectionStatuses = useMemo(
    () => getProfileSectionStatuses(persistedCompletion),
    [persistedCompletion]
  );

  const nextIncompleteTarget = useMemo(
    () => getNextIncompleteProfileTarget(persistedCompletion),
    [persistedCompletion]
  );

  const schemaNotice = !initialProfile.schemaReady.profileExtensions
    ? "Some extended profile fields (custom URL handle, organization, multiple contacts) are temporarily unavailable. Core profile details still save cleanly."
    : null;

  return (
    <MyCardWorkspaceShell
      activeTab="profile"
      fullName={userInfo.name || initialProfile.card.name}
      email={initialProfile.authEmail}
      initial={
        (userInfo.name.trim().charAt(0) || initialProfile.initial).toUpperCase()
      }
      workspaceName={initialProfile.workspaceName}
      activeWorkspace={initialProfile.activeWorkspace}
      workspaces={initialProfile.workspaces}
      avatarUrl={userInfo.avatarUrl}
      profileCompletionPercent={liveCompletionPercent}
      nextIncompleteProfileHref={nextIncompleteTarget.href}
      nextIncompleteProfileLabel={nextIncompleteTarget.label}
      liveCard={liveCard}
      savedSlug={savedUserInfo.usernameSlug || initialProfile.card.usernameSlug}
      notifications={initialProfile.notifications}
      isPlatformAdmin={initialProfile.isPlatformAdmin}
      schemaNotice={schemaNotice}
    >
      <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-12">
        {/* Left SELECT MENU card (Pages 12, 25, 35, 40) */}
        <div className="min-w-0 md:col-span-4">
          <div className="rounded-2xl border border-gray-200 bg-white p-3 shadow-2xs sm:p-3.5">
            <p className="mb-2 px-1.5 text-[11px] font-semibold tracking-wider text-gray-400 uppercase md:px-2">
              Select Menu
            </p>
            <nav
              aria-label="Profile settings sections"
              className="grid grid-cols-2 gap-1.5 md:grid-cols-1 md:gap-1"
            >
              {PROFILE_NAV_ITEMS.map(({ id, label, href, Icon }) => {
                const active = activeSection === id;
                const status = sectionStatuses[id];
                return (
                  <Link
                    key={id}
                    href={href}
                    className={`flex min-w-0 items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors sm:text-sm md:px-3 md:py-2.5 ${
                      active
                        ? "bg-[#F3F4F6] text-gray-900"
                        : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2 md:gap-2.5">
                      <Icon
                        className={`size-4 shrink-0 ${
                          active ? "text-[#335CFF]" : "text-gray-400"
                        }`}
                      />
                      <span className="truncate">{label}</span>
                    </span>
                    <span className="hidden shrink-0 sm:inline-flex">
                      <SectionStatusBadge state={status.state} />
                    </span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>

        {/* Center Active Form Section */}
        <div className="min-w-0 md:col-span-8">
          <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs sm:p-6">
            {activeSection === "user-info" ? (
              <UserInfoFormSection
                values={userInfo}
                savedValues={savedUserInfo}
                missingFields={missingFields}
                focusMissing={focusMissing}
                onChange={setUserInfo}
                onSaved={(saved) => {
                  setSavedUserInfo(saved);
                  setUserInfo(saved);
                  setPersistedCompletion((prev) => ({
                    ...prev,
                    fullName: saved.name,
                    title: saved.title,
                    organization: saved.organization,
                    about: saved.about,
                    avatarUrl: saved.avatarUrl,
                  }));
                  router.refresh();
                }}
              />
            ) : activeSection === "contact" ? (
              <ContactInfoFormSection
                values={contact}
                savedValues={savedContact}
                missingContact={missingFields.contact}
                focusMissing={focusMissing}
                onChange={setContact}
                onSaved={(saved) => {
                  setSavedContact(saved);
                  setContact(saved);
                  setPersistedCompletion((prev) => ({
                    ...prev,
                    contactConfigured: Boolean(
                      saved.email.trim() &&
                        (saved.phone.trim() || saved.address.trim())
                    ),
                  }));
                  router.refresh();
                }}
              />
            ) : activeSection === "social-links" ? (
              <SocialLinksFormSection
                links={socialLinks}
                savedLinks={savedSocialLinks}
                missingSocialLinks={missingFields.socialLinks}
                onChange={setSocialLinks}
                onSaved={(saved) => {
                  setSavedSocialLinks(saved);
                  setSocialLinks(saved);
                  setPersistedCompletion((prev) => ({
                    ...prev,
                    linksCount: saved.filter((l) => l.username.trim()).length,
                  }));
                  router.refresh();
                }}
              />
            ) : (
              <ExpertiseSkillsFormSection
                values={expertise}
                savedValues={savedExpertise}
                missingSkills={missingFields.skills}
                onChange={setExpertise}
                onSaved={(saved) => {
                  setSavedExpertise(saved);
                  setExpertise(saved);
                  setPersistedCompletion((prev) => ({
                    ...prev,
                    skillsCount: saved.skills.length + saved.services.length,
                  }));
                  router.refresh();
                }}
              />
            )}
          </div>
        </div>
      </div>
    </MyCardWorkspaceShell>
  );
}
