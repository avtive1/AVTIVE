"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { MailPlus, MessageSquarePlus, UserPlus } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { DashboardHeader } from "@/features/dashboard/components/DashboardHeader";
import { DashboardSidebar } from "@/features/dashboard/components/DashboardSidebar";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import type { LeadsSection } from "../leads.types";

const LEADS_MENU_ITEMS: {
  id: LeadsSection;
  label: string;
  href: string;
  Icon: typeof MessageSquarePlus;
}[] = [
    {
      id: "capture",
      label: "Lead Capture",
      href: "/leads/capture",
      Icon: UserPlus,
    },
    {
      id: "follow-up-email",
      label: "Follow Up Email",
      href: "/leads/follow-up-email",
      Icon: MailPlus,
    },
    {
      id: "follow-up",
      label: "Message Templates",
      href: "/leads/follow-up",
      Icon: MessageSquarePlus,
    },
  ];

type LeadsWorkspaceShellProps = {
  activeSection: LeadsSection;
  profile: UserProfileBundle;
  tablesReady: boolean;
  previewSlot: ReactNode;
  children: ReactNode;
};

/**
 * Shared Leads Follow up workspace frame matching Avtive.pdf Pages 16, 30, 44, 48, 53
 * (Company Settings intentionally excluded per Individual User scope).
 */
export function LeadsWorkspaceShell({
  activeSection,
  profile,
  tablesReady,
  previewSlot,
  children,
}: LeadsWorkspaceShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex min-h-dvh w-full bg-[#F9FAFB]">
      <DashboardSidebar
        fullName={profile.card.name}
        email={profile.authEmail}
        initial={profile.initial}
        workspaceName={profile.workspaceName}
        activeWorkspace={profile.activeWorkspace}
        workspaces={profile.workspaces}
        avatarUrl={profile.card.avatarUrl}
        activeNav="my-card"
        isPlatformAdmin={profile.isPlatformAdmin}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <DashboardHeader
          fullName={profile.card.name}
          profileCompletionPercent={profile.profileCompletionPercent}
          nextIncompleteProfileHref={profile.nextIncompleteProfileHref}
          nextIncompleteProfileLabel={profile.nextIncompleteProfileLabel}
          publicSlug={profile.card.usernameSlug}
          notifications={profile.notifications}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        {/* Top My Card Horizontal Tabs */}
        <div className="border-b border-gray-200 bg-white px-4 sm:px-7">
          <nav
            aria-label="My Card sections"
            className="-mb-px flex items-center gap-6 overflow-x-auto"
          >
            <Link
              href="/settings"
              className="whitespace-nowrap border-b-2 border-transparent py-3.5 text-sm font-medium text-gray-500 transition-colors hover:text-gray-800"
            >
              General Settings
            </Link>
            <Link
              href="/profile"
              className="whitespace-nowrap border-b-2 border-transparent py-3.5 text-sm font-medium text-gray-500 transition-colors hover:text-gray-800"
            >
              Profile Settings
            </Link>
            <Link
              href="/sharing/qr-code"
              className="whitespace-nowrap border-b-2 border-transparent py-3.5 text-sm font-medium text-gray-500 transition-colors hover:text-gray-800"
            >
              Sharing
            </Link>
            <Link
              href="/leads/capture"
              className="whitespace-nowrap border-b-2 border-[#335CFF] py-3.5 text-sm font-medium text-gray-900"
            >
              Leads Follow up
            </Link>
          </nav>
        </div>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 pb-10 sm:px-6 sm:py-6 sm:pb-12">
          {!tablesReady ? (
            <Alert variant="warning" className="mb-5 text-xs">
              Lead capture and follow-up tables are not available in Supabase yet.
              You can preview settings now, and saving will activate once database
              setup completes.
            </Alert>
          ) : null}

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Left SELECT MENU */}
            <div className="xl:col-span-3">
              <div className="rounded-2xl border border-gray-200 bg-white p-3.5 shadow-2xs">
                <p className="mb-2 px-2 text-[11px] font-semibold tracking-wider text-gray-400 uppercase">
                  Select Menu
                </p>
                <nav aria-label="Leads follow up tools" className="space-y-1">
                  {LEADS_MENU_ITEMS.map(({ id, label, href, Icon }) => {
                    const isComingSoon =
                      id === "follow-up" || id === "follow-up-email";
                    const active = activeSection === id;
                    if (isComingSoon) {
                      return (
                        <button
                          key={id}
                          type="button"
                          disabled
                          aria-disabled="true"
                          tabIndex={-1}
                          className={`flex w-full cursor-not-allowed items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium opacity-70 ${active
                            ? "bg-[#F3F4F6] text-gray-700"
                            : "text-gray-500"
                            }`}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <Icon className="size-4 shrink-0 text-gray-400" />
                            <span className="truncate">{label}</span>
                          </span>
                          <span className="shrink-0 rounded-full border border-gray-200 bg-gray-100 px-1.5 py-0.5 text-[9px] font-semibold text-gray-500">
                            Coming Soon
                          </span>
                        </button>
                      );
                    }
                    return (
                      <Link
                        key={id}
                        href={href}
                        className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${active
                          ? "bg-[#F3F4F6] text-gray-900"
                          : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                          }`}
                      >
                        <Icon
                          className={`size-4 ${active ? "text-[#335CFF]" : "text-gray-400"
                            }`}
                        />
                        <span>{label}</span>
                      </Link>
                    );
                  })}
                </nav>
              </div>
            </div>

            {/* Center Form Column */}
            <div className="xl:col-span-5">
              <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6">
                {children}
              </div>
            </div>

            {/* Right Live Preview & Scheduled Queue */}
            <aside className="xl:col-span-4">
              <div className="space-y-4 xl:sticky xl:top-6">{previewSlot}</div>
            </aside>
          </div>
        </main>
      </div>
    </div>
  );
}
