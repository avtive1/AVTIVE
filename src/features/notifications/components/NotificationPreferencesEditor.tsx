"use client";

import { useState, useTransition } from "react";
import { Bell, Info, Mail, Save } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { DashboardToolShell } from "@/features/dashboard/components/DashboardToolShell";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import { saveNotificationPreferencesAction } from "../notifications.actions";
import type { NotificationPreferencesState } from "../notifications.queries";

type NotificationPreferencesEditorProps = {
  profile: UserProfileBundle;
  initialPreferences: NotificationPreferencesState;
  emailProviderConfigured: boolean;
  tablesReady: boolean;
};

export function NotificationPreferencesEditor({
  profile,
  initialPreferences,
  emailProviderConfigured,
  tablesReady,
}: NotificationPreferencesEditorProps) {
  const [prefs, setPrefs] =
    useState<NotificationPreferencesState>(initialPreferences);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSave = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await saveNotificationPreferencesAction(prefs);
      setFeedback({
        type: res.ok ? "success" : "error",
        text: res.message,
      });
    });
  };

  return (
    <DashboardToolShell
      profile={profile}
      notifications={profile.notifications ?? []}
      title="Notification Preferences"
      subtitle="Independently control In-App and Email notifications for Workspace and Networking events."
      badge={emailProviderConfigured ? "In-App & Email Ready" : "In-App Active"}
      activeNav="settings"
    >
      <div className="max-w-3xl space-y-5">
        {!tablesReady ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            Notification preferences require applying the latest V1 database migration.
          </div>
        ) : null}

        {!emailProviderConfigured ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/70 p-4 text-xs text-blue-950">
            <Info className="mt-0.5 size-4 shrink-0 text-[#335CFF]" />
            <p>
              <strong>Email delivery status:</strong> Your preferences are saved
              persistently, while live transactional email dispatch requires{" "}
              <code>RESEND_API_KEY</code> and <code>EMAIL_FROM</code> on the server.
            </p>
          </div>
        ) : null}

        <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6">
          <h3 className="text-sm font-semibold text-gray-900">
            Master Channels
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-[#F9FAFB] p-4">
              <div className="flex items-center gap-2.5">
                <Bell className="size-4 text-[#335CFF]" />
                <div>
                  <p className="text-xs font-semibold text-gray-900">
                    In-App Notifications
                  </p>
                  <p className="text-[11px] text-gray-500">
                    Header bell alerts and live workspace updates
                  </p>
                </div>
              </div>
              <Switch
                checked={prefs.inAppEnabled}
                onCheckedChange={(v) =>
                  setPrefs((p) => ({ ...p, inAppEnabled: v }))
                }
                aria-label="Enable In-App Notifications"
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-[#F9FAFB] p-4">
              <div className="flex items-center gap-2.5">
                <Mail className="size-4 text-[#335CFF]" />
                <div>
                  <p className="text-xs font-semibold text-gray-900">
                    Email Notifications
                  </p>
                  <p className="text-[11px] text-gray-500">
                    Delivered to {profile.authEmail}
                  </p>
                </div>
              </div>
              <Switch
                checked={prefs.emailEnabled}
                onCheckedChange={(v) =>
                  setPrefs((p) => ({ ...p, emailEnabled: v }))
                }
                aria-label="Enable Email Notifications"
              />
            </div>
          </div>

          <div className="space-y-3 border-t border-gray-100 pt-4">
            <h3 className="text-sm font-semibold text-gray-900">
              Event Categories
            </h3>

            <div className="rounded-xl border border-gray-200 p-4">
              <p className="text-xs font-semibold text-gray-900">
                Workspace Events
              </p>
              <p className="mt-0.5 text-[11px] text-gray-500">
                Invitations, member joins, role/permission updates, removals,
                ownership transfer, deactivation, reactivation, and deletion/recovery.
              </p>
              <div className="mt-3 flex flex-wrap gap-6">
                <label className="inline-flex items-center gap-2 text-xs text-gray-700">
                  <Switch
                    checked={prefs.workspaceEventsInApp}
                    disabled={!prefs.inAppEnabled}
                    onCheckedChange={(v) =>
                      setPrefs((p) => ({ ...p, workspaceEventsInApp: v }))
                    }
                    aria-label="Workspace events in-app"
                  />
                  <span>In-App</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-gray-700">
                  <Switch
                    checked={prefs.workspaceEventsEmail}
                    disabled={!prefs.emailEnabled}
                    onCheckedChange={(v) =>
                      setPrefs((p) => ({ ...p, workspaceEventsEmail: v }))
                    }
                    aria-label="Workspace events email"
                  />
                  <span>Email</span>
                </label>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <p className="text-xs font-semibold text-gray-900">
                Networking &amp; Account Events
              </p>
              <p className="mt-0.5 text-[11px] text-gray-500">
                New connections, contact updates, AI commitment reminders,
                recommendations received, verification updates, and data exports.
              </p>
              <div className="mt-3 flex flex-wrap gap-6">
                <label className="inline-flex items-center gap-2 text-xs text-gray-700">
                  <Switch
                    checked={prefs.networkingEventsInApp}
                    disabled={!prefs.inAppEnabled}
                    onCheckedChange={(v) =>
                      setPrefs((p) => ({ ...p, networkingEventsInApp: v }))
                    }
                    aria-label="Networking events in-app"
                  />
                  <span>In-App</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-gray-700">
                  <Switch
                    checked={prefs.networkingEventsEmail}
                    disabled={!prefs.emailEnabled}
                    onCheckedChange={(v) =>
                      setPrefs((p) => ({ ...p, networkingEventsEmail: v }))
                    }
                    aria-label="Networking events email"
                  />
                  <span>Email</span>
                </label>
              </div>
            </div>
          </div>

          {feedback ? (
            <p
              role="status"
              className={`rounded-lg border px-3 py-2 text-xs ${
                feedback.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              {feedback.text}
            </p>
          ) : null}

          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={isPending}
              onClick={handleSave}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#335CFF] px-5 text-xs font-semibold text-white hover:bg-[#294EE0] disabled:opacity-50"
            >
              <Save className="size-3.5" />
              <span>{isPending ? "Saving..." : "Save Preferences"}</span>
            </button>
          </div>
        </section>
      </div>
    </DashboardToolShell>
  );
}
