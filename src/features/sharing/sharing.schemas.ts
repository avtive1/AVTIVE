import { z } from "zod";

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Color must be a valid 6-digit hex code.");

const safeImageRefSchema = z
  .string()
  .trim()
  .nullable()
  .optional()
  .refine((val) => {
    if (!val) return true;
    if (val.startsWith("/images/")) return true;
    try {
      const parsed = new URL(val);
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
      return false;
    }
  }, "Image path must be a valid local asset or HTTP/HTTPS URL.");

const optionalHttpUrlSchema = z
  .string()
  .trim()
  .optional()
  .default("")
  .refine((val) => {
    if (!val) return true;
    try {
      const parsed = new URL(/^https?:\/\//i.test(val) ? val : `https://${val}`);
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
      return false;
    }
  }, "Please enter a valid HTTP or HTTPS URL.");

export const qrConfigSchema = z.object({
  qrColor: hexColorSchema,
  qrStyle: z.enum(["square", "rounded", "circle"]),
  qrLogoUrl: safeImageRefSchema,
});

export const badgeConfigSchema = z.object({
  badgeType: z.enum(["badge", "name_tag", "square"]),
  badgeFields: z.object({
    profilePhoto: z.boolean(),
    name: z.boolean(),
    jobTitle: z.boolean(),
    company: z.boolean(),
    location: z.boolean(),
    qrCodeLogo: z.boolean(),
    qrCode: z.boolean(),
    socialMedia: z.boolean(),
    callToAction: z.boolean(),
  }),
  badgeCta: z
    .string()
    .trim()
    .min(1, "Call to action text is required.")
    .max(60, "Call to action must be 60 characters or fewer."),
});

export const virtualBgConfigSchema = z.object({
  vbColor: hexColorSchema,
  vbFields: z.object({
    condensedView: z.boolean(),
    qrCode: z.boolean(),
    name: z.boolean(),
    jobTitle: z.boolean(),
    location: z.boolean(),
    company: z.boolean(),
    qrCodeLogo: z.boolean(),
  }),
  vbSource: z.enum(["library", "upload"]),
  vbImageUrl: z
    .string()
    .trim()
    .min(1, "Select or upload a background image.")
    .refine((val) => {
      if (val.startsWith("/images/")) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
      } catch {
        return false;
      }
    }, "Background image must be a valid library asset or uploaded URL."),
});

export const emailSignatureConfigSchema = z.object({
  sigAvatarUrl: safeImageRefSchema,
  sigBannerUrl: safeImageRefSchema,
  sigLinkUrl: optionalHttpUrlSchema,
  sigFields: z.object({
    name: z.boolean(),
    jobTitle: z.boolean(),
    company: z.boolean(),
    phoneNumber: z.boolean(),
    location: z.boolean(),
    includeQrCode: z.boolean(),
    website: z.boolean(),
    socialMedia: z.boolean(),
  }),
  sigDisclaimer: z
    .string()
    .trim()
    .max(300, "Disclaimer must be 300 characters or fewer.")
    .optional()
    .default(""),
});

export const sharingConfigPatchSchema = z.object({
  qrColor: hexColorSchema.optional(),
  qrStyle: z.enum(["square", "rounded", "circle"]).optional(),
  qrLogoUrl: safeImageRefSchema.optional(),
  badgeType: z.enum(["badge", "name_tag", "square"]).optional(),
  badgeFields: badgeConfigSchema.shape.badgeFields.optional(),
  badgeCta: badgeConfigSchema.shape.badgeCta.optional(),
  vbColor: hexColorSchema.optional(),
  vbFields: virtualBgConfigSchema.shape.vbFields.optional(),
  vbSource: z.enum(["library", "upload"]).optional(),
  vbImageUrl: virtualBgConfigSchema.shape.vbImageUrl.optional(),
  sigAvatarUrl: safeImageRefSchema.optional(),
  sigBannerUrl: safeImageRefSchema.optional(),
  sigLinkUrl: optionalHttpUrlSchema.optional(),
  sigFields: emailSignatureConfigSchema.shape.sigFields.optional(),
  sigDisclaimer: z.string().trim().max(300).optional(),
});

export type SharingConfigPatch = z.infer<typeof sharingConfigPatchSchema>;
