"use client";

import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BellRing, CalendarClock, CheckCircle2, Clock, Sparkles, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { schedulePendingReminderAction } from "@/features/leads/leads.actions";
import type { ConnectionRecord } from "@/features/leads/leads.types";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import {
  cancelReminderAction,
  completeReminderAction,
  createPersonalReminderAction,
  savePendingReminderPreferencesAction,
} from "../integrations.actions";
import type {
  NotificationRecord,
  ReminderRecord,
} from "../integrations.types";
import { DashboardToolShell } from "./DashboardToolShell";

type AutoReminderWorkspaceProps = {
  profile: UserProfileBundle;
  initialReminders: ReminderRecord[];
  pendingConnections: ConnectionRecord[];
  initialPendingEnabled: boolean;
  initialPendingDelayMinutes: number;
  cronConfigured: boolean;
  tablesReady: boolean;
  notifications: NotificationRecord[];
};

const REMINDER_STATUS_BADGE: Record<
  ReminderRecord["status"],
  { label: string; className: string }
> = {
  scheduled: {
    label: "Scheduled",
    className: "bg-blue-50 text-[#335CFF] border-blue-200",
  },
  sent: {
    label: "Delivered",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-gray-100 text-gray-500 border-gray-200",
  },
  failed: {
    label: "Failed",
    className: "bg-red-50 text-red-700 border-red-200",
  },
  completed: {
    label: "Completed",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
};

function formatDateTime(iso: string, useLocalTime: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    ...(useLocalTime ? {} : { timeZone: "UTC" }),
  });
}

const subscribeHydration = () => () => {};

