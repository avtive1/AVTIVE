"use client";

import { useCallback, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  Layers,
  Link2,
  Loader2,
  Mail,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings2,
  Share2,
  Shield,
  SlidersHorizontal,
  Trash2,
  Upload,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useActionFeedback } from "@/hooks/useActionFeedback";
import { Textarea } from "@/components/ui/textarea";
import { DashboardToolShell } from "@/features/dashboard/components/DashboardToolShell";
import type { NotificationRecord } from "@/features/dashboard/integrations.types";
import { MAX_PROFILE_MEDIA_BYTES } from "@/features/profile/profile.schemas";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import { useModalFocusTrap } from "@/lib/accessibility/use-modal-focus";
import {
  canDeactivateOrReactivateWorkspace,
  canManageViewerShares,
  canRequestOrRestoreWorkspaceDeletion,
  canTransferWorkspaceOwnership,
  DEFAULT_ROLE_PERMISSIONS,
  MAX_WORKSPACES_PER_USER,
  PERMISSION_ACTION_LABELS,
  WORKSPACE_MODULES,
  WORKSPACE_ROLE_DETAILS,
  WORKSPACE_ROLES,
} from "../permissions";
import {
  createWorkspaceAction,
  generateWorkspaceShareLinkAction,
  inviteWorkspaceMemberAction,
  removeWorkspaceMemberAction,
  resendWorkspaceInvitationAction,
  reviewWorkspaceJoinRequestAction,
  revokeViewerShareAction,
  revokeWorkspaceInvitationAction,
  revokeWorkspaceShareLinkAction,
  setWorkspaceInviteSharingAction,
  setWorkspaceLifecycleAction,
  shareWithViewerAction,
  switchActiveWorkspaceAction,
  transferWorkspaceOwnershipAction,
  updateWorkspaceAction,
  updateWorkspaceMemberRoleAction,
} from "../workspaces.actions";
import { canEditWorkspace, canManageWorkspaceMembers } from "../workspaces.schemas";
import type {
  WorkspaceInvitationRecord,
  WorkspaceJoinRequestRecord,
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
  joinRequests?: WorkspaceJoinRequestRecord[];
  inactiveOwnedWorkspaces?: WorkspaceSummary[];
  ownedWorkspaceCount?: number;
  openCreateInitially?: boolean;
};

type ManagerSectionTab =
  | "overview"
  | "members"
  | "invitations"
  | "permissions"
  | "settings";

