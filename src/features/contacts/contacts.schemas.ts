import { z } from "zod";
import { normalizeWebsiteUrl } from "@/features/dashboard/card-scanner.helpers";
import { validateEmailSyntaxAndStructure } from "@/lib/validation/email-syntax";

export const createOrUpdateContactSchema = z.object({
  id: z.string().uuid().optional(),
  fullName: z
    .string()
    .trim()
    .min(1, "Contact name is required.")
    .max(120, "Contact name is too long."),
  title: z.string().trim().max(120).optional().default(""),
  company: z.string().trim().max(120).optional().default(""),
  email: z
    .string()
    .trim()
    .max(160)
    .refine(
      (v) => !v || validateEmailSyntaxAndStructure(v).valid,
      "Please enter a valid email address with a complete domain."
    )
    .optional()
    .or(z.literal("")),
  phone: z.string().trim().max(40).optional().default(""),
  website: z
    .string()
    .trim()
    .max(200)
    .refine(
      (v) => !v || Boolean(normalizeWebsiteUrl(v)),
      "Please enter a valid website URL (e.g. https://example.com)."
    )
    .optional()
    .or(z.literal("")),
  handle: z.string().trim().max(120).optional().default(""),
  location: z.string().trim().max(120).optional().default(""),
  category: z.string().trim().max(60).optional().default(""),
  notes: z.string().trim().max(2000).optional().default(""),
  relationshipType: z
    .enum(["confirmed_avtive_connection", "captured_contact"])
    .optional()
    .default("captured_contact"),
  source: z
    .enum(["nfc", "qr_code", "shared_link", "card_scan", "manual"])
    .optional()
    .default("manual"),
});

export const contactTagSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Tag name is required.")
    .max(40, "Tag name must be 40 characters or fewer."),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Select a valid hex color.")
    .default("#335CFF"),
});

export type CreateOrUpdateContactInput = z.infer<
  typeof createOrUpdateContactSchema
>;
export type ContactTagInput = z.infer<typeof contactTagSchema>;
