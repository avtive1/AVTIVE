"use client";

import { useState } from "react";
import type { DashboardOverview } from "../dashboard.types";
import { ConnectionHistoryWidget } from "./ConnectionHistoryWidget";
import { DashboardHeader } from "./DashboardHeader";
import { DashboardSidebar } from "./DashboardSidebar";
import { FeatureGrid } from "./FeatureGrid";
import { MyCardsWidget } from "./MyCardsWidget";
import { VCardWidget } from "./VCardWidget";

type DashboardShellProps = {
  overview: DashboardOverview;
};

/**
 * Responsive dashboard shell matching Avtive.pdf Page 10 with genuine user data and empty states.
 */
export function DashboardShell({ overview }: DashboardShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex min-h-dvh w-full bg-[#F9FAFB]">
      <DashboardSidebar
        fullName={overview.fullName}
        email={overview.email}
        initial={overview.initial}
        workspaceName={overview.workspaceName}
        activeWorkspace={overview.activeWorkspace}
        workspaces={overview.workspaces}
        avatarUrl={overview.avatarUrl}
        activeNav="dashboard"
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <DashboardHeader
          fullName={overview.fullName}
          profileCompletionPercent={overview.profileCompletionPercent}
          nextIncompleteProfileHref={overview.nextIncompleteProfileHref}
          nextIncompleteProfileLabel={overview.nextIncompleteProfileLabel}
          publicSlug={overview.publicSlug}
          notifications={overview.notifications}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 pb-10 sm:p-6 sm:pb-12">
          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
            <div className="flex min-w-0 flex-col gap-5 xl:col-span-8">
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <MyCardsWidget
                  fullName={overview.fullName}
                  title={overview.title}
                  organization={overview.organization}
                  entitledTier={overview.entitledTier}
                  onboardingCompleted={overview.onboardingCompleted}
                  connectionMetrics={overview.connectionMetrics}
                />
                <VCardWidget
                  fullName={overview.fullName}
                  initial={overview.initial}
                  title={overview.title}
                  organization={overview.organization}
                  avatarUrl={overview.avatarUrl}
                  publicSlug={overview.publicSlug}
                />
              </div>

              <FeatureGrid />
            </div>

            <div className="min-w-0 xl:col-span-4">
              <ConnectionHistoryWidget
                initialConnections={overview.connections}
                tablesReady={overview.connectionsTableReady}
              />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
