"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRightLeft,
  Check,
  Copy,
  Eye,
  Layers,
  Loader2,
  Mail,
  PauseCircle,
  PlayCircle,
  Plus,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Trash2,
  Upload,
  UserMinus,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DashboardToolShell } from "@/features/dashboard/components/DashboardToolShell";
import type { NotificationRecord } from "@/features/dashboard/integrations.types";
import { MAX_PROFILE_MEDIA_BYTES } from "@/features/profile/profile.schemas";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import {
  canDeactivateOrReactivateWorkspace,
  canManageViewerShares,
  canRequestOrRestoreWorkspaceDeletion,
  canTransferWorkspaceOwnership,
  DEFAULT_ROLE_PERMISSIONS,
  MAX_WORKSPACES_PER_USER,
  WORKSPACE_MODULES,
} from "../permissions";
import {
  createWorkspaceAction,
  inviteWorkspaceMemberAction,
  removeWorkspaceMemberAction,
  revokeViewerShareAction,
  revokeWorkspaceInvitationAction,
  setWorkspaceLifecycleAction,
  shareWithViewerAction,
  switchActiveWorkspaceAction,
  transferWorkspaceOwnershipAction,
  updateWorkspaceAction,
  updateWorkspaceMemberRoleAction,
} from "../workspaces.actions";
import {
  canEditWorkspace,
  canManageWorkspaceMembers,
  sanitizeWorkspaceSlug,
} from "../workspaces.schemas";
import type {
  WorkspaceInvitationRecord,
  WorkspaceMemberRecord,
  WorkspaceModuleKey,
  WorkspaceModulePermissions,
  WorkspacePermissionAction,
  WorkspaceRole,
  WorkspaceSummary,
  WorkspaceType,
  WorkspaceViewerShareRecord,
} from "../workspaces.types";

type WorkspacesManagerProps = {
  profile: UserProfileBundle;
  notifications: NotificationRecord[];
  members: WorkspaceMemberRecord[];
  invitations: WorkspaceInvitationRecord[];
  viewerShares?: WorkspaceViewerShareRecord[];
  inactiveOwnedWorkspaces?: WorkspaceSummary[];
  ownedWorkspaceCount?: number;
  openCreateInitially?: boolean;
};

const WORKSPACE_TYPE_LABELS: Record<WorkspaceType, string> = {
  personal: "Personal",
  business: "Business / Company",
  team: "Team / Department",
  freelance: "Freelance",
};

const ROLE_LABELS: Record<WorkspaceRole, string> = {
  owner: "Owner",
  admin: "Admin",
  manager: "Manager",
  member: "Member",
  viewer: "Viewer",
};

const VIEWER_MODULES: {
  key: Exclude<WorkspaceModuleKey, "workspace_members" | "workspace_settings">;
  label: string;
}[] = [
  { key: "digital_cards", label: "Digital Cards" },
  { key: "contacts", label: "Contacts & Connection History" },
  { key: "smart_notes", label: "Smart Notes" },
  { key: "ai_assistant", label: "AI Assistant" },
  { key: "follow_ups", label: "Follow-ups" },
];

/**
 * Full V1 Workspace Management: 4 workspace types, atomic 3-workspace limit,
 * 5 predefined roles, module-based permission checklist, Viewer sharing/revocation,
 * Owner-only transfer/deactivate/reactivate/30-day deletion recovery.
 */
