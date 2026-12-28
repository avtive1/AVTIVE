/**
 * Single source of truth for V1 feature availability across Dashboard tiles,
 * Follow-up / Connection History, Header menus, Contacts inspector, and direct routes.
 *
 * Classification based on real backend & integration readiness:
 * - active: fully usable end-to-end in V1
 * - coming_soon: dependent on unconfigured external providers or paused for V1
 */
export type V1FeatureAvailability = "active" | "coming_soon";

export type V1FeatureKey =
  | "effortlessSharing"
  | "smartNotes"
  | "cardScanner"
  | "chatbot"
  | "autoReminder"
  | "linkedAccounts";

export type V1FeatureMeta = {
  key: V1FeatureKey;
  status: V1FeatureAvailability;
  label: string;
  subtitle: string;
  href: string;
  reason?: string;
};

export const V1_FEATURE_STATUS: Record<V1FeatureKey, V1FeatureMeta> = {
  effortlessSharing: {
    key: "effortlessSharing",
    status: "active",
    label: "Effortless Sharing",
    subtitle: "Link & QR Share",
    href: "/dashboard/nfc",
  },
  smartNotes: {
    key: "smartNotes",
    status: "coming_soon",
    label: "Smart Notes",
    subtitle: "Coming Soon",
    href: "/dashboard/notes",
    reason: "Recording and automated note processing are paused for Avtive V1.",
  },
  cardScanner: {
    key: "cardScanner",
    status: "active",
    label: "Card Scanner",
    subtitle: "OCR Scan",
    href: "/dashboard/scanner",
  },
  chatbot: {
    key: "chatbot",
    status: "active",
    label: "Chatbot",
    subtitle: "Assistant",
    href: "/dashboard/assistant",
  },
  autoReminder: {
    key: "autoReminder",
    status: "coming_soon",
    label: "Auto-Reminder",
    subtitle: "Coming Soon",
    href: "/dashboard/reminders",
    reason: "Automated reminder scheduling is paused for Avtive V1.",
  },
  linkedAccounts: {
    key: "linkedAccounts",
    status: "coming_soon",
    label: "Linked Accounts",
    subtitle: "Coming Soon",
    href: "/dashboard/linked-accounts",
    reason: "Third-party social account linking is paused for Avtive V1.",
  },
};

export function isFeatureComingSoon(key: V1FeatureKey): boolean {
  return V1_FEATURE_STATUS[key].status === "coming_soon";
}
