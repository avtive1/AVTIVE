export type CardSectionKey =
  | "about"
  | "social"
  | "portfolio"
  | "services"
  | "skills"
  | "contact"
  | "coverLetter"
  | "recommendations";

export type CardFieldVisibilityKey =
  | "title"
  | "organization"
  | "location"
  | "email"
  | "phone"
  | "address"
  | "website";

export type CardVisibilityConfig = {
  fields: Record<CardFieldVisibilityKey, boolean>;
  sections: Record<CardSectionKey, boolean>;
  sectionOrder: CardSectionKey[];
};

export const ALL_CARD_SECTIONS: readonly {
  key: CardSectionKey;
  label: string;
}[] = [
  { key: "about", label: "About" },
  { key: "social", label: "Social Links" },
  { key: "portfolio", label: "Portfolio" },
  { key: "services", label: "Services" },
  { key: "skills", label: "Skills" },
  { key: "contact", label: "Contact Information" },
  { key: "coverLetter", label: "Cover Letter" },
  { key: "recommendations", label: "Recommendations" },
] as const;

export const ALL_CARD_FIELDS: readonly {
  key: CardFieldVisibilityKey;
  label: string;
}[] = [
  { key: "title", label: "Job Title / Designation" },
  { key: "organization", label: "Organization / Company" },
  { key: "location", label: "Location" },
  { key: "email", label: "Email Address" },
  { key: "phone", label: "Phone Number" },
  { key: "address", label: "Street Address" },
  { key: "website", label: "Website URL" },
] as const;

export const DEFAULT_CARD_VISIBILITY: CardVisibilityConfig = {
  fields: {
    title: true,
    organization: true,
    location: true,
    email: true,
    phone: true,
    address: true,
    website: true,
  },
  sections: {
    about: true,
    social: true,
    portfolio: true,
    services: true,
    skills: true,
    contact: true,
    coverLetter: true,
    recommendations: true,
  },
  sectionOrder: [
    "about",
    "social",
    "portfolio",
    "services",
    "skills",
    "contact",
    "coverLetter",
    "recommendations",
  ],
};

export function normalizeCardVisibilityConfig(
  raw: unknown
): CardVisibilityConfig {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const rawFields =
    obj.fields && typeof obj.fields === "object" && !Array.isArray(obj.fields)
      ? (obj.fields as Record<string, unknown>)
      : {};
  const rawSections =
    obj.sections &&
    typeof obj.sections === "object" &&
    !Array.isArray(obj.sections)
      ? (obj.sections as Record<string, unknown>)
      : {};

  const fields = { ...DEFAULT_CARD_VISIBILITY.fields };
  for (const { key } of ALL_CARD_FIELDS) {
    if (typeof rawFields[key] === "boolean") {
      fields[key] = rawFields[key] as boolean;
    }
  }

  const sections = { ...DEFAULT_CARD_VISIBILITY.sections };
  for (const { key } of ALL_CARD_SECTIONS) {
    if (typeof rawSections[key] === "boolean") {
      sections[key] = rawSections[key] as boolean;
    }
  }

  const validKeys = new Set<CardSectionKey>(
    DEFAULT_CARD_VISIBILITY.sectionOrder
  );
  const rawOrder = Array.isArray(obj.sectionOrder) ? obj.sectionOrder : [];
  const seen = new Set<CardSectionKey>();
  const sectionOrder: CardSectionKey[] = [];

  for (const entry of rawOrder) {
    if (typeof entry === "string" && validKeys.has(entry as CardSectionKey)) {
      const k = entry as CardSectionKey;
      if (!seen.has(k)) {
        seen.add(k);
        sectionOrder.push(k);
      }
    }
  }
  for (const k of DEFAULT_CARD_VISIBILITY.sectionOrder) {
    if (!seen.has(k)) {
      sectionOrder.push(k);
    }
  }

  return { fields, sections, sectionOrder };
}
