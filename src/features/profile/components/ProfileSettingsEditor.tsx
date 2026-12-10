"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Award, Contact, Share2, UserCircle2 } from "lucide-react";
import type { CardPreviewData } from "@/features/cards/cards.types";
import { calculateProfileCompletion } from "@/features/dashboard/dashboard.utils";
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
  const activeSection = initialSection;

  // Saved snapshots per section for accurate Discard/Cancel rollback
  const [savedUserInfo, setSavedUserInfo] = useState<UserInfoFormValues>({
    name: initialProfile.card.name,
    title: initialProfile.card.title,
    organization: initialProfile.card.organization,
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

  const liveCard = useMemo<CardPreviewData>(
    () => ({
      usernameSlug: userInfo.usernameSlug || initialProfile.card.usernameSlug,
      isPublic: userInfo.isPublic,
      name: userInfo.name,
      title: userInfo.title,
      organization: userInfo.organization,
      location: userInfo.location,
      about: userInfo.about,
      avatarUrl: userInfo.avatarUrl,
      coverUrl: userInfo.coverUrl,
      vcardTheme: initialProfile.card.vcardTheme,
      contact,
      socialLinks: socialLinks.filter((l) => l.username.trim()),
      expertise,
    }),
    [
      userInfo,
      contact,
      socialLinks,
      expertise,
      initialProfile.card.usernameSlug,
      initialProfile.card.vcardTheme,
    ]
  );

  const liveCompletionPercent = useMemo(
    () =>
      calculateProfileCompletion({
        fullName: userInfo.name,
        title: userInfo.title,
        organization: userInfo.organization,
        about: userInfo.about,
        avatarUrl: userInfo.avatarUrl,
        linksCount: socialLinks.filter((l) => l.username.trim()).length,
        contactConfigured: Boolean(
          contact.email.trim() && (contact.phone.trim() || contact.address.trim())
        ),
        skillsCount: expertise.skills.length + expertise.services.length,
      }),
    [userInfo, contact, socialLinks, expertise]
  );

  const schemaNotice = !initialProfile.schemaReady.profileExtensions
    ? "Stage 2 SQL migrations (public profile slug, organization/location, multiple contacts, and profile-media bucket) are authored and awaiting remote push approval. Core fields still save to existing tables."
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
      avatarUrl={userInfo.avatarUrl}
      profileCompletionPercent={liveCompletionPercent}
      liveCard={liveCard}
      schemaNotice={schemaNotice}
    >
      <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
        {/* Left SELECT MENU card (Pages 12, 25, 35, 40) */}
        <div className="md:col-span-4">
          <div className="rounded-2xl border border-gray-200 bg-white p-3.5 shadow-2xs">
            <p className="mb-2 px-2 text-[11px] font-semibold tracking-wider text-gray-400 uppercase">
              Select Menu
            </p>
            <nav aria-label="Profile settings sections" className="space-y-1">
              {PROFILE_NAV_ITEMS.map(({ id, label, href, Icon }) => {
                const active = activeSection === id;
                return (
                  <Link
                    key={id}
                    href={href}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      active
                        ? "bg-[#F3F4F6] text-gray-900"
                        : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                    }`}
                  >
                    <Icon
                      className={`size-4 ${
                        active ? "text-[#335CFF]" : "text-gray-400"
                      }`}
                    />
                    <span>{label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>

        {/* Center Active Form Section */}
        <div className="md:col-span-8">
          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6">
            {activeSection === "user-info" ? (
              <UserInfoFormSection
                values={userInfo}
                savedValues={savedUserInfo}
                onChange={setUserInfo}
                onSaved={(saved) => {
                  setSavedUserInfo(saved);
                  setUserInfo(saved);
                }}
              />
            ) : activeSection === "contact" ? (
              <ContactInfoFormSection
                values={contact}
                savedValues={savedContact}
                onChange={setContact}
                onSaved={(saved) => {
                  setSavedContact(saved);
                  setContact(saved);
                }}
              />
            ) : activeSection === "social-links" ? (
              <SocialLinksFormSection
                links={socialLinks}
                savedLinks={savedSocialLinks}
                onChange={setSocialLinks}
                onSaved={(saved) => {
                  setSavedSocialLinks(saved);
                  setSocialLinks(saved);
                }}
              />
            ) : (
              <ExpertiseSkillsFormSection
                values={expertise}
                savedValues={savedExpertise}
                onChange={setExpertise}
                onSaved={(saved) => {
                  setSavedExpertise(saved);
                  setExpertise(saved);
                }}
              />
            )}
          </div>
        </div>
      </div>
    </MyCardWorkspaceShell>
  );
}
