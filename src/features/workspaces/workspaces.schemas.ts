import { z } from "zod";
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

export function deriveUniqueWorkspaceSlug(name: string, suffixSeed: string): string {
  const base = sanitizeWorkspaceSlug(name) || "workspace";
  const shortSuffix = suffixSeed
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

export function canDeleteWorkspace(role: WorkspaceRole, isPersonal: boolean): boolean {
  return role === "owner" && !isPersonal;
}

export const createWorkspaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Workspace name must be at least 2 characters.")
    .max(80, "Workspace name must be 80 characters or fewer."),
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
    .refine((v) => /^https?:\/\//i.test(v), "Workspace icon must use http or https.")
    .optional()
    .nullable()
    .or(z.literal("")),
  switchImmediately: z.boolean().optional().default(true),
});

export const updateWorkspaceSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspace identifier."),
  name: z
    .string()
    .trim()
    .min(2, "Workspace name must be at least 2 characters.")
    .max(80, "Workspace name must be 80 characters or fewer."),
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
    .refine((v) => /^https?:\/\//i.test(v), "Workspace icon must use http or https.")
    .optional()
    .nullable()
    .or(z.literal("")),
});

export const inviteMemberSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspace identifier."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid collaborator email address.")
    .max(254),
  role: z.enum(["admin", "member"]),
});

export const updateMemberRoleSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspace identifier."),
  memberId: z.string().uuid("Invalid member identifier."),
  role: z.enum(["admin", "member"]),
});

export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;
export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