function defaultFutureDatetimeLocal(): string {
  const target = new Date(Date.now() + 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(
    target.getDate()
  )}T${pad(target.getHours())}:${pad(target.getMinutes())}`;
}

/**
 * Feature 5: Auto-Reminder — Personal meeting reminders + Pending connection auto-reminders
 * backed by persistent `reminders` + `scheduled_jobs` processed via `/api/cron/process-jobs`.
 */
export function AutoReminderWorkspace({
  profile,
  initialReminders,
  pendingConnections,
  initialPendingEnabled,
  initialPendingDelayMinutes,
  cronConfigured,
  tablesReady,
  notifications,
}: AutoReminderWorkspaceProps) {
  const router = useRouter();
  const [reminders, setReminders] = useState<ReminderRecord[]>(initialReminders);
  const [personName, setPersonName] = useState("");
  const [title, setTitle] = useState("");
  const [remindAtInput, setRemindAtInput] = useState<string | null>(null);
  const mounted = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false
  );
  const defaultRemindAt = useMemo(
    () => (mounted ? defaultFutureDatetimeLocal() : ""),
    [mounted]
  );
  const remindAt = remindAtInput ?? defaultRemindAt;
  const setRemindAt = (value: string) => setRemindAtInput(value);

  const [pendingEnabled, setPendingEnabled] = useState(initialPendingEnabled);
  const [pendingDelayMinutes, setPendingDelayMinutes] = useState(
    initialPendingDelayMinutes
  );

  const [personalFeedback, setPersonalFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [pendingFeedback, setPendingFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const [prevInitialReminders, setPrevInitialReminders] =
    useState(initialReminders);
  if (prevInitialReminders !== initialReminders) {
    setPrevInitialReminders(initialReminders);
    setReminders(initialReminders);
  }

  const pendingKey = `${initialPendingEnabled}|${initialPendingDelayMinutes}`;
  const [prevPendingKey, setPrevPendingKey] = useState(pendingKey);
  if (prevPendingKey !== pendingKey) {
    setPrevPendingKey(pendingKey);
    setPendingEnabled(initialPendingEnabled);
    setPendingDelayMinutes(initialPendingDelayMinutes);
  }

  const handleCreatePersonal = (event: React.FormEvent) => {
    event.preventDefault();
    setPersonalFeedback(null);

    const parsedDate = new Date(remindAt);
    if (!remindAt || Number.isNaN(parsedDate.getTime())) {
      setPersonalFeedback({
        type: "error",
        text: "Please choose a valid reminder date and time.",
      });
      return;
    }

    const remindAtIso = parsedDate.toISOString();

    startTransition(async () => {
      try {
        const result = await createPersonalReminderAction({
          personName,
          title,
          remindAt: remindAtIso,
        });
        if (result.ok && result.id) {
          setReminders((prev) => [
            {
              id: result.id!,
              reminderType: "personal",
              connectionId: null,
              personName: personName.trim(),
              title: title.trim() || `Meeting with ${personName.trim()}`,
              remindAt: remindAtIso,
              status: "scheduled",
              errorMessage: null,
              createdAt: new Date().toISOString(),
            },
            ...prev,
          ]);
          setPersonName("");
          setTitle("");
          setRemindAt(defaultFutureDatetimeLocal());
          setPersonalFeedback({ type: "success", text: result.message });
        } else {
          setPersonalFeedback({ type: "error", text: result.message });
        }
      } catch {
        setPersonalFeedback({
          type: "error",
          text: "Could not schedule reminder. Please try again.",
        });
      }
    });
  };

  const handleCancelReminder = (reminderId: string) => {
    setPersonalFeedback(null);
    startTransition(async () => {
      try {
        const result = await cancelReminderAction(reminderId);
        if (result.ok) {
          setReminders((prev) =>
            prev.map((r) =>
              r.id === reminderId ? { ...r, status: "cancelled" } : r
            )
          );
          setPersonalFeedback({ type: "success", text: result.message });
        } else {
          setPersonalFeedback({ type: "error", text: result.message });
        }
      } catch {
        setPersonalFeedback({
          type: "error",
          text: "Could not cancel reminder. Please try again.",
        });
      }
    });
  };

  const handleCompleteReminder = (reminderId: string) => {
    setPersonalFeedback(null);
    startTransition(async () => {
      try {
        const result = await completeReminderAction(reminderId);
        if (result.ok) {
          setReminders((prev) =>
            prev.map((r) =>
              r.id === reminderId
                ? { ...r, status: "completed", completedAt: new Date().toISOString() }
                : r
            )
          );
          setPersonalFeedback({ type: "success", text: result.message });
        } else {
          setPersonalFeedback({ type: "error", text: result.message });
        }
      } catch {
        setPersonalFeedback({
          type: "error",
          text: "Could not complete reminder. Please try again.",
        });
      }
    });
  };

  const handleSavePendingPrefs = () => {
    setPendingFeedback(null);
    startTransition(async () => {
      try {
        const result = await savePendingReminderPreferencesAction({
          enabled: pendingEnabled,
          delayMinutes: pendingDelayMinutes,
        });
        setPendingFeedback({
          type: result.ok ? "success" : "error",
          text: result.message,
        });
      } catch {
        setPendingFeedback({
          type: "error",
          text: "Could not save reminder settings. Please try again.",
        });
      }
    });
  };

  const handleScheduleForPendingConnection = (connectionId: string) => {
    setPendingFeedback(null);
    startTransition(async () => {
      try {
        const result = await schedulePendingReminderAction({
          connectionId,
          delayMinutes: pendingDelayMinutes,
        });
        setPendingFeedback({
          type: result.ok ? "success" : "error",
          text: result.message,
        });
        if (result.ok) {
          router.refresh();
        }
      } catch {
        setPendingFeedback({
          type: "error",
          text: "Could not schedule pending connection reminder. Please try again.",
        });
      }
    });
  };

  return (
    <DashboardToolShell
      profile={profile}
      notifications={notifications}
      title="Auto-Reminder"
      subtitle="Schedule persistent personal meeting reminders and automatic reminders for pending connection requests."
      badge={cronConfigured ? "Cron Scheduler Active" : "Persistent Queue Ready"}
    >
      {!tablesReady ? (
        <Alert variant="warning" className="mb-5 text-xs">
          Reminder database tables are not available in Supabase yet. Saving
          reminders will activate once database setup completes.
        </Alert>
      ) : null}

      {!cronConfigured ? (
        <Alert variant="info" className="mb-5 text-xs">
          <p>
            <strong>Background scheduler configuration:</strong> Reminders save
            persistently in Supabase (independent of your browser tab staying
            open). To fire due reminders automatically on a schedule, configure{" "}
            <code>CRON_SECRET</code> and <code>SUPABASE_SECRET_KEY</code> and
            trigger <code>/api/cron/process-jobs</code> every 1–5 minutes via
            Vercel Cron or Supabase <code>pg_cron</code>.
          </p>
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Create Personal Reminder + Pending Connection Delay Config */}
        <div className="space-y-6 lg:col-span-6">
          {/* A. Personal Meeting Reminder */}
          <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6">
            <div className="flex items-center gap-2">
              <CalendarClock className="size-4 text-violet-600" />
              <h3 className="text-sm font-semibold text-gray-900">
                Personal Meeting Reminder
              </h3>
            </div>
            <p className="mt-1 text-xs text-gray-500">
              Enter a person&apos;s name and meeting date/time to queue a
              persistent notification.
            </p>

            <form onSubmit={handleCreatePersonal} className="mt-4 space-y-3.5">
              <div className="space-y-1">
                <label
                  htmlFor="reminder-person"
                  className="text-xs font-medium text-gray-700"
                >
                  Person&apos;s Name <span className="text-[#335CFF]">*</span>
                </label>
                <input
                  id="reminder-person"
                  type="text"
                  required
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  placeholder="e.g. Sara Al-Mansoor"
                  className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="reminder-title"
                  className="text-xs font-medium text-gray-700"
                >
                  Meeting Topic (optional)
                </label>
                <input
                  id="reminder-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Follow up on product demo"
                  className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="reminder-datetime"
                  className="text-xs font-medium text-gray-700"
                >
                  Meeting Date &amp; Time <span className="text-[#335CFF]">*</span>
                </label>
                <input
                  id="reminder-datetime"
                  type="datetime-local"
                  required
                  value={remindAt}
                  onChange={(e) => setRemindAt(e.target.value)}
                  className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
                />
              </div>

              {personalFeedback ? (
                <Alert
                  variant={personalFeedback.type === "success" ? "success" : "error"}
                  className="text-xs"
                >
                  {personalFeedback.text}
                </Alert>
              ) : null}

              <Button
                type="submit"
                size="md"
                loading={isPending}
                disabled={!personName.trim()}
                className="w-full rounded-lg"
              >
                {isPending ? "Scheduling..." : "Set Reminder"}
              </Button>
            </form>
          </section>

          {/* B. Pending Connection Reminder Rules */}
          <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">
                  Pending Connection Reminders
                </h3>
                <p className="mt-1 text-xs text-gray-500">
                  Automatically remind you when a new connection stays pending.
                  Reminders cancel automatically if the connection is accepted
                  or declined.
                </p>
              </div>
              <Switch
                checked={pendingEnabled}
                onCheckedChange={setPendingEnabled}
                aria-label="Enable pending connection reminders"
              />
            </div>

            <div className="mt-4 space-y-2">
              <label
                htmlFor="pending-delay-minutes"
                className="text-xs font-medium text-gray-700"
              >
                Delay Before Reminding (minutes)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {[15, 30, 60, 120].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPendingDelayMinutes(preset)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      pendingDelayMinutes === preset
                        ? "border-[#335CFF] bg-blue-50 text-[#335CFF]"
                        : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    {preset} min
                  </button>
                ))}
                <input
                  id="pending-delay-minutes"
                  type="number"
                  min={5}
                  max={10080}
                  value={pendingDelayMinutes}
                  onChange={(e) =>
                    setPendingDelayMinutes(
                      Math.max(5, Math.min(10080, Number(e.target.value) || 30))
                    )
                  }
                  className="h-9 w-24 rounded-lg border border-gray-200 px-2.5 text-xs text-gray-800 focus:border-[#335CFF] focus:outline-none"
                />
              </div>
            </div>

            {pendingFeedback ? (
              <p
                role="status"
                className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
                  pendingFeedback.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-red-200 bg-red-50 text-red-700"
                }`}
              >
                {pendingFeedback.text}
              </p>
            ) : null}

            <button
              type="button"
              disabled={isPending}
              onClick={handleSavePendingPrefs}
              className="mt-4 inline-flex h-9 items-center justify-center rounded-lg border border-gray-200 bg-white px-4 text-xs font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-60"
            >
              Save Pending Reminder Settings
            </button>

            {pendingConnections.length > 0 ? (
              <div className="mt-4 border-t border-gray-100 pt-4">
                <p className="text-xs font-semibold text-gray-800">
                  Current Pending Connections ({pendingConnections.length})
                </p>
                <div className="mt-2 space-y-2">
                  {pendingConnections.slice(0, 6).map((conn) => (
                    <div
                      key={conn.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-gray-100 bg-[#F9FAFB] px-3 py-2 text-xs"
                    >
                      <span className="truncate font-medium text-gray-800">
                        {conn.contactName}
                      </span>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleScheduleForPendingConnection(conn.id)}
                        className="shrink-0 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-[#335CFF] hover:bg-blue-100"
                      >
                        Remind in {pendingDelayMinutes}m
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        </div>

        {/* Right: Scheduled & Delivered Reminders Queue */}
        <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BellRing className="size-4 text-[#335CFF]" />
              <h3 className="text-sm font-semibold text-gray-900">
                Scheduled &amp; Past Reminders
              </h3>
            </div>
            <span className="text-xs text-gray-400">
              {reminders.length} total
            </span>
          </div>

          {reminders.length === 0 ? (
            <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-[#F9FAFB] px-5 py-12 text-center">
              <Clock className="mb-2 size-6 text-gray-400" />
              <p className="text-sm font-medium text-gray-800">
                No reminders scheduled yet
              </p>
              <p className="mt-1 max-w-[260px] text-xs text-gray-500">
                Create a personal meeting reminder on the left, or wait for new
                pending connections to schedule automatically.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {reminders.map((rem) => {
                const badge = REMINDER_STATUS_BADGE[rem.status];
                return (
                  <div
                    key={rem.id}
                    className="rounded-xl border border-gray-100 bg-[#F9FAFB] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-gray-900">
                          {rem.personName}
                        </p>
                        {rem.title ? (
                          <p className="mt-0.5 text-xs text-gray-600">
                            {rem.title}
                          </p>
                        ) : null}
                        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-gray-500">
                          <span>{formatDateTime(rem.remindAt, mounted)}</span>
                          <span>·</span>
                          {rem.reminderType === "ai_commitment" ? (
                            <span className="inline-flex items-center gap-1 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                              <Sparkles className="size-2.5" />
                              <span>
                                AI Commitment
                                {rem.commitmentCategory
                                  ? ` (${rem.commitmentCategory.replace(/_/g, " ")})`
                                  : ""}
                              </span>
                            </span>
                          ) : (
                            <span>
                              {rem.reminderType === "personal"
                                ? "Personal reminder"
                                : "Pending connection"}
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        {rem.status === "scheduled" || rem.status === "sent" ? (
                          <button
                            type="button"
                            aria-label={`Mark reminder for ${rem.personName} completed`}
                            disabled={isPending}
                            onClick={() => handleCompleteReminder(rem.id)}
                            className="inline-flex size-7 items-center justify-center rounded-md text-gray-400 hover:bg-emerald-50 hover:text-emerald-600"
                          >
                            <CheckCircle2 className="size-3.5" />
                          </button>
                        ) : null}
                        {rem.status === "scheduled" ? (
                          <button
                            type="button"
                            aria-label={`Cancel reminder for ${rem.personName}`}
                            disabled={isPending}
                            onClick={() => handleCancelReminder(rem.id)}
                            className="inline-flex size-7 items-center justify-center rounded-md text-gray-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </DashboardToolShell>
  );
}
