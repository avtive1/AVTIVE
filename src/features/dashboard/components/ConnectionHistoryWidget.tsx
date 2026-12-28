"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import Link from "next/link";
import {
  AtSign,
  BellRing,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Globe,
  History,
  Layers,
  Mail,
  MapPin,
  Phone,
  UserPlus,
  X,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ComingSoonBadge } from "@/components/ui/coming-soon-badge";
import { EmptyState } from "@/components/ui/empty-state";
import {
  updateConnectionStatusAction,
} from "@/features/leads/leads.actions";
import {
  CONNECTION_SOURCE_LABELS,
  formatCustomFieldLabel,
  type ConnectionRecord,
  type ConnectionStatus,
  type FollowUpDeliveryStatus,
} from "@/features/leads/leads.types";

import type {
  DashboardLinkedNoteSummary,
  DashboardScheduledReminderSummary,
} from "../dashboard.types";

type ConnectionTab = "history" | "status" | "follow-up";

type ConnectionHistoryWidgetProps = {
  initialConnections: ConnectionRecord[];
  tablesReady: boolean;
  linkedNotes?: DashboardLinkedNoteSummary[];
  scheduledReminders?: DashboardScheduledReminderSummary[];
  focusedConnectionId?: string | null;
  focusedExternalConnection?: ConnectionRecord | null;
  onClearFocus?: () => void;
  onConnectionUpdated?: () => void;
};

const EMPTY_TAB_COPY: Record<
  ConnectionTab,
  { heading: string; description: string }
> = {
  history: {
    heading: "No connections on this date",
    description:
      "Verified card exchanges from QR codes, shared links, NFC taps, or scanned cards will appear here.",
  },
  status: {
    heading: "No connection status updates",
    description:
      "Pending, accepted, and declined connections for this period will display here.",
  },
  "follow-up": {
    heading: "No follow-ups scheduled",
    description:
      "Configure Lead Capture and Follow Up automation under Leads Follow up to track delivery status here.",
  },
};

const STATUS_BADGE: Record<
  ConnectionStatus,
  { label: string; variant: "success" | "warning" | "error" }
> = {
  accepted: {
    label: "Accepted",
    variant: "success",
  },
  pending: {
    label: "Pending",
    variant: "warning",
  },
  rejected: {
    label: "Rejected",
    variant: "error",
  },
};

const FOLLOW_UP_BADGE: Record<
  FollowUpDeliveryStatus,
  { label: string; variant: "default" | "primary" | "success" | "error" }
> = {
  none: {
    label: "No follow-up",
    variant: "default",
  },
  scheduled: {
    label: "Follow-up scheduled",
    variant: "primary",
  },
  sent: {
    label: "Follow-up sent",
    variant: "success",
  },
  failed: {
    label: "Follow-up failed",
    variant: "error",
  },
  opted_out: {
    label: "Opted out",
    variant: "default",
  },
};

function toDateKey(isoOrDate: string | Date, useLocalTime: boolean): string {
  const date = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) return "";
  const year = useLocalTime ? date.getFullYear() : date.getUTCFullYear();
  const month = String(
    (useLocalTime ? date.getMonth() : date.getUTCMonth()) + 1
  ).padStart(2, "0");
  const day = String(
    useLocalTime ? date.getDate() : date.getUTCDate()
  ).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatTimeLabel(iso: string, useLocalTime: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    ...(useLocalTime ? {} : { timeZone: "UTC" }),
  });
}

function buildWeekDays(offsetWeeks: number, useLocalTime: boolean) {
  const today = new Date();
  const center = new Date(today);
  if (useLocalTime) {
    center.setDate(today.getDate() + offsetWeeks * 7);
  } else {
    center.setUTCDate(today.getUTCDate() + offsetWeeks * 7);
  }

  const tzOpt = useLocalTime ? {} : { timeZone: "UTC" as const };
  const monthLabel = center.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    ...tzOpt,
  });

  const days = Array.from({ length: 5 }, (_, index) => {
    const date = new Date(center);
    if (useLocalTime) {
      date.setDate(center.getDate() + (index - 2));
    } else {
      date.setUTCDate(center.getUTCDate() + (index - 2));
    }
    return {
      iso: toDateKey(date, useLocalTime),
      weekday: date.toLocaleDateString("en-US", {
        weekday: "short",
        ...tzOpt,
      }),
      dayNumber: String(
        useLocalTime ? date.getDate() : date.getUTCDate()
      ).padStart(2, "0"),
      isToday: index === 2 && offsetWeeks === 0,
    };
  });

  return { monthLabel, days };
}