export function WorkspacesManager({
  profile,
  notifications,
  members,
  invitations,
  viewerShares = [],
  inactiveOwnedWorkspaces = [],
  ownedWorkspaceCount = 1,
  openCreateInitially = false,
}: WorkspacesManagerProps) {
  const router = useRouter();
  const activeWs = profile.activeWorkspace;
  const workspaces = profile.workspaces;
  const tablesReady = profile.workspacesReady;
  const atWorkspaceLimit = ownedWorkspaceCount >= MAX_WORKSPACES_PER_USER;

  const [showCreateForm, setShowCreateForm] = useState(
    openCreateInitially && !atWorkspaceLimit
  );
  const [createName, setCreateName] = useState("");
  const [createType, setCreateType] = useState<"business" | "team" | "freelance">(
    "business"
  );
  const [createSlug, setCreateSlug] = useState("");
  const [createDescription, setCreateDescription] = useState("");
  const [createIconUrl, setCreateIconUrl] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [editName, setEditName] = useState(activeWs.name);
  const [editType, setEditType] = useState<WorkspaceType>(
    activeWs.workspaceType ?? (activeWs.isPersonal ? "personal" : "business")
  );
  const [editDescription, setEditDescription] = useState(
    activeWs.description ?? ""
  );
  const [editIconUrl, setEditIconUrl] = useState<string | null>(
    activeWs.iconUrl
  );
  const [savingEdit, setSavingEdit] = useState(false);

  const [prevActiveKey, setPrevActiveKey] = useState(
    `${activeWs.id}|${activeWs.name}|${activeWs.workspaceType ?? ""}|${activeWs.description ?? ""}|${activeWs.iconUrl ?? ""}`
  );
  const currentActiveKey = `${activeWs.id}|${activeWs.name}|${activeWs.workspaceType ?? ""}|${activeWs.description ?? ""}|${activeWs.iconUrl ?? ""}`;
  if (prevActiveKey !== currentActiveKey) {
    setPrevActiveKey(currentActiveKey);
    setEditName(activeWs.name);
    setEditType(
      activeWs.workspaceType ?? (activeWs.isPersonal ? "personal" : "business")
    );
    setEditDescription(activeWs.description ?? "");
    setEditIconUrl(activeWs.iconUrl);
  }

  // Lifecycle & transfer state
  const [confirmLifecycle, setConfirmLifecycle] = useState<
    "deactivate" | "request_deletion" | null
  >(null);
  const [transferTargetUserId, setTransferTargetUserId] = useState("");
  const [confirmTransfer, setConfirmTransfer] = useState(false);

  // Invite state (all 4 non-owner predefined roles)
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Exclude<WorkspaceRole, "owner">>(
    "member"
  );
  const [inviteDept, setInviteDept] = useState("");
  const [grantPriorData, setGrantPriorData] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [latestInviteUrl, setLatestInviteUrl] = useState("");
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Member permissions modal/editor state
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editingMemberRole, setEditingMemberRole] =
    useState<Exclude<WorkspaceRole, "owner">>("member");
  const [editingMemberDept, setEditingMemberDept] = useState("");
  const [editingPerms, setEditingPerms] = useState<WorkspaceModulePermissions>(
    {}
  );

  // Viewer sharing state
  const viewerMembers = members.filter((m) => m.role === "viewer");
  const adminMembers = members.filter((m) => m.role === "admin");
  const [shareViewerId, setShareViewerId] = useState("");
  const [shareModule, setShareModule] = useState<
    Exclude<WorkspaceModuleKey, "workspace_members" | "workspace_settings">
  >("contacts");
  const [shareRecordId, setShareRecordId] = useState("");
  const [shareActions, setShareActions] = useState<
    ("view" | "create" | "edit" | "delete" | "share" | "export" | "use_ai")[]
  >(["view"]);
  const [shareNotifyOnRevoke, setShareNotifyOnRevoke] = useState(true);

  const [uploadingTarget, setUploadingTarget] = useState<
    "create" | "edit" | null
  >(null);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const createIconInputRef = useRef<HTMLInputElement | null>(null);
  const editIconInputRef = useRef<HTMLInputElement | null>(null);

  const canEditActive = canEditWorkspace(activeWs.role);
  const canManageActive = canManageWorkspaceMembers(activeWs.role);
  const canTransferActive = canTransferWorkspaceOwnership(
    activeWs.role,
    activeWs.isPersonal
  );
  const canLifecycleActive = canDeactivateOrReactivateWorkspace(
    activeWs.role,
    activeWs.isPersonal
  );
  const canRequestDeleteActive = canRequestOrRestoreWorkspaceDeletion(
    activeWs.role,
    activeWs.isPersonal
  );
  const canShareViewer = canManageViewerShares(activeWs.role);

  const handleIconUpload = async (
    target: "create" | "edit",
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setFeedback(null);
    if (file.size > MAX_PROFILE_MEDIA_BYTES) {
      setFeedback({ type: "error", text: "Workspace logo exceeds the 5 MB limit." });
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setFeedback({
        type: "error",
        text: "Only JPEG, PNG, and WebP logos are supported.",
      });
      return;
    }

    setUploadingTarget(target);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("kind", "workspace-icon");
      const res = await fetch("/api/profile/media", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as {
        ok: boolean;
        url?: string;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.url) {
        setFeedback({
          type: "error",
          text: json.error || "Failed to upload workspace logo.",
        });
        return;
      }
      if (target === "create") setCreateIconUrl(json.url);
      else setEditIconUrl(json.url);
      setFeedback({
        type: "success",
        text: "Workspace logo uploaded. Save your workspace to apply it.",
      });
    } catch {
      setFeedback({ type: "error", text: "Network error uploading logo." });
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleSwitch = async (ws: WorkspaceSummary) => {
    if (ws.id === activeWs.id) return;
    setFeedback(null);
    setSwitchingId(ws.id);
    try {
      const res = await switchActiveWorkspaceAction(ws.id);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.formError });
        return;
      }
      setFeedback({ type: "success", text: `Switched to "${ws.name}".` });
      router.refresh();
    } finally {
      setSwitchingId(null);
    }
  };

  const handleCreate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);
    setCreating(true);
    try {
      const res = await createWorkspaceAction({
        name: createName,
        workspaceType: createType,
        slug: createSlug,
        description: createDescription,
        iconUrl: createIconUrl,
        switchImmediately: true,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.formError });
        return;
      }
      setCreateName("");
      setCreateSlug("");
      setCreateDescription("");
      setCreateIconUrl(null);
      setShowCreateForm(false);
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);
    setSavingEdit(true);
    try {
      const res = await updateWorkspaceAction({
        workspaceId: activeWs.id,
        name: editName,
        workspaceType: activeWs.isPersonal ? "personal" : editType,
        description: editDescription,
        iconUrl: editIconUrl,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.formError });
        return;
      }
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } finally {
      setSavingEdit(false);
    }
  };

  const handleLifecycle = async (
    workspaceId: string,
    action: "deactivate" | "reactivate" | "request_deletion" | "restore"
  ) => {
    setFeedback(null);
    setBusyActionId(`${action}:${workspaceId}`);
    try {
      const res = await setWorkspaceLifecycleAction({ workspaceId, action });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.formError });
        return;
      }
      setConfirmLifecycle(null);
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } finally {
      setBusyActionId(null);
    }
  };

  const handleTransferOwnership = async () => {
    if (!transferTargetUserId) return;
    setFeedback(null);
    setBusyActionId("transfer-ownership");
    try {
      const res = await transferWorkspaceOwnershipAction({
        workspaceId: activeWs.id,
        targetAdminUserId: transferTargetUserId,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.formError });
        return;
      }
      setConfirmTransfer(false);
      setTransferTargetUserId("");
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } finally {
      setBusyActionId(null);
    }
  };

  const handleInvite = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);
    setLatestInviteUrl("");
    setInviting(true);
    try {
      const res = await inviteWorkspaceMemberAction({
        workspaceId: activeWs.id,
        email: inviteEmail,
        role: inviteRole,
        departmentName:
          inviteRole === "manager" || inviteRole === "member" ? inviteDept : "",
        grantPriorDataAccess: activeWs.role === "owner" ? grantPriorData : false,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.formError });
        return;
      }
      setInviteEmail("");
      setInviteDept("");
      setGrantPriorData(false);
      setLatestInviteUrl(res.data?.inviteUrl ?? "");
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } finally {
      setInviting(false);
    }
  };

  const openMemberEditor = (member: WorkspaceMemberRecord) => {
    if (member.role === "owner") return;
    setEditingMemberId(member.id);
    setEditingMemberRole(member.role);
    setEditingMemberDept(member.departmentName ?? "");
    // Initialize with existing overrides or role defaults
    const effective: WorkspaceModulePermissions = {};
    for (const mod of WORKSPACE_MODULES) {
      const override = member.modulePermissions?.[mod.key];
      effective[mod.key] = Array.isArray(override)
        ? [...override]
        : [...DEFAULT_ROLE_PERMISSIONS[member.role][mod.key]];
    }
    setEditingPerms(effective);
  };

  const togglePermissionCheckbox = (
    moduleKey: WorkspaceModuleKey,
    action: WorkspacePermissionAction
  ) => {
    setEditingPerms((prev) => {
      const current = prev[moduleKey] ?? [];
      const next = current.includes(action)
        ? current.filter((a) => a !== action)
        : [...current, action];
      return { ...prev, [moduleKey]: next };
    });
  };

  const handleSaveMemberPermissions = async () => {
    if (!editingMemberId) return;
    setBusyActionId(editingMemberId);
    setFeedback(null);
    try {
      const res = await updateWorkspaceMemberRoleAction({
        workspaceId: activeWs.id,
        memberId: editingMemberId,
        role: editingMemberRole,
        departmentName:
          editingMemberRole === "manager" || editingMemberRole === "member"
            ? editingMemberDept
            : null,
        modulePermissions: editingPerms,
      });
      setFeedback({
        type: res.ok ? "success" : "error",
        text: res.ok ? res.message : res.formError,
      });
      if (res.ok) {
        setEditingMemberId(null);
        router.refresh();
      }
    } finally {
      setBusyActionId(null);
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    setBusyActionId(memberId);
    setFeedback(null);
    try {
      const res = await removeWorkspaceMemberAction(activeWs.id, memberId);
      setFeedback({
        type: res.ok ? "success" : "error",
        text: res.ok ? res.message : res.formError,
      });
      if (res.ok) router.refresh();
    } finally {
      setBusyActionId(null);
    }
  };

  const handleRevokeInvite = async (invitationId: string) => {
    setBusyActionId(invitationId);
    setFeedback(null);
    try {
      const res = await revokeWorkspaceInvitationAction(
        activeWs.id,
        invitationId
      );
      setFeedback({
        type: res.ok ? "success" : "error",
        text: res.ok ? res.message : res.formError,
      });
      if (res.ok) router.refresh();
    } finally {
      setBusyActionId(null);
    }
  };

  const handleCreateViewerShare = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!shareViewerId) return;
    setBusyActionId("create-share");
    setFeedback(null);
    try {
      const res = await shareWithViewerAction({
        workspaceId: activeWs.id,
        viewerUserId: shareViewerId,
        moduleKey: shareModule,
        recordId: shareRecordId.trim() || null,
        allowedActions: shareActions,
        notifyOnRevoke: shareNotifyOnRevoke,
      });
      setFeedback({
        type: res.ok ? "success" : "error",
        text: res.ok ? res.message : res.formError,
      });
      if (res.ok) {
        setShareRecordId("");
        router.refresh();
      }
    } finally {
      setBusyActionId(null);
    }
  };

  const handleRevokeShare = async (shareId: string, notifyViewer: boolean) => {
    setBusyActionId(shareId);
    setFeedback(null);
    try {
      const res = await revokeViewerShareAction({
        workspaceId: activeWs.id,
        shareId,
        notifyViewer,
      });
      setFeedback({
        type: res.ok ? "success" : "error",
        text: res.ok ? res.message : res.formError,
      });
      if (res.ok) router.refresh();
    } finally {
      setBusyActionId(null);
    }
  };

  const handleCopyInviteLink = async () => {
    if (!latestInviteUrl) return;
    try {
      await navigator.clipboard.writeText(latestInviteUrl);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      setFeedback({ type: "error", text: "Unable to copy invitation link." });
    }
  };

  return (
    <DashboardToolShell
      profile={profile}
      notifications={notifications}
      title="Workspaces & Permissions"
      subtitle="Manage up to 3 isolated workspaces with independent cards, Lead Capture, follow-ups, 5 predefined roles, Viewer sharing, and 30-day recovery."
      badge={`${ownedWorkspaceCount} / ${MAX_WORKSPACES_PER_USER} Owned`}
      activeNav="workspaces"
    >
      {!tablesReady ? (
        <div
          role="status"
          className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          Apply the latest V1 workspace SQL migrations to enable multi-workspace
          roles and lifecycle management.
        </div>
      ) : null}

      {feedback ? (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`mb-5 rounded-xl border px-4 py-3 text-xs ${
            feedback.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left column: Workspace List + Creation + Inactive/Recoverable Workspaces */}
        <div className="space-y-5 lg:col-span-5">
          <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="size-4 text-[#335CFF]" />
                <h3 className="text-sm font-semibold text-gray-900">
                  Active Workspaces
                </h3>
              </div>
              <Button
                type="button"
                size="sm"
                disabled={atWorkspaceLimit && !showCreateForm}
                onClick={() => setShowCreateForm((v) => !v)}
                className="h-8 gap-1 rounded-lg bg-[#335CFF] px-3 text-xs font-medium text-white hover:bg-[#294EE0] disabled:opacity-50"
              >
                <Plus className="size-3.5" />
                <span>
                  {atWorkspaceLimit
                    ? "Limit Reached (3/3)"
                    : showCreateForm
                      ? "Close"
                      : "Create Workspace"}
                </span>
              </Button>
            </div>

            {atWorkspaceLimit ? (
              <p className="mb-3 rounded-lg border border-blue-100 bg-blue-50/50 px-3 py-2 text-[11px] text-gray-700">
                You own the V1 maximum of {MAX_WORKSPACES_PER_USER} workspaces
                (enforced atomically on the server and database).
              </p>
            ) : null}

            {showCreateForm ? (
              <form
                onSubmit={handleCreate}
                className="mb-4 space-y-3.5 rounded-xl border border-blue-100 bg-blue-50/40 p-4"
              >
                <h4 className="text-xs font-semibold text-gray-900">
                  New Workspace ({ownedWorkspaceCount}/{MAX_WORKSPACES_PER_USER})
                </h4>

                <div className="space-y-1">
                  <Label htmlFor="ws-create-type" className="text-xs">
                    Workspace Type <span className="text-[#335CFF]">*</span>
                  </Label>
                  <select
                    id="ws-create-type"
                    value={createType}
                    onChange={(e) =>
                      setCreateType(
                        e.target.value as "business" | "team" | "freelance"
                      )
                    }
                    className="h-10 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-sm text-gray-900"
                  >
                    <option value="business">Business / Company</option>
                    <option value="team">Team / Department</option>
                    <option value="freelance">Freelance</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="ws-create-name" className="text-xs">
                    Workspace Name <span className="text-[#335CFF]">*</span>
                  </Label>
                  <Input
                    id="ws-create-name"
                    required
                    value={createName}
                    onChange={(e) => setCreateName(e.target.value)}
                    placeholder="e.g. Acme Advisory or Sales Team"
                    className="h-10 rounded-lg border-gray-200 bg-white text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="ws-create-slug" className="text-xs">
                    Public Card Identifier{" "}
                    <span className="text-gray-400">(Optional)</span>
                  </Label>
                  <div className="flex min-w-0 items-center overflow-hidden rounded-lg border border-gray-200 bg-white">
                    <span className="shrink-0 border-r border-gray-200 bg-gray-50 px-2.5 py-2 text-xs text-gray-500">
                      /p/
                    </span>
                    <input
                      id="ws-create-slug"
                      type="text"
                      value={createSlug}
                      onChange={(e) =>
                        setCreateSlug(sanitizeWorkspaceSlug(e.target.value))
                      }
                      placeholder="auto-generated-from-name"
                      className="h-9 min-w-0 flex-1 px-2.5 text-xs text-gray-900 outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="ws-create-desc" className="text-xs">
                    Short Description
                  </Label>
                  <Textarea
                    id="ws-create-desc"
                    rows={2}
                    maxLength={300}
                    value={createDescription}
                    onChange={(e) => setCreateDescription(e.target.value)}
                    placeholder="What is this workspace used for?"
                    className="rounded-lg border-gray-200 bg-white text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    ref={createIconInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleIconUpload("create", e)}
                    className="hidden"
                  />
                  {createIconUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={createIconUrl}
                      alt="Workspace logo preview"
                      className="size-9 rounded-full border border-gray-200 object-cover"
                    />
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    disabled={uploadingTarget !== null}
                    onClick={() => createIconInputRef.current?.click()}
                    className="h-8 gap-1.5 rounded-lg border-gray-200 bg-white px-3 text-xs"
                  >
                    {uploadingTarget === "create" ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Upload className="size-3.5" />
                    )}
                    <span>{createIconUrl ? "Change Logo" : "Upload Logo"}</span>
                  </Button>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowCreateForm(false)}
                    className="h-9 rounded-lg border-gray-200 bg-white text-xs"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={creating || !tablesReady}
                    className="h-9 rounded-lg bg-[#335CFF] px-4 text-xs font-medium text-white hover:bg-[#294EE0]"
                  >
                    {creating ? "Creating..." : "Create & Switch"}
                  </Button>
                </div>
              </form>
            ) : null}

            <div className="space-y-2.5">
              {workspaces.map((ws) => {
                const isActive = ws.id === activeWs.id;
                const initial = ws.name.trim().charAt(0).toUpperCase() || "W";
                const typeLabel =
                  WORKSPACE_TYPE_LABELS[
                    ws.workspaceType ?? (ws.isPersonal ? "personal" : "business")
                  ];
                return (
                  <div
                    key={ws.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors ${
                      isActive
                        ? "border-[#335CFF] bg-blue-50/30"
                        : "border-gray-200 bg-white"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {ws.iconUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={ws.iconUrl}
                          alt={ws.name}
                          className="size-10 shrink-0 rounded-full border border-gray-200 object-cover"
                        />
                      ) : (
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#335CFF] text-sm font-semibold text-white">
                          {initial}
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-semibold text-gray-900">
                            {ws.name}
                          </p>
                          <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-[#335CFF]">
                            {typeLabel}
                          </span>
                          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600">
                            {ROLE_LABELS[ws.role]}
                          </span>
                        </div>
                        {ws.description ? (
                          <p className="mt-0.5 truncate text-xs text-gray-500">
                            {ws.description}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    {isActive ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-100 px-2.5 py-1 text-[11px] font-semibold text-[#335CFF]">
                        <Check className="size-3" />
                        <span>Active</span>
                      </span>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={switchingId === ws.id}
                        onClick={() => void handleSwitch(ws)}
                        className="h-8 shrink-0 rounded-lg border-gray-200 px-3 text-xs"
                      >
                        {switchingId === ws.id ? "Switching..." : "Switch"}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Inactive / Deactivated / 30-Day Recovery Workspaces (Owner-only restore) */}
          {inactiveOwnedWorkspaces.length > 0 ? (
            <section className="rounded-2xl border border-amber-200 bg-white p-5 shadow-2xs">
              <h3 className="text-sm font-semibold text-gray-900">
                Deactivated &amp; Recoverable Workspaces
              </h3>
              <p className="mt-0.5 text-xs text-gray-500">
                Data is preserved while deactivated or inside the 30-day
                deletion recovery window.
              </p>
              <div className="mt-3 space-y-2.5">
                {inactiveOwnedWorkspaces.map((ws) => {
                  const isPendingDelete = ws.status === "pending_deletion";
                  const purgeLabel = ws.scheduledPurgeAt
                    ? new Date(ws.scheduledPurgeAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })
                    : null;
                  return (
                    <div
                      key={ws.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-100 bg-amber-50/40 p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-gray-900">
                          {ws.name}
                        </p>
                        <p className="text-[11px] text-amber-800">
                          {isPendingDelete
                            ? `Pending deletion${purgeLabel ? ` · Scheduled purge ${purgeLabel}` : " (30-day recovery)"}`
                            : "Deactivated · Inaccessible to members"}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyActionId !== null}
                        onClick={() =>
                          void handleLifecycle(
                            ws.id,
                            isPendingDelete ? "restore" : "reactivate"
                          )
                        }
                        className="h-8 gap-1 rounded-lg bg-[#335CFF] px-3 text-xs text-white hover:bg-[#294EE0]"
                      >
                        {isPendingDelete ? (
                          <>
                            <RotateCcw className="size-3.5" />
                            <span>Restore</span>
                          </>
                        ) : (
                          <>
                            <PlayCircle className="size-3.5" />
                            <span>Reactivate</span>
                          </>
                        )}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}
        </div>

        {/* Right column: Settings, Lifecycle, 5-Role Member Management, Module Permissions & Viewer Sharing */}
        <div className="space-y-5 lg:col-span-7">
          {/* Active Workspace Details & Owner-Only Lifecycle Controls */}
          <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-gray-900">
                  Workspace Settings — {activeWs.name}
                </h3>
                <p className="text-xs text-gray-500">
                  Public card:{" "}
                  <span className="font-mono text-gray-700">
                    /p/{profile.card.usernameSlug}
                  </span>
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-[11px] font-medium text-gray-700">
                <Shield className="size-3 text-[#335CFF]" />
                <span>{ROLE_LABELS[activeWs.role]}</span>
              </span>
            </div>

            {canEditActive ? (
              <form onSubmit={handleSaveEdit} className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ws-edit-name" className="text-xs">
                      Workspace Name
                    </Label>
                    <Input
                      id="ws-edit-name"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="h-10 rounded-xl border-gray-200 text-sm"
                    />
                  </div>
                  {!activeWs.isPersonal ? (
                    <div className="space-y-1.5">
                      <Label htmlFor="ws-edit-type" className="text-xs">
                        Workspace Type
                      </Label>
                      <select
                        id="ws-edit-type"
                        value={editType}
                        onChange={(e) =>
                          setEditType(e.target.value as WorkspaceType)
                        }
                        className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900"
                      >
                        <option value="business">Business / Company</option>
                        <option value="team">Team / Department</option>
                        <option value="freelance">Freelance</option>
                      </select>
                    </div>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ws-edit-desc" className="text-xs">
                    Short Description
                  </Label>
                  <Textarea
                    id="ws-edit-desc"
                    rows={2}
                    maxLength={300}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    placeholder="Describe this workspace..."
                    className="rounded-xl border-gray-200 text-sm"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <input
                    ref={editIconInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleIconUpload("edit", e)}
                    className="hidden"
                  />
                  {editIconUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={editIconUrl}
                      alt={editName}
                      className="size-11 rounded-full border border-gray-200 object-cover"
                    />
                  ) : (
                    <span className="flex size-11 items-center justify-center rounded-full bg-blue-50 text-sm font-semibold text-[#335CFF]">
                      {(editName.trim().charAt(0) || "W").toUpperCase()}
                    </span>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    disabled={uploadingTarget !== null}
                    onClick={() => editIconInputRef.current?.click()}
                    className="h-8 gap-1.5 rounded-lg border-gray-200 px-3 text-xs"
                  >
                    {uploadingTarget === "edit" ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Upload className="size-3.5" />
                    )}
                    <span>{editIconUrl ? "Replace Logo" : "Upload Logo"}</span>
                  </Button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
                  <Button
                    type="submit"
                    disabled={savingEdit || !tablesReady}
                    className="h-9 rounded-lg bg-[#335CFF] px-4 text-xs font-medium text-white hover:bg-[#294EE0]"
                  >
                    {savingEdit ? "Saving..." : "Save Changes"}
                  </Button>

                  {canLifecycleActive || canRequestDeleteActive ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {canLifecycleActive ? (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setConfirmLifecycle("deactivate")}
                          className="h-8 gap-1 rounded-lg border-amber-200 px-2.5 text-xs text-amber-800 hover:bg-amber-50"
                        >
                          <PauseCircle className="size-3.5" />
                          <span>Deactivate</span>
                        </Button>
                      ) : null}
                      {canRequestDeleteActive ? (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setConfirmLifecycle("request_deletion")}
                          className="h-8 gap-1 rounded-lg border-red-200 px-2.5 text-xs text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="size-3.5" />
                          <span>Request Deletion (30-Day Recovery)</span>
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {confirmLifecycle ? (
                  <div
                    role="alertdialog"
                    className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800"
                  >
                    <p className="font-semibold">
                      {confirmLifecycle === "deactivate"
                        ? `Deactivate "${activeWs.name}"?`
                        : `Request deletion of "${activeWs.name}"?`}
                    </p>
                    <p className="mt-1">
                      {confirmLifecycle === "deactivate"
                        ? "All workspace members will be notified immediately. The workspace becomes inaccessible while all data remains preserved for reactivation."
                        : "Enters a 30-day recovery window before scheduled permanent removal. You can restore it anytime within 30 days. Invited members' personal Avtive accounts are never deleted."}
                    </p>
                    <div className="mt-3 flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setConfirmLifecycle(null)}
                        className="h-8 rounded-lg border-gray-200 bg-white px-3 text-xs text-gray-700"
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        disabled={busyActionId !== null}
                        onClick={() =>
                          void handleLifecycle(activeWs.id, confirmLifecycle)
                        }
                        className="h-8 rounded-lg bg-red-600 px-3 text-xs font-medium text-white hover:bg-red-700"
                      >
                        {confirmLifecycle === "deactivate"
                          ? "Confirm Deactivation"
                          : "Start 30-Day Deletion Window"}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </form>
            ) : (
              <p className="text-xs text-gray-600">
                Your role is{" "}
                <span className="font-semibold">
                  {ROLE_LABELS[activeWs.role]}
                </span>
                . Only workspace Owners and Admins can edit workspace settings.
              </p>
            )}

            {/* Owner-Only Atomic Ownership Transfer to an existing Admin */}
            {canTransferActive ? (
              <div className="mt-5 rounded-xl border border-gray-200 bg-[#F9FAFB] p-4">
                <div className="flex items-center gap-2">
                  <ArrowRightLeft className="size-4 text-[#335CFF]" />
                  <h4 className="text-xs font-semibold text-gray-900">
                    Transfer Workspace Ownership (Owner Only)
                  </h4>
                </div>
                <p className="mt-1 text-[11px] text-gray-600">
                  Transfer full ownership atomically to an existing Admin. Your
                  role will automatically change to Member.
                </p>
                {adminMembers.length === 0 ? (
                  <p className="mt-2 text-[11px] text-gray-500">
                    Promote a member to Admin below before transferring
                    ownership.
                  </p>
                ) : (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Select Admin for ownership transfer"
                      value={transferTargetUserId}
                      onChange={(e) => setTransferTargetUserId(e.target.value)}
                      className="h-9 flex-1 rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-900"
                    >
                      <option value="">Select an existing Admin...</option>
                      {adminMembers.map((admin) => (
                        <option key={admin.userId} value={admin.userId}>
                          {admin.name}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!transferTargetUserId}
                      onClick={() => setConfirmTransfer(true)}
                      className="h-9 rounded-lg border-amber-300 bg-white px-3 text-xs font-medium text-amber-800 hover:bg-amber-50"
                    >
                      Transfer Ownership
                    </Button>
                  </div>
                )}

                {confirmTransfer && transferTargetUserId ? (
                  <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <p className="font-semibold">Confirm Atomic Ownership Transfer</p>
                    <p className="mt-1">
                      The selected Admin immediately receives full Owner control,
                      and your role becomes Member.
                    </p>
                    <div className="mt-2.5 flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setConfirmTransfer(false)}
                        className="h-8 rounded-lg bg-white px-3 text-xs"
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        disabled={busyActionId === "transfer-ownership"}
                        onClick={() => void handleTransferOwnership()}
                        className="h-8 rounded-lg bg-amber-600 px-3 text-xs text-white hover:bg-amber-700"
                      >
                        Confirm Transfer
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>

          {/* 5-Role Collaborators, Invitations & Module Permission Checklist */}
          <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2 border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <Users className="size-4 text-[#335CFF]" />
                <h3 className="text-base font-semibold text-gray-900">
                  Members &amp; 5 Predefined Roles ({members.length})
                </h3>
              </div>
              <span className="text-[11px] text-gray-500">
                Owner · Admin · Manager · Member · Viewer
              </span>
            </div>

            {canManageActive && !activeWs.isPersonal ? (
              <form
                onSubmit={handleInvite}
                className="mb-5 space-y-3 rounded-xl border border-gray-200 bg-[#F9FAFB] p-4"
              >
                <p className="text-xs font-semibold text-gray-900">
                  Invite Member by Email or Secure Link
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <Input
                      type="email"
                      required
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="colleague@company.com"
                      className="h-9 rounded-lg border-gray-200 bg-white text-xs"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <select
                      aria-label="Member role"
                      value={inviteRole}
                      onChange={(e) =>
                        setInviteRole(
                          e.target.value as Exclude<WorkspaceRole, "owner">
                        )
                      }
                      className="h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-900"
                    >
                      <option value="admin">Admin (Manage Workspace)</option>
                      <option value="manager">Manager (Assigned Team/Dept)</option>
                      <option value="member">Member (Own Records)</option>
                      <option value="viewer">Viewer (Shared Only)</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <Button
                      type="submit"
                      disabled={inviting || !tablesReady}
                      className="h-9 w-full gap-1.5 rounded-lg bg-[#335CFF] text-xs text-white hover:bg-[#294EE0]"
                    >
                      <Mail className="size-3.5" />
                      <span>{inviting ? "Sending..." : "Invite"}</span>
                    </Button>
                  </div>
                </div>

                {inviteRole === "manager" || inviteRole === "member" ? (
                  <div className="space-y-1">
                    <Label htmlFor="invite-dept" className="text-[11px]">
                      Assigned Team / Department{" "}
                      <span className="text-gray-400">
                        ({inviteRole === "manager" ? "Manager Scope" : "Optional — pairs Member with Department Manager"})
                      </span>
                    </Label>
                    <Input
                      id="invite-dept"
                      maxLength={80}
                      value={inviteDept}
                      onChange={(e) => setInviteDept(e.target.value)}
                      placeholder="e.g. Sales or Design"
                      className="h-9 rounded-lg border-gray-200 bg-white text-xs"
                    />
                  </div>
                ) : null}

                {activeWs.role === "owner" ? (
                  <label className="flex items-center gap-2 text-[11px] text-gray-700">
                    <input
                      type="checkbox"
                      checked={grantPriorData}
                      onChange={(e) => setGrantPriorData(e.target.checked)}
                      className="size-3.5 rounded border-gray-300 text-[#335CFF]"
                    />
                    <span>
                      If re-inviting a previously removed member, grant access to
                      their prior workspace data
                    </span>
                  </label>
                ) : null}

                {latestInviteUrl ? (
                  <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-white p-2.5 text-xs">
                    <input
                      type="text"
                      readOnly
                      value={latestInviteUrl}
                      className="min-w-0 flex-1 bg-transparent font-mono text-[11px] text-gray-700 outline-none"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleCopyInviteLink()}
                      className="h-7 gap-1 px-2 text-[11px]"
                    >
                      {copiedInvite ? (
                        <Check className="size-3 text-emerald-600" />
                      ) : (
                        <Copy className="size-3" />
                      )}
                      <span>{copiedInvite ? "Copied" : "Copy Link"}</span>
                    </Button>
                  </div>
                ) : null}
              </form>
            ) : null}

            {/* Members Roster */}
            <div className="space-y-2.5">
              {members.map((member) => {
                const isEditing = editingMemberId === member.id;
                return (
                  <div
                    key={member.id}
                    className="rounded-xl border border-gray-200 bg-white p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-sm font-semibold text-gray-900">
                            {member.name}
                          </p>
                          <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-[#335CFF]">
                            {ROLE_LABELS[member.role]}
                          </span>
                          {member.departmentName ? (
                            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] text-gray-600">
                              Dept: {member.departmentName}
                            </span>
                          ) : null}
                        </div>
                        {member.dataAccessSince ? (
                          <p className="mt-0.5 text-[10px] text-amber-700">
                            Rejoined · Workspace data restricted to records
                            created since{" "}
                            {new Date(member.dataAccessSince).toLocaleDateString()}
                          </p>
                        ) : null}
                      </div>

                      {canManageActive && member.role !== "owner" ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              isEditing
                                ? setEditingMemberId(null)
                                : openMemberEditor(member)
                            }
                            className="h-7 gap-1 rounded-md px-2 text-[11px]"
                          >
                            <SlidersHorizontal className="size-3" />
                            <span>{isEditing ? "Close" : "Role & Modules"}</span>
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busyActionId === member.id}
                            onClick={() => void handleRemoveMember(member.id)}
                            className="h-7 gap-1 rounded-md border-red-200 px-2 text-[11px] text-red-600 hover:bg-red-50"
                          >
                            <UserMinus className="size-3" />
                            <span>Remove</span>
                          </Button>
                        </div>
                      ) : null}
                    </div>

                    {/* Inline Role + Module Permission Checklist Editor */}
                    {isEditing ? (
                      <div className="mt-3 space-y-3 border-t border-gray-100 pt-3">
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <div>
                            <Label className="text-[11px]">Predefined Role</Label>
                            <select
                              value={editingMemberRole}
                              onChange={(e) => {
                                const nextRole = e.target.value as Exclude<
                                  WorkspaceRole,
                                  "owner"
                                >;
                                setEditingMemberRole(nextRole);
                                const reset: WorkspaceModulePermissions = {};
                                for (const mod of WORKSPACE_MODULES) {
                                  reset[mod.key] = [
                                    ...DEFAULT_ROLE_PERMISSIONS[nextRole][mod.key],
                                  ];
                                }
                                setEditingPerms(reset);
                              }}
                              className="mt-1 h-8 w-full rounded-lg border border-gray-200 bg-white px-2 text-xs"
                            >
                              <option value="admin">Admin</option>
                              <option value="manager">Manager</option>
                              <option value="member">Member</option>
                              <option value="viewer">Viewer</option>
                            </select>
                          </div>
                          {editingMemberRole === "manager" ||
                          editingMemberRole === "member" ? (
                            <div>
                              <Label className="text-[11px]">
                                Assigned Team / Department
                              </Label>
                              <Input
                                maxLength={80}
                                value={editingMemberDept}
                                onChange={(e) =>
                                  setEditingMemberDept(e.target.value)
                                }
                                placeholder="e.g. Sales or Design"
                                className="mt-1 h-8 rounded-lg text-xs"
                              />
                            </div>
                          ) : null}
                        </div>

                        <div className="space-y-2 rounded-lg border border-gray-200 bg-[#F9FAFB] p-3">
                          <p className="text-[11px] font-semibold text-gray-800">
                            Module-Based Permissions Checklist
                          </p>
                          <div className="space-y-2">
                            {WORKSPACE_MODULES.map((mod) => {
                              const restricted =
                                (mod.key === "workspace_members" ||
                                  mod.key === "workspace_settings") &&
                                editingMemberRole !== "admin";
                              const selected = editingPerms[mod.key] ?? [];
                              return (
                                <div
                                  key={mod.key}
                                  className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200/70 pb-1.5 last:border-b-0 last:pb-0"
                                >
                                  <span className="text-[11px] font-medium text-gray-700">
                                    {mod.label}
                                  </span>
                                  {restricted ? (
                                    <span className="text-[10px] text-gray-400">
                                      Restricted to Owner/Admin
                                    </span>
                                  ) : (
                                    <div className="flex flex-wrap items-center gap-2">
                                      {mod.actions.map((action) => (
                                        <label
                                          key={action}
                                          className="inline-flex items-center gap-1 text-[10px] text-gray-700 capitalize"
                                        >
                                          <input
                                            type="checkbox"
                                            checked={selected.includes(action)}
                                            onChange={() =>
                                              togglePermissionCheckbox(
                                                mod.key,
                                                action
                                              )
                                            }
                                            className="size-3 rounded border-gray-300 text-[#335CFF]"
                                          />
                                          <span>{action.replace("_", " ")}</span>
                                        </label>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setEditingMemberId(null)}
                            className="h-8 text-xs"
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={busyActionId === member.id}
                            onClick={() => void handleSaveMemberPermissions()}
                            className="h-8 bg-[#335CFF] text-xs text-white hover:bg-[#294EE0]"
                          >
                            Save Role &amp; Permissions
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {/* Pending Invitations */}
            {invitations.length > 0 ? (
              <div className="mt-5 border-t border-gray-100 pt-4">
                <p className="mb-2 text-xs font-semibold text-gray-800">
                  Recent Invitations
                </p>
                <div className="space-y-1.5">
                  {invitations.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-100 bg-[#F9FAFB] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-gray-800">
                          {inv.email}
                        </span>
                        <span className="ml-2 rounded bg-white px-1.5 py-0.5 text-[10px] text-gray-600 capitalize">
                          {inv.role} · {inv.status}
                        </span>
                      </div>
                      {inv.status === "pending" && canManageActive ? (
                        <button
                          type="button"
                          disabled={busyActionId === inv.id}
                          onClick={() => void handleRevokeInvite(inv.id)}
                          className="text-[11px] font-medium text-red-600 hover:underline"
                        >
                          Revoke
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          {/* Viewer Data Sharing & Immediate Revocation (WSP.21–WSP.25) */}
          {canShareViewer && !activeWs.isPersonal ? (
            <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6">
              <div className="mb-3 flex items-center gap-2">
                <Eye className="size-4 text-[#335CFF]" />
                <h3 className="text-base font-semibold text-gray-900">
                  Viewer Data Sharing
                </h3>
              </div>
              <p className="text-xs text-gray-500">
                Viewers have zero access by default. Share individual records or
                entire modules below and revoke access immediately at any time
                without deleting workspace data.
              </p>

              {viewerMembers.length === 0 ? (
                <p className="mt-3 rounded-lg bg-[#F9FAFB] p-3 text-xs text-gray-500">
                  Invite or assign a member with the <strong>Viewer</strong> role
                  to configure explicit Viewer data sharing.
                </p>
              ) : (
                <form
                  onSubmit={handleCreateViewerShare}
                  className="mt-4 space-y-3 rounded-xl border border-gray-200 bg-[#F9FAFB] p-4"
                >
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <Label className="text-[11px]">Viewer Member</Label>
                      <select
                        required
                        value={shareViewerId}
                        onChange={(e) => setShareViewerId(e.target.value)}
                        className="mt-1 h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs"
                      >
                        <option value="">Select Viewer...</option>
                        {viewerMembers.map((v) => (
                          <option key={v.userId} value={v.userId}>
                            {v.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label className="text-[11px]">Module</Label>
                      <select
                        value={shareModule}
                        onChange={(e) =>
                          setShareModule(
                            e.target.value as Exclude<
                              WorkspaceModuleKey,
                              "workspace_members" | "workspace_settings"
                            >
                          )
                        }
                        className="mt-1 h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs"
                      >
                        {VIEWER_MODULES.map((m) => (
                          <option key={m.key} value={m.key}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <Label className="text-[11px]">
                      Specific Record ID (Leave blank to share full module)
                    </Label>
                    <Input
                      value={shareRecordId}
                      onChange={(e) => setShareRecordId(e.target.value)}
                      placeholder="Optional UUID for single-item share"
                      className="mt-1 h-9 rounded-lg bg-white text-xs"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px]">
                    {(["view", "export"] as const).map((act) => (
                      <label key={act} className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={shareActions.includes(act)}
                          onChange={() =>
                            setShareActions((prev) =>
                              prev.includes(act)
                                ? prev.filter((x) => x !== act)
                                : [...prev, act]
                            )
                          }
                          className="size-3.5 rounded border-gray-300 text-[#335CFF]"
                        />
                        <span className="capitalize">{act}</span>
                      </label>
                    ))}
                    <label className="inline-flex items-center gap-1.5 text-gray-600">
                      <input
                        type="checkbox"
                        checked={shareNotifyOnRevoke}
                        onChange={(e) => setShareNotifyOnRevoke(e.target.checked)}
                        className="size-3.5 rounded border-gray-300 text-[#335CFF]"
                      />
                      <span>Notify Viewer if revoked</span>
                    </label>
                  </div>

                  <Button
                    type="submit"
                    disabled={!shareViewerId || busyActionId === "create-share"}
                    className="h-9 rounded-lg bg-[#335CFF] px-4 text-xs text-white hover:bg-[#294EE0]"
                  >
                    Grant Viewer Share
                  </Button>
                </form>
              )}

              {viewerShares.length > 0 ? (
                <div className="mt-4 space-y-2">
                  {viewerShares.map((share) => {
                    const viewer = members.find(
                      (m) => m.userId === share.viewerUserId
                    );
                    return (
                      <div
                        key={share.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 p-2.5 text-xs"
                      >
                        <div>
                          <p className="font-medium text-gray-900">
                            {viewer?.name ?? "Viewer"} ·{" "}
                            <span className="capitalize">
                              {share.moduleKey.replace("_", " ")}
                            </span>
                          </p>
                          <p className="text-[11px] text-gray-500">
                            Scope:{" "}
                            {share.recordId
                              ? `Record ${share.recordId.slice(0, 8)}...`
                              : "Full module"}{" "}
                            · Actions: {share.allowedActions.join(", ")}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busyActionId === share.id}
                            onClick={() => void handleRevokeShare(share.id, true)}
                            className="rounded border border-red-200 px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50"
                          >
                            Revoke &amp; Notify
                          </button>
                          <button
                            type="button"
                            disabled={busyActionId === share.id}
                            onClick={() => void handleRevokeShare(share.id, false)}
                            className="rounded border border-gray-200 px-2 py-1 text-[11px] font-medium text-gray-600 hover:bg-gray-50"
                          >
                            Revoke Silently
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </section>
          ) : null}
        </div>
      </div>
    </DashboardToolShell>
  );
}
