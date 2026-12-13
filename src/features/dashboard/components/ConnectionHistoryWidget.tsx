"use client";

import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import {
  AtSign,
  BellRing,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  History,
  Mail,
  MapPin,
  Phone,
  UserPlus,
  X,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import {
  schedulePendingReminderAction,
  updateConnectionStatusAction,
} from "@/features/leads/leads.actions";
import {
  CONNECTION_SOURCE_LABELS,
  type ConnectionRecord,
  type ConnectionStatus,
  type FollowUpDeliveryStatus,
} from "@/features/leads/leads.types";

type ConnectionTab = "history" | "status" | "follow-up";

type ConnectionHistoryWidgetProps = {
  initialConnections: ConnectionRecord[];
  tablesReady: boolean;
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

/**
 * Dynamic right-hand Connection History panel matching Avtive.pdf Page 10.
 * Displays real user-owned Supabase connections filtered by calendar date & tabs,
 * with explicit Pending/Accepted/Rejected actions and pending reminder scheduling.
 */
export function ConnectionHistoryWidget({
  initialConnections,
  tablesReady,
}: ConnectionHistoryWidgetProps) {
  const [connections, setConnections] =
    useState<ConnectionRecord[]>(initialConnections);
  const mounted = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false
  );
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDayIndex, setSelectedDayIndex] = useState(2);
  const [showAllDates, setShowAllDates] = useState(false);
  const [activeTab, setActiveTab] = useState<ConnectionTab>("history");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const [prevInitialConnections, setPrevInitialConnections] =
    useState(initialConnections);
  if (prevInitialConnections !== initialConnections) {
    setPrevInitialConnections(initialConnections);
    setConnections(initialConnections);
  }

  const { monthLabel, days } = useMemo(
    () => buildWeekDays(weekOffset, mounted),
    [weekOffset, mounted]
  );

  const selectedDateKey = days[selectedDayIndex]?.iso ?? "";

  const datesWithConnections = useMemo(() => {
    const set = new Set<string>();
    for (const conn of connections) {
      const key = toDateKey(conn.meetingAt || conn.createdAt, mounted);
      if (key) set.add(key);
    }
    return set;
  }, [connections, mounted]);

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
          setConnections((prev) =>
            prev.map((conn) =>
              conn.id === connectionId
                ? {
                  ...conn,
                  status: nextStatus,
                  respondedAt: new Date().toISOString(),
                }
                : conn
            )
          );
        }
        setActionMessage(result.message);
      } catch {
        setActionMessage("Could not update connection status. Please try again.");
      }
    });
  };

  const handleScheduleReminder = (connectionId: string) => {
    setActionMessage(null);
    startTransition(async () => {
      try {
        const result = await schedulePendingReminderAction({ connectionId });
        setActionMessage(result.message);
      } catch {
        setActionMessage("Could not schedule reminder. Please try again.");
      }
    });
  };

  const emptyState = EMPTY_TAB_COPY[activeTab];

  return (
    <section
      aria-labelledby="connection-history-heading"
      className="flex flex-col rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calendar className="size-4 text-gray-500" />
          <h2
            id="connection-history-heading"
            className="text-sm font-semibold text-gray-900 sm:text-base"
          >
            Connection History
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setShowAllDates((prev) => !prev)}
          className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${showAllDates
              ? "border-[#335CFF] bg-blue-50 text-[#335CFF]"
              : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
            }`}
        >
          {showAllDates ? "By Date" : "See All"}
        </button>
      </div>

      <div className="mt-4 flex items-center justify-between rounded-lg bg-[#F9FAFB] px-2.5 py-1.5">
        <button
          type="button"
          onClick={() => {
            setShowAllDates(false);
            setWeekOffset((prev) => prev - 1);
          }}
          aria-label="Previous week"
          className="inline-flex size-6 items-center justify-center rounded bg-white text-gray-500 shadow-2xs hover:text-gray-900"
        >
          <ChevronLeft className="size-3.5" />
        </button>
        <span suppressHydrationWarning className="text-xs font-medium text-gray-800">
          {monthLabel}
        </span>
        <button
          type="button"
          onClick={() => {
            setShowAllDates(false);
            setWeekOffset((prev) => prev + 1);
          }}
          aria-label="Next week"
          className="inline-flex size-6 items-center justify-center rounded bg-white text-gray-500 shadow-2xs hover:text-gray-900"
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
              className={`relative flex flex-col items-center rounded-lg py-2 transition-colors ${selected
                  ? "bg-[#335CFF] text-white"
                  : "text-gray-700 hover:bg-gray-50"
                }`}
            >
              <span
                suppressHydrationWarning
                className={`text-[11px] ${selected ? "text-blue-100" : "text-gray-400"
                  }`}
              >
                {day.weekday}
              </span>
              <span suppressHydrationWarning className="mt-0.5 text-xs font-semibold">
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
        className="mt-4 grid grid-cols-3 border-b border-gray-200 text-xs font-medium"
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
              className={`-mb-px flex items-center justify-center gap-1 border-b-2 py-2.5 transition-colors ${active
                  ? "border-[#335CFF] text-gray-900"
                  : "border-transparent text-gray-400 hover:text-gray-700"
                }`}
            >
              <Icon className={`size-3.5 ${active ? "text-[#335CFF]" : ""}`} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {actionMessage ? (
        <Alert variant="info" className="mt-3 text-xs">
          {actionMessage}
        </Alert>
      ) : null}

      {filteredConnections.length === 0 ? (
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
      ) : (
        <div
          data-testid="connection-history-list"
          className="mt-3 space-y-2.5"
        >
          {filteredConnections.map((conn) => {
            const statusMeta = STATUS_BADGE[conn.status];
            const followUpMeta = FOLLOW_UP_BADGE[conn.followUpStatus];
            const expanded = expandedId === conn.id;
            const isPendingConn = conn.status === "pending";

            return (
              <article
                key={conn.id}
                className={`rounded-xl border p-3.5 transition-colors ${isPendingConn
                    ? "border-rose-100 bg-[#FFF5F5]"
                    : "border-gray-100 bg-[#F9FAFB]"
                  }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-[#335CFF] shadow-2xs">
                      {getInitials(conn.contactName)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-gray-900">
                        {conn.contactName}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-gray-500">
                        {formatTimeLabel(conn.meetingAt || conn.createdAt, mounted)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-label={
                      expanded
                        ? `Collapse ${conn.contactName}`
                        : `Expand ${conn.contactName}`
                    }
                    onClick={() =>
                      setExpandedId((prev) =>
                        prev === conn.id ? null : conn.id
                      )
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
                    {conn.location ? (
                      <span className="inline-flex items-center gap-0.5 text-gray-500">
                        <MapPin className="size-3" />
                        <span className="max-w-[120px] truncate">
                          {conn.location}
                        </span>
                      </span>
                    ) : null}
                  </div>

                  <Badge variant={statusMeta.variant} size="sm" className="rounded-md">
                    {statusMeta.label}
                  </Badge>
                </div>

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
                  <div className="mt-2.5 space-y-2 border-t border-gray-200/70 pt-2.5 text-xs">
                    {expanded ? (
                      <div className="space-y-1 text-gray-600">
                        {conn.contactTitle || conn.contactCompany ? (
                          <p className="font-medium text-gray-800">
                            {[conn.contactTitle, conn.contactCompany]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        ) : null}
                        {conn.contactEmail ? (
                          <p className="flex items-center gap-1.5 truncate">
                            <Mail className="size-3 shrink-0 text-gray-400" />
                            <span className="truncate">{conn.contactEmail}</span>
                          </p>
                        ) : null}
                        {conn.contactPhone ? (
                          <p className="flex items-center gap-1.5 truncate">
                            <Phone className="size-3 shrink-0 text-gray-400" />
                            <span>{conn.contactPhone}</span>
                          </p>
                        ) : null}
                        {conn.contactHandle ? (
                          <p className="flex items-center gap-1.5 truncate">
                            <AtSign className="size-3 shrink-0 text-gray-400" />
                            <span className="truncate">{conn.contactHandle}</span>
                          </p>
                        ) : null}
                      </div>
                    ) : null}

                    {isPendingConn ? (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            handleStatusChange(conn.id, "accepted")
                          }
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <Check className="size-3" />
                          <span>Accept</span>
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            handleStatusChange(conn.id, "rejected")
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                        >
                          <X className="size-3" />
                          <span>Reject</span>
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleScheduleReminder(conn.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-[#335CFF] hover:bg-blue-100 disabled:opacity-50"
                        >
                          <BellRing className="size-3" />
                          <span>Remind</span>
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
