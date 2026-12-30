export type LeadsSection = "follow-up" | "capture" | "follow-up-email";

export type LeadCaptureFieldType = "text" | "email" | "phone" | "url" | "textarea";

export type LeadCaptureField = {
  id: string;
  key: string;
  label: string;
  type: LeadCaptureFieldType;
  placeholder: string;
  enabled: boolean;
  required: boolean;
  order: number;
};

export type LeadCaptureConfig = {
  enabled: boolean;
  headerText: string;
  disclaimerText: string;
  buttonText: string;
  fields: LeadCaptureField[];
};

export type FollowUpPlatform = "whatsapp" | "sms" | "linkedin";

export type FollowUpAttachment = {
  name: string;
  path: string;
  size: number;
  mimeType?: string;
};

export type FollowUpConfig = {
  messageEnabled: boolean;
  messagePlatform: FollowUpPlatform;
  messageFromHeader: string;
  messageBody: string;
  messageCta: string;
  messageDelayMinutes: number;
  messageExtraFields: string[];
  emailEnabled: boolean;
  emailTo: string;
  emailCc: string;
  emailSubject: string;
  emailBody: string;
  emailDelayMinutes: number;
  emailExtraFields: string[];
  emailAttachments?: FollowUpAttachment[];
};

/**
 * Returns Lead Capture field keys required to fulfill the workspace's active
 * Follow-up channels (Section 11.2 channel-dependent capture requirements).
 */
export function getRequiredLeadFieldsForFollowUp(followUp: {
  emailEnabled: boolean;
  messageEnabled: boolean;
  messagePlatform: FollowUpPlatform;
}): { key: string; label: string; type: LeadCaptureFieldType; reason: string }[] {
  const required: {
    key: string;
    label: string;
    type: LeadCaptureFieldType;
    reason: string;
  }[] = [];

  if (followUp.emailEnabled) {
    required.push({
      key: "email",
      label: "Email Address",
      type: "email",
      reason: "Required for automated Follow-Up Email delivery.",
    });
  }

  if (followUp.messageEnabled) {
    if (followUp.messagePlatform === "whatsapp" || followUp.messagePlatform === "sms") {
      required.push({
        key: "phone",
        label: "Phone Number",
        type: "phone",
        reason: `Required for ${followUp.messagePlatform === "whatsapp" ? "WhatsApp" : "SMS"} follow-up messaging.`,
      });
    } else if (followUp.messagePlatform === "linkedin") {
      required.push({
        key: "linkedin",
        label: "LinkedIn Profile URL",
        type: "url",
        reason: "Required for LinkedIn follow-up messaging.",
      });
    }
  }

  return required;
}

export type ConnectionSource =
  | "nfc"
  | "qr_code"
  | "shared_link"
  | "card_scan"
  | "manual";

export type PublicLeadSource = "nfc" | "qr_code" | "shared_link";

export type ConnectionStatus = "pending" | "accepted" | "rejected";

export type FollowUpDeliveryStatus =
  | "none"
  | "scheduled"
  | "sent"
  | "failed"
  | "opted_out";

export type ConnectionRecord = {
  id: string;
  workspaceId?: string | null;
  workspaceName?: string | null;
  contactName: string;
  contactTitle: string | null;
  contactCompany: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactWebsite: string | null;
  contactHandle: string | null;
  location: string | null;
  meetingAt: string;
  source: ConnectionSource;
  status: ConnectionStatus;
  followUpStatus: FollowUpDeliveryStatus;
  notes: string | null;
  customFields?: Record<string, string>;
  customFieldLabels?: Record<string, string>;
  respondedAt: string | null;
  createdAt: string;
};

