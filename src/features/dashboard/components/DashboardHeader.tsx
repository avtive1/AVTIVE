"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  CreditCard,
  Eye,
  FileUp,
  Menu,
  Plus,
  QrCode,
  UserPen,
} from "lucide-react";
import { Button } from "@/components/ui/button";

type DashboardHeaderProps = {
  fullName: string;
  profileCompletionPercent: number;
  publicSlug?: string;
  onOpenMobileMenu: () => void;
};

/**
 * Workspace top bar matching Avtive.pdf Pages 10–16 with real user completion,
 * live public card preview link, and individual quick-action menu (no company creation).
 */
export function DashboardHeader({
  fullName,
  profileCompletionPercent,
  publicSlug,
  onOpenMobileMenu,
}: DashboardHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const isComplete = profileCompletionPercent >= 100;

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [menuOpen]);

  return (
    <header className="border-b border-gray-200 bg-white px-4 py-4 sm:px-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 lg:hidden"
          >
            <Menu className="size-4" />
          </button>

          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold text-gray-900 sm:text-xl">
              {fullName}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <span className="text-xs text-gray-500 sm:text-sm">
                Welcome to Avtive
              </span>

              <div className="flex items-center gap-2">
                <div
                  className="h-1.5 w-24 overflow-hidden rounded-full bg-gray-100 sm:w-28"
                  role="progressbar"
                  aria-valuenow={profileCompletionPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Profile completion"
                >
                  <div
                    className="h-full rounded-full bg-[#335CFF] transition-all"
                    style={{ width: `${profileCompletionPercent}%` }}
                  />
                </div>
                <span className="text-xs font-medium text-gray-700">
                  {profileCompletionPercent}%
                </span>
              </div>

              {isComplete ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                  <CheckCircle2 className="size-3 text-emerald-600" />
                  <span>Profile Completed</span>
                </span>
              ) : (
                <Link
                  href="/profile"
                  className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] font-medium text-gray-700 hover:bg-gray-100"
                >
                  <span>Complete Setup</span>
                </Link>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {publicSlug ? (
            <Link
              href={`/p/${encodeURIComponent(publicSlug)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Button
                type="button"
                variant="outline"
                className="h-9 gap-1.5 rounded-lg border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50 sm:text-sm"
              >
                <Eye className="size-4" />
                <span>Preview</span>
              </Button>
            </Link>
          ) : (
            <Link href="/profile">
              <Button
                type="button"
                variant="outline"
                className="h-9 gap-1.5 rounded-lg border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50 sm:text-sm"
              >
                <Eye className="size-4" />
                <span>Preview</span>
              </Button>
            </Link>
          )}

          <div className="relative" ref={menuRef}>
            <Button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="h-9 gap-1.5 rounded-lg bg-[#335CFF] px-3.5 text-xs font-medium text-white hover:bg-[#294EE0] sm:text-sm"
            >
              <Plus className="size-4" />
              <span>New</span>
            </Button>

            {menuOpen ? (
              <div
                role="menu"
                className="absolute right-0 z-40 mt-2 w-56 rounded-xl border border-gray-200 bg-white p-1.5 shadow-lg"
              >
                <p className="px-2.5 py-1 text-[10px] font-semibold tracking-wider text-gray-400 uppercase">
                  Individual Card Actions
                </p>
                <Link
                  href="/profile"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  <UserPen className="size-4 text-[#335CFF]" />
                  <span>Edit Personal Profile</span>
                </Link>
                <Link
                  href="/settings"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  <CreditCard className="size-4 text-[#335CFF]" />
                  <span>Customize Card Theme</span>
                </Link>
                <Link
                  href="/sharing/qr-code"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  <QrCode className="size-4 text-[#335CFF]" />
                  <span>Share &amp; QR Code</span>
                </Link>
                <Link
                  href="/onboarding/resume"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  <FileUp className="size-4 text-[#335CFF]" />
                  <span>Import From Resume</span>
                </Link>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}
