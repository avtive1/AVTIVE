export type ProfileCompletionInput = {
  fullName: string;
  title: string;
  organization: string;
  about: string;
  avatarUrl: string | null;
  linksCount: number;
  contactConfigured?: boolean;
  skillsCount?: number;
  cardConfigured?: boolean;
};

export type ProfileCompletionTier = "low" | "medium" | "complete";

export type ProfileCompletionTheme = {
  tier: ProfileCompletionTier;
  barClass: string;
  trackClass: string;
  percentTextClass: string;
  badgeClass: string;
  ctaClass: string;
};

export type IncompleteProfileTarget = {
  href: string;
  label: string;
};

export type ProfileSetupStep = {
  id: "photo" | "details" | "social" | "contact" | "skills";
  label: string;
  href: string;
  completed: boolean;
};

/**
 * Derives the compact dashboard Profile Setup checklist directly from the
 * exact same persisted fields used by `calculateProfileCompletion()`.
 */
export function getProfileSetupChecklist(
  input: ProfileCompletionInput
): ProfileSetupStep[] {
  const steps: ProfileSetupStep[] = [
    {
      id: "photo",
      label: "Profile Photo",
      href: "/profile",
      completed: Boolean(input.avatarUrl?.trim()),
    },
    {
      id: "details",
      label: "Basic Details",
      href: "/profile",
      completed: Boolean(
        input.fullName.trim() &&
          input.title.trim() &&
          input.organization.trim() &&
          input.about.trim()
      ),
    },
    {
      id: "social",
      label: "Social Links",
      href: "/profile/social-links",
      completed: input.linksCount > 0,
    },
  ];

  if (typeof input.contactConfigured === "boolean") {
    steps.push({
      id: "contact",
      label: "Contact Info",
      href: "/profile/contact",
      completed: input.contactConfigured,
    });
  }

  if (typeof input.skillsCount === "number") {
    steps.push({
      id: "skills",
      label: "Skills",
      href: "/profile/expertise",
      completed: input.skillsCount > 0,
    });
  }

  return steps;
}

/**
 * Calculates genuine percentage of persisted profile fields without inventing completion.
 * Guarantees 100% is NEVER returned when required fields (fullName, title, contact, etc.)
 * or any tracked field in the approved completion checklist is missing.
 */
export function calculateProfileCompletion(
  input: ProfileCompletionInput
): number {
  const hasRequiredName = Boolean(input.fullName.trim());
  const hasRequiredTitle = Boolean(input.title.trim());

  const checks = [
    hasRequiredName,
    hasRequiredTitle,
    Boolean(input.organization.trim()),
    Boolean(input.about.trim()),
    Boolean(input.avatarUrl?.trim()),
    input.linksCount > 0,
  ];
  if (typeof input.contactConfigured === "boolean") {
    checks.push(input.contactConfigured);
  }
  if (typeof input.skillsCount === "number") {
    checks.push(input.skillsCount > 0);
  }
  if (typeof input.cardConfigured === "boolean") {
    checks.push(input.cardConfigured);
  }
  const completed = checks.filter(Boolean).length;
  if (completed === 0) return 0;
  if (completed === checks.length && hasRequiredName && hasRequiredTitle) {
    return 100;
  }
  return Math.min(99, Math.round((completed / checks.length) * 100));
}

/**
 * Shared visual color rules across Dashboard and Profile Settings:
 * - 0–49%: Red
 * - 50–99%: Yellow/Orange (Amber)
 * - 100%: Green (Emerald)
 */