export function formatCustomFieldLabel(
  key: string,
  labelMap?: Record<string, string>
): string {
  const mapped = labelMap?.[key]?.trim();
  if (mapped) return mapped;
  return key
    .replace(/[_-]+/g, " ")
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export type ScheduledJobSummary = {
  id: string;
  jobType:
  | "follow_up_email"
  | "follow_up_message"
  | "personal_reminder"
  | "pending_connection_reminder";
  connectionId: string | null;
  scheduledFor: string;
  status:
  | "pending"
  | "processing"
  | "sent"
  | "cancelled"
  | "failed"
  | "provider_unconfigured";
  lastError: string | null;
  recipientLabel: string;
};

export type ProviderAvailability = {
  emailConfigured: boolean;
  emailProvider: string;
  messagingConfigured: boolean;
  messagingProvider: string;
  cronConfigured: boolean;
};

export const FOLLOW_UP_TEMPLATE_TOKENS = [
  { token: "{{lead_name}}", label: "Lead Name" },
  { token: "{{owner_name}}", label: "Your Name" },
  { token: "{{lead_email}}", label: "Lead Email" },
  { token: "{{owner_title}}", label: "Your Title" },
  { token: "{{profile_url}}", label: "Profile Link" },
] as const;

export const FOLLOW_UP_PLATFORMS: {
  id: FollowUpPlatform;
  label: string;
  defaultCta: string;
}[] = [
    { id: "whatsapp", label: "WhatsApp", defaultCta: "WhatsApp/Call" },
    { id: "sms", label: "SMS", defaultCta: "Send SMS" },
    { id: "linkedin", label: "LinkedIn", defaultCta: "Message on LinkedIn" },
  ];

export const FOLLOW_UP_CTA_OPTIONS = [
  "WhatsApp/Call",
  "Send SMS",
  "Message on LinkedIn",
  "Send Message",
  "Schedule Meeting",
  "View Digital Card",
  "Reply Directly",
] as const;

export const CONNECTION_SOURCE_LABELS: Record<ConnectionSource, string> = {
  nfc: "NFC",
  qr_code: "QR code",
  shared_link: "Shared link",
  card_scan: "Card scan",
  manual: "Manual",
};

export const DEFAULT_LEAD_CAPTURE_FIELDS: LeadCaptureField[] = [
  {
    id: "full_name",
    key: "full_name",
    label: "Full Name",
    type: "text",
    placeholder: "Your full name",
    enabled: true,
    required: true,
    order: 0,
  },
  {
    id: "email",
    key: "email",
    label: "Email Address",
    type: "email",
    placeholder: "you@example.com",
    enabled: true,
    required: true,
    order: 1,
  },
  {
    id: "phone",
    key: "phone",
    label: "Phone Number",
    type: "phone",
    placeholder: "(555) 000-0000",
    enabled: true,
    required: false,
    order: 2,
  },
  {
    id: "company",
    key: "company",
    label: "Company",
    type: "text",
    placeholder: "Your company",
    enabled: true,
    required: false,
    order: 3,
  },
  {
    id: "designation",
    key: "designation",
    label: "Designation",
    type: "text",
    placeholder: "Your role or title",
    enabled: true,
    required: false,
    order: 4,
  },
];

export function createDefaultLeadCaptureConfig(
  ownerName?: string
): LeadCaptureConfig {
  const cleanName = ownerName?.trim();
  return {
    enabled: true,
    headerText: cleanName
      ? `Share your info with ${cleanName}`
      : "Share your info back",
    disclaimerText: "Avtive does not share or sell your data",
    buttonText: "Connect",
    fields: DEFAULT_LEAD_CAPTURE_FIELDS.map((field) => ({ ...field })),
  };
}

export function createDefaultFollowUpConfig(
  ownerName?: string
): FollowUpConfig {
  const cleanName = ownerName?.trim() || "Avtive Member";
  return {
    messageEnabled: false,
    messagePlatform: "whatsapp",
    messageFromHeader: cleanName,
    messageBody:
      "Hi {{owner_name}} and {{lead_name}}, You both connected via Avtive and this is an automatic intro. Reply to continue.",
    messageCta: "WhatsApp/Call",
    messageDelayMinutes: 0,
    messageExtraFields: [],
    emailEnabled: false,
    emailTo: "{{lead_email}}",
    emailCc: "",
    emailSubject: "{{owner_name}} <> {{lead_name}} | Avtive Intro",
    emailBody:
      "Hi {{owner_name}} and {{lead_name}}, You both connected via Avtive and this is an automatic email intro. Reply to continue.",
    emailDelayMinutes: 0,
    emailExtraFields: [],
  };
}

export function normalizePublicLeadSource(
  raw: string | null | undefined
): PublicLeadSource {
  const normalized = (raw ?? "").trim().toLowerCase();
  if (normalized === "qr" || normalized === "qr_code") return "qr_code";
  if (normalized === "nfc") return "nfc";
  return "shared_link";
}

export function renderFollowUpTemplate(
  template: string,
  variables: {
    ownerName: string;
    leadName: string;
    leadEmail?: string;
    ownerTitle?: string;
    profileUrl?: string;
  }
): string {
  return template
    .replaceAll("{{owner_name}}", variables.ownerName || "Avtive Member")
    .replaceAll("{{lead_name}}", variables.leadName || "New Connection")
    .replaceAll("{{lead_email}}", variables.leadEmail || "")
    .replaceAll("{{owner_title}}", variables.ownerTitle || "")
    .replaceAll("{{profile_url}}", variables.profileUrl || "");
}

export function splitDelayMinutes(totalMinutes: number): {
  hours: number;
  minutes: number;
} {
  const safe = Math.max(0, Math.min(43200, Math.floor(totalMinutes)));
  return {
    hours: Math.floor(safe / 60),
    minutes: safe % 60,
  };
}

export function formatDelayClock(totalMinutes: number): string {
  const { hours, minutes } = splitDelayMinutes(totalMinutes);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function parseLeadCaptureFields(raw: unknown): LeadCaptureField[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_LEAD_CAPTURE_FIELDS.map((field) => ({ ...field }));
  }

  const parsed: LeadCaptureField[] = [];
  const seenKeys = new Set<string>();

  raw.forEach((entry, index) => {
    if (typeof entry !== "object" || entry === null) return;
    const record = entry as Record<string, unknown>;
    const label =
      typeof record.label === "string" ? record.label.trim() : "";
    if (!label) return;

    const rawKey =
      typeof record.key === "string" && record.key.trim()
        ? record.key.trim()
        : label
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "_")
          .replace(/^_+|_+$/g, "");
    const key = rawKey || `field_${index + 1}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);

    const rawType = typeof record.type === "string" ? record.type : "text";
    const type: LeadCaptureFieldType =
      rawType === "email" ||
        rawType === "phone" ||
        rawType === "url" ||
        rawType === "textarea"
        ? rawType
        : "text";

    parsed.push({
      id:
        typeof record.id === "string" && record.id.trim()
          ? record.id.trim()
          : key,
      key,
      label: label.slice(0, 60),
      type,
      placeholder:
        typeof record.placeholder === "string"
          ? record.placeholder.trim().slice(0, 120)
          : `Enter ${label.toLowerCase()}`,
      enabled:
        key === "full_name"
          ? true
          : typeof record.enabled === "boolean"
            ? record.enabled
            : true,
      required:
        key === "full_name"
          ? true
          : typeof record.required === "boolean"
            ? record.required
            : false,
      order:
        typeof record.order === "number" && Number.isFinite(record.order)
          ? record.order
          : index,
    });
  });

  if (parsed.length === 0) {
    return DEFAULT_LEAD_CAPTURE_FIELDS.map((field) => ({ ...field }));
  }

  return parsed
    .sort((a, b) => a.order - b.order)
    .map((field, index) => ({ ...field, order: index }));
}
