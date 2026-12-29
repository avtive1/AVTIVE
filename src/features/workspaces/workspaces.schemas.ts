import { z } from "zod";
import { validateAndNormalizePhone } from "@/lib/validation/phone";
import type { WorkspaceRole } from "./workspaces.types";

export const WORKSPACE_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function sanitizeWorkspaceSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 52);
}

export function deriveUniqueWorkspaceSlug(
  name: string,
  suffixSeed: string
): string {
  const base = sanitizeWorkspaceSlug(name) || "workspace";
  const shortSuffix =
    suffixSeed
      .replace(/[^a-z0-9]/gi, "")
      .toLowerCase()
      .slice(0, 6) || "ws01";
  const combined = `${base.slice(0, 44)}-${shortSuffix}`;
  return combined.length >= 3 ? combined : `ws-${shortSuffix}`;
}

export function canEditWorkspace(role: WorkspaceRole): boolean {
  return role === "owner" || role === "admin";
}

export function canManageWorkspaceMembers(role: WorkspaceRole): boolean {
  return role === "owner" || role === "admin";
}

export function canDeleteWorkspace(
  role: WorkspaceRole,
  isPersonal: boolean
): boolean {
  return role === "owner" && !isPersonal;
}

const moduleActionEnum = z.enum([
  "view",
  "create",
  "edit",
  "delete",
  "share",
  "export",
  "invite",
  "remove",
  "assign_roles",
  "use_ai",
  "manage_settings",
]);

const modulePermissionsSchema = z
  .record(
    z.enum([
      "digital_cards",
      "contacts",
      "smart_notes",
      "ai_assistant",
      "workspace_members",
      "follow_ups",
      "workspace_settings",
    ]),
    z.array(moduleActionEnum).max(10)
  )
  .optional();

export const createWorkspaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Workspace name must be at least 2 characters.")
    .max(80, "Workspace name must be 80 characters or fewer."),
  workspaceType: z
    .enum(["business", "team", "freelance"])
    .optional()
    .default("business"),
  description: z
    .string()
    .trim()
    .max(300, "Description must be 300 characters or fewer.")
    .optional()
    .or(z.literal("")),
  slug: z
    .string()
    .trim()
    .max(60)
    .optional()
    .or(z.literal("")),
  iconUrl: z
    .string()
    .trim()
    .url("Workspace icon must be a valid image URL.")
    .refine(
      (v) => /^https?:\/\//i.test(v),
      "Workspace icon must use http or https."
    )
    .optional()
    .nullable()
    .or(z.literal("")),
  contactEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid contact email.")
    .max(254)
    .optional()
    .nullable()
    .or(z.literal("")),
  contactCountryCode: z.string().trim().max(8).optional().nullable(),
  contactPhone: z.string().trim().max(30).optional().nullable(),
  switchImmediately: z.boolean().optional().default(true),
}).superRefine((data, ctx) => {
  if (data.contactPhone && data.contactPhone.trim()) {
    const check = validateAndNormalizePhone({
      countryCode: data.contactCountryCode,
      phone: data.contactPhone,
    });
    if (!check.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["contactPhone"],
        message: check.message,
      });
    }
  }
});

export const updateWorkspaceSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspace identifier."),
  name: z
    .string()
    .trim()
    .min(2, "Workspace name must be at least 2 characters.")
    .max(80, "Workspace name must be 80 characters or fewer."),
  workspaceType: z
    .enum(["personal", "business", "team", "freelance"])
    .optional(),
  description: z
    .string()
    .trim()
    .max(300, "Description must be 300 characters or fewer.")
    .optional()
    .or(z.literal("")),
  iconUrl: z
    .string()
    .trim()
    .url("Workspace icon must be a valid image URL.")
    .refine(
      (v) => /^https?:\/\//i.test(v),
      "Workspace icon must use http or https."
    )
    .optional()
    .nullable()
    .or(z.literal("")),
  contactEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid contact email.")
    .max(254)
    .optional()
    .nullable()
    .or(z.literal("")),
  contactCountryCode: z.string().trim().max(8).optional().nullable(),
  contactPhone: z.string().trim().max(30).optional().nullable(),
}).superRefine((data, ctx) => {
  if (data.contactPhone && data.contactPhone.trim()) {
    const check = validateAndNormalizePhone({
      countryCode: data.contactCountryCode,
      phone: data.contactPhone,
    });
    if (!check.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["contactPhone"],
        message: check.message,
      });
    }
  }
});

export const inviteMemberSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspace identifier."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid collaborator email address.")
    .max(254),
  role: z.enum(["admin", "manager", "member", "viewer"]),
  departmentName: z.string().trim().max(80).optional().or(z.literal("")),
  grantPriorDataAccess: z.boolean().optional().default(false),
  modulePermissions: modulePermissionsSchema,
});

export const updateMemberRoleSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspace identifier."),
  memberId: z.string().uuid("Invalid member identifier."),
  role: z.enum(["admin", "manager", "member", "viewer"]),
  departmentName: z.string().trim().max(80).optional().nullable(),
  modulePermissions: modulePermissionsSchema,
});

export const transferOwnershipSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspace identifier."),
  targetAdminUserId: z.string().uuid("Select an existing Admin."),
});

export const workspaceLifecycleSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspace identifier."),
  action: z.enum(["deactivate", "reactivate", "request_deletion", "restore"]),
});

export const viewerShareSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspace identifier."),
  viewerUserId: z.string().uuid("Select a Viewer member."),
  moduleKey: z.enum([
    "digital_cards",
    "contacts",
    "smart_notes",
    "ai_assistant",
    "follow_ups",
  ]),
  recordId: z.string().uuid().optional().nullable(),
  allowedActions: z
    .array(z.enum(["view", "create", "edit", "delete", "share", "export", "use_ai"]))
    .min(1, "Select at least one permission.")
    .default(["view"]),
  notifyOnRevoke: z.boolean().optional().default(true),
});

export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;
export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
export type TransferOwnershipInput = z.infer<typeof transferOwnershipSchema>;
export type WorkspaceLifecycleInput = z.infer<typeof workspaceLifecycleSchema>;
export type ViewerShareInput = z.infer<typeof viewerShareSchema>;
