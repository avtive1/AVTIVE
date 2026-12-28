"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { CreditCard } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { DashboardHeader } from "@/features/dashboard/components/DashboardHeader";
import { DashboardSidebar } from "@/features/dashboard/components/DashboardSidebar";
import type { NotificationRecord } from "@/features/dashboard/integrations.types";
import { CardLivePreview } from "@/features/cards/components/CardLivePreview";
import type { CardPreviewData } from "@/features/cards/cards.types";
import type { WorkspaceSummary } from "@/features/workspaces/workspaces.types";
import { getSiteUrl } from "@/lib/env";

export type MyCardTopTab = "general" | "profile" | "sharing" | "follow-up";

type MyCardWorkspaceShellProps = {
  activeTab: MyCardTopTab;
  fullName: string;
  email: string;
  initial: string;
  workspaceName: string;
  activeWorkspace?: WorkspaceSummary;
  workspaces?: WorkspaceSummary[];
  avatarUrl?: string | null;
  profileCompletionPercent: number;
  nextIncompleteProfileHref?: string;
  nextIncompleteProfileLabel?: string;
  liveCard: CardPreviewData;
  savedSlug?: string;
  notifications?: NotificationRecord[];
  isPlatformAdmin?: boolean;
  schemaNotice?: string | null;
  children: ReactNode;
};

/**
 * Shared My Card workspace layout matching Avtive.pdf Pages 11–16
 * (Company Settings intentionally excluded per Individual User scope).
 */
export function MyCardWorkspaceShell({
  activeTab,
  fullName,
  email,
  initial,
  workspaceName,
  activeWorkspace,
  workspaces,
  avatarUrl,
  profileCompletionPercent,
  nextIncompleteProfileHref,
  nextIncompleteProfileLabel,
  liveCard,
  savedSlug,
  notifications = [],
  isPlatformAdmin = false,
  schemaNotice,
  children,
}: MyCardWorkspaceShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const sidebarNav = activeTab === "general" ? "settings" : "my-card";
  const persistedSlug = savedSlug || liveCard.usernameSlug;
  const previewProfileHref = `/p/${encodeURIComponent(persistedSlug)}`;
  const absoluteProfileUrl = `${getSiteUrl().replace(/\/+$/, "")}${previewProfileHref}`;

  return (
    <div className="flex min-h-dvh w-full bg-[#F9FAFB]">
      <DashboardSidebar
        fullName={fullName}
        email={email}
        initial={initial}
        workspaceName={workspaceName}
        activeWorkspace={activeWorkspace}
        workspaces={workspaces}
        avatarUrl={avatarUrl}
        activeNav={sidebarNav}
        isPlatformAdmin={isPlatformAdmin}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <DashboardHeader
          fullName={fullName}
          profileCompletionPercent={profileCompletionPercent}
          nextIncompleteProfileHref={nextIncompleteProfileHref}
          nextIncompleteProfileLabel={nextIncompleteProfileLabel}
          publicSlug={persistedSlug}
          notifications={notifications}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        {/* Top horizontal tab strip matching PDF Pages 11, 12, 14, 16 (Company Settings excluded) */}
        <div className="border-b border-gray-200 bg-white px-4 sm:px-7">
          <nav
            aria-label="My Card sections"
            className="-mb-px flex items-center gap-5 overflow-x-auto sm:gap-6"
          >
            <Link
              href="/settings"
              className={`whitespace-nowrap border-b-2 py-3.5 text-sm font-medium transition-colors ${activeTab === "general"
                ? "border-[#335CFF] text-gray-900"
                : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
            >
              General Settings
            </Link>

            <Link
              href="/profile"
              className={`whitespace-nowrap border-b-2 py-3.5 text-sm font-medium transition-colors ${activeTab === "profile"
                ? "border-[#335CFF] text-gray-900"
                : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
            >
              Profile Settings
            </Link>

            <Link
              href="/sharing/qr-code"
              className={`whitespace-nowrap border-b-2 py-3.5 text-sm font-medium transition-colors ${activeTab === "sharing"
                ? "border-[#335CFF] text-gray-900"
                : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
            >
              Sharing
            </Link>

            <Link
              href="/leads/follow-up-email"
              className={`whitespace-nowrap border-b-2 py-3.5 text-sm font-medium transition-colors ${activeTab === "follow-up"
                ? "border-[#335CFF] text-gray-900"
                : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
            >
              Leads Follow up
            </Link>
          </nav>
        </div>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 pb-10 sm:px-6 sm:py-6 sm:pb-12">
          {schemaNotice ? (
            <Alert variant="warning" className="mb-5 text-xs">
              {schemaNotice}
            </Alert>
          ) : null}

          <div className="grid grid-cols-1 items-start gap-5 sm:gap-6 xl:grid-cols-12">
            <div className="min-w-0 xl:col-span-8">{children}</div>

            <aside className="min-w-0 xl:col-span-4">
              <div className="xl:sticky xl:top-6">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2 text-sm font-semibold text-gray-900">
                    <CreditCard className="size-4 shrink-0 text-gray-500" />
                    <span className="truncate">Card Live Preview</span>
                  </div>
                  <Link
                    href={previewProfileHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg bg-[#335CFF] px-3 text-xs font-medium text-white transition-colors hover:bg-[#294EE0]"
                  >
                    View Card
                  </Link>
                </div>

                <CardLivePreview
                  card={liveCard}
                  mode="sidebar"
                  profileUrl={absoluteProfileUrl}
                />
              </div>
            </aside>
          </div>
        </main>
      </div>
    </div>
  );
}
