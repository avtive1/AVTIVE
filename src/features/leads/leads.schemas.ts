import { z } from "zod";

const SAFE_FIELD_KEY_REGEX = /^[a-z0-9][a-z0-9_-]{0,48}$/;

export const leadCaptureFieldSchema = z.object({
  id: z.string().trim().min(1).max(60),
  key: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .regex(SAFE_FIELD_KEY_REGEX, "Field key must contain only letters, numbers, dashes, or underscores."),
  label: z
    .string()
    .trim()
    .min(1, "Field label is required.")
    .max(60, "Field label must be 60 characters or fewer."),
  type: z.enum(["text", "email", "phone", "url", "textarea"]),
  placeholder: z.string().trim().max(120).default(""),
  enabled: z.boolean(),
  required: z.boolean(),
  order: z.number().int().min(0).max(50),
});

export const leadCaptureConfigSchema = z
  .object({
    enabled: z.boolean(),
    headerText: z
      .string()
      .trim()
      .min(2, "Form heading is required.")
      .max(120, "Form heading must be 120 characters or fewer."),
    disclaimerText: z
      .string()
      .trim()
      .min(2, "Disclaimer text is required.")
      .max(240, "Disclaimer must be 240 characters or fewer."),
    buttonText: z
      .string()
      .trim()
      .min(1, "Contact button text is required.")
      .max(40, "Contact button text must be 40 characters or fewer."),
    fields: z
      .array(leadCaptureFieldSchema)
      .min(1, "At least one lead capture field is required.")
      .max(12, "At most 12 lead capture fields are supported."),
  })
  .superRefine((val, ctx) => {
    const keys = new Set<string>();
    for (const field of val.fields) {
      if (keys.has(field.key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["fields"],
          message: `Duplicate field key "${field.key}".`,
        });
      }
      keys.add(field.key);
    }

    const hasEnabledField = val.fields.some((field) => field.enabled);
    if (!hasEnabledField) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fields"],
        message: "Keep at least one form field enabled.",
      });
    }

    const fullNameField = val.fields.find((field) => field.key === "full_name");
    if (fullNameField && !fullNameField.enabled) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fields"],
        message: "Full Name must stay enabled so captured leads include a contact name.",
      });
    }
  });

/**
 * Follow-up message template schema (PDF Page 16).
 * The 200-character body limit is intentional to match the approved Avtive UI design
 * (`0/200` counter) and keep automated WhatsApp/messaging follow-ups concise.
 */
export const followUpMessageSchema = z.object({
  messageEnabled: z.boolean(),
  messagePlatform: z.enum(["whatsapp", "sms", "linkedin"]),
  messageFromHeader: z
    .string()
    .trim()
    .min(1, "From Header is required.")
    .max(80, "From Header must be 80 characters or fewer."),
  messageBody: z
    .string()
    .trim()
    .min(1, "Message text is required.")
    .max(200, "Follow-up message must be 200 characters or fewer."),
  messageCta: z
    .string()
    .trim()
    .min(1, "Call to action is required.")
    .max(60, "Call to action must be 60 characters or fewer."),
  messageDelayMinutes: z.number().int().min(0).max(43200),
  messageExtraFields: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
});

const EMAIL_SIMPLE_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseEmailList(raw: string): string[] {
  return raw
    .split(/[,\s;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export const followUpAttachmentSchema = z.object({
  name: z.string().trim().min(1).max(160),
  path: z.string().trim().min(1).max(300),
  size: z.number().int().min(1).max(10_485_760),
  mimeType: z.string().trim().max(120).optional(),
});

export const followUpEmailSchema = z
  .object({
    emailEnabled: z.boolean(),
    emailTo: z
      .string()
      .trim()
      .min(1, "Recipient field is required.")
      .max(160, "Recipient field must be 160 characters or fewer."),
    emailCc: z
      .string()
      .trim()
      .max(320, "CC recipients must be 320 characters or fewer."),
    emailSubject: z
      .string()
      .trim()
      .min(1, "Email subject is required.")
      .max(160, "Email subject must be 160 characters or fewer."),
    emailBody: z
      .string()
      .trim()
      .min(1, "Email message is required.")
      .max(200, "Follow-up email message must be 200 characters or fewer."),
    emailDelayMinutes: z.number().int().min(0).max(43200),
    emailExtraFields: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
    emailAttachments: z.array(followUpAttachmentSchema).max(5).optional().default([]),
  })
  .superRefine((val, ctx) => {
    if (val.emailCc.trim()) {
      const recipients = parseEmailList(val.emailCc);
      for (const email of recipients) {
        if (!EMAIL_SIMPLE_REGEX.test(email)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["emailCc"],
            message: `Invalid CC email address: "${email}".`,
          });
        }
      }
    }
  });

export const publicLeadSubmitSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/, "Invalid profile link."),
  source: z.enum(["qr_code", "shared_link", "nfc", "qr", "link"]).default("shared_link"),
  clientSubmissionId: z
    .string()
    .trim()
    .min(8, "Submission identifier is required.")
    .max(100),
  visitorName: z
    .string()
    .trim()
    .min(1, "Please enter your name.")
    .max(120, "Name must be 120 characters or fewer."),
  visitorEmail: z
    .string()
    .trim()
    .email("Please enter a valid email address.")
    .max(160)
    .optional()
    .or(z.literal("")),
  visitorPhone: z
    .string()
    .trim()
    .max(40, "Phone number must be 40 characters or fewer.")
    .optional()
    .or(z.literal("")),
  location: z.string().trim().max(120).optional().or(z.literal("")),
  customFields: z
    .record(z.string().trim().min(1).max(60), z.string().trim().max(300))
    .default({})
    .refine((record) => Object.keys(record).length <= 12, {
      message: "Too many custom fields supplied.",
    }),
  communicationConsent: z.boolean().default(true),
  submittedOfflineAt: z.string().datetime().optional().nullable(),
});

export const connectionResponseSchema = z.object({
  token: z
    .string()
    .trim()
    .min(16, "Invalid connection token.")
    .max(128, "Invalid connection token."),
  decision: z.enum(["accepted", "rejected"]),
});

export const connectionStatusUpdateSchema = z.object({
  connectionId: z.string().uuid("Invalid connection ID."),
  status: z.enum(["pending", "accepted", "rejected"]),
});

export const schedulePendingReminderSchema = z.object({
  connectionId: z.string().uuid("Invalid connection ID."),
  delayMinutes: z.number().int().min(5).max(10080).optional(),
});

export const cancelScheduledJobSchema = z.string().uuid("Invalid scheduled job ID.");

export type LeadCaptureConfigInput = z.infer<typeof leadCaptureConfigSchema>;
export type FollowUpMessageInput = z.infer<typeof followUpMessageSchema>;
export type FollowUpEmailInput = z.infer<typeof followUpEmailSchema>;
export type PublicLeadSubmitInput = z.infer<typeof publicLeadSubmitSchema>;