const WORKSPACE_TYPE_LABELS: Record<WorkspaceType, string> = {
  personal: "Personal",
  business: "Business / Company",
  team: "Team / Department",
  freelance: "Freelance",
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

function summarizeDefaultPermissions(role: WorkspaceRole): string[] {
  const defaults = DEFAULT_ROLE_PERMISSIONS[role];
  const lines: string[] = [];
  for (const mod of WORKSPACE_MODULES) {
    const acts = defaults[mod.key] ?? [];
    if (acts.length === 0) continue;
    const labels = acts.map((a) => PERMISSION_ACTION_LABELS[a] ?? a).join(", ");
    lines.push(`${mod.label}: ${labels}`);
  }
  return lines;
}

/**
 * Simplified V1 Workspace Management organized into 5 clear sections:
 * Overview · Members · Invitations · Permissions · Advanced Settings.
 * Preserves all 4 workspace types, atomic 3-workspace limit, 5 fixed roles,
 * collapsible module permissions, Viewer explicit sharing, and Owner lifecycle controls.
 */
export function WorkspacesManager({
  profile,
  notifications,
  members,
  invitations,
  viewerShares = [],
  joinRequests = [],
  inactiveOwnedWorkspaces = [],
  ownedWorkspaceCount = 1,
  openCreateInitially = false,
}: WorkspacesManagerProps) {
  const router = useRouter();
  const activeWs = profile.activeWorkspace;
  const workspaces = profile.workspaces;
  const tablesReady = profile.workspacesReady;
  const atWorkspaceLimit = ownedWorkspaceCount >= MAX_WORKSPACES_PER_USER;

  const [activeTab, setActiveTab] = useState<ManagerSectionTab>("overview");
  const [renderedAtMs] = useState<number>(() => Date.now());
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create Workspace modal state
  const [createModalOpen, setCreateModalOpen] = useState(
    openCreateInitially && !atWorkspaceLimit
  );
  const createModalRef = useRef<HTMLDivElement | null>(null);
  const closeCreateModal = useCallback(() => setCreateModalOpen(false), []);
  useModalFocusTrap(createModalOpen, createModalRef, closeCreateModal);
  const [createName, setCreateName] = useState("");
  const [createType, setCreateType] = useState<"business" | "team" | "freelance">(
    "business"
  );
  const [createDescription, setCreateDescription] = useState("");
  const [createIconUrl, setCreateIconUrl] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Invite Member modal state
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteMethod, setInviteMethod] = useState<"email" | "link">("email");
  const inviteModalRef = useRef<HTMLDivElement | null>(null);
  const closeInviteModal = useCallback(() => setInviteModalOpen(false), []);
  useModalFocusTrap(inviteModalOpen, inviteModalRef, closeInviteModal);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Exclude<WorkspaceRole, "owner">>(
    "member"
  );
  const [inviteDept, setInviteDept] = useState("");
  const [showCustomInvitePerms, setShowCustomInvitePerms] = useState(false);
  const [inviteCustomPerms, setInviteCustomPerms] =
    useState<WorkspaceModulePermissions>({});
  const [grantPriorData, setGrantPriorData] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [latestInviteBanner, setLatestInviteBanner] = useState<{
    email: string;
    url: string;
    emailSent: boolean;
  } | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Edit Member modal state
  const [editingMember, setEditingMember] =
    useState<WorkspaceMemberRecord | null>(null);
  const editMemberModalRef = useRef<HTMLDivElement | null>(null);
  const closeEditMemberModal = useCallback(() => setEditingMember(null), []);
  useModalFocusTrap(
    Boolean(editingMember),
    editMemberModalRef,
    closeEditMemberModal
  );
  const [editingMemberRole, setEditingMemberRole] =
    useState<Exclude<WorkspaceRole, "owner">>("member");
  const [editingMemberDept, setEditingMemberDept] = useState("");
  const [showMemberCustomPerms, setShowMemberCustomPerms] = useState(false);
  const [editingMemberPerms, setEditingMemberPerms] =
    useState<WorkspaceModulePermissions>({});

  // Remove Member confirmation state
  const [confirmRemoveMember, setConfirmRemoveMember] =
    useState<WorkspaceMemberRecord | null>(null);

  // Viewer sharing state
  const viewerMembers = members.filter((m) => m.role === "viewer");
  const adminMembers = members.filter((m) => m.role === "admin");
  const [shareViewerId, setShareViewerId] = useState("");
  const [shareModule, setShareModule] = useState<
    Exclude<WorkspaceModuleKey, "workspace_members" | "workspace_settings">
  >("contacts");
  const [shareNotifyOnRevoke, setShareNotifyOnRevoke] = useState(true);
  const [sharingViewer, setSharingViewer] = useState(false);

  // Advanced Settings state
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
  const editSignature = useMemo(
    () =>
      JSON.stringify({
        workspaceId: activeWs.id,
        editName,
        editType,
        editDescription,
        editIconUrl,
      }),
    [activeWs.id, editName, editType, editDescription, editIconUrl]
  );
  const editSaveFeedback = useActionFeedback(editSignature);
  const savingEdit = editSaveFeedback.isPending;
  const [uploadingLogoTarget, setUploadingLogoTarget] = useState<
    "create" | "edit" | null
  >(null);
  const [confirmLifecycle, setConfirmLifecycle] = useState<
    "deactivate" | "request_deletion" | null
  >(null);
  const [transferTargetUserId, setTransferTargetUserId] = useState("");
  const [confirmTransfer, setConfirmTransfer] = useState(false);

  const [allowInviteSharing, setAllowInviteSharing] = useState(
    Boolean(activeWs.allowMemberInviteSharing)
  );
  const [savingInviteSharing, setSavingInviteSharing] = useState(false);
  const [hasActiveShareLink, setHasActiveShareLink] = useState(
    Boolean(activeWs.hasShareInviteLink)
  );
  const [shareInviteUrl, setShareInviteUrl] = useState("");
  const [generatingShareLink, setGeneratingShareLink] = useState(false);
  const [revokingShareLink, setRevokingShareLink] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [prevInviteSharingWsId, setPrevInviteSharingWsId] = useState(
    activeWs.id
  );
  if (prevInviteSharingWsId !== activeWs.id) {
    setPrevInviteSharingWsId(activeWs.id);
    setAllowInviteSharing(Boolean(activeWs.allowMemberInviteSharing));
    setHasActiveShareLink(Boolean(activeWs.hasShareInviteLink));
    setShareInviteUrl("");
  }

  const handleGenerateShareLink = async () => {
    setGeneratingShareLink(true);
    setFeedback(null);
    try {
      const res = await generateWorkspaceShareLinkAction({
        workspaceId: activeWs.id,
      });
      if (!res.ok || !res.data?.url) {
        setFeedback({
          type: "error",
          text: res.ok ? "Could not generate link." : res.formError,
        });
        return;
      }
      setShareInviteUrl(res.data.url);
      setHasActiveShareLink(true);
      setFeedback({ type: "success", text: res.message });
    } finally {
      setGeneratingShareLink(false);
    }
  };

  const handleRevokeShareLink = async () => {
    setRevokingShareLink(true);
    setFeedback(null);
    try {
      const res = await revokeWorkspaceShareLinkAction({
        workspaceId: activeWs.id,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.formError });
        return;
      }
      setShareInviteUrl("");
      setHasActiveShareLink(false);
      setFeedback({ type: "success", text: res.message });
    } finally {
      setRevokingShareLink(false);
    }
  };

  const handleCopyShareLink = async () => {
    if (!shareInviteUrl) return;
    try {
      await navigator.clipboard.writeText(shareInviteUrl);
      setCopiedShareLink(true);
      setTimeout(() => setCopiedShareLink(false), 2000);
    } catch {
      setFeedback({ type: "error", text: "Could not copy link to clipboard." });
    }
  };

  const handleShareLinkExternally = async () => {
    if (!shareInviteUrl) return;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `Join ${activeWs.name} on Avtive`,
          text: `Request to join ${activeWs.name} on Avtive:`,
          url: shareInviteUrl,
        });
        return;
      } catch {
        // User cancelled or share unsupported; fall back to copy
      }
    }
    await handleCopyShareLink();
  };

  const handleToggleInviteSharing = async () => {
    const nextValue = !allowInviteSharing;
    setSavingInviteSharing(true);
    setFeedback(null);
    try {
      const res = await setWorkspaceInviteSharingAction({
        workspaceId: activeWs.id,
        allowMemberInviteSharing: nextValue,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.formError });
        return;
      }
      setAllowInviteSharing(nextValue);
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } finally {
      setSavingInviteSharing(false);
    }
  };

  const handleReviewJoinRequest = async (
    requestId: string,
    decision: "accepted" | "rejected"
  ) => {
    setBusyId(requestId);
    setFeedback(null);
    try {
      const res = await reviewWorkspaceJoinRequestAction({
        requestId,
        decision,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.formError });
        return;
      }
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const createLogoInputRef = useRef<HTMLInputElement | null>(null);
  const editLogoInputRef = useRef<HTMLInputElement | null>(null);

  // Sync active workspace inputs cleanly without useEffect setState
  const currentActiveKey = `${activeWs.id}|${activeWs.name}|${activeWs.workspaceType ?? ""}|${activeWs.description ?? ""}|${activeWs.iconUrl ?? ""}`;
  const [prevActiveKey, setPrevActiveKey] = useState(currentActiveKey);
  if (prevActiveKey !== currentActiveKey) {
    setPrevActiveKey(currentActiveKey);
    setEditName(activeWs.name);
    setEditType(
      activeWs.workspaceType ?? (activeWs.isPersonal ? "personal" : "business")
    );
    setEditDescription(activeWs.description ?? "");
    setEditIconUrl(activeWs.iconUrl);
    setConfirmLifecycle(null);
    setConfirmTransfer(false);
    setLatestInviteBanner(null);
  }

  const canEditActive = canEditWorkspace(activeWs.role);
  const canManageMembers =
    !activeWs.isPersonal && canManageWorkspaceMembers(activeWs.role);
  const canShareViewer =
    !activeWs.isPersonal && canManageViewerShares(activeWs.role);
  const canTransfer = canTransferWorkspaceOwnership(
    activeWs.role,
    activeWs.isPersonal
  );
  const canDeactivate = canDeactivateOrReactivateWorkspace(
    activeWs.role,
    activeWs.isPersonal
  );
  const canDeleteWs = canRequestOrRestoreWorkspaceDeletion(
    activeWs.role,
    activeWs.isPersonal
  );

  const pendingInvites = invitations.filter((i) => i.status === "pending");

  const handleUploadLogo = async (
    event: ChangeEvent<HTMLInputElement>,
    target: "create" | "edit"
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_PROFILE_MEDIA_BYTES) {
      setFeedback({
        type: "error",
        text: "Logo exceeds the 5 MB limit. Please choose a smaller image.",
      });
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setFeedback({
        type: "error",
        text: "Please upload a JPEG, PNG, or WebP logo image.",
      });
      return;
    }

    setUploadingLogoTarget(target);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("kind", "avatar");
      const res = await fetch("/api/profile/media", { method: "POST", body: fd });
      const json = (await res.json()) as {
        ok?: boolean;
        url?: string;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.url) {
        setFeedback({
          type: "error",
          text: json.error || "Unable to upload workspace logo.",
        });
        return;
      }
      if (target === "create") setCreateIconUrl(json.url);
      else setEditIconUrl(json.url);
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while uploading logo. Please try again.",
      });
    } finally {
      setUploadingLogoTarget(null);
    }
  };

  const handleSwitchWorkspace = async (workspaceId: string) => {
    setBusyId(workspaceId);
    setFeedback(null);
    try {
      const res = await switchActiveWorkspaceAction(workspaceId);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.formError });
        return;
      }
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateWorkspace = async (e: FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setFeedback(null);
    try {
      const res = await createWorkspaceAction({
        name: createName,
        workspaceType: createType,
        description: createDescription,
        iconUrl: createIconUrl,
        switchImmediately: true,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.formError });
        return;
      }
      setCreateName("");
      setCreateDescription("");
      setCreateIconUrl(null);
      setCreateModalOpen(false);
      setShareInviteUrl("");
      setHasActiveShareLink(false);
      setFeedback({ type: "success", text: res.message });
      setActiveTab("invitations");
      // Automatically open "Invite Your Team" right after creating a workspace
      setInviteMethod("link");
      setInviteEmail("");
      setInviteRole("member");
      setInviteDept("");
      setShowCustomInvitePerms(false);
      setGrantPriorData(false);
      setInviteModalOpen(true);
      router.refresh();
    } finally {
      setCreating(false);
    }
  };

  const openInviteModal = (method: "email" | "link" = "email") => {
    setInviteMethod(method);
    setInviteEmail("");
    setInviteRole("member");
    setInviteDept("");
    setShowCustomInvitePerms(false);
    setInviteCustomPerms(
      Object.fromEntries(
        WORKSPACE_MODULES.map((m) => [
          m.key,
          [...(DEFAULT_ROLE_PERMISSIONS.member[m.key] ?? [])],
        ])
      )
    );
    setGrantPriorData(false);
    setFeedback(null);
    setInviteModalOpen(true);
  };

  const handleInviteRoleSelect = (nextRole: Exclude<WorkspaceRole, "owner">) => {
    setInviteRole(nextRole);
    setInviteCustomPerms(
      Object.fromEntries(
        WORKSPACE_MODULES.map((m) => [
          m.key,
          [...(DEFAULT_ROLE_PERMISSIONS[nextRole][m.key] ?? [])],
        ])
      )
    );
    if (nextRole !== "manager" && nextRole !== "member") {
      setInviteDept("");
    }
  };

  const togglePermissionCheckbox = (
    setter: React.Dispatch<React.SetStateAction<WorkspaceModulePermissions>>,
    moduleKey: WorkspaceModuleKey,
    action: WorkspacePermissionAction
  ) => {
    setter((prev) => {
      const current = new Set(prev[moduleKey] ?? []);
      if (current.has(action)) current.delete(action);
      else current.add(action);
      return { ...prev, [moduleKey]: Array.from(current) };
    });
  };

  const handleSendInvite = async (e: FormEvent) => {
    e.preventDefault();
    setInviting(true);
    setFeedback(null);
    try {
      const res = await inviteWorkspaceMemberAction({
        workspaceId: activeWs.id,
        email: inviteEmail,
        role: inviteRole,
        departmentName:
          inviteRole === "manager" || inviteRole === "member" ? inviteDept : "",
        modulePermissions: showCustomInvitePerms ? inviteCustomPerms : undefined,
        grantPriorDataAccess:
          activeWs.role === "owner" ? grantPriorData : false,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.formError });
        return;
      }
      setInviteModalOpen(false);
      if (res.data?.inviteUrl) {
        setLatestInviteBanner({
          email: inviteEmail.trim().toLowerCase(),
          url: res.data.inviteUrl,
          emailSent: res.data.emailSent,
        });
      }
      setFeedback({ type: "success", text: res.message });
      setActiveTab("invitations");
      router.refresh();
    } finally {
      setInviting(false);
    }
  };

  const handleResendInvitation = async (inv: WorkspaceInvitationRecord) => {
    setBusyId(inv.id);
    setFeedback(null);
    try {
      const res = await resendWorkspaceInvitationAction(activeWs.id, inv.id);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.formError });
        return;
      }
      if (res.data?.inviteUrl) {
        setLatestInviteBanner({
          email: inv.email,
          url: res.data.inviteUrl,
          emailSent: res.data.emailSent,
        });
      }
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleRevokeInvitation = async (invitationId: string) => {
    setBusyId(invitationId);
    setFeedback(null);
    try {
      const res = await revokeWorkspaceInvitationAction(
        activeWs.id,
        invitationId
      );
      if (!res.ok) {
        setFeedback({ type: "error", text: res.formError });
        return;
      }
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const openEditMemberModal = (member: WorkspaceMemberRecord) => {
    const safeRole: Exclude<WorkspaceRole, "owner"> =
      member.role === "owner" ? "admin" : member.role;
    setEditingMember(member);
    setEditingMemberRole(safeRole);
    setEditingMemberDept(member.departmentName ?? "");
    const defaults = DEFAULT_ROLE_PERMISSIONS[safeRole];
    const hasOverrides = Boolean(
      member.modulePermissions &&
        Object.keys(member.modulePermissions).length > 0
    );
    setShowMemberCustomPerms(hasOverrides);
    setEditingMemberPerms(
      hasOverrides
        ? { ...member.modulePermissions }
        : Object.fromEntries(
            WORKSPACE_MODULES.map((m) => [m.key, [...(defaults[m.key] ?? [])]])
          )
    );
    setFeedback(null);
  };

  const handleSaveMemberUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setBusyId(editingMember.userId);
    setFeedback(null);
    try {
      const res = await updateWorkspaceMemberRoleAction({
        workspaceId: activeWs.id,
        memberId: editingMember.id,
        role: editingMemberRole,
        departmentName:
          editingMemberRole === "manager" || editingMemberRole === "member"
            ? editingMemberDept
            : "",
        modulePermissions: showMemberCustomPerms
          ? editingMemberPerms
          : undefined,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.formError });
        return;
      }
      setEditingMember(null);
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveMemberConfirmed = async () => {
    if (!confirmRemoveMember) return;
    setBusyId(confirmRemoveMember.userId);
    setFeedback(null);
    try {
      const res = await removeWorkspaceMemberAction(
        activeWs.id,
        confirmRemoveMember.id
      );
      if (!res.ok) {
        setFeedback({ type: "error", text: res.formError });
        return;
      }
      setConfirmRemoveMember(null);
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleGrantViewerShare = async (e: FormEvent) => {
    e.preventDefault();
    if (!shareViewerId) return;
    setSharingViewer(true);
    setFeedback(null);
    try {
      const res = await shareWithViewerAction({
        workspaceId: activeWs.id,
        viewerUserId: shareViewerId,
        moduleKey: shareModule,
        recordId: null,
        allowedActions: ["view"],
        notifyOnRevoke: shareNotifyOnRevoke,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.formError });
        return;
      }
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } finally {
      setSharingViewer(false);
    }
  };

  const handleRevokeViewerShare = async (shareId: string) => {
    setBusyId(shareId);
    setFeedback(null);
    try {
      const res = await revokeViewerShareAction({
        workspaceId: activeWs.id,
        shareId,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.formError });
        return;
      }
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveWorkspaceEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (savingEdit) return;
    editSaveFeedback.start();
    setFeedback(null);
    try {
      const res = await updateWorkspaceAction({
        workspaceId: activeWs.id,
        name: editName,
        workspaceType: activeWs.isPersonal ? "personal" : editType,
        description: editDescription,
        iconUrl: editIconUrl,
      });
      if (!res.ok) {
        editSaveFeedback.fail();
        setFeedback({ type: "error", text: res.formError });
        return;
      }
      editSaveFeedback.succeed(editSignature);
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } catch {
      editSaveFeedback.fail();
      setFeedback({
        type: "error",
        text: "Network error while saving workspace changes. Please try again.",
      });
    }
  };

  const handleLifecycleAction = async (
    workspaceId: string,
    action: "deactivate" | "reactivate" | "request_deletion" | "restore"
  ) => {
    setBusyId(`${workspaceId}:${action}`);
    setFeedback(null);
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
      setBusyId(null);
    }
  };

  const handleTransferOwnership = async () => {
    if (!transferTargetUserId) return;
    setBusyId("transfer");
    setFeedback(null);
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
      setBusyId(null);
    }
  };

  const handleCopyInviteLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2500);
    } catch {
      // Clipboard unavailable
    }
  };

  const sectionTabs: Array<{
    id: ManagerSectionTab;
    label: string;
    icon: typeof Layers;
    badge?: number;
  }> = [
    { id: "overview", label: "Overview", icon: Layers },
    {
      id: "members",
      label: "Members",
      icon: Users,
      badge: activeWs.isPersonal ? undefined : members.length,
    },
    {
      id: "invitations",
      label: "Invitations",
      icon: Mail,
      badge: pendingInvites.length > 0 ? pendingInvites.length : undefined,
    },
    { id: "permissions", label: "Permissions", icon: Shield },
    { id: "settings", label: "Advanced Settings", icon: Settings2 },
  ];

  return (
    <DashboardToolShell
      profile={profile}
      notifications={notifications}
      title="Workspaces"
      subtitle="Switch between your Personal Workspace and business or team workspaces, manage collaborators, and control access."
      badge={`${ownedWorkspaceCount}/${MAX_WORKSPACES_PER_USER} Owned`}
      activeNav="workspaces"
    >
      <div className="space-y-5">
        {!tablesReady ? (
          <Alert variant="warning" className="text-xs">
            Workspace services are still initializing. Please try again shortly
            or contact support if this persists.
          </Alert>
        ) : null}

        {feedback ? (
          <Alert
            variant={feedback.type === "success" ? "success" : "error"}
            className="text-xs"
          >
            {feedback.text}
          </Alert>
        ) : null}

        {latestInviteBanner ? (
          <div className="flex flex-col gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-blue-950">
                {latestInviteBanner.emailSent
                  ? `Invitation sent to ${latestInviteBanner.email}`
                  : `Manual link ready for ${latestInviteBanner.email}`}
              </p>
              <p className="mt-0.5 text-xs text-blue-800/90">
                {latestInviteBanner.emailSent
                  ? "They received an email with their secure link. You can also copy it below."
                  : "Email delivery wasn't available. Copy this secure invitation link and send it directly."}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void handleCopyInviteLink(latestInviteBanner.url)}
                className="h-8 gap-1.5 border-blue-200 bg-white text-xs text-[#335CFF] hover:bg-blue-50"
              >
                {copiedInvite ? (
                  <>
                    <Check className="size-3.5 text-emerald-600" />
                    <span>Link Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" />
                    <span>Copy Invite Link</span>
                  </>
                )}
              </Button>
              <button
                type="button"
                aria-label="Dismiss invitation link notice"
                onClick={() => setLatestInviteBanner(null)}
                className="rounded-md p-1 text-blue-500 hover:bg-blue-100"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Section Tabs */}
        <div
          role="tablist"
          aria-label="Workspace management sections"
          className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-gray-200 bg-white p-1.5 shadow-2xs"
        >
          {sectionTabs.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors sm:text-sm ${
                  selected
                    ? "bg-[#335CFF] text-white shadow-2xs"
                    : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                }`}
              >
                <Icon className="size-3.5" />
                <span>{tab.label}</span>
                {tab.badge !== undefined ? (
                  <span
                    className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                      selected
                        ? "bg-white/20 text-white"
                        : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {tab.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* TAB 1: OVERVIEW */}
        {activeTab === "overview" ? (
          <div className="space-y-5">
            {/* Active Workspace Banner */}
            <section className="flex flex-col justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:flex-row sm:items-center">
              <div className="flex min-w-0 items-center gap-4">
                {activeWs.iconUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={activeWs.iconUrl}
                    alt={activeWs.name}
                    className="size-12 shrink-0 rounded-2xl border border-gray-200 object-cover"
                  />
                ) : (
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#335CFF] text-base font-semibold text-white">
                    {activeWs.name.charAt(0).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-base font-semibold text-gray-900 sm:text-lg">
                      {activeWs.name}
                    </h2>
                    <Badge variant="primary" size="sm">
                      Active
                    </Badge>
                    <Badge variant="default" size="sm" className="capitalize">
                      {
                        WORKSPACE_TYPE_LABELS[
                          activeWs.workspaceType ??
                            (activeWs.isPersonal ? "personal" : "business")
                        ]
                      }
                    </Badge>
                    <Badge variant="default" size="sm">
                      {WORKSPACE_ROLE_DETAILS[activeWs.role].label}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-gray-500">
                    {activeWs.description ||
                      (activeWs.isPersonal
                        ? "Your default Personal Workspace keeps your personal digital card, contacts, and notes private."
                        : "Dedicated workspace with isolated cards, contacts, Connection History, Smart Notes, and reminders.")}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {canManageMembers ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => openInviteModal("email")}
                    className="h-9 gap-1.5 rounded-xl border-gray-200 text-xs font-medium"
                  >
                    <UserPlus className="size-3.5 text-[#335CFF]" />
                    <span>Invite Member</span>
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  disabled={atWorkspaceLimit || !tablesReady}
                  onClick={() => {
                    setFeedback(null);
                    setCreateModalOpen(true);
                  }}
                  className="h-9 gap-1.5 rounded-xl bg-[#335CFF] text-xs font-semibold text-white hover:bg-[#294EE0]"
                >
                  <Plus className="size-3.5" />
                  <span>
                    {atWorkspaceLimit ? "Limit Reached (3/3)" : "Create Workspace"}
                  </span>
                </Button>
              </div>
            </section>

            {/* Your Workspaces Grid */}
            <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">
                    Your Workspaces ({workspaces.length})
                  </h3>
                  <p className="text-xs text-gray-500">
                    Switching workspaces updates your digital card, contacts,
                    Connection History, Smart Notes, and AI context immediately.
                  </p>
                </div>
                <span className="rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-medium text-gray-600">
                  Owned: {ownedWorkspaceCount} of {MAX_WORKSPACES_PER_USER}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {workspaces.map((ws) => {
                  const isCurrent = ws.id === activeWs.id;
                  const isSwitching = busyId === ws.id;
                  const wsType =
                    ws.workspaceType ?? (ws.isPersonal ? "personal" : "business");

                  return (
                    <div
                      key={ws.id}
                      className={`flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors ${
                        isCurrent
                          ? "border-[#335CFF] bg-blue-50/30 ring-1 ring-[#335CFF]/15"
                          : "border-gray-200 bg-white hover:border-gray-300"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {ws.iconUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={ws.iconUrl}
                            alt={ws.name}
                            className="size-10 shrink-0 rounded-xl border border-gray-200 object-cover"
                          />
                        ) : (
                          <span
                            className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-sm font-semibold ${
                              isCurrent
                                ? "bg-[#335CFF] text-white"
                                : "bg-gray-100 text-gray-700"
                            }`}
                          >
                            {ws.name.charAt(0).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-gray-900">
                            {ws.name}
                          </p>
                          <p className="mt-0.5 text-[11px] text-gray-500">
                            {WORKSPACE_TYPE_LABELS[wsType]} ·{" "}
                            {WORKSPACE_ROLE_DETAILS[ws.role].label}
                            {ws.departmentName ? ` (${ws.departmentName})` : ""}
                          </p>
                        </div>
                      </div>

                      {ws.description ? (
                        <p className="line-clamp-2 text-xs text-gray-600">
                          {ws.description}
                        </p>
                      ) : null}

                      <div className="flex items-center justify-between gap-2 border-t border-gray-100 pt-3">
                        {isCurrent ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#335CFF]">
                            <Check className="size-3.5" />
                            Active workspace
                          </span>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isSwitching}
                            onClick={() => void handleSwitchWorkspace(ws.id)}
                            className="h-8 rounded-lg border-gray-200 text-xs font-medium"
                          >
                            {isSwitching ? (
                              <>
                                <Loader2 className="size-3.5 animate-spin" />
                                <span>Switching...</span>
                              </>
                            ) : (
                              "Switch to Workspace"
                            )}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        ) : null}

        {/* TAB 2: MEMBERS */}
        {activeTab === "members" ? (
          <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-gray-900">
                  Workspace Members
                </h2>
                <p className="text-xs text-gray-500">
                  {activeWs.isPersonal
                    ? "Your Personal Workspace is private to you. Create a Business or Team Workspace to invite teammates."
                    : `People with access to ${activeWs.name}. Each member uses their normal Avtive account.`}
                </p>
              </div>
              {canManageMembers ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => openInviteModal("email")}
                  className="h-9 gap-1.5 rounded-xl bg-[#335CFF] text-xs font-semibold text-white hover:bg-[#294EE0]"
                >
                  <UserPlus className="size-3.5" />
                  <span>Invite Member</span>
                </Button>
              ) : activeWs.isPersonal && !atWorkspaceLimit ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setCreateModalOpen(true)}
                  className="h-9 gap-1.5 rounded-xl bg-[#335CFF] text-xs font-semibold text-white hover:bg-[#294EE0]"
                >
                  <Plus className="size-3.5" />
                  <span>Create Team Workspace</span>
                </Button>
              ) : null}
            </div>

            {activeWs.isPersonal ? (
              <div className="rounded-xl border border-dashed border-gray-200 bg-[#F9FAFB] p-6 text-center text-xs text-gray-500">
                Personal Workspaces do not include additional members. To
                collaborate with colleagues, create a Business, Team, or
                Freelance workspace from Overview.
              </div>
            ) : members.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-200 bg-[#F9FAFB] p-6 text-center text-xs text-gray-500">
                No members found in this workspace yet.
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {members.map((member) => {
                  const isSelf = member.userId === profile.userId;
                  const canEditThisMember =
                    canManageMembers &&
                    member.role !== "owner" &&
                    !isSelf &&
                    !(activeWs.role === "admin" && member.role === "admin");

                  return (
                    <div
                      key={member.id}
                      className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {member.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={member.avatarUrl}
                            alt={member.name}
                            className="size-9 shrink-0 rounded-full border border-gray-200 object-cover"
                          />
                        ) : (
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-[#335CFF]">
                            {member.name.charAt(0).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-gray-900">
                              {member.name}
                            </p>
                            {isSelf ? (
                              <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-600">
                                You
                              </span>
                            ) : null}
                            <Badge variant="primary" size="sm">
                              {WORKSPACE_ROLE_DETAILS[member.role].label}
                            </Badge>
                            {member.departmentName ? (
                              <Badge variant="default" size="sm">
                                {member.departmentName}
                              </Badge>
                            ) : null}
                          </div>
                          <p className="mt-0.5 truncate text-xs text-gray-500">
                            {member.title ||
                              WORKSPACE_ROLE_DETAILS[member.role].shortSummary}
                          </p>
                        </div>
                      </div>

                      {canEditThisMember ? (
                        <div className="flex shrink-0 items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => openEditMemberModal(member)}
                            className="h-8 gap-1 rounded-lg border-gray-200 text-xs"
                          >
                            <SlidersHorizontal className="size-3.5" />
                            <span>Role &amp; Access</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setConfirmRemoveMember(member)}
                            className="h-8 gap-1 rounded-lg border-red-200 bg-red-50/50 text-xs text-red-700 hover:bg-red-50"
                          >
                            <UserMinus className="size-3.5" />
                            <span>Remove</span>
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        ) : null}

        {/* TAB 3: INVITATIONS */}
        {activeTab === "invitations" ? (
          <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-gray-900">
                  Workspace Invitations
                </h2>
                <p className="text-xs text-gray-500">
                  Track pending invitations, resend fresh secure links, or
                  revoke access before an invitation is accepted.
                </p>
              </div>
              {canManageMembers ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => openInviteModal("link")}
                    className="h-9 gap-1.5 rounded-xl border-gray-200 bg-white text-xs font-medium text-gray-800 hover:bg-gray-50"
                  >
                    <Link2 className="size-3.5 text-[#335CFF]" />
                    <span>Invite via Link</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => openInviteModal("email")}
                    className="h-9 gap-1.5 rounded-xl bg-[#335CFF] text-xs font-semibold text-white hover:bg-[#294EE0]"
                  >
                    <UserPlus className="size-3.5" />
                    <span>Invite via Email</span>
                  </Button>
                </div>
              ) : null}
            </div>

            {canManageMembers && !activeWs.isPersonal ? (
              <div className="mb-5 space-y-3 rounded-xl border border-blue-100 bg-blue-50/35 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link2 className="size-4 shrink-0 text-[#335CFF]" />
                      <h3 className="text-sm font-semibold text-gray-900">
                        Invite via Link
                      </h3>
                      <Badge
                        variant={hasActiveShareLink ? "success" : "default"}
                        size="sm"
                      >
                        {hasActiveShareLink ? "Active Link" : "No Active Link"}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-gray-600">
                      No email required. Generate a reusable invitation link to
                      share via WhatsApp, LinkedIn, SMS, or anywhere else.
                      Recipients must sign in and submit a join request — access
                      is granted only after you approve.
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={generatingShareLink || revokingShareLink}
                      onClick={() => void handleGenerateShareLink()}
                      className="h-9 gap-1.5 rounded-xl bg-[#335CFF] text-xs font-semibold text-white hover:bg-[#294EE0]"
                    >
                      {generatingShareLink ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Link2 className="size-3.5" />
                      )}
                      <span>
                        {hasActiveShareLink
                          ? "Replace Link"
                          : "Generate Invitation Link"}
                      </span>
                    </Button>
                    {hasActiveShareLink ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={revokingShareLink || generatingShareLink}
                        onClick={() => void handleRevokeShareLink()}
                        className="h-9 gap-1 rounded-xl border-red-200 bg-white text-xs text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="size-3.5" />
                        <span>Revoke Link</span>
                      </Button>
                    ) : null}
                  </div>
                </div>

                {shareInviteUrl ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={shareInviteUrl}
                      aria-label="Shareable workspace invitation link"
                      className="h-10 min-w-0 flex-1 rounded-xl border border-gray-200 bg-white px-3 text-xs text-gray-800"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleCopyShareLink()}
                      className="h-10 gap-1.5 rounded-xl border-gray-200 bg-white text-xs font-medium"
                    >
                      {copiedShareLink ? (
                        <>
                          <Check className="size-3.5 text-emerald-600" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="size-3.5" />
                          <span>Copy Link</span>
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleShareLinkExternally()}
                      className="h-10 gap-1.5 rounded-xl border-gray-200 bg-white text-xs font-medium"
                    >
                      <Share2 className="size-3.5" />
                      <span>Share Link</span>
                    </Button>
                  </div>
                ) : hasActiveShareLink ? (
                  <p className="text-[11px] text-gray-500">
                    An active link exists (stored securely as a hash). Click{" "}
                    <strong>Replace Link</strong> to generate a new copyable URL
                    or <strong>Revoke Link</strong> to disable the current one.
                  </p>
                ) : null}
              </div>
            ) : null}

            {canManageMembers && !activeWs.isPersonal ? (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-[#F9FAFB] p-4">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-gray-900">
                    Member Invite-Link Sharing
                  </p>
                  <p className="mt-0.5 text-xs text-gray-500">
                    Allow authorized team members to share workspace invitation
                    links. Receiving a link never grants automatic access —
                    Owner or Admin approval is always required.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={allowInviteSharing}
                  disabled={savingInviteSharing}
                  onClick={() => void handleToggleInviteSharing()}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-60 ${
                    allowInviteSharing ? "bg-[#335CFF]" : "bg-gray-300"
                  }`}
                >
                  <span
                    className={`inline-block size-4 transform rounded-full bg-white shadow-xs transition-transform ${
                      allowInviteSharing ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>
            ) : null}

            {canManageMembers && !activeWs.isPersonal && joinRequests.length > 0 ? (
              <div className="mb-5 rounded-xl border border-gray-200 bg-white p-4">
                <div className="mb-3">
                  <h3 className="text-sm font-semibold text-gray-900">
                    Join Requests (Approval Required)
                  </h3>
                  <p className="text-xs text-gray-500">
                    Review prospective members before granting access to{" "}
                    {activeWs.name}.
                  </p>
                </div>
                <div className="divide-y divide-gray-100">
                  {joinRequests.map((req) => {
                    const isBusy = busyId === req.id;
                    return (
                      <div
                        key={req.id}
                        className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          {req.applicantAvatarUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={req.applicantAvatarUrl}
                              alt={req.applicantName}
                              className="size-9 shrink-0 rounded-full border border-gray-200 object-cover"
                            />
                          ) : (
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-[#335CFF]">
                              {req.applicantName.charAt(0).toUpperCase()}
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-sm font-semibold text-gray-900">
                                {req.applicantName}
                              </p>
                              <Badge variant="default" size="sm" className="capitalize">
                                {req.requestedRole}
                              </Badge>
                              <Badge
                                variant={
                                  req.status === "pending"
                                    ? "warning"
                                    : req.status === "accepted"
                                      ? "success"
                                      : "default"
                                }
                                size="sm"
                                className="capitalize"
                              >
                                {req.status}
                              </Badge>
                            </div>
                            <p className="mt-0.5 text-xs text-gray-500">
                              {req.applicantEmail ?? "No email listed"}
                              {" · "}
                              {activeWs.name}
                              {" · "}
                              {new Date(req.createdAt).toLocaleDateString()}
                              {req.message ? ` · "${req.message}"` : ""}
                            </p>
                          </div>
                        </div>

                        {req.status === "pending" ? (
                          <div className="flex shrink-0 items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              disabled={isBusy}
                              onClick={() =>
                                void handleReviewJoinRequest(req.id, "accepted")
                              }
                              className="h-8 gap-1 rounded-lg bg-[#335CFF] text-xs font-medium text-white hover:bg-[#294EE0]"
                            >
                              <Check className="size-3.5" />
                              <span>Accept</span>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() =>
                                void handleReviewJoinRequest(req.id, "rejected")
                              }
                              className="h-8 gap-1 rounded-lg border-red-200 bg-red-50/50 text-xs text-red-700 hover:bg-red-50"
                            >
                              <X className="size-3.5" />
                              <span>Reject</span>
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {activeWs.isPersonal ? (
              <div className="rounded-xl border border-dashed border-gray-200 bg-[#F9FAFB] p-6 text-center text-xs text-gray-500">
                Invitations are available in Business, Team, and Freelance
                workspaces.
              </div>
            ) : invitations.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-200 bg-[#F9FAFB] p-6 text-center text-xs text-gray-500">
                No invitations have been sent from {activeWs.name} yet.
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {invitations.map((inv) => {
                  const isExpired =
                    inv.status === "pending" &&
                    Date.parse(inv.expiresAt) <= renderedAtMs;
                  const effectiveStatus = isExpired ? "expired" : inv.status;
                  const isBusy = busyId === inv.id;

                  return (
                    <div
                      key={inv.id}
                      className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-gray-900">
                            {inv.email}
                          </p>
                          <Badge variant="default" size="sm">
                            {WORKSPACE_ROLE_DETAILS[inv.role].label}
                          </Badge>
                          {inv.departmentName ? (
                            <Badge variant="default" size="sm">
                              {inv.departmentName}
                            </Badge>
                          ) : null}
                          <Badge
                            variant={
                              effectiveStatus === "pending"
                                ? "warning"
                                : effectiveStatus === "accepted"
                                  ? "success"
                                  : "default"
                            }
                            size="sm"
                            className="capitalize"
                          >
                            {effectiveStatus}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-gray-500">
                          {effectiveStatus === "pending"
                            ? `Expires ${new Date(inv.expiresAt).toLocaleDateString()}`
                            : `Sent ${new Date(inv.createdAt).toLocaleDateString()}`}
                        </p>
                      </div>

                      {canManageMembers && inv.status === "pending" ? (
                        <div className="flex shrink-0 items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => void handleResendInvitation(inv)}
                            className="h-8 gap-1 rounded-lg border-gray-200 text-xs"
                          >
                            <RefreshCw
                              className={`size-3.5 ${isBusy ? "animate-spin" : ""}`}
                            />
                            <span>Resend</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => void handleRevokeInvitation(inv.id)}
                            className="h-8 gap-1 rounded-lg border-red-200 bg-red-50/50 text-xs text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="size-3.5" />
                            <span>Revoke</span>
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        ) : null}

        {/* TAB 4: PERMISSIONS */}
        {activeTab === "permissions" ? (
          <div className="space-y-5">
            <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
              <h2 className="text-base font-semibold text-gray-900">
                Workspace Roles &amp; Default Permissions
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                Avtive uses five fixed roles so permissions stay predictable and
                secure. Custom overrides can narrow access but can never promote
                a role beyond its maximum authority.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                {WORKSPACE_ROLES.map((roleKey) => {
                  const meta = WORKSPACE_ROLE_DETAILS[roleKey];
                  const summaryLines = summarizeDefaultPermissions(roleKey);
                  return (
                    <div
                      key={roleKey}
                      className="rounded-xl border border-gray-200 bg-[#F9FAFB]/70 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-gray-900">
                          {meta.label}
                        </h3>
                        <span className="text-[11px] font-medium text-[#335CFF]">
                          {meta.shortSummary}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-gray-600">
                        {meta.details}
                      </p>
                      {summaryLines.length > 0 ? (
                        <ul className="mt-3 space-y-1 border-t border-gray-200/80 pt-2.5 text-[11px] text-gray-600">
                          {summaryLines.map((line) => (
                            <li key={line}>• {line}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-3 border-t border-gray-200/80 pt-2.5 text-[11px] font-medium text-amber-800">
                          Zero default access — Owner or Admin shares specific
                          modules below.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Viewer Explicit Sharing Panel */}
            {canShareViewer ? (
              <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
                <div className="flex items-center gap-2">
                  <Eye className="size-4 text-[#335CFF]" />
                  <h3 className="text-sm font-semibold text-gray-900">
                    Viewer Shared Access
                  </h3>
                </div>
                <p className="mt-1 text-xs text-gray-500">
                  Viewers only see modules you explicitly share. Revoking access
                  takes effect immediately without removing workspace records.
                </p>

                {viewerMembers.length === 0 ? (
                  <p className="mt-3 rounded-xl bg-[#F9FAFB] p-4 text-xs text-gray-500">
                    No Viewers are currently in {activeWs.name}. Invite someone
                    with the Viewer role from the Members tab first.
                  </p>
                ) : (
                  <form
                    onSubmit={handleGrantViewerShare}
                    className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3"
                  >
                    <div>
                      <Label
                        htmlFor="share-viewer-select"
                        className="text-xs text-gray-700"
                      >
                        Viewer
                      </Label>
                      <select
                        id="share-viewer-select"
                        value={shareViewerId}
                        onChange={(e) => setShareViewerId(e.target.value)}
                        className="mt-1 h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-800"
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
                      <Label
                        htmlFor="share-module-select"
                        className="text-xs text-gray-700"
                      >
                        Module (Read-Only)
                      </Label>
                      <select
                        id="share-module-select"
                        value={shareModule}
                        onChange={(e) =>
                          setShareModule(
                            e.target.value as Exclude<
                              WorkspaceModuleKey,
                              "workspace_members" | "workspace_settings"
                            >
                          )
                        }
                        className="mt-1 h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-800"
                      >
                        {VIEWER_MODULES.map((m) => (
                          <option key={m.key} value={m.key}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-end gap-2">
                      <Button
                        type="submit"
                        disabled={sharingViewer || !shareViewerId}
                        className="h-9 w-full rounded-lg bg-[#335CFF] text-xs font-semibold text-white hover:bg-[#294EE0]"
                      >
                        {sharingViewer ? "Sharing..." : "Grant View Access"}
                      </Button>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs text-gray-600 sm:col-span-3">
                      <input
                        type="checkbox"
                        checked={shareNotifyOnRevoke}
                        onChange={(e) => setShareNotifyOnRevoke(e.target.checked)}
                        className="size-3.5 rounded border-gray-300 text-[#335CFF]"
                      />
                      <span>Notify Viewer if access is later revoked</span>
                    </label>
                  </form>
                )}

                {viewerShares.length > 0 ? (
                  <div className="mt-4 divide-y divide-gray-100 border-t border-gray-100 pt-2">
                    {viewerShares.map((share) => {
                      const viewer = members.find(
                        (m) => m.userId === share.viewerUserId
                      );
                      const modLabel =
                        VIEWER_MODULES.find((m) => m.key === share.moduleKey)
                          ?.label ?? share.moduleKey;
                      return (
                        <div
                          key={share.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-gray-900">
                              {viewer?.name ?? "Workspace Viewer"}
                            </span>{" "}
                            <span className="text-gray-500">
                              can view {modLabel}
                            </span>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busyId === share.id}
                            onClick={() => void handleRevokeViewerShare(share.id)}
                            className="h-7 rounded-lg border-red-200 text-[11px] text-red-700 hover:bg-red-50"
                          >
                            Revoke Access
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </section>
            ) : null}
          </div>
        ) : null}

        {/* TAB 5: ADVANCED WORKSPACE SETTINGS */}
        {activeTab === "settings" ? (
          <div className="space-y-5">
            {/* Edit Workspace Details */}
            {canEditActive ? (
              <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
                <h2 className="text-base font-semibold text-gray-900">
                  Workspace Details
                </h2>
                <p className="mt-0.5 text-xs text-gray-500">
                  Update the name, category, description, or logo shown for{" "}
                  <strong>{activeWs.name}</strong>.
                </p>

                <form
                  onSubmit={handleSaveWorkspaceEdit}
                  className="mt-4 space-y-4"
                >
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-ws-name" className="text-xs">
                        Workspace Name
                      </Label>
                      <Input
                        id="edit-ws-name"
                        maxLength={60}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="h-10 rounded-xl text-sm"
                      />
                    </div>
                    {!activeWs.isPersonal ? (
                      <div className="space-y-1.5">
                        <Label htmlFor="edit-ws-type" className="text-xs">
                          Workspace Type
                        </Label>
                        <select
                          id="edit-ws-type"
                          value={editType}
                          onChange={(e) =>
                            setEditType(e.target.value as WorkspaceType)
                          }
                          className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-800"
                        >
                          <option value="business">Business / Company</option>
                          <option value="team">Team / Department</option>
                          <option value="freelance">Freelance</option>
                        </select>
                      </div>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="edit-ws-desc" className="text-xs">
                      Short Description (optional)
                    </Label>
                    <Textarea
                      id="edit-ws-desc"
                      rows={2}
                      maxLength={240}
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="rounded-xl text-sm"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      ref={editLogoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => void handleUploadLogo(e, "edit")}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={uploadingLogoTarget === "edit"}
                      onClick={() => editLogoInputRef.current?.click()}
                      className="h-9 gap-1.5 rounded-xl border-gray-200 text-xs"
                    >
                      <Upload className="size-3.5" />
                      <span>
                        {uploadingLogoTarget === "edit"
                          ? "Uploading..."
                          : "Upload Logo"}
                      </span>
                    </Button>
                    {editIconUrl ? (
                      <button
                        type="button"
                        onClick={() => setEditIconUrl(null)}
                        className="text-xs text-gray-500 hover:text-red-600"
                      >
                        Remove logo
                      </button>
                    ) : null}
                  </div>

                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      disabled={savingEdit || !editName.trim()}
                      className="h-10 rounded-xl bg-[#335CFF] px-5 text-xs font-semibold text-white hover:bg-[#294EE0]"
                    >
                      {editSaveFeedback.getLabel({
                        idle: "Save Changes",
                        pending: "Saving...",
                        saved: "Saved ✓",
                        error: "Try Again",
                      })}
                    </Button>
                  </div>
                </form>
              </section>
            ) : null}

            {/* Owner-Only Ownership Transfer */}
            {canTransfer ? (
              <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
                <div className="flex items-center gap-2">
                  <ArrowRightLeft className="size-4 text-[#335CFF]" />
                  <h3 className="text-sm font-semibold text-gray-900">
                    Transfer Workspace Ownership
                  </h3>
                </div>
                <p className="mt-1 text-xs text-gray-500">
                  Only the current Owner can transfer ownership to an existing
                  Admin. After transfer, you become a Member and all workspace
                  data stays intact.
                </p>

                {adminMembers.length === 0 ? (
                  <p className="mt-3 rounded-xl bg-[#F9FAFB] p-3.5 text-xs text-gray-500">
                    Promote a member to Admin before transferring ownership.
                  </p>
                ) : (
                  <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <Label htmlFor="transfer-admin-select" className="text-xs">
                        Select Admin Recipient
                      </Label>
                      <select
                        id="transfer-admin-select"
                        value={transferTargetUserId}
                        onChange={(e) => {
                          setTransferTargetUserId(e.target.value);
                          setConfirmTransfer(false);
                        }}
                        className="mt-1 h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-800"
                      >
                        <option value="">Choose an Admin...</option>
                        {adminMembers.map((a) => (
                          <option key={a.userId} value={a.userId}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    {!confirmTransfer ? (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={!transferTargetUserId}
                        onClick={() => setConfirmTransfer(true)}
                        className="h-9 rounded-lg border-amber-200 bg-amber-50 text-xs font-medium text-amber-900 hover:bg-amber-100"
                      >
                        Transfer Ownership
                      </Button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          disabled={busyId === "transfer"}
                          onClick={() => void handleTransferOwnership()}
                          className="h-9 rounded-lg bg-amber-600 text-xs font-semibold text-white hover:bg-amber-700"
                        >
                          {busyId === "transfer"
                            ? "Transferring..."
                            : "Confirm Transfer"}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setConfirmTransfer(false)}
                          className="h-9 rounded-lg text-xs"
                        >
                          Cancel
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </section>
            ) : null}

            {/* Owner-Only Lifecycle Controls */}
            {canDeactivate || canDeleteWs ? (
              <section className="rounded-2xl border border-red-200/80 bg-white p-5 shadow-2xs">
                <div className="flex items-center gap-2 text-red-700">
                  <AlertTriangle className="size-4" />
                  <h3 className="text-sm font-semibold">
                    Workspace Lifecycle &amp; Recovery
                  </h3>
                </div>
                <p className="mt-1 text-xs text-gray-600">
                  Deactivating pauses access for all members while preserving
                  all data. Deleting starts a 30-day recovery window and never
                  deletes any member&apos;s personal Avtive account.
                </p>

                <div className="mt-4 flex flex-wrap gap-3">
                  {canDeactivate ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setConfirmLifecycle("deactivate")}
                      className="h-9 gap-1.5 rounded-xl border-amber-200 bg-amber-50 text-xs font-medium text-amber-900 hover:bg-amber-100"
                    >
                      <PauseCircle className="size-3.5" />
                      <span>Deactivate Workspace</span>
                    </Button>
                  ) : null}
                  {canDeleteWs ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setConfirmLifecycle("request_deletion")}
                      className="h-9 gap-1.5 rounded-xl border-red-200 bg-red-50 text-xs font-medium text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="size-3.5" />
                      <span>Request Deletion (30-Day Recovery)</span>
                    </Button>
                  ) : null}
                </div>

                {confirmLifecycle ? (
                  <div className="mt-4 rounded-xl border border-red-200 bg-red-50/60 p-4 text-xs">
                    <p className="font-semibold text-red-900">
                      {confirmLifecycle === "deactivate"
                        ? `Deactivate "${activeWs.name}"?`
                        : `Schedule "${activeWs.name}" for deletion in 30 days?`}
                    </p>
                    <p className="mt-1 text-red-800/90">
                      {confirmLifecycle === "deactivate"
                        ? "All workspace members will be notified and lose access until you reactivate it. No data will be deleted."
                        : "Members will lose access immediately. You can restore this workspace anytime during the 30-day window. Personal Avtive accounts remain untouched."}
                    </p>
                    <div className="mt-3 flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyId !== null}
                        onClick={() =>
                          void handleLifecycleAction(
                            activeWs.id,
                            confirmLifecycle
                          )
                        }
                        className="h-8 rounded-lg bg-red-600 text-xs font-semibold text-white hover:bg-red-700"
                      >
                        {confirmLifecycle === "deactivate"
                          ? "Confirm Deactivation"
                          : "Confirm 30-Day Deletion"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setConfirmLifecycle(null)}
                        className="h-8 rounded-lg bg-white text-xs"
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : null}
              </section>
            ) : null}

            {/* Inactive / Pending-Deletion Owned Workspaces Recovery */}
            {inactiveOwnedWorkspaces.length > 0 ? (
              <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
                <h3 className="text-sm font-semibold text-gray-900">
                  Deactivated &amp; Recoverable Workspaces
                </h3>
                <div className="mt-3 divide-y divide-gray-100">
                  {inactiveOwnedWorkspaces.map((ws) => {
                    const isPendingDel = ws.status === "pending_deletion";
                    return (
                      <div
                        key={ws.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-gray-900">{ws.name}</p>
                          <p className="text-gray-500">
                            {isPendingDel && ws.scheduledPurgeAt
                              ? `Scheduled for permanent removal on ${new Date(ws.scheduledPurgeAt).toLocaleDateString()}`
                              : "Deactivated — all data preserved"}
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyId !== null}
                          onClick={() =>
                            void handleLifecycleAction(
                              ws.id,
                              isPendingDel ? "restore" : "reactivate"
                            )
                          }
                          className="h-8 gap-1.5 rounded-lg border-emerald-200 bg-emerald-50 text-xs text-emerald-800 hover:bg-emerald-100"
                        >
                          {isPendingDel ? (
                            <>
                              <RotateCcw className="size-3.5" />
                              <span>Restore Workspace</span>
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
        ) : null}
      </div>

      {/* CREATE WORKSPACE MODAL */}
      {createModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create Workspace"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setCreateModalOpen(false)}
        >
          <div
            ref={createModalRef}
            tabIndex={-1}
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-gray-200 bg-white p-5 shadow-xl focus:outline-none sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-gray-900">
                  Create Workspace
                </h3>
                <p className="text-xs text-gray-500">
                  You will be added as Owner ({ownedWorkspaceCount} of{" "}
                  {MAX_WORKSPACES_PER_USER} used).
                </p>
              </div>
              <button
                type="button"
                aria-label="Close create workspace dialog"
                onClick={() => setCreateModalOpen(false)}
                className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleCreateWorkspace} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="create-ws-name" className="text-xs">
                  Workspace Name *
                </Label>
                <Input
                  id="create-ws-name"
                  required
                  maxLength={60}
                  placeholder="e.g. Acme Sales Team"
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  className="h-10 rounded-xl text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="create-ws-type" className="text-xs">
                  Workspace Type *
                </Label>
                <select
                  id="create-ws-type"
                  value={createType}
                  onChange={(e) =>
                    setCreateType(
                      e.target.value as "business" | "team" | "freelance"
                    )
                  }
                  className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-800"
                >
                  <option value="business">Business / Company</option>
                  <option value="team">Team / Department</option>
                  <option value="freelance">Freelance</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="create-ws-desc" className="text-xs">
                  Description (optional)
                </Label>
                <Textarea
                  id="create-ws-desc"
                  rows={2}
                  maxLength={240}
                  placeholder="What is this workspace used for?"
                  value={createDescription}
                  onChange={(e) => setCreateDescription(e.target.value)}
                  className="rounded-xl text-sm"
                />
              </div>

              <div className="flex items-center gap-3">
                <input
                  ref={createLogoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => void handleUploadLogo(e, "create")}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploadingLogoTarget === "create"}
                  onClick={() => createLogoInputRef.current?.click()}
                  className="h-9 gap-1.5 rounded-xl border-gray-200 text-xs"
                >
                  <Upload className="size-3.5" />
                  <span>
                    {uploadingLogoTarget === "create"
                      ? "Uploading..."
                      : createIconUrl
                        ? "Change Logo"
                        : "Upload Logo (optional)"}
                  </span>
                </Button>
                {createIconUrl ? (
                  <span className="text-xs text-emerald-600">Logo ready</span>
                ) : null}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCreateModalOpen(false)}
                  className="h-10 rounded-xl text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={creating || !createName.trim()}
                  className="h-10 rounded-xl bg-[#335CFF] px-5 text-xs font-semibold text-white hover:bg-[#294EE0]"
                >
                  {creating ? "Creating..." : "Create Workspace"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* INVITE MEMBER MODAL */}
      {inviteModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Invite Workspace Member"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setInviteModalOpen(false)}
        >
          <div
            ref={inviteModalRef}
            tabIndex={-1}
            className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-200 bg-white p-5 shadow-xl focus:outline-none sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-gray-900">
                  Invite Your Team
                </h3>
                <p className="text-xs text-gray-500">
                  Invite members to <strong>{activeWs.name}</strong> by email or
                  link.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close invite member dialog"
                onClick={() => setInviteModalOpen(false)}
                className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Two independent invitation methods */}
            <div
              role="tablist"
              aria-label="Invitation method"
              className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-gray-200 bg-[#F9FAFB] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={inviteMethod === "email"}
                onClick={() => setInviteMethod("email")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  inviteMethod === "email"
                    ? "bg-white text-[#335CFF] shadow-2xs"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <Mail className="size-3.5" />
                <span>Invite via Email</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={inviteMethod === "link"}
                onClick={() => setInviteMethod("link")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  inviteMethod === "link"
                    ? "bg-white text-[#335CFF] shadow-2xs"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <Link2 className="size-3.5" />
                <span>Invite via Link</span>
              </button>
            </div>

            {inviteMethod === "link" ? (
              <div className="space-y-4">
                <div className="space-y-3 rounded-xl border border-blue-100 bg-blue-50/40 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-gray-900">
                      Shareable Invitation Link
                    </p>
                    <Badge
                      variant={hasActiveShareLink ? "success" : "default"}
                      size="sm"
                    >
                      {hasActiveShareLink ? "Active Link" : "No Active Link"}
                    </Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-gray-600">
                    No email address required. Share this link through WhatsApp,
                    SMS, LinkedIn, or any other platform. Recipients must sign
                    in and submit a request — they receive access only after you
                    approve.
                  </p>

                  {shareInviteUrl ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        readOnly
                        value={shareInviteUrl}
                        aria-label="Generated workspace invitation link"
                        className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-xs text-gray-800"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void handleCopyShareLink()}
                          className="h-9 flex-1 gap-1.5 rounded-xl border-gray-200 bg-white text-xs font-medium"
                        >
                          {copiedShareLink ? (
                            <>
                              <Check className="size-3.5 text-emerald-600" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="size-3.5" />
                              <span>Copy Link</span>
                            </>
                          )}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void handleShareLinkExternally()}
                          className="h-9 flex-1 gap-1.5 rounded-xl border-gray-200 bg-white text-xs font-medium"
                        >
                          <Share2 className="size-3.5" />
                          <span>Share Link</span>
                        </Button>
                      </div>
                    </div>
                  ) : hasActiveShareLink ? (
                    <p className="rounded-lg bg-white/80 px-3 py-2 text-[11px] text-gray-600">
                      An active link exists (stored securely as a hash). Click{" "}
                      <strong>Replace Link</strong> to create a new copyable URL
                      or <strong>Revoke Link</strong> to disable the current
                      one.
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      disabled={generatingShareLink || revokingShareLink}
                      onClick={() => void handleGenerateShareLink()}
                      className="h-9 gap-1.5 rounded-xl bg-[#335CFF] text-xs font-semibold text-white hover:bg-[#294EE0]"
                    >
                      {generatingShareLink ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Link2 className="size-3.5" />
                      )}
                      <span>
                        {hasActiveShareLink
                          ? "Replace Link"
                          : "Generate Invitation Link"}
                      </span>
                    </Button>
                    {hasActiveShareLink ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={revokingShareLink || generatingShareLink}
                        onClick={() => void handleRevokeShareLink()}
                        className="h-9 gap-1 rounded-xl border-red-200 bg-white text-xs text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="size-3.5" />
                        <span>Revoke Link</span>
                      </Button>
                    ) : null}
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setInviteModalOpen(false)}
                    className="h-10 rounded-xl text-xs"
                  >
                    Done
                  </Button>
                </div>
              </div>
            ) : (
            <form onSubmit={handleSendInvite} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="invite-email-input" className="text-xs">
                  Email Address *
                </Label>
                <Input
                  id="invite-email-input"
                  type="email"
                  required
                  placeholder="colleague@company.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="h-10 rounded-xl text-sm"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs">Role *</Label>
                <div className="grid grid-cols-2 gap-2">
                  {(["admin", "manager", "member", "viewer"] as const).map(
                    (roleKey) => {
                      const selected = inviteRole === roleKey;
                      const info = WORKSPACE_ROLE_DETAILS[roleKey];
                      return (
                        <button
                          key={roleKey}
                          type="button"
                          onClick={() => handleInviteRoleSelect(roleKey)}
                          className={`rounded-xl border p-3 text-left transition-colors ${
                            selected
                              ? "border-[#335CFF] bg-blue-50/50 ring-1 ring-[#335CFF]/20"
                              : "border-gray-200 bg-white hover:border-gray-300"
                          }`}
                        >
                          <p className="text-xs font-semibold text-gray-900">
                            {info.label}
                          </p>
                          <p className="mt-0.5 text-[11px] leading-snug text-gray-500">
                            {info.shortSummary}
                          </p>
                        </button>
                      );
                    }
                  )}
                </div>
                <p className="rounded-lg bg-[#F9FAFB] px-3 py-2 text-[11px] leading-relaxed text-gray-600">
                  {WORKSPACE_ROLE_DETAILS[inviteRole].details}
                </p>
              </div>

              {inviteRole === "manager" || inviteRole === "member" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="invite-dept-input" className="text-xs">
                    Department / Team{" "}
                    {inviteRole === "manager" ? "(recommended)" : "(optional)"}
                  </Label>
                  <Input
                    id="invite-dept-input"
                    maxLength={80}
                    placeholder="e.g. Sales, Marketing, Design"
                    value={inviteDept}
                    onChange={(e) => setInviteDept(e.target.value)}
                    className="h-10 rounded-xl text-sm"
                  />
                </div>
              ) : null}

              {/* Collapsible Customize Permissions (collapsed by default) */}
              {inviteRole !== "viewer" ? (
                <div className="rounded-xl border border-gray-200 bg-[#F9FAFB]/70">
                  <button
                    type="button"
                    onClick={() => setShowCustomInvitePerms((v) => !v)}
                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-medium text-gray-700"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <SlidersHorizontal className="size-3.5 text-[#335CFF]" />
                      <span>Customize Permissions (optional)</span>
                    </span>
                    {showCustomInvitePerms ? (
                      <ChevronUp className="size-4 text-gray-400" />
                    ) : (
                      <ChevronDown className="size-4 text-gray-400" />
                    )}
                  </button>

                  {showCustomInvitePerms ? (
                    <div className="space-y-3 border-t border-gray-200 px-3.5 py-3">
                      {WORKSPACE_MODULES.map((mod) => {
                        const maxAllowed =
                          DEFAULT_ROLE_PERMISSIONS[inviteRole][mod.key] ?? [];
                        if (maxAllowed.length === 0) return null;
                        return (
                          <div key={mod.key} className="space-y-1.5">
                            <p className="text-[11px] font-semibold text-gray-800">
                              {mod.label}
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {maxAllowed.map((act) => {
                                const checked = (
                                  inviteCustomPerms[mod.key] ?? []
                                ).includes(act);
                                return (
                                  <label
                                    key={act}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2 py-1 text-[11px] text-gray-700"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() =>
                                        togglePermissionCheckbox(
                                          setInviteCustomPerms,
                                          mod.key,
                                          act
                                        )
                                      }
                                      className="size-3 rounded border-gray-300 text-[#335CFF]"
                                    />
                                    <span>{PERMISSION_ACTION_LABELS[act]}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {activeWs.role === "owner" ? (
                <label className="flex items-start gap-2 text-xs text-gray-600">
                  <input
                    type="checkbox"
                    checked={grantPriorData}
                    onChange={(e) => setGrantPriorData(e.target.checked)}
                    className="mt-0.5 size-3.5 rounded border-gray-300 text-[#335CFF]"
                  />
                  <span>
                    If this person previously belonged to this workspace,
                    restore access to their prior workspace records.
                  </span>
                </label>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setInviteModalOpen(false)}
                  className="h-10 rounded-xl text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={inviting || !inviteEmail.trim()}
                  className="h-10 rounded-xl bg-[#335CFF] px-5 text-xs font-semibold text-white hover:bg-[#294EE0]"
                >
                  {inviting ? "Sending..." : "Send Invitation"}
                </Button>
              </div>
            </form>
            )}
          </div>
        </div>
      ) : null}

      {/* EDIT MEMBER ROLE & PERMISSIONS MODAL */}
      {editingMember ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Member Role and Permissions"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setEditingMember(null)}
        >
          <div
            ref={editMemberModalRef}
            tabIndex={-1}
            className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-200 bg-white p-5 shadow-xl focus:outline-none sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-gray-900">
                Manage Access — {editingMember.name}
              </h3>
              <button
                type="button"
                aria-label="Close member access dialog"
                onClick={() => setEditingMember(null)}
                className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMemberUpdate} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="edit-member-role" className="text-xs">
                  Role
                </Label>
                <select
                  id="edit-member-role"
                  value={editingMemberRole}
                  onChange={(e) => {
                    const next = e.target.value as Exclude<WorkspaceRole, "owner">;
                    setEditingMemberRole(next);
                    setEditingMemberPerms(
                      Object.fromEntries(
                        WORKSPACE_MODULES.map((m) => [
                          m.key,
                          [...(DEFAULT_ROLE_PERMISSIONS[next][m.key] ?? [])],
                        ])
                      )
                    );
                  }}
                  className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-800"
                >
                  {activeWs.role === "owner" ? (
                    <option value="admin">Admin</option>
                  ) : null}
                  <option value="manager">Manager</option>
                  <option value="member">Member</option>
                  <option value="viewer">Viewer</option>
                </select>
                <p className="text-[11px] text-gray-500">
                  {WORKSPACE_ROLE_DETAILS[editingMemberRole].details}
                </p>
              </div>

              {editingMemberRole === "manager" ||
              editingMemberRole === "member" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="edit-member-dept" className="text-xs">
                    Department / Team
                  </Label>
                  <Input
                    id="edit-member-dept"
                    maxLength={80}
                    placeholder="e.g. Sales, Design"
                    value={editingMemberDept}
                    onChange={(e) => setEditingMemberDept(e.target.value)}
                    className="h-10 rounded-xl text-sm"
                  />
                </div>
              ) : null}

              {editingMemberRole !== "viewer" ? (
                <div className="rounded-xl border border-gray-200 bg-[#F9FAFB]/70">
                  <button
                    type="button"
                    onClick={() => setShowMemberCustomPerms((v) => !v)}
                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-medium text-gray-700"
                  >
                    <span>Customize Permissions</span>
                    {showMemberCustomPerms ? (
                      <ChevronUp className="size-4 text-gray-400" />
                    ) : (
                      <ChevronDown className="size-4 text-gray-400" />
                    )}
                  </button>
                  {showMemberCustomPerms ? (
                    <div className="space-y-3 border-t border-gray-200 px-3.5 py-3">
                      {WORKSPACE_MODULES.map((mod) => {
                        const maxAllowed =
                          DEFAULT_ROLE_PERMISSIONS[editingMemberRole][
                            mod.key
                          ] ?? [];
                        if (maxAllowed.length === 0) return null;
                        return (
                          <div key={mod.key} className="space-y-1.5">
                            <p className="text-[11px] font-semibold text-gray-800">
                              {mod.label}
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {maxAllowed.map((act) => (
                                <label
                                  key={act}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2 py-1 text-[11px] text-gray-700"
                                >
                                  <input
                                    type="checkbox"
                                    checked={(
                                      editingMemberPerms[mod.key] ?? []
                                    ).includes(act)}
                                    onChange={() =>
                                      togglePermissionCheckbox(
                                        setEditingMemberPerms,
                                        mod.key,
                                        act
                                      )
                                    }
                                    className="size-3 rounded border-gray-300 text-[#335CFF]"
                                  />
                                  <span>{PERMISSION_ACTION_LABELS[act]}</span>
                                </label>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingMember(null)}
                  className="h-10 rounded-xl text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={busyId === editingMember.userId}
                  className="h-10 rounded-xl bg-[#335CFF] px-5 text-xs font-semibold text-white hover:bg-[#294EE0]"
                >
                  {busyId === editingMember.userId
                    ? "Saving..."
                    : "Save Access"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* REMOVE MEMBER CONFIRMATION DIALOG */}
      {confirmRemoveMember ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Member Removal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setConfirmRemoveMember(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-gray-900">
              Remove {confirmRemoveMember.name} from {activeWs.name}?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-gray-600">
              Their access to this workspace and any Viewer shares will be
              revoked immediately. Their personal Avtive account stays intact,
              and all workspace records and Connection History are preserved.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmRemoveMember(null)}
                className="h-9 rounded-xl text-xs"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={busyId === confirmRemoveMember.userId}
                onClick={() => void handleRemoveMemberConfirmed()}
                className="h-9 rounded-xl bg-red-600 text-xs font-semibold text-white hover:bg-red-700"
              >
                {busyId === confirmRemoveMember.userId
                  ? "Removing..."
                  : "Remove Member"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </DashboardToolShell>
  );
}
