"use client";

import { useMemo, useState } from "react";
import { Bell, Mail, Save } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Switch } from "@/components/ui/switch";
import { DashboardToolShell } from "@/features/dashboard/components/DashboardToolShell";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import { useActionFeedback } from "@/hooks/useActionFeedback";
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
  const prefsSignature = useMemo(() => JSON.stringify(prefs), [prefs]);
  const saveFeedback = useActionFeedback(prefsSignature);
  const isPending = saveFeedback.isPending;

  const handleSave = async () => {
    if (isPending) return;
    setFeedback(null);
    saveFeedback.start();
    try {
      const res = await saveNotificationPreferencesAction(prefs);
      setFeedback({
        type: res.ok ? "success" : "error",
        text: res.message,
      });
      if (res.ok) {
        saveFeedback.succeed(prefsSignature);
      } else {
        saveFeedback.fail();
      }
    } catch {
      setFeedback({
        type: "error",
        text: "Could not save notification preferences. Please try again.",
      });
      saveFeedback.fail();
    }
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
          <Alert variant="warning">
            Notification preferences require applying the latest V1 database migration.
          </Alert>
        ) : null}

        {!emailProviderConfigured ? (
          <Alert variant="info">
            <strong>Email delivery status:</strong> Your preferences are saved
            persistently, while live transactional email dispatch requires{" "}
            <code>RESEND_API_KEY</code> and <code>EMAIL_FROM</code> on the server.
          </Alert>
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
            <Alert variant={feedback.type === "success" ? "success" : "error"}>
              {feedback.text}
            </Alert>
          ) : null}

          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={isPending}
              onClick={handleSave}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#335CFF] px-5 text-xs font-semibold text-white hover:bg-[#294EE0] disabled:opacity-50"
            >
              <Save className="size-3.5" />
              <span>
                {saveFeedback.getLabel({
                  idle: "Save Preferences",
                  pending: "Saving...",
                  saved: "Saved ✓",
                  error: "Try Again",
                })}
              </span>
            </button>
          </div>
        </section>
      </div>
    </DashboardToolShell>
  );
}
