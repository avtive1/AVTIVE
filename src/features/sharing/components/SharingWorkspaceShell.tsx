"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  IdCard,
  Image as ImageIcon,
  Lock,
  Mail,
  QrCode,
  Upload,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { DashboardHeader } from "@/features/dashboard/components/DashboardHeader";
import { DashboardSidebar } from "@/features/dashboard/components/DashboardSidebar";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import type { SharingConfig, SharingSection } from "../sharing.types";
import { SharePopoverModal } from "./SharePopoverModal";

const SHARING_MENU_ITEMS: {
  id: SharingSection;
  label: string;
  href: string;
  Icon: typeof QrCode;
}[] = [
    {
      id: "qr-code",
      label: "Generate QR Code",
      href: "/sharing/qr-code",
      Icon: QrCode,
    },
    {
      id: "badge",
      label: "Create Event Badge",
      href: "/sharing/badge",
      Icon: IdCard,
    },
    {
      id: "virtual-background",
      label: "Virtual Background",
      href: "/sharing/virtual-background",
      Icon: ImageIcon,
    },
    {
      id: "email-signature",
      label: "Email Signature",
      href: "/sharing/email-signature",
      Icon: Mail,
    },
  ];

type SharingWorkspaceShellProps = {
  activeSection: SharingSection;
  profile: UserProfileBundle;
  config: SharingConfig;
  publicProfileUrl: string;
  qrProfileUrl: string;
  sharingTableReady: boolean;
  previewSlot: ReactNode;
  children: ReactNode;
};

/**
 * Shared Sharing workspace frame matching Avtive.pdf Pages 14–15, 27, 29, 37, 43, 46, 50
 * (excluding Company Settings).
 */
export function SharingWorkspaceShell({
  activeSection,
  profile,
  config,
  publicProfileUrl,
  qrProfileUrl,
  sharingTableReady,
  previewSlot,
  children,
}: SharingWorkspaceShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const displayShortUrl = publicProfileUrl.replace(/^https?:\/\//i, "");
  const canShare = profile.profileCompletionPercent >= 100;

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

        {/* Top My Card Horizontal Tabs (Company Settings excluded) */}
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
              className="whitespace-nowrap border-b-2 border-[#335CFF] py-3.5 text-sm font-medium text-gray-900"
            >
              Sharing
            </Link>
            <Link
              href="/leads/follow-up"
              className="whitespace-nowrap border-b-2 border-transparent py-3.5 text-sm font-medium text-gray-500 transition-colors hover:text-gray-800"
            >
              Leads Follow up
            </Link>
          </nav>
        </div>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          {!canShare ? (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <div className="flex items-center gap-2">
                <Lock className="size-4 shrink-0 text-amber-600" />
                <span>
                  <strong>Sharing is locked ({profile.profileCompletionPercent}% complete).</strong>{" "}
                  Complete 100% of your profile before copying links, downloading QR codes, or sharing publicly.
                </span>
              </div>
              <Link
                href={profile.nextIncompleteProfileHref}
                className="inline-flex h-8 shrink-0 items-center rounded-lg bg-[#335CFF] px-3 text-xs font-semibold text-white hover:bg-[#294EE0]"
              >
                {profile.nextIncompleteProfileLabel}
              </Link>
            </div>
          ) : null}

          {!sharingTableReady ? (
            <Alert variant="warning" className="mb-5 text-xs">
              Sharing preset storage is temporarily unavailable. Live QR
              generation, downloads, and sharing links still work normally.
            </Alert>
          ) : null}

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Left SELECT MENU */}
            <div className="xl:col-span-3">
              <div className="rounded-2xl border border-gray-200 bg-white p-3.5 shadow-2xs">
                <p className="mb-2 px-2 text-[11px] font-semibold tracking-wider text-gray-400 uppercase">
                  Select Menu
                </p>
                <nav aria-label="Sharing tools" className="space-y-1">
                  {SHARING_MENU_ITEMS.map(({ id, label, href, Icon }) => {
                    const active = activeSection === id;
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

            {/* Right Live Preview + URL Pill + Share Popover Trigger (Pages 14–15) */}
            <aside className="xl:col-span-4">
              <div className="space-y-4 xl:sticky xl:top-6">
                <div className="flex items-center overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xs">
                  <Link
                    href={`/p/${encodeURIComponent(profile.card.usernameSlug)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-w-0 flex-1 truncate px-3.5 py-2.5 text-xs font-medium text-gray-700 hover:text-[#335CFF]"
                  >
                    {displayShortUrl}
                  </Link>
                  <button
                    type="button"
                    disabled={!canShare}
                    aria-label={canShare ? "Open share options" : "Sharing locked until profile is 100% complete"}
                    onClick={() => canShare && setShareOpen(true)}
                    className="inline-flex h-10 w-11 shrink-0 items-center justify-center border-l border-gray-200 bg-[#EEF2FF] text-[#335CFF] transition-colors hover:bg-[#E0E7FF] disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400"
                  >
                    {canShare ? <Upload className="size-4" /> : <Lock className="size-4" />}
                  </button>
                </div>

                {previewSlot}
              </div>
            </aside>
          </div>
        </main>
      </div>

      <SharePopoverModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        profileName={profile.card.name}
        usernameSlug={profile.card.usernameSlug}
        publicProfileUrl={publicProfileUrl}
        qrProfileUrl={qrProfileUrl}
        config={config}
        profileCompletionPercent={profile.profileCompletionPercent}
        nextIncompleteProfileHref={profile.nextIncompleteProfileHref}
      />
    </div>
  );
}
