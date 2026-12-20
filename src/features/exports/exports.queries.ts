import { getFullUserProfile } from "@/features/profile/profile.queries";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import { hasModulePermission } from "@/features/workspaces/permissions";
import { resolveActiveWorkspaceContext } from "@/features/workspaces/workspaces.queries";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export type ExportRequestSummary = {
  id: string;
  modules: string[];
  format: "csv" | "pdf" | "zip";
  status: string;
  fileName: string;
  fileSizeBytes: number;
  expiresAt: string | null;
  isExpired?: boolean;
  createdAt: string;
};

export async function getExportsBundle(): Promise<{
  profile: UserProfileBundle;
  exports: ExportRequestSummary[];
  canExportContacts: boolean;
  canExportNotes: boolean;
  tablesReady: boolean;
}> {
  const profile = await getFullUserProfile();
  const ws = profile.activeWorkspace;
  const scopedWorkspaceId = ws.isPersonal ? null : ws.id;
  const wsCtx =
    ws.role === "viewer" && scopedWorkspaceId
      ? await resolveActiveWorkspaceContext(profile.userId)
      : null;

  const canExportContacts = hasModulePermission({
    role: ws.role,
    isPersonal: ws.isPersonal,
    module: "contacts",
    action: "export",
    moduleOverrides: ws.modulePermissions,
    viewerShares: wsCtx?.viewerShares,
  });
  const canExportNotes = hasModulePermission({
    role: ws.role,
    isPersonal: ws.isPersonal,
    module: "smart_notes",
    action: "view",
    moduleOverrides: ws.modulePermissions,
    viewerShares: wsCtx?.viewerShares,
  });

  if (!isPublicSupabaseConfigured()) {
    return {
      profile,
      exports: [],
      canExportContacts,
      canExportNotes,
      tablesReady: false,
    };
  }

  const supabase = await createClient();
  const q = supabase
    .from("export_requests")
    .select(
      "id, scope, format, status, file_name, file_size_bytes, expires_at, created_at"
    )
    .eq("user_id", profile.userId)
    .order("created_at", { ascending: false })
    .limit(20);

  const { data, error } = scopedWorkspaceId
    ? await q.eq("workspace_id", scopedWorkspaceId)
    : await q.is("workspace_id", null);

  if (
    error &&
    (error.code === "PGRST205" ||
      error.code === "42P01" ||
      error.message?.includes("schema cache"))
  ) {
    return {
      profile,
      exports: [],
      canExportContacts,
      canExportNotes,
      tablesReady: false,
    };
  }

  const nowMs = Date.now();
  const exports: ExportRequestSummary[] = (data ?? []).map((row) => ({
    id: row.id,
    modules: Array.isArray(row.scope)
      ? row.scope.filter((x): x is string => typeof x === "string")
      : [],
    format:
      row.format === "pdf" || row.format === "zip" ? row.format : "csv",
    status: row.status,
    fileName: row.file_name ?? "avtive-export",
    fileSizeBytes: row.file_size_bytes ?? 0,
    expiresAt: row.expires_at,
    isExpired:
      row.expires_at != null && new Date(row.expires_at).getTime() < nowMs,
    createdAt: row.created_at,
  }));

  return {
    profile,
    exports,
    canExportContacts,
    canExportNotes,
    tablesReady: true,
  };
}
