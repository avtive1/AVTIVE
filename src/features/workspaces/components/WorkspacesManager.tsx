"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  Check,
  Copy,
  Layers,
  Loader2,
  Mail,
  Plus,
  Shield,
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
  createWorkspaceAction,
  inviteWorkspaceMemberAction,
  removeWorkspaceAction,
  removeWorkspaceMemberAction,
  revokeWorkspaceInvitationAction,
  switchActiveWorkspaceAction,
  updateWorkspaceAction,
  updateWorkspaceMemberRoleAction,
} from "../workspaces.actions";
import {
  canDeleteWorkspace,
  canEditWorkspace,
  canManageWorkspaceMembers,
  sanitizeWorkspaceSlug,
} from "../workspaces.schemas";
import type {
  WorkspaceInvitationRecord,
  WorkspaceMemberRecord,
  WorkspaceSummary,
} from "../workspaces.types";

type WorkspacesManagerProps = {
  profile: UserProfileBundle;
  notifications: NotificationRecord[];
  members: WorkspaceMemberRecord[];
  invitations: WorkspaceInvitationRecord[];
  openCreateInitially?: boolean;
};

/**
 * Individual Workspace management, editing, archiving/deletion, and role-based sharing.
 */
export function WorkspacesManager({
  profile,
  notifications,
  members,
  invitations,
  openCreateInitially = false,
}: WorkspacesManagerProps) {
  const router = useRouter();
  const activeWs = profile.activeWorkspace;
  const workspaces = profile.workspaces;
  const tablesReady = profile.workspacesReady;

  const [showCreateForm, setShowCreateForm] = useState(openCreateInitially);
  const [createName, setCreateName] = useState("");
  const [createSlug, setCreateSlug] = useState("");
  const [createDescription, setCreateDescription] = useState("");
  const [createIconUrl, setCreateIconUrl] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [editName, setEditName] = useState(activeWs.name);
  const [editDescription, setEditDescription] = useState(
    activeWs.description ?? ""
  );
  const [editIconUrl, setEditIconUrl] = useState<string | null>(
    activeWs.iconUrl
  );
  const [savingEdit, setSavingEdit] = useState(false);

  const [prevActiveKey, setPrevActiveKey] = useState(
    `${activeWs.id}|${activeWs.name}|${activeWs.description ?? ""}|${activeWs.iconUrl ?? ""}`
  );
  const currentActiveKey = `${activeWs.id}|${activeWs.name}|${activeWs.description ?? ""}|${activeWs.iconUrl ?? ""}`;
  if (prevActiveKey !== currentActiveKey) {
    setPrevActiveKey(currentActiveKey);
    setEditName(activeWs.name);
    setEditDescription(activeWs.description ?? "");
    setEditIconUrl(activeWs.iconUrl);
  }

  const [confirmMode, setConfirmMode] = useState<"archive" | "delete" | null>(
    null
  );
  const [removingWs, setRemovingWs] = useState(false);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"member" | "admin">("member");
  const [inviting, setInviting] = useState(false);
  const [latestInviteUrl, setLatestInviteUrl] = useState("");
  const [copiedInvite, setCopiedInvite] = useState(false);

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

  const handleIconUpload = async (
    target: "create" | "edit",
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setFeedback(null);
    if (file.size > MAX_PROFILE_MEDIA_BYTES) {
      setFeedback({ type: "error", text: "Workspace icon exceeds the 5 MB limit." });
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setFeedback({
        type: "error",
        text: "Only JPEG, PNG, and WebP workspace icons are supported.",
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
          text: json.error || "Failed to upload workspace icon.",
        });
        return;
      }
      if (target === "create") setCreateIconUrl(json.url);
      else setEditIconUrl(json.url);
      setFeedback({
        type: "success",
        text: "Workspace icon uploaded. Save your workspace to apply it.",
      });
    } catch {
      setFeedback({ type: "error", text: "Network error uploading workspace icon." });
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

  const handleConfirmRemove = async () => {
    if (!confirmMode) return;
    setFeedback(null);
    setRemovingWs(true);
    try {
      const res = await removeWorkspaceAction({
        workspaceId: activeWs.id,
        mode: confirmMode,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.formError });
        return;
      }
      setConfirmMode(null);
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } finally {
      setRemovingWs(false);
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
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.formError });
        return;
      }
      setInviteEmail("");
      setLatestInviteUrl(res.data?.inviteUrl ?? "");
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } finally {
      setInviting(false);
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

  const handleRoleChange = async (
    memberId: string,
    nextRole: "admin" | "member"
  ) => {
    setBusyActionId(memberId);
    setFeedback(null);
    try {
      const res = await updateWorkspaceMemberRoleAction({
        workspaceId: activeWs.id,
        memberId,
        role: nextRole,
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

  const canEditActive = canEditWorkspace(activeWs.role);
  const canManageActive = canManageWorkspaceMembers(activeWs.role);
  const canDeleteActive = canDeleteWorkspace(activeWs.role, activeWs.isPersonal);

  return (
    <DashboardToolShell
      profile={profile}
      notifications={notifications}
      title="Workspaces"
      subtitle="Create separate individual workspaces with isolated digital cards, connections, and role-based collaborator sharing."
      badge={`${workspaces.length} ${workspaces.length === 1 ? "Workspace" : "Workspaces"}`}
    >
      {!tablesReady ? (
        <div
          role="status"
          className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          Multi-workspace tables are ready in{" "}
          <code className="font-mono">
            supabase/migrations/20261212150000_individual_workspaces_and_otter.sql
          </code>{" "}
          but have not been applied to this Supabase project yet. Your default
          personal workspace continues to work normally in the meantime.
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
        {/* Left column: Workspace list + Create Workspace */}
        <div className="space-y-5 lg:col-span-5">
          <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="size-4 text-[#335CFF]" />
                <h3 className="text-sm font-semibold text-gray-900">
                  Your Workspaces
                </h3>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => setShowCreateForm((v) => !v)}
                className="h-8 gap-1 rounded-lg bg-[#335CFF] px-3 text-xs font-medium text-white hover:bg-[#294EE0]"
              >
                <Plus className="size-3.5" />
                <span>{showCreateForm ? "Close" : "Create Workspace"}</span>
              </Button>
            </div>

            {showCreateForm ? (
              <form
                onSubmit={handleCreate}
                className="mb-4 space-y-3.5 rounded-xl border border-blue-100 bg-blue-50/40 p-4"
              >
                <h4 className="text-xs font-semibold text-gray-900">
                  New Workspace
                </h4>

                <div className="space-y-1">
                  <Label htmlFor="ws-create-name" className="text-xs">
                    Workspace Name <span className="text-[#335CFF]">*</span>
                  </Label>
                  <Input
                    id="ws-create-name"
                    required
                    value={createName}
                    onChange={(e) => setCreateName(e.target.value)}
                    placeholder="e.g. Consulting Portfolio or Event Booth"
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
                    Description{" "}
                    <span className="text-gray-400">(Optional)</span>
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
                      alt="Workspace icon preview"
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
                    <span>{createIconUrl ? "Change Icon" : "Upload Icon"}</span>
                  </Button>
                  {createIconUrl ? (
                    <button
                      type="button"
                      onClick={() => setCreateIconUrl(null)}
                      className="text-xs font-medium text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  ) : null}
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
                          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600 capitalize">
                            {ws.isPersonal ? "Personal" : ws.role}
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
        </div>

        {/* Right column: Active workspace settings + Sharing & Collaborators */}
        <div className="space-y-5 lg:col-span-7">
          {/* Edit Active Workspace */}
          <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-gray-900">
                  Workspace Settings — {activeWs.name}
                </h3>
                <p className="text-xs text-gray-500">
                  Active public card link:{" "}
                  <span className="font-mono text-gray-700">
                    /p/{profile.card.usernameSlug}
                  </span>
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-[11px] font-medium text-gray-700 capitalize">
                <Shield className="size-3 text-[#335CFF]" />
                <span>{activeWs.role}</span>
              </span>
            </div>

            {canEditActive ? (
              <form onSubmit={handleSaveEdit} className="space-y-4">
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

                <div className="space-y-1.5">
                  <Label htmlFor="ws-edit-desc" className="text-xs">
                    Description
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
                    <span>{editIconUrl ? "Replace Icon" : "Upload Icon"}</span>
                  </Button>
                  {editIconUrl ? (
                    <button
                      type="button"
                      onClick={() => setEditIconUrl(null)}
                      className="text-xs font-medium text-red-600 hover:underline"
                    >
                      Remove Icon
                    </button>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setEditName(activeWs.name);
                        setEditDescription(activeWs.description ?? "");
                        setEditIconUrl(activeWs.iconUrl);
                      }}
                      className="h-9 rounded-lg border-gray-200 text-xs"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      disabled={savingEdit || !tablesReady}
                      className="h-9 rounded-lg bg-[#335CFF] px-4 text-xs font-medium text-white hover:bg-[#294EE0]"
                    >
                      {savingEdit ? "Saving..." : "Save Changes"}
                    </Button>
                  </div>

                  {canDeleteActive ? (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setConfirmMode("archive")}
                        className="h-8 gap-1 rounded-lg border-amber-200 px-2.5 text-xs text-amber-800 hover:bg-amber-50"
                      >
                        <Archive className="size-3.5" />
                        <span>Archive</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setConfirmMode("delete")}
                        className="h-8 gap-1 rounded-lg border-red-200 px-2.5 text-xs text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="size-3.5" />
                        <span>Delete</span>
                      </Button>
                    </div>
                  ) : null}
                </div>

                {confirmMode ? (
                  <div
                    role="alertdialog"
                    aria-label="Confirm workspace removal"
                    className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800"
                  >
                    <p className="font-semibold">
                      {confirmMode === "delete"
                        ? `Permanently delete "${activeWs.name}"?`
                        : `Archive "${activeWs.name}"?`}
                    </p>
                    <p className="mt-1">
                      {confirmMode === "delete"
                        ? "This removes this workspace, its workspace card, invitations, and workspace-scoped records permanently."
                        : "Archiving hides this workspace and its public card without deleting your personal workspace."}
                    </p>
                    <div className="mt-3 flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setConfirmMode(null)}
                        className="h-8 rounded-lg border-gray-200 bg-white px-3 text-xs text-gray-700"
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        disabled={removingWs}
                        onClick={() => void handleConfirmRemove()}
                        className="h-8 rounded-lg bg-red-600 px-3 text-xs font-medium text-white hover:bg-red-700"
                      >
                        {removingWs
                          ? "Working..."
                          : confirmMode === "delete"
                            ? "Confirm Delete"
                            : "Confirm Archive"}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </form>
            ) : (
              <p className="text-xs text-gray-600">
                You have <span className="font-semibold">member</span> access in
                this workspace. Only workspace owners and admins can edit
                workspace details.
              </p>
            )}
          </section>

          {/* Sharing & Collaborators */}
          <section
            id="sharing"
            className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6"
          >
            <div className="mb-4 flex items-center gap-2 border-b border-gray-100 pb-3">
              <Users className="size-4 text-[#335CFF]" />
              <div>
                <h3 className="text-base font-semibold text-gray-900">
                  Workspace Sharing &amp; Members
                </h3>
                <p className="text-xs text-gray-500">
                  Invite collaborators with role-based permissions. Invite links
                  require the recipient to sign in with the invited email.
                </p>
              </div>
            </div>

            {canManageActive ? (
              <form
                onSubmit={handleInvite}
                className="mb-5 space-y-3 rounded-xl border border-gray-100 bg-[#F9FAFB] p-4"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="space-y-1 sm:col-span-7">
                    <Label htmlFor="ws-invite-email" className="text-xs">
                      Collaborator Email
                    </Label>
                    <Input
                      id="ws-invite-email"
                      type="email"
                      required
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="collaborator@example.com"
                      className="h-10 rounded-lg border-gray-200 bg-white text-sm"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-5">
                    <Label htmlFor="ws-invite-role" className="text-xs">
                      Permission Level
                    </Label>
                    <select
                      id="ws-invite-role"
                      value={inviteRole}
                      onChange={(e) =>
                        setInviteRole(
                          e.target.value === "admin" ? "admin" : "member"
                        )
                      }
                      className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-800 outline-none focus:border-[#335CFF]"
                    >
                      <option value="member">Member (View &amp; collaborate)</option>
                      <option value="admin">Admin (Edit &amp; invite)</option>
                    </select>
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={inviting || !tablesReady}
                  className="h-9 gap-1.5 rounded-lg bg-[#335CFF] px-4 text-xs font-medium text-white hover:bg-[#294EE0]"
                >
                  <Mail className="size-3.5" />
                  <span>{inviting ? "Creating Invite..." : "Send Invitation"}</span>
                </Button>

                {latestInviteUrl ? (
                  <div className="rounded-lg border border-blue-200 bg-white p-3">
                    <p className="text-[11px] font-semibold text-gray-800">
                      Secure Invitation Link (bound to invited email):
                    </p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={latestInviteUrl}
                        aria-label="Workspace invitation link"
                        className="h-8 min-w-0 flex-1 rounded-md border border-gray-200 bg-gray-50 px-2 text-xs text-gray-700"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => void handleCopyInviteLink()}
                        className="h-8 shrink-0 gap-1 rounded-md border-gray-200 px-2.5 text-xs"
                      >
                        {copiedInvite ? (
                          <Check className="size-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="size-3.5" />
                        )}
                        <span>{copiedInvite ? "Copied" : "Copy"}</span>
                      </Button>
                    </div>
                  </div>
                ) : null}
              </form>
            ) : null}

            {/* Active Members */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-gray-700">
                Members ({members.length || 1})
              </p>
              {members.length === 0 ? (
                <div className="rounded-xl border border-gray-100 bg-gray-50 px-3.5 py-3 text-xs text-gray-600">
                  {profile.card.name} (Owner)
                </div>
              ) : (
                members.map((member) => {
                  const isSelf = member.userId === profile.userId;
                  const canEditRow =
                    canManageActive && member.role !== "owner" && !isSelf;
                  const canRemoveRow =
                    member.role !== "owner" && (canManageActive || isSelf);

                  return (
                    <div
                      key={member.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-gray-900">
                          {member.name} {isSelf ? "(You)" : ""}
                        </p>
                        {member.title ? (
                          <p className="truncate text-xs text-gray-500">
                            {member.title}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-2">
                        {canEditRow ? (
                          <select
                            aria-label={`Change role for ${member.name}`}
                            disabled={busyActionId === member.id}
                            value={member.role}
                            onChange={(e) =>
                              void handleRoleChange(
                                member.id,
                                e.target.value === "admin" ? "admin" : "member"
                              )
                            }
                            className="h-8 rounded-lg border border-gray-200 bg-white px-2 text-xs font-medium text-gray-700"
                          >
                            <option value="member">Member</option>
                            <option value="admin">Admin</option>
                          </select>
                        ) : (
                          <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-medium text-gray-700 capitalize">
                            {member.role}
                          </span>
                        )}

                        {canRemoveRow ? (
                          <button
                            type="button"
                            disabled={busyActionId === member.id}
                            onClick={() => void handleRemoveMember(member.id)}
                            aria-label={
                              isSelf
                                ? "Leave workspace"
                                : `Remove ${member.name}`
                            }
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-gray-200 px-2 text-xs text-red-600 hover:bg-red-50"
                          >
                            <UserMinus className="size-3.5" />
                            <span>{isSelf ? "Leave" : "Remove"}</span>
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Invitations List */}
            {canManageActive && invitations.length > 0 ? (
              <div className="mt-5 space-y-2 border-t border-gray-100 pt-4">
                <p className="text-xs font-semibold text-gray-700">
                  Invitations
                </p>
                {invitations.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-100 bg-gray-50/70 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-gray-900">
                        {inv.email}
                      </p>
                      <p className="text-[11px] text-gray-500 capitalize">
                        Role: {inv.role} · Status: {inv.status}
                      </p>
                    </div>
                    {inv.status === "pending" ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busyActionId === inv.id}
                        onClick={() => void handleRevokeInvite(inv.id)}
                        className="h-7 rounded-lg border-red-200 px-2.5 text-[11px] text-red-600 hover:bg-red-50"
                      >
                        Revoke
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
          </section>
        </div>
      </div>
    </DashboardToolShell>
  );
}
