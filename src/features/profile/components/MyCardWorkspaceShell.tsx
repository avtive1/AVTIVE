"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { CreditCard } from "lucide-react";
import { DashboardHeader } from "@/features/dashboard/components/DashboardHeader";
import { DashboardSidebar } from "@/features/dashboard/components/DashboardSidebar";
import { CardLivePreview } from "@/features/cards/components/CardLivePreview";
import type { CardPreviewData } from "@/features/cards/cards.types";

export type MyCardTopTab = "general" | "profile" | "sharing" | "follow-up";

type MyCardWorkspaceShellProps = {
  activeTab: MyCardTopTab;
  fullName: string;
  email: string;
  initial: string;
  workspaceName: string;
  avatarUrl?: string | null;
  profileCompletionPercent: number;
  liveCard: CardPreviewData;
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
  avatarUrl,
  profileCompletionPercent,
  liveCard,
  schemaNotice,
  children,
}: MyCardWorkspaceShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const sidebarNav = activeTab === "general" ? "settings" : "my-card";

  return (
    <div className="flex min-h-screen bg-[#F9FAFB]">
      <DashboardSidebar
        fullName={fullName}
        email={email}
        initial={initial}
        workspaceName={workspaceName}
        avatarUrl={avatarUrl}
        activeNav={sidebarNav}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <DashboardHeader
          fullName={fullName}
          profileCompletionPercent={profileCompletionPercent}
          publicSlug={liveCard.usernameSlug}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        {/* Top horizontal tab strip matching PDF Pages 11, 12, 14, 16 (Company Settings excluded) */}
        <div className="border-b border-gray-200 bg-white px-4 sm:px-7">
          <nav
            aria-label="My Card sections"
            className="-mb-px flex items-center gap-6 overflow-x-auto"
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
              href="/leads/follow-up"
              className={`whitespace-nowrap border-b-2 py-3.5 text-sm font-medium transition-colors ${activeTab === "follow-up"
                ? "border-[#335CFF] text-gray-900"
                : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
            >
              Leads Follow up
            </Link>
          </nav>
        </div>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          {schemaNotice ? (
            <div
              role="status"
              className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
            >
              {schemaNotice}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="xl:col-span-8">{children}</div>

            <aside className="xl:col-span-4">
              <div className="xl:sticky xl:top-6">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                    <CreditCard className="size-4 text-gray-500" />
                    <span>Card Live Preview</span>
                  </div>
                  <Link
                    href={`/p/${encodeURIComponent(liveCard.usernameSlug)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center justify-center rounded-lg bg-[#335CFF] px-3 text-xs font-medium text-white transition-colors hover:bg-[#294EE0]"
                  >
                    View Card
                  </Link>
                </div>

                <CardLivePreview card={liveCard} mode="sidebar" />
              </div>
            </aside>
          </div>
        </main>
      </div>
    </div>
  );
}
