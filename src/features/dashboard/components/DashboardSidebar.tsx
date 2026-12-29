"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import {
  BadgeCheck,
  Bell,
  ChevronRight,
  ChevronUp,
  CreditCard,
  Download,
  HelpCircle,
  Layers,
  LayoutGrid,
  LogOut,
  Palette,
  Settings,
  Shield,
  Star,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import { Avatar } from "@/components/ui/avatar";
import { clearPendingAccountType } from "@/features/auth/account-type-intent";
import { signOutUser } from "@/features/auth/auth.actions";
import { clearPendingResumeDraft } from "@/features/onboarding/resume-draft";
import { WorkspaceSelectorDropdown } from "@/features/workspaces/components/WorkspaceSelectorDropdown";
import type { WorkspaceSummary } from "@/features/workspaces/workspaces.types";

export type SidebarNavKey =
  | "dashboard"
  | "my-card"
  | "contacts"
  | "workspaces"
  | "recommendations"
  | "verification"
  | "exports"
  | "support"
  | "settings"
  | "admin";

type DashboardSidebarProps = {
  fullName: string;
  email: string;
  initial: string;
  workspaceName: string;
  activeWorkspace?: WorkspaceSummary;
  workspaces?: WorkspaceSummary[];
  avatarUrl?: string | null;
  activeNav?: SidebarNavKey;
  isPlatformAdmin?: boolean;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
};

/**
 * Left workspace sidebar matching Avtive.pdf Pages 10–16 while excluding out-of-scope HR/Company links.
 */
