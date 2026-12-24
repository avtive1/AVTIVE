"use client";

import { useCallback, useEffect, useState } from "react";
import type { DashboardOverview } from "../dashboard.types";
import { useIncomingConnectionsSync } from "../useIncomingConnectionsSync";
import { CompactProfileCompletionBar } from "./CompactProfileCompletionBar";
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
 * Responsive dashboard shell matching Avtive.pdf Page 10 with genuine user data,
 * live incoming connection synchronization, and clickable notification-to-connection navigation.
 */
export function DashboardShell({ overview }: DashboardShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [focusedConnectionId, setFocusedConnectionId] = useState<string | null>(
    null
  );

  const {
    connections,
    connectionMetrics,
    tablesReady,
    notifications,
    focusedExternalConnection,
    refreshNow,
    clearFocusedExternal,
  } = useIncomingConnectionsSync({
    userId: overview.userId,
    initialConnections: overview.connections,
    initialMetrics: overview.connectionMetrics,
    initialTablesReady: overview.connectionsTableReady,
    initialNotifications: overview.notifications,
  });

  const handleSelectConnection = useCallback(
    (connectionId: string) => {
      setFocusedConnectionId(connectionId);
      void refreshNow(connectionId);
    },
    [refreshNow]
  );

  const handleClearFocus = useCallback(() => {
    setFocusedConnectionId(null);
    clearFocusedExternal();
  }, [clearFocusedExternal]);

  // Honor deep links from subpage notifications (`/dashboard?connection=<uuid>`)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const targetId = params.get("connection")?.trim();
    if (!targetId) return;

    const frame = window.requestAnimationFrame(() => {
      handleSelectConnection(targetId);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [handleSelectConnection]);

  return (
    <div className="flex min-h-dvh w-full bg-[#F9FAFB]">
      <DashboardSidebar
        fullName={overview.personalUserName ?? overview.fullName}
        email={overview.email}
        initial={overview.initial}
        workspaceName={overview.workspaceName}
        activeWorkspace={overview.activeWorkspace}
        workspaces={overview.workspaces}
        avatarUrl={overview.personalAvatarUrl ?? overview.avatarUrl}
        activeNav="dashboard"
        isPlatformAdmin={overview.isPlatformAdmin}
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
          isVerified={overview.isVerified}
          isPersonalWorkspace={overview.activeWorkspace.isPersonal}
          canEditCard={
            overview.activeWorkspace.isPersonal ||
            overview.activeWorkspace.role !== "viewer"
          }
          notifications={notifications}
          onSelectConnection={handleSelectConnection}
          onRefreshNotifications={() => void refreshNow()}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        {/* Matched to Avtive Figma Sign_in Dashboard (936:32785 — 1440x900):
            272px sidebar + 29px pad + 731px left column (352+27+352; 229x158 tiles) + 28px gap + 351px Connection History + 29px pad */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 pb-8 sm:p-5 xl:px-6 xl:pt-4 xl:pb-6">
          {overview.profileSetupSteps && overview.profileSetupSteps.length > 0 ? (
            <CompactProfileCompletionBar
              profileCompletionPercent={overview.profileCompletionPercent}
              steps={overview.profileSetupSteps}
              canEdit={
                overview.activeWorkspace.isPersonal ||
                overview.activeWorkspace.role !== "viewer"
              }
            />
          ) : null}
          <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-5">
            <div className="flex min-w-0 flex-col gap-4 xl:gap-4">
              <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 xl:gap-4">
                <MyCardsWidget
                  fullName={overview.fullName}
                  title={overview.title}
                  organization={overview.organization}
                  entitledTier={overview.entitledTier}
                  onboardingCompleted={
                    overview.activeCardReady ?? overview.onboardingCompleted
                  }
                  connectionMetrics={connectionMetrics}
                />
                <VCardWidget
                  fullName={overview.fullName}
                  initial={overview.initial}
                  title={overview.title}
                  organization={overview.organization}
                  avatarUrl={overview.avatarUrl}
                  publicSlug={overview.publicSlug}
                  profileCompletionPercent={overview.profileCompletionPercent}
                  nextIncompleteProfileHref={overview.nextIncompleteProfileHref}
                  nextIncompleteProfileLabel={overview.nextIncompleteProfileLabel}
                />
              </div>

              <FeatureGrid />
            </div>

            <div className="flex min-w-0 flex-col">
              <ConnectionHistoryWidget
                initialConnections={connections}
                tablesReady={tablesReady}
                linkedNotes={overview.linkedNotes}
                scheduledReminders={overview.scheduledReminders}
                focusedConnectionId={focusedConnectionId}
                focusedExternalConnection={focusedExternalConnection}
                onClearFocus={handleClearFocus}
                onConnectionUpdated={() => void refreshNow()}
              />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
