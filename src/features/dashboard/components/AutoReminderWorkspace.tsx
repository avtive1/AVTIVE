"use client";

import { useState, useTransition } from "react";
import { BellRing, CalendarClock, Clock, Info, Trash2 } from "lucide-react";
import { schedulePendingReminderAction } from "@/features/leads/leads.actions";
import type { ConnectionRecord } from "@/features/leads/leads.types";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import {
  cancelReminderAction,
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
};

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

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
  const [reminders, setReminders] = useState<ReminderRecord[]>(initialReminders);
  const [personName, setPersonName] = useState("");
  const [title, setTitle] = useState("");
  const [remindAt, setRemindAt] = useState(defaultFutureDatetimeLocal);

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

  const handleCreatePersonal = (event: React.FormEvent) => {
    event.preventDefault();
    setPersonalFeedback(null);

    startTransition(async () => {
      const result = await createPersonalReminderAction({
        personName,
        title,
        remindAt,
      });
      if (result.ok && result.id) {
        setReminders((prev) => [
          {
            id: result.id!,
            reminderType: "personal",
            connectionId: null,
            personName: personName.trim(),
            title: title.trim() || `Meeting with ${personName.trim()}`,
            remindAt: new Date(remindAt).toISOString(),
            status: "scheduled",
            errorMessage: null,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ]);
        setPersonName("");
        setTitle("");
        setPersonalFeedback({ type: "success", text: result.message });
      } else {
        setPersonalFeedback({ type: "error", text: result.message });
      }
    });
  };

  const handleCancelReminder = (reminderId: string) => {
    startTransition(async () => {
      const result = await cancelReminderAction(reminderId);
      if (result.ok) {
        setReminders((prev) =>
          prev.map((r) =>
            r.id === reminderId ? { ...r, status: "cancelled" } : r
          )
        );
      }
    });
  };

  const handleSavePendingPrefs = () => {
    setPendingFeedback(null);
    startTransition(async () => {
      const result = await savePendingReminderPreferencesAction({
        enabled: pendingEnabled,
        delayMinutes: pendingDelayMinutes,
      });
      setPendingFeedback({
        type: result.ok ? "success" : "error",
        text: result.message,
      });
    });
  };

  const handleScheduleForPendingConnection = (connectionId: string) => {
    setPendingFeedback(null);
    startTransition(async () => {
      const result = await schedulePendingReminderAction({
        connectionId,
        delayMinutes: pendingDelayMinutes,
      });
      setPendingFeedback({
        type: result.ok ? "success" : "error",
        text: result.message,
      });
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
        <div
          role="status"
          className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          Stage 4 SQL migration (
          <code>20261210093507_individual_leads_connections_scheduler.sql</code>)
          is awaiting remote push approval before reminders can persist to Supabase.
        </div>
      ) : null}

      {!cronConfigured ? (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
          <Info className="mt-0.5 size-4 shrink-0 text-[#335CFF]" />
          <p>
            <strong>Background scheduler configuration:</strong> Reminders save
            persistently in Supabase (independent of your browser tab staying
            open). To fire due reminders automatically on a schedule, configure{" "}
            <code>CRON_SECRET</code> and <code>SUPABASE_SECRET_KEY</code> and
            trigger <code>/api/cron/process-jobs</code> every 1–5 minutes via
            Vercel Cron or Supabase <code>pg_cron</code>.
          </p>
        </div>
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
                <p
                  role="status"
                  className={`rounded-lg border px-3 py-2 text-xs ${
                    personalFeedback.type === "success"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-red-200 bg-red-50 text-red-700"
                  }`}
                >
                  {personalFeedback.text}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={isPending || !personName.trim()}
                className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#335CFF] text-sm font-medium text-white hover:bg-[#294EE0] disabled:opacity-60"
              >
                {isPending ? "Scheduling..." : "Set Reminder"}
              </button>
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
              <button
                type="button"
                role="switch"
                aria-checked={pendingEnabled}
                aria-label="Enable pending connection reminders"
                onClick={() => setPendingEnabled((prev) => !prev)}
                className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                  pendingEnabled ? "bg-[#335CFF]" : "bg-gray-300"
                }`}
              >
                <span
                  className={`size-4 rounded-full bg-white shadow-xs transition-transform ${
                    pendingEnabled ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </button>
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
                        <p className="mt-1 text-[11px] text-gray-500">
                          {formatDateTime(rem.remindAt)} ·{" "}
                          {rem.reminderType === "personal"
                            ? "Personal reminder"
                            : "Pending connection"}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                        >
                          {badge.label}
                        </span>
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