export function DashboardSidebar({
  fullName,
  email,
  initial,
  workspaceName,
  activeWorkspace,
  workspaces,
  avatarUrl,
  activeNav = "dashboard",
  isPlatformAdmin = false,
  mobileOpen = false,
  onCloseMobile,
}: DashboardSidebarProps) {
  const router = useRouter();
  const tNav = useTranslations("nav");
  const tCommon = useTranslations("common");
  const [signingOut, setSigningOut] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(e.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [profileMenuOpen]);

  const handleSignOut = async () => {
    setSigningOut(true);
    setProfileMenuOpen(false);
    try {
      clearPendingResumeDraft();
      clearPendingAccountType();
      try {
        window.sessionStorage.removeItem("avtive_pending_invite_next");
      } catch {
        // Ignore storage cleanup errors
      }
      await signOutUser({ reason: "manual", notify: true });
      router.replace("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  const sidebarContent = (
    <div className="flex min-h-full flex-col justify-between gap-6 bg-white px-4 py-5">
      <div className="space-y-5">
        <div className="flex items-center justify-between px-1">
          <AvtiveLogo href="/dashboard" />
          {onCloseMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="inline-flex size-8 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 lg:hidden"
            >
              <X className="size-4" />
            </button>
          ) : null}
        </div>

        <WorkspaceSelectorDropdown
          workspaceName={workspaceName}
          initial={initial}
          activeWorkspace={activeWorkspace}
          workspaces={workspaces}
          onNavigate={onCloseMobile}
        />

        <div>
          <p className="mb-2 px-2.5 text-[11px] font-semibold tracking-wider text-gray-400 uppercase">
            {tNav("tools")}
          </p>
          <nav aria-label="Workspace navigation" className="space-y-1">
            <Link
              href="/dashboard"
              onClick={onCloseMobile}
              className={`relative flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                activeNav === "dashboard"
                  ? "bg-[#F3F4F6] text-[#1F2937] before:absolute before:top-2 before:bottom-2 before:-left-4 before:w-[3px] before:rounded-r-full before:bg-[#335CFF]"
                  : "text-[#667085] hover:bg-gray-50 hover:text-[#1F2937]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <LayoutGrid
                  className={`size-4 ${
                    activeNav === "dashboard"
                      ? "text-[#335CFF]"
                      : "text-gray-400"
                  }`}
                />
                <span>{tNav("dashboard")}</span>
              </span>
              {activeNav === "dashboard" ? (
                <ChevronRight className="size-4 text-gray-500" />
              ) : null}
            </Link>

            <Link
              href="/profile"
              onClick={onCloseMobile}
              className={`relative flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                activeNav === "my-card"
                  ? "bg-[#F3F4F6] text-[#1F2937] before:absolute before:top-2 before:bottom-2 before:-left-4 before:w-[3px] before:rounded-r-full before:bg-[#335CFF]"
                  : "text-[#667085] hover:bg-gray-50 hover:text-[#1F2937]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <CreditCard
                  className={`size-4 ${
                    activeNav === "my-card" ? "text-[#335CFF]" : "text-gray-400"
                  }`}
                />
                <span>{tNav("myCard")}</span>
              </span>
              {activeNav === "my-card" ? (
                <ChevronRight className="size-4 text-gray-500" />
              ) : null}
            </Link>

            <Link
              href="/contacts"
              onClick={onCloseMobile}
              className={`relative flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                activeNav === "contacts"
                  ? "bg-[#F3F4F6] text-[#1F2937] before:absolute before:top-2 before:bottom-2 before:-left-4 before:w-[3px] before:rounded-r-full before:bg-[#335CFF]"
                  : "text-[#667085] hover:bg-gray-50 hover:text-[#1F2937]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Users
                  className={`size-4 ${
                    activeNav === "contacts" ? "text-[#335CFF]" : "text-gray-400"
                  }`}
                />
                <span>{tNav("contacts")}</span>
              </span>
              {activeNav === "contacts" ? (
                <ChevronRight className="size-4 text-gray-500" />
              ) : null}
            </Link>

            <Link
              href="/workspaces"
              onClick={onCloseMobile}
              className={`relative flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                activeNav === "workspaces"
                  ? "bg-[#F3F4F6] text-[#1F2937] before:absolute before:top-2 before:bottom-2 before:-left-4 before:w-[3px] before:rounded-r-full before:bg-[#335CFF]"
                  : "text-[#667085] hover:bg-gray-50 hover:text-[#1F2937]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Layers
                  className={`size-4 ${
                    activeNav === "workspaces" ? "text-[#335CFF]" : "text-gray-400"
                  }`}
                />
                <span>{tNav("workspaces")}</span>
              </span>
              {activeNav === "workspaces" ? (
                <ChevronRight className="size-4 text-gray-500" />
              ) : null}
            </Link>

            <div
              aria-disabled="true"
              title="Coming soon in a future update"
              className="flex cursor-not-allowed items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium text-gray-400 select-none"
            >
              <span className="flex items-center gap-2.5">
                <Star className="size-4 text-gray-300" />
                <span>{tNav("recommendations")}</span>
              </span>
              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-500">
                Coming Soon
              </span>
            </div>

            <Link
              href="/verification"
              prefetch={false}
              onClick={onCloseMobile}
              className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                activeNav === "verification"
                  ? "bg-[#F3F4F6] text-gray-900"
                  : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <BadgeCheck
                  className={`size-4 ${
                    activeNav === "verification"
                      ? "text-[#335CFF]"
                      : "text-gray-400"
                  }`}
                />
                <span>{tNav("verification")}</span>
              </span>
              {activeNav === "verification" ? (
                <ChevronRight className="size-4 text-gray-500" />
              ) : null}
            </Link>

            <div
              aria-disabled="true"
              title="Coming soon in a future update"
              className="flex cursor-not-allowed items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium text-gray-400 select-none"
            >
              <span className="flex items-center gap-2.5">
                <Download className="size-4 text-gray-300" />
                <span>{tNav("dataExport")}</span>
              </span>
              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-500">
                Coming Soon
              </span>
            </div>

            <Link
              href="/support"
              prefetch={false}
              onClick={onCloseMobile}
              className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                activeNav === "support"
                  ? "bg-[#F3F4F6] text-gray-900"
                  : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <HelpCircle
                  className={`size-4 ${
                    activeNav === "support" ? "text-[#335CFF]" : "text-gray-400"
                  }`}
                />
                <span>{tNav("support")}</span>
              </span>
              {activeNav === "support" ? (
                <ChevronRight className="size-4 text-gray-500" />
              ) : null}
            </Link>

            {isPlatformAdmin ? (
              <Link
                href="/admin"
                prefetch={false}
                onClick={onCloseMobile}
                className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  activeNav === "admin"
                    ? "bg-[#F3F4F6] text-gray-900"
                    : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Shield
                    className={`size-4 ${
                      activeNav === "admin" ? "text-[#335CFF]" : "text-gray-400"
                    }`}
                  />
                  <span>{tNav("platformAdmin")}</span>
                </span>
                {activeNav === "admin" ? (
                  <ChevronRight className="size-4 text-gray-500" />
                ) : null}
              </Link>
            ) : null}

            <Link
              href="/onboarding/details"
              prefetch={false}
              onClick={onCloseMobile}
              className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900"
            >
              <span className="flex items-center gap-2.5">
                <UserCog className="size-4 text-gray-400" />
                <span>{tNav("workSetup")}</span>
              </span>
            </Link>
          </nav>
        </div>
      </div>

      <div ref={profileMenuRef} className="relative border-t border-gray-100 pt-3">
        {profileMenuOpen ? (
          <div
            role="menu"
            aria-label="Account menu"
            className="absolute right-0 bottom-full left-0 z-40 mb-2 overflow-hidden rounded-xl border border-gray-200 bg-white p-1.5 shadow-lg"
          >
            <div
              role="menuitem"
              aria-disabled="true"
              className="flex cursor-not-allowed items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-gray-400 select-none"
            >
              <span className="flex items-center gap-2">
                <Palette className="size-3.5 text-gray-300" />
                <span>Personalize</span>
              </span>
              <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[9px] font-semibold text-gray-500">
                Coming Soon
              </span>
            </div>

            <Link
              role="menuitem"
              href="/settings"
              onClick={() => {
                setProfileMenuOpen(false);
                onCloseMobile?.();
              }}
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 hover:text-gray-900"
            >
              <Settings className="size-3.5 text-gray-400" />
              <span>{tNav("settings")}</span>
            </Link>

            <Link
              role="menuitem"
              href="/settings/notifications"
              onClick={() => {
                setProfileMenuOpen(false);
                onCloseMobile?.();
              }}
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 hover:text-gray-900"
            >
              <Bell className="size-3.5 text-gray-400" />
              <span>{tNav("notificationPrefs")}</span>
            </Link>

            <Link
              role="menuitem"
              href="/account"
              onClick={() => {
                setProfileMenuOpen(false);
                onCloseMobile?.();
              }}
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 hover:text-gray-900"
            >
              <UserCog className="size-3.5 text-gray-400" />
              <span>{tNav("accountSecurity")}</span>
            </Link>

            <div className="my-1 border-t border-gray-100" />

            <button
              role="menuitem"
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-60"
            >
              <LogOut className="size-3.5" />
              <span>
                {signingOut ? tCommon("signingOut") : tCommon("signOut")}
              </span>
            </button>
          </div>
        ) : null}

        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={profileMenuOpen}
          onClick={() => setProfileMenuOpen((prev) => !prev)}
          className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-colors hover:bg-gray-50"
        >
          <Avatar
            src={avatarUrl}
            alt={fullName}
            fallback={initial}
            variant="soft"
            className="size-9 shrink-0 border border-[var(--avtive-border)]"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-gray-900">
              {fullName}
            </p>
            <p className="truncate text-xs text-gray-500">{email}</p>
          </div>
          <ChevronUp
            className={`size-4 shrink-0 text-gray-400 transition-transform ${
              profileMenuOpen ? "rotate-180" : ""
            }`}
          />
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-[256px] shrink-0 border-r border-[#E6EAF0] bg-white lg:sticky lg:top-0 lg:block lg:h-dvh lg:overflow-y-auto xl:w-[272px]">
        {sidebarContent}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Dismiss navigation backdrop"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-xs"
          />
          <aside className="relative z-10 h-dvh w-[264px] max-w-[85vw] overflow-y-auto border-r border-gray-200 bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      ) : null}
    </>
  );
}