const subscribeHydration = () => () => { };

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

function sanitizeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const candidate = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const parsed = new URL(candidate);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function hasSubmittedDetails(conn: ConnectionRecord): boolean {
  const customEntries = Object.entries(conn.customFields ?? {});
  return Boolean(
    conn.contactEmail ||
    conn.contactPhone ||
    conn.location ||
    conn.contactTitle ||
    conn.contactCompany ||
    conn.contactWebsite ||
    conn.contactHandle ||
    conn.notes ||
    customEntries.length > 0
  );
}

/**
 * Dynamic right-hand Connection History panel matching Avtive.pdf Page 10.
 * Displays real user-owned Supabase connections with full incoming visitor
 * contact details (email, phone, location, and custom Lead Capture fields),
 * notification focus navigation, and Pending/Accepted/Rejected actions.
 */
export function ConnectionHistoryWidget({
  initialConnections,
  tablesReady,
  linkedNotes = [],
  scheduledReminders = [],
  focusedConnectionId = null,
  focusedExternalConnection = null,
  onClearFocus,
  onConnectionUpdated,
}: ConnectionHistoryWidgetProps) {
  const [connections, setConnections] =
    useState<ConnectionRecord[]>(initialConnections);
  const [externalConn, setExternalConn] = useState<ConnectionRecord | null>(
    focusedExternalConnection
  );
  const mounted = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false
  );
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDayIndex, setSelectedDayIndex] = useState(2);
  const [showAllDates, setShowAllDates] = useState(false);
  const [activeTab, setActiveTab] = useState<ConnectionTab>("history");
  const [manualToggle, setManualToggle] = useState<Record<string, boolean>>({});
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const containerRef = useRef<HTMLElement | null>(null);

  const [prevInitialConnections, setPrevInitialConnections] =
    useState(initialConnections);
  if (prevInitialConnections !== initialConnections) {
    setPrevInitialConnections(initialConnections);
    setConnections(initialConnections);
  }

  const [prevExternalConn, setPrevExternalConn] = useState(
    focusedExternalConnection
  );
  if (prevExternalConn !== focusedExternalConnection) {
    setPrevExternalConn(focusedExternalConnection);
    setExternalConn(focusedExternalConnection);
  }

  const { monthLabel, days } = useMemo(
    () => buildWeekDays(weekOffset, mounted),
    [weekOffset, mounted]
  );

  // When a notification focuses a specific connection, reveal its date/tab and expand it cleanly
  const [prevFocusKey, setPrevFocusKey] = useState<string | null>(null);
  const matchingFocusedInList = focusedConnectionId
    ? connections.find((c) => c.id === focusedConnectionId) ?? null
    : null;
  const focusKey = focusedConnectionId
    ? `${focusedConnectionId}:${matchingFocusedInList ? "list" : externalConn ? "ext" : "pending"}`
    : null;

  if (focusKey !== prevFocusKey) {
    setPrevFocusKey(focusKey);
    if (focusedConnectionId) {
      setManualToggle((prev) => ({ ...prev, [focusedConnectionId]: true }));
      if (matchingFocusedInList) {
        if (activeTab !== "history") {
          setActiveTab("history");
        }
        const targetDateKey = toDateKey(
          matchingFocusedInList.meetingAt || matchingFocusedInList.createdAt,
          mounted
        );
        const dayIndexInStrip = days.findIndex((d) => d.iso === targetDateKey);
        if (dayIndexInStrip >= 0) {
          if (showAllDates) setShowAllDates(false);
          if (selectedDayIndex !== dayIndexInStrip) {
            setSelectedDayIndex(dayIndexInStrip);
          }
        } else if (!showAllDates) {
          setShowAllDates(true);
        }
      }
    }
  }

  // Smoothly scroll focused connection card into view after render
  useEffect(() => {
    if (!focusedConnectionId || !containerRef.current) return;
    const frame = window.requestAnimationFrame(() => {
      const target = containerRef.current?.querySelector<HTMLElement>(
        `[data-connection-id="${CSS.escape(focusedConnectionId)}"]`
      );
      target?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusedConnectionId, connections, externalConn, showAllDates, selectedDayIndex]);

  const selectedDateKey = days[selectedDayIndex]?.iso ?? "";

  const datesWithConnections = useMemo(() => {
    const set = new Set<string>();
    for (const conn of connections) {
      const key = toDateKey(conn.meetingAt || conn.createdAt, mounted);
      if (key) set.add(key);
    }
    for (const rem of scheduledReminders) {
      const key = toDateKey(rem.dueAt, mounted);
      if (key) set.add(key);
    }
    return set;
  }, [connections, scheduledReminders, mounted]);

  const remindersForSelectedDate = useMemo(() => {
    if (showAllDates) return scheduledReminders.slice(0, 6);
    return scheduledReminders.filter(
      (rem) => toDateKey(rem.dueAt, mounted) === selectedDateKey
    );
  }, [scheduledReminders, showAllDates, selectedDateKey, mounted]);

  const filteredConnections = useMemo(() => {
    const dateScoped = showAllDates
      ? connections
      : connections.filter(
        (conn) =>
          toDateKey(conn.meetingAt || conn.createdAt, mounted) ===
          selectedDateKey
      );

    if (activeTab === "follow-up") {
      return dateScoped.filter((conn) => conn.followUpStatus !== "none");
    }

    if (activeTab === "status") {
      return [...dateScoped].sort((a, b) => {
        const order: Record<ConnectionStatus, number> = {
          pending: 0,
          accepted: 1,
          rejected: 2,
        };
        return order[a.status] - order[b.status];
      });
    }

    return dateScoped;
  }, [connections, showAllDates, selectedDateKey, activeTab, mounted]);

  const hiddenPendingCount = useMemo(() => {
    if (showAllDates) return 0;
    return connections.filter(
      (conn) =>
        conn.status === "pending" &&
        toDateKey(conn.meetingAt || conn.createdAt, mounted) !== selectedDateKey
    ).length;
  }, [connections, showAllDates, selectedDateKey, mounted]);

  const handleStatusChange = (
    connectionId: string,
    nextStatus: "accepted" | "rejected"
  ) => {
    setActionMessage(null);
    startTransition(async () => {
      try {
        const result = await updateConnectionStatusAction({
          connectionId,
          status: nextStatus,
        });
        if (result.ok) {
          const respondedAt = new Date().toISOString();
          setConnections((prev) =>
            prev.map((conn) =>
              conn.id === connectionId
                ? {
                  ...conn,
                  status: nextStatus,
                  respondedAt,
                }
                : conn
            )
          );
          setExternalConn((prev) =>
            prev && prev.id === connectionId
              ? { ...prev, status: nextStatus, respondedAt }
              : prev
          );
          onConnectionUpdated?.();
        }
        setActionMessage(result.message);
      } catch {
        setActionMessage(
          "Could not update connection status. Please try again."
        );
      }
    });
  };

  const renderConnectionCard = (
    conn: ConnectionRecord,
    options?: { externalBanner?: boolean }
  ) => {
    const statusMeta = STATUS_BADGE[conn.status];
    const followUpMeta = FOLLOW_UP_BADGE[conn.followUpStatus];
    const isPendingConn = conn.status === "pending";
    const isFocused = focusedConnectionId === conn.id;
    const defaultExpanded =
      isPendingConn || isFocused || Boolean(options?.externalBanner);
    const expanded =
      manualToggle[conn.id] !== undefined
        ? manualToggle[conn.id]
        : defaultExpanded;
    const customEntries = Object.entries(conn.customFields ?? {});
    const safeWebsite = sanitizeHttpUrl(conn.contactWebsite);
    const anyDetails = hasSubmittedDetails(conn);

    return (
      <article
        key={conn.id}
        data-connection-id={conn.id}
        data-connection-status={conn.status}
        className={`rounded-xl border p-3.5 transition-colors ${isFocused || options?.externalBanner
            ? "border-[#335CFF] bg-blue-50/40 ring-2 ring-[#335CFF]/25"
            : isPendingConn
              ? "border-rose-100 bg-[#FFF5F5]"
              : "border-[#E6EAF0] bg-[#F8FAFC]"
          }`}
      >
        {options?.externalBanner ? (
          <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-blue-100 pb-2 text-[11px] font-medium text-[#335CFF]">
            <span className="inline-flex items-center gap-1.5">
              <Layers className="size-3.5 shrink-0" />
              <span>
                From {conn.workspaceName || "another workspace"}
              </span>
            </span>
            {onClearFocus ? (
              <button
                type="button"
                onClick={onClearFocus}
                aria-label="Dismiss selected connection"
                className="inline-flex size-5 items-center justify-center rounded-full text-gray-500 hover:bg-blue-100/70 hover:text-gray-800"
              >
                <X className="size-3" />
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-[#335CFF] shadow-2xs">
              {getInitials(conn.contactName)}
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold text-gray-900">
                {conn.contactName}
              </h3>
              <p
                suppressHydrationWarning
                className="mt-0.5 text-[11px] text-gray-500"
              >
                {formatTimeLabel(conn.meetingAt || conn.createdAt, mounted)}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-expanded={expanded}
            aria-label={
              expanded
                ? `Hide details for ${conn.contactName}`
                : `Show details for ${conn.contactName}`
            }
            onClick={() =>
              setManualToggle((prev) => ({
                ...prev,
                [conn.id]: !expanded,
              }))
            }
            className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-white text-gray-400 shadow-2xs hover:text-gray-700"
          >
            <ChevronDown
              className={`size-3.5 transition-transform ${expanded ? "rotate-180" : ""
                }`}
            />
          </button>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-gray-600">
            <span className="rounded bg-white px-2 py-0.5 font-medium text-gray-700 shadow-2xs">
              via {CONNECTION_SOURCE_LABELS[conn.source]}
            </span>
            {!expanded && conn.location ? (
              <span className="inline-flex items-center gap-0.5 text-gray-500">
                <MapPin className="size-3 shrink-0" />
                <span className="max-w-[140px] truncate">{conn.location}</span>
              </span>
            ) : null}
          </div>

          <Badge variant={statusMeta.variant} size="sm" className="rounded-md">
            {statusMeta.label}
          </Badge>
        </div>

        {/* Compact email/phone preview when collapsed so contact info is never hidden */}
        {!expanded && (conn.contactEmail || conn.contactPhone) ? (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-600">
            {conn.contactEmail ? (
              <span className="inline-flex min-w-0 items-center gap-1 truncate">
                <Mail className="size-3 shrink-0 text-gray-400" />
                <span className="truncate">{conn.contactEmail}</span>
              </span>
            ) : null}
            {conn.contactPhone ? (
              <span className="inline-flex items-center gap-1">
                <Phone className="size-3 shrink-0 text-gray-400" />
                <span>{conn.contactPhone}</span>
              </span>
            ) : null}
          </div>
        ) : null}

        {conn.followUpStatus !== "none" ? (
          <div className="mt-2">
            <Badge
              variant={followUpMeta.variant}
              size="sm"
              className="rounded text-[10px]"
            >
              {followUpMeta.label}
            </Badge>
          </div>
        ) : null}

        {expanded || isPendingConn ? (
          <div className="mt-2.5 space-y-2.5 border-t border-gray-200/70 pt-2.5 text-xs">
            {expanded ? (
              anyDetails ? (
                <div
                  data-testid="connection-contact-details"
                  className="space-y-1.5 text-gray-700"
                >
                  {conn.contactTitle || conn.contactCompany ? (
                    <p className="flex items-start gap-1.5 font-medium text-gray-800">
                      <Building2 className="mt-0.5 size-3.5 shrink-0 text-gray-400" />
                      <span className="break-words">
                        {[conn.contactTitle, conn.contactCompany]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </p>
                  ) : null}

                  {conn.contactEmail ? (
                    <p className="flex items-start gap-1.5">
                      <Mail className="mt-0.5 size-3.5 shrink-0 text-gray-400" />
                      <a
                        href={`mailto:${conn.contactEmail}`}
                        className="break-all text-[#335CFF] hover:underline"
                      >
                        {conn.contactEmail}
                      </a>
                    </p>
                  ) : null}

                  {conn.contactPhone ? (
                    <p className="flex items-start gap-1.5">
                      <Phone className="mt-0.5 size-3.5 shrink-0 text-gray-400" />
                      <a
                        href={`tel:${conn.contactPhone}`}
                        className="break-all text-gray-800 hover:text-[#335CFF] hover:underline"
                      >
                        {conn.contactPhone}
                      </a>
                    </p>
                  ) : null}

                  {conn.location ? (
                    <p className="flex items-start gap-1.5">
                      <MapPin className="mt-0.5 size-3.5 shrink-0 text-gray-400" />
                      <span className="break-words">{conn.location}</span>
                    </p>
                  ) : null}

                  {safeWebsite ? (
                    <p className="flex items-start gap-1.5">
                      <Globe className="mt-0.5 size-3.5 shrink-0 text-gray-400" />
                      <a
                        href={safeWebsite}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 break-all text-[#335CFF] hover:underline"
                      >
                        <span>{conn.contactWebsite}</span>
                        <ExternalLink className="size-3 shrink-0" />
                      </a>
                    </p>
                  ) : null}

                  {conn.contactHandle ? (
                    <p className="flex items-start gap-1.5">
                      <AtSign className="mt-0.5 size-3.5 shrink-0 text-gray-400" />
                      <span className="break-all">{conn.contactHandle}</span>
                    </p>
                  ) : null}

                  {conn.notes ? (
                    <p className="flex items-start gap-1.5">
                      <FileText className="mt-0.5 size-3.5 shrink-0 text-gray-400" />
                      <span className="whitespace-pre-wrap break-words text-gray-600">
                        {conn.notes}
                      </span>
                    </p>
                  ) : null}

                  {customEntries.length > 0 ? (
                    <div
                      data-testid="connection-custom-fields"
                      className="mt-2 rounded-lg border border-gray-200/80 bg-white/90 p-2.5"
                    >
                      <p className="mb-1.5 text-[10px] font-semibold tracking-wider text-gray-400 uppercase">
                        Additional Submitted Info
                      </p>
                      <dl className="space-y-1.5">
                        {customEntries.map(([fieldKey, fieldValue]) => (
                          <div key={fieldKey} className="text-[11px]">
                            <dt className="font-medium text-gray-500">
                              {formatCustomFieldLabel(
                                fieldKey,
                                conn.customFieldLabels
                              )}
                            </dt>
                            <dd className="mt-0.5 whitespace-pre-wrap break-words text-gray-800">
                              {fieldValue}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ) : null}

                  {(() => {
                    const connNotes = linkedNotes.filter(
                      (n) => n.connectionId === conn.id
                    );
                    if (connNotes.length === 0) return null;
                    return (
                      <div className="mt-2 rounded-lg border border-indigo-100 bg-indigo-50/50 p-2.5">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <p className="text-[10px] font-semibold tracking-wider text-gray-500 uppercase">
                            Linked Smart Notes ({connNotes.length})
                          </p>
                          <ComingSoonBadge className="text-[9px]" />
                        </div>
                        <ul className="space-y-1">
                          {connNotes.slice(0, 2).map((note) => (
                            <li key={note.id} className="text-[11px] text-gray-800">
                              <span className="font-medium">{note.title}</span>
                              {note.summary ? (
                                <p className="line-clamp-2 text-[10px] text-gray-500">
                                  {note.summary}
                                </p>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <p className="text-[11px] text-gray-500">
                  Only name was submitted for this connection.
                </p>
              )
            ) : null}

            {isPendingConn ? (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleStatusChange(conn.id, "accepted")}
                  className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Check className="size-3" />
                  <span>Accept</span>
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleStatusChange(conn.id, "rejected")}
                  className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  <X className="size-3" />
                  <span>Reject</span>
                </button>
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  title="Auto-Reminder is coming soon in a future update"
                  className="inline-flex cursor-not-allowed items-center gap-1 rounded-md border border-gray-200 bg-gray-100 px-2.5 py-1 text-[11px] font-medium text-gray-400"
                >
                  <BellRing className="size-3" />
                  <span>Remind</span>
                  <span className="text-[9px] font-semibold text-gray-500">
                    (Soon)
                  </span>
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </article>
    );
  };

  const emptyState = EMPTY_TAB_COPY[activeTab];
  const showExternalBanner =
    externalConn && !connections.some((c) => c.id === externalConn.id);

  return (
    <section
      ref={containerRef}
      aria-labelledby="connection-history-heading"
      className="flex h-full min-w-0 flex-1 flex-col rounded-2xl border border-[#E6EAF0] bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,0.04)] sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calendar className="size-4 text-[#667085]" />
          <h2
            id="connection-history-heading"
            className="text-base font-semibold leading-6 text-[#1F2937]"
          >
            Connection History
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setShowAllDates((prev) => !prev)}
          className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${showAllDates
              ? "border-[#335CFF] bg-[#EEF2FF] text-[#335CFF]"
              : "border-[#E6EAF0] bg-white text-[#667085] hover:bg-gray-50"
            }`}
        >
          <span>{showAllDates ? "By Date" : "See All"}</span>
          {!showAllDates && hiddenPendingCount > 0 ? (
            <span className="rounded-full bg-rose-500 px-1.5 text-[10px] font-semibold text-white">
              {hiddenPendingCount}
            </span>
          ) : null}
        </button>
      </div>

      <div className="mt-4 flex h-9 items-center justify-between rounded-lg border border-[#EAECF0] bg-[#F8FAFC] px-1.5">
        <button
          type="button"
          onClick={() => {
            setShowAllDates(false);
            setWeekOffset((prev) => prev - 1);
          }}
          aria-label="Previous week"
          className="inline-flex size-7 items-center justify-center rounded-md bg-white text-[#667085] shadow-2xs hover:text-[#1F2937]"
        >
          <ChevronLeft className="size-3.5" />
        </button>
        <span
          suppressHydrationWarning
          className="text-[13px] font-semibold text-[#1F2937]"
        >
          {monthLabel}
        </span>
        <button
          type="button"
          onClick={() => {
            setShowAllDates(false);
            setWeekOffset((prev) => prev + 1);
          }}
          aria-label="Next week"
          className="inline-flex size-7 items-center justify-center rounded-md bg-white text-[#667085] shadow-2xs hover:text-[#1F2937]"
        >
          <ChevronRight className="size-3.5" />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-5 gap-1">
        {days.map((day, index) => {
          const selected = !showAllDates && selectedDayIndex === index;
          const hasRecords = datesWithConnections.has(day.iso);
          return (
            <button
              key={day.iso}
              type="button"
              onClick={() => {
                setShowAllDates(false);
                setSelectedDayIndex(index);
              }}
              className={`relative flex min-h-[54px] flex-col items-center justify-center rounded-lg py-2 transition-colors ${selected
                  ? "bg-[#335CFF] text-white"
                  : "text-[#1F2937] hover:bg-gray-50"
                }`}
            >
              <span
                suppressHydrationWarning
                className={`text-[11px] ${selected ? "text-blue-100" : "text-gray-400"
                  }`}
              >
                {day.weekday}
              </span>
              <span
                suppressHydrationWarning
                className="mt-0.5 text-xs font-semibold"
              >
                {day.dayNumber}
              </span>
              {hasRecords ? (
                <span
                  aria-label="Has connections"
                  className={`mt-1 size-1.5 rounded-full ${selected ? "bg-white" : "bg-[#335CFF]"
                    }`}
                />
              ) : null}
            </button>
          );
        })}
      </div>

      <div
        role="tablist"
        aria-label="Connection filters"
        className="mt-4 grid h-10 grid-cols-3 border-b border-[#EAECF0] text-xs font-medium"
      >
        {(
          [
            { id: "history", label: "History", Icon: History },
            { id: "status", label: "Status", Icon: Clock },
            { id: "follow-up", label: "Follow-up", Icon: UserPlus },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(id)}
              className={`-mb-px flex min-w-0 items-center justify-center gap-1 border-b-2 px-1 py-2.5 whitespace-nowrap transition-colors ${active
                  ? "border-[#335CFF] text-gray-900"
                  : "border-transparent text-gray-400 hover:text-gray-700"
                }`}
            >
              <Icon className={`size-3.5 shrink-0 ${active ? "text-[#335CFF]" : ""}`} />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>

      {actionMessage ? (
        <Alert variant="info" className="mt-3 text-xs">
          {actionMessage}
        </Alert>
      ) : null}

      {showExternalBanner ? (
        <div
          data-testid="focused-external-connection"
          className="mt-3 space-y-2.5"
        >
          {renderConnectionCard(externalConn, { externalBanner: true })}
        </div>
      ) : null}

      {remindersForSelectedDate.length > 0 ? (
        <div
          data-testid="scheduled-date-reminders"
          className="mt-3 space-y-1.5 rounded-xl border border-blue-100 bg-blue-50/50 p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-gray-600">
              <BellRing className="size-3.5 text-gray-400" />
              <span>
                Scheduled Reminders ({remindersForSelectedDate.length})
              </span>
            </p>
            <ComingSoonBadge className="text-[9px]" />
          </div>
          <ul className="space-y-1">
            {remindersForSelectedDate.map((rem) => (
              <li
                key={rem.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[11px] text-gray-800 shadow-2xs"
              >
                <span className="truncate font-medium">{rem.title}</span>
                <span
                  suppressHydrationWarning
                  className="shrink-0 text-[10px] text-gray-500"
                >
                  {formatTimeLabel(rem.dueAt, mounted)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {activeTab === "follow-up" ? (
        <div
          aria-label="Follow-up tool availability"
          className="mt-3 rounded-xl border border-gray-200 bg-[#F9FAFB] p-3"
        >
          <p className="mb-2 text-[11px] font-semibold text-gray-700">
            Follow-Up Automation Status
          </p>
          <ul className="space-y-1.5 text-[11px] text-gray-600">
            <li className="flex items-center justify-between gap-2">
              <span>Auto-Reminders</span>
              <ComingSoonBadge className="text-[9px]" />
            </li>
            <li className="flex items-center justify-between gap-2">
              <span>Smart Notes</span>
              <ComingSoonBadge className="text-[9px]" />
            </li>
            <li className="flex items-center justify-between gap-2">
              <span>Linked Accounts</span>
              <ComingSoonBadge className="text-[9px]" />
            </li>
          </ul>
        </div>
      ) : null}

      {filteredConnections.length === 0 && remindersForSelectedDate.length === 0 ? (
        <EmptyState
          compact
          className="mt-4 flex-1 py-10"
          icon={<Calendar className="size-5" />}
          title={emptyState.heading}
          description={
            !tablesReady
              ? "Connection storage is not available yet. Connections will appear here once database setup completes."
              : emptyState.description
          }
          action={
            connections.length > 0 && !showAllDates ? (
              <button
                type="button"
                onClick={() => setShowAllDates(true)}
                className="text-xs font-medium text-[var(--avtive-primary)] hover:underline"
              >
                View all {connections.length} recorded connection
                {connections.length > 1 ? "s" : ""}
              </button>
            ) : (
              <Link
                href="/leads/capture"
                className="text-xs font-medium text-[var(--avtive-primary)] hover:underline"
              >
                Configure Lead Capture
              </Link>
            )
          }
        />
      ) : filteredConnections.length > 0 ? (
        <div
          data-testid="connection-history-list"
          className="mt-3 space-y-3 xl:max-h-[540px] xl:overflow-y-auto xl:pr-0.5"
        >
          {filteredConnections.map((conn) => renderConnectionCard(conn))}
        </div>
      ) : null}
    </section>
  );
}
