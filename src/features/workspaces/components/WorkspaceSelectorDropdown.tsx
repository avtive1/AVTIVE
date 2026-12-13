"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  Loader2,
  Plus,
  Settings2,
  Users,
} from "lucide-react";
import { switchActiveWorkspaceAction } from "../workspaces.actions";
import { canEditWorkspace } from "../workspaces.schemas";
import type { WorkspaceSummary } from "../workspaces.types";

type WorkspaceSelectorDropdownProps = {
  workspaceName: string;
  initial: string;
  activeWorkspace?: WorkspaceSummary;
  workspaces?: WorkspaceSummary[];
  onNavigate?: () => void;
};

/**
 * Interactive workspace selector dropdown preserving the exact sidebar pill design
 * while enabling workspace switching, creation, editing, and sharing.
 */
export function WorkspaceSelectorDropdown({
  workspaceName,
  initial,
  activeWorkspace,
  workspaces = [],
  onNavigate,
}: WorkspaceSelectorDropdownProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const currentName = activeWorkspace?.name || workspaceName;
  const currentInitial =
    currentName.trim().charAt(0).toUpperCase() || initial || "A";
  const currentIcon = activeWorkspace?.iconUrl ?? null;

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  const handleSelectWorkspace = (ws: WorkspaceSummary) => {
    if (activeWorkspace && ws.id === activeWorkspace.id) {
      setOpen(false);
      return;
    }
    setErrorMessage("");
    setSwitchingId(ws.id);
    startTransition(async () => {
      try {
        const result = await switchActiveWorkspaceAction(ws.id);
        if (!result.ok) {
          setErrorMessage(result.formError);
          return;
        }
        setOpen(false);
        onNavigate?.();
        router.refresh();
      } catch {
        setErrorMessage("Unable to switch workspace right now.");
      } finally {
        setSwitchingId(null);
      }
    });
  };

  const canManageActive = activeWorkspace
    ? canEditWorkspace(activeWorkspace.role)
    : true;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Switch or manage workspaces"
        data-testid="workspace-selector-trigger"
        className="flex w-full items-center gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-left shadow-2xs transition-colors hover:border-gray-300 hover:bg-gray-50/70"
      >
        {currentIcon ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={currentIcon}
            alt={currentName}
            className="size-8 shrink-0 rounded-full border border-gray-200 object-cover"
          />
        ) : (
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#335CFF] text-xs font-semibold text-white">
            {currentInitial}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-gray-800">
            {currentName}
          </p>
          {activeWorkspace && !activeWorkspace.isPersonal ? (
            <p className="truncate text-[10px] font-medium text-gray-400 capitalize">
              {activeWorkspace.role} workspace
            </p>
          ) : null}
        </div>
        <ChevronDown
          className={`size-4 shrink-0 text-gray-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Workspaces menu"
          data-testid="workspace-selector-menu"
          className="absolute right-0 left-0 z-40 mt-2 rounded-xl border border-gray-200 bg-white p-1.5 shadow-lg"
        >
          <p className="px-2.5 py-1 text-[10px] font-semibold tracking-wider text-gray-400 uppercase">
            Your Workspaces
          </p>

          <div className="max-h-52 space-y-0.5 overflow-y-auto">
            {workspaces.length > 0 ? (
              workspaces.map((ws) => {
                const isActive = activeWorkspace?.id === ws.id;
                const isLoading = isPending && switchingId === ws.id;
                const wsInitial =
                  ws.name.trim().charAt(0).toUpperCase() || "W";

                return (
                  <button
                    key={ws.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isActive}
                    disabled={isPending}
                    onClick={() => handleSelectWorkspace(ws)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors ${
                      isActive
                        ? "bg-blue-50/70 text-gray-900"
                        : "text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    {ws.iconUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={ws.iconUrl}
                        alt={ws.name}
                        className="size-7 shrink-0 rounded-full border border-gray-200 object-cover"
                      />
                    ) : (
                      <span
                        className={`flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                          isActive
                            ? "bg-[#335CFF] text-white"
                            : "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {wsInitial}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-gray-900">
                        {ws.name}
                      </p>
                      <p className="truncate text-[10px] text-gray-500 capitalize">
                        {ws.isPersonal ? "Personal" : ws.role}
                      </p>
                    </div>
                    {isLoading ? (
                      <Loader2 className="size-3.5 shrink-0 animate-spin text-[#335CFF]" />
                    ) : isActive ? (
                      <Check className="size-3.5 shrink-0 text-[#335CFF]" />
                    ) : null}
                  </button>
                );
              })
            ) : (
              <div className="flex items-center gap-2 rounded-lg bg-blue-50/60 px-2 py-2 text-xs font-medium text-gray-800">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#335CFF] text-[10px] font-semibold text-white">
                  {currentInitial}
                </span>
                <span className="min-w-0 flex-1 truncate">{currentName}</span>
                <Check className="size-3.5 shrink-0 text-[#335CFF]" />
              </div>
            )}
          </div>

          {errorMessage ? (
            <p className="mt-1 rounded-md bg-red-50 px-2 py-1 text-[11px] text-red-700">
              {errorMessage}
            </p>
          ) : null}

          <div className="mt-1.5 space-y-0.5 border-t border-gray-100 pt-1.5">
            <Link
              href="/workspaces?create=1"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[#335CFF] hover:bg-blue-50"
            >
              <Plus className="size-3.5 shrink-0" />
              <span>Create Workspace</span>
            </Link>

            {canManageActive ? (
              <Link
                href="/workspaces"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onNavigate?.();
                }}
                className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                <Settings2 className="size-3.5 shrink-0 text-gray-500" />
                <span>Edit &amp; Manage Workspaces</span>
              </Link>
            ) : null}

            <Link
              href="/workspaces#sharing"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <Users className="size-3.5 shrink-0 text-gray-500" />
              <span>Share &amp; Collaborators</span>
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