export function getProfileCompletionTheme(
  percent: number
): ProfileCompletionTheme {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  if (clamped >= 100) {
    return {
      tier: "complete",
      barClass: "bg-emerald-500",
      trackClass: "bg-emerald-100",
      percentTextClass: "text-emerald-700",
      badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700",
      ctaClass:
        "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
    };
  }
  if (clamped >= 50) {
    return {
      tier: "medium",
      barClass: "bg-amber-500",
      trackClass: "bg-amber-100",
      percentTextClass: "text-amber-700",
      badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
      ctaClass:
        "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100",
    };
  }
  return {
    tier: "low",
    barClass: "bg-red-500",
    trackClass: "bg-red-100",
    percentTextClass: "text-red-700",
    badgeClass: "border-red-200 bg-red-50 text-red-700",
    ctaClass: "border-red-200 bg-red-50 text-red-700 hover:bg-red-100",
  };
}

export type ProfileMissingFields = {
  fullName: boolean;
  title: boolean;
  organization: boolean;
  about: boolean;
  avatarUrl: boolean;
  contact: boolean;
  socialLinks: boolean;
  skills: boolean;
};

export type ProfileSectionState = "complete" | "attention" | "missing";

export type ProfileSectionStatuses = {
  "user-info": { state: ProfileSectionState; missingCount: number };
  contact: { state: ProfileSectionState; missingCount: number };
  "social-links": { state: ProfileSectionState; missingCount: number };
  expertise: { state: ProfileSectionState; missingCount: number };
};

/**
 * Single authoritative map of which completion-tracked fields are missing.
 * Every percentage, checklist chip, nav badge, and field highlight derives
 * directly from this helper so indicators can never contradict one another.
 */
export function getProfileMissingFields(
  input: ProfileCompletionInput
): ProfileMissingFields {
  return {
    fullName: !input.fullName.trim(),
    title: !input.title.trim(),
    organization: !input.organization.trim(),
    about: !input.about.trim(),
    avatarUrl: !input.avatarUrl?.trim(),
    contact: input.contactConfigured === false,
    socialLinks: input.linksCount <= 0,
    skills: typeof input.skillsCount === "number" && input.skillsCount <= 0,
  };
}

/**
 * Computes per-section completion status for Profile Settings sidebar navigation.
 */
export function getProfileSectionStatuses(
  input: ProfileCompletionInput
): ProfileSectionStatuses {
  const missing = getProfileMissingFields(input);
  const userInfoMissing =
    Number(missing.avatarUrl) +
    Number(missing.fullName) +
    Number(missing.title) +
    Number(missing.organization) +
    Number(missing.about);
  const userInfoState: ProfileSectionState =
    userInfoMissing === 0
      ? "complete"
      : userInfoMissing === 5
        ? "missing"
        : "attention";

  const contactState: ProfileSectionState =
    input.contactConfigured === false ? "missing" : "complete";
  const socialState: ProfileSectionState =
    input.linksCount <= 0 ? "missing" : "complete";
  const expertiseState: ProfileSectionState =
    typeof input.skillsCount === "number" && input.skillsCount <= 0
      ? "missing"
      : "complete";

  return {
    "user-info": { state: userInfoState, missingCount: userInfoMissing },
    contact: { state: contactState, missingCount: Number(missing.contact) },
    "social-links": {
      state: socialState,
      missingCount: Number(missing.socialLinks),
    },
    expertise: { state: expertiseState, missingCount: Number(missing.skills) },
  };
}

/**
 * Points incomplete profiles directly to the next missing section in Profile Settings.
 */
export function getNextIncompleteProfileTarget(
  input: ProfileCompletionInput
): IncompleteProfileTarget {
  const missing = getProfileMissingFields(input);
  if (
    missing.fullName ||
    missing.title ||
    missing.organization ||
    missing.about ||
    missing.avatarUrl
  ) {
    return { href: "/profile", label: "Complete Profile Info" };
  }
  if (missing.contact) {
    return {
      href: "/profile/contact",
      label: "Add Contact Info",
    };
  }
  if (missing.socialLinks) {
    return {
      href: "/profile/social-links",
      label: "Add Social Links",
    };
  }
  if (missing.skills) {
    return {
      href: "/profile/expertise",
      label: "Add Skills & Expertise",
    };
  }
  return { href: "/profile", label: "Complete Profile" };
}
