"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  ArrowRight,
  BadgeCheck,
  Bell,
  CheckCheck,
  CheckCircle2,
  CreditCard,
  Eye,
  FileUp,
  Layers,
  Menu,
  Plus,
  QrCode,
  ShieldCheck,
  UserPen,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { getProfileCompletionTheme } from "../dashboard.utils";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "../integrations.actions";
import type { NotificationRecord } from "../integrations.types";

type DashboardHeaderProps = {
  fullName: string;
  profileCompletionPercent: number;
  nextIncompleteProfileHref?: string;
  nextIncompleteProfileLabel?: string;
  publicSlug?: string;
  isVerified?: boolean;
  isPersonalWorkspace?: boolean;
  canEditCard?: boolean;
  notifications?: NotificationRecord[];
  onSelectConnection?: (connectionId: string) => void;
  onRefreshNotifications?: () => void;
  onOpenMobileMenu: () => void;
};

function formatNotificationTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * Workspace top bar matching Avtive.pdf Pages 10–16 with real user completion,
 * clickable notification bell (opening exact connection details), live public card
 * preview link, and individual quick-action menu (no company creation).
 */
export function DashboardHeader({
  fullName,
  profileCompletionPercent,
  nextIncompleteProfileHref = "/profile",
  nextIncompleteProfileLabel = "Complete Profile",
  publicSlug,
  isVerified = false,
  isPersonalWorkspace = true,
  canEditCard = true,
  notifications: initialNotifications = [],
  onSelectConnection,
  onRefreshNotifications,
  onOpenMobileMenu,
}: DashboardHeaderProps) {
  const router = useRouter();
  const t = useTranslations("dashboard");
  const tCommon = useTranslations("common");
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] =
    useState<NotificationRecord[]>(initialNotifications);
  const [isPending, startTransition] = useTransition();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const clampedCompletion = Math.max(
    0,
    Math.min(100, Math.round(profileCompletionPercent))
  );
  const isComplete = clampedCompletion >= 100;
  const completionTheme = getProfileCompletionTheme(clampedCompletion);
  const unreadCount = notifications.filter((n) => !n.readAt).length;

  const [prevInitialNotifications, setPrevInitialNotifications] = useState(
    initialNotifications
  );
  if (prevInitialNotifications !== initialNotifications) {
    setPrevInitialNotifications(initialNotifications);
    setNotifications(initialNotifications);
  }

  useEffect(() => {
    if (!menuOpen && !notifOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [menuOpen, notifOpen]);

  const handleToggleNotifications = () => {
    const nextOpen = !notifOpen;
    setNotifOpen(nextOpen);
    if (!nextOpen) return;

    if (onRefreshNotifications) {
      onRefreshNotifications();
      return;
    }

    // On non-dashboard pages, fetch fresh notifications when opening the bell
    void (async () => {
      try {
        const res = await fetch("/api/dashboard/incoming?notificationsOnly=1", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          notifications?: NotificationRecord[];
        };
        if (Array.isArray(data.notifications)) {
          setNotifications(data.notifications);
        }
      } catch {
        // Keep current list on transient failure
      }
    })();
  };

  const handleMarkRead = (id: string) => {
    startTransition(async () => {
      try {
        const result = await markNotificationReadAction(id);
        if (result.ok) {
          setNotifications((prev) =>
            prev.map((n) =>
              n.id === id ? { ...n, readAt: new Date().toISOString() } : n
            )
          );
        }
      } catch {
        // Leave unread state unchanged on failure
      }
    });
  };

  const handleOpenNotification = (item: NotificationRecord) => {
    if (!item.readAt) {
      const now = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, readAt: now } : n))
      );
      startTransition(async () => {
        try {
          await markNotificationReadAction(item.id);
        } catch {
          // Non-blocking: navigation/focus proceeds immediately
        }
      });
    }

    setNotifOpen(false);
    if (item.connectionId) {
      if (onSelectConnection) {
        onSelectConnection(item.connectionId);
      } else {
        router.push(
          `/dashboard?connection=${encodeURIComponent(item.connectionId)}`
        );
      }
    }
  };

  const handleMarkAllRead = () => {
    startTransition(async () => {
      try {
        const result = await markAllNotificationsReadAction();
        if (result.ok) {
          const now = new Date().toISOString();
          setNotifications((prev) =>
            prev.map((n) => ({ ...n, readAt: n.readAt || now }))
          );
        }
      } catch {
        // Leave unread state unchanged on failure
      }
    });
  };

  return (
    <header className="relative z-30 flex min-h-[72px] items-center border-b border-[#E6EAF0] bg-white px-4 py-3 sm:px-6">
      <div className="flex w-full flex-wrap items-center justify-between gap-3 sm:gap-4">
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
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-base font-semibold leading-snug text-[#1F2937] sm:text-[18px]">
                {fullName}
              </h1>
              {isVerified ? (
                <Badge
                  variant="primary"
                  size="sm"
                  className="rounded-md"
                  data-testid="header-verified-badge"
                >
                  <BadgeCheck className="size-3" />
                  <span>Verified</span>
                </Badge>
              ) : null}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2.5 sm:gap-3">
              <span className="text-xs text-gray-500 sm:text-sm">
                {t("welcomeBanner")}
              </span>

              <div className="flex items-center gap-2">
                <Progress
                  value={clampedCompletion}
                  tone={completionTheme.tier}
                  aria-label={
                    isPersonalWorkspace
                      ? "Personal profile completion"
                      : "Workspace card completion"
                  }
                  data-completion-tier={completionTheme.tier}
                  className={`h-[5px] w-24 sm:w-28 ${completionTheme.trackClass}`}
                  barClassName={completionTheme.barClass}
                />
                <span
                  className={`text-xs font-semibold tabular-nums ${completionTheme.percentTextClass}`}
                >
                  {clampedCompletion}%
                </span>
              </div>

              {isComplete ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="success" size="sm" className="rounded-md">
                    <CheckCircle2 className="size-3 text-emerald-600" />
                    <span>
                      {isPersonalWorkspace
                        ? t("profileCompleted")
                        : t("cardCompleted")}
                    </span>
                  </Badge>
                  {isPersonalWorkspace && !isVerified ? (
                    <Link
                      href="/verification"
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-[#335CFF] transition-colors hover:bg-blue-100"
                    >
                      <ShieldCheck className="size-3" />
                      <span>{t("verifyIdentity")}</span>
                    </Link>
                  ) : null}
                </div>
              ) : canEditCard ? (
                <Link
                  href={
                    nextIncompleteProfileHref.includes("?")
                      ? `${nextIncompleteProfileHref}&focus=missing`
                      : `${nextIncompleteProfileHref}?focus=missing`
                  }
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors ${completionTheme.ctaClass}`}
                >
                  <span>{nextIncompleteProfileLabel}</span>
                </Link>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {/* Notification Bell matching PDF Page 10 */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={handleToggleNotifications}
              aria-label="Notifications"
              aria-expanded={notifOpen}
              data-testid="notifications-bell"
              className="relative inline-flex size-9 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900"
            >
              <Bell className="size-4" />
              {unreadCount > 0 ? (
                <span
                  data-testid="notifications-unread-badge"
                  className="absolute -top-1 -right-1 flex min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white"
                >
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              ) : null}
            </button>

            {notifOpen ? (
              <div
                role="dialog"
                aria-label="Notifications panel"
                className="fixed inset-x-3 top-16 z-50 rounded-xl border border-gray-200 bg-white p-3 shadow-lg sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-80"
              >
                <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                  <p className="text-xs font-semibold text-gray-900">
                    {t("notifications")}
                  </p>
                  {unreadCount > 0 ? (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={handleMarkAllRead}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#335CFF] hover:underline"
                    >
                      <CheckCheck className="size-3" />
                      <span>{t("markAllRead")}</span>
                    </button>
                  ) : null}
                </div>

                {notifications.length === 0 ? (
                  <p className="py-6 text-center text-xs text-gray-500">
                    {t("noNotifications")}
                  </p>
                ) : (
                  <div className="mt-2 max-h-72 space-y-1.5 overflow-y-auto">
                    {notifications.map((item) => (
                      <div
                        key={item.id}
                        data-testid="notification-item"
                        data-connection-id={item.connectionId ?? undefined}
                        className={`rounded-lg border p-2.5 text-xs transition-colors ${
                          item.readAt
                            ? "border-gray-100 bg-white text-gray-600"
                            : "border-blue-100 bg-blue-50/60 text-gray-800"
                        } ${item.connectionId ? "hover:border-[#335CFF]/40" : ""}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          {item.connectionId ? (
                            <button
                              type="button"
                              onClick={() => handleOpenNotification(item)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <p className="font-semibold text-gray-900">
                                {item.title}
                              </p>
                              <p className="mt-0.5 text-[11px] leading-relaxed text-gray-600">
                                {item.body}
                              </p>
                              <div className="mt-1.5 flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#335CFF]">
                                  <span>View contact details</span>
                                  <ArrowRight className="size-3" />
                                </span>
                                <span
                                  suppressHydrationWarning
                                  className="text-[10px] text-gray-400"
                                >
                                  {formatNotificationTime(item.createdAt)}
                                </span>
                              </div>
                            </button>
                          ) : (
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-gray-900">
                                {item.title}
                              </p>
                              <p className="mt-0.5 text-[11px] leading-relaxed text-gray-600">
                                {item.body}
                              </p>
                              <p
                                suppressHydrationWarning
                                className="mt-1 text-[10px] text-gray-400"
                              >
                                {formatNotificationTime(item.createdAt)}
                              </p>
                            </div>
                          )}

                          {!item.readAt ? (
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMarkRead(item.id);
                              }}
                              className="shrink-0 text-[10px] font-medium text-[#335CFF] hover:underline"
                            >
                              Read
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-2 flex items-center justify-center gap-1.5 border-t border-gray-100 pt-2 text-center">
                  <span
                    aria-disabled="true"
                    className="cursor-not-allowed text-[11px] font-medium text-gray-400"
                  >
                    Auto-Reminders
                  </span>
                  <span className="rounded-full border border-gray-200 bg-gray-100 px-1.5 py-0.5 text-[9px] font-semibold text-gray-500">
                    Coming Soon
                  </span>
                </div>
              </div>
            ) : null}
          </div>

          {publicSlug ? (
            <Button
              asChild
              variant="outline"
              className="h-9 gap-1.5 rounded-lg border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50 sm:text-sm"
            >
              <Link
                href={`/p/${encodeURIComponent(publicSlug)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Eye className="size-4" />
                <span>{tCommon("preview")}</span>
              </Link>
            </Button>
          ) : (
            <Button
              asChild
              variant="outline"
              className="h-9 gap-1.5 rounded-lg border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50 sm:text-sm"
            >
              <Link href="/profile">
                <Eye className="size-4" />
                <span>{tCommon("preview")}</span>
              </Link>
            </Button>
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
              <span>{tCommon("new")}</span>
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
                <Link
                  href="/workspaces?create=1"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  <Layers className="size-4 text-[#335CFF]" />
                  <span>Create Individual Workspace</span>
                </Link>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}
