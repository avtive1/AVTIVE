"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import type { NotificationRecord } from "../integrations.types";
import { DashboardHeader } from "./DashboardHeader";
import { DashboardSidebar } from "./DashboardSidebar";

type DashboardToolShellProps = {
  profile: UserProfileBundle;
  notifications?: NotificationRecord[];
  title: string;
  subtitle: string;
  badge?: string;
  children: ReactNode;
};

/**
 * Shared responsive shell for the 6 interactive Dashboard feature modules
 * (Effortless Sharing, Smart Notes, Card Scanner, Chatbot, Auto-Reminder, Linked Accounts).
 */
export function DashboardToolShell({
  profile,
  notifications = [],
  title,
  subtitle,
  badge,
  children,
}: DashboardToolShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-[#F9FAFB]">
      <DashboardSidebar
        fullName={profile.card.name}
        email={profile.authEmail}
        initial={profile.initial}
        workspaceName={profile.workspaceName}
        avatarUrl={profile.card.avatarUrl}
        activeNav="dashboard"
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <DashboardHeader
          fullName={profile.card.name}
          profileCompletionPercent={profile.profileCompletionPercent}
          publicSlug={profile.card.usernameSlug}
          notifications={notifications}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-[#335CFF]"
              >
                <ArrowLeft className="size-3.5" />
                <span>Back to Dashboard</span>
              </Link>
              <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                <h2 className="text-xl font-semibold text-gray-900">{title}</h2>
                {badge ? (
                  <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-[#335CFF]">
                    {badge}
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 text-sm text-gray-500">{subtitle}</p>
            </div>
          </div>

          {children}
        </main>
      </div>
    </div>
  );
}
