"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ChevronRight,
  CreditCard,
  LayoutGrid,
  LogOut,
  Settings,
  UserCog,
  X,
} from "lucide-react";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import { signOutUser } from "@/features/auth/auth.actions";

type DashboardSidebarProps = {
  fullName: string;
  email: string;
  initial: string;
  workspaceName: string;
  avatarUrl?: string | null;
  activeNav?: "dashboard" | "my-card" | "settings";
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
  avatarUrl,
  activeNav = "dashboard",
  mobileOpen = false,
  onCloseMobile,
}: DashboardSidebarProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOutUser();
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white px-4 py-5">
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

        <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2.5 shadow-2xs">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#335CFF] text-xs font-semibold text-white">
            {initial}
          </span>
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-800">
            {workspaceName}
          </span>
          <ChevronRight className="size-4 shrink-0 text-gray-400" />
        </div>

        <div>
          <p className="mb-2 px-2.5 text-[11px] font-semibold tracking-wider text-gray-400 uppercase">
            Tools
          </p>
          <nav aria-label="Workspace navigation" className="space-y-1">
            <Link
              href="/dashboard"
              onClick={onCloseMobile}
              className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                activeNav === "dashboard"
                  ? "bg-[#F3F4F6] text-gray-900"
                  : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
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
                <span>Dashboard</span>
              </span>
              {activeNav === "dashboard" ? (
                <ChevronRight className="size-4 text-gray-500" />
              ) : null}
            </Link>

            <Link
              href="/profile"
              onClick={onCloseMobile}
              className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                activeNav === "my-card"
                  ? "bg-[#F3F4F6] text-gray-900"
                  : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <CreditCard
                  className={`size-4 ${
                    activeNav === "my-card" ? "text-[#335CFF]" : "text-gray-400"
                  }`}
                />
                <span>My Card</span>
              </span>
              {activeNav === "my-card" ? (
                <ChevronRight className="size-4 text-gray-500" />
              ) : null}
            </Link>

            <Link
              href="/onboarding/details"
              onClick={onCloseMobile}
              className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900"
            >
              <span className="flex items-center gap-2.5">
                <UserCog className="size-4 text-gray-400" />
                <span>Work Setup</span>
              </span>
            </Link>
          </nav>
        </div>
      </div>

      <div className="space-y-3 border-t border-gray-100 pt-4">
        <Link
          href="/settings"
          onClick={onCloseMobile}
          className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
            activeNav === "settings"
              ? "bg-[#F3F4F6] text-gray-900"
              : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Settings
              className={`size-4 ${
                activeNav === "settings" ? "text-[#335CFF]" : "text-gray-400"
              }`}
            />
            <span>Settings</span>
          </span>
        </Link>
        <div className="flex items-center gap-2.5 px-1">
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarUrl}
              alt={fullName}
              className="size-9 shrink-0 rounded-full border border-gray-200 object-cover"
            />
          ) : (
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-[#335CFF]">
              {initial}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-gray-900">
              {fullName}
            </p>
            <p className="truncate text-xs text-gray-500">{email}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          className="flex w-full items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 hover:text-gray-900 disabled:opacity-60"
        >
          <LogOut className="size-3.5 text-gray-500" />
          <span>{signingOut ? "Signing out..." : "Sign Out"}</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-[248px] shrink-0 border-r border-gray-200 bg-white lg:block">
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
          <aside className="relative z-10 h-full w-[264px] max-w-[85vw] border-r border-gray-200 bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      ) : null}
    </>
  );
}
