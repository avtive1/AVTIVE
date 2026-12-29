"use client";

import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { ChevronDown, Clock, Info, Plus, X } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Switch } from "@/components/ui/switch";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import { useActionFeedback } from "@/hooks/useActionFeedback";
import {
  cancelScheduledJobAction,
  saveFollowUpMessageAction,
} from "../leads.actions";
import {
  FOLLOW_UP_CTA_OPTIONS,
  FOLLOW_UP_PLATFORMS,
  FOLLOW_UP_TEMPLATE_TOKENS,
  formatDelayClock,
  renderFollowUpTemplate,
  splitDelayMinutes,
  type FollowUpConfig,
  type FollowUpPlatform,
  type ProviderAvailability,
  type ScheduledJobSummary,
} from "../leads.types";
import { LeadsWorkspaceShell } from "./LeadsWorkspaceShell";

type FollowUpMessageSectionProps = {
  profile: UserProfileBundle;
  publicProfileUrl: string;
  initialConfig: FollowUpConfig;
  scheduledJobs: ScheduledJobSummary[];
  tablesReady: boolean;
  providers: ProviderAvailability;
};

const JOB_STATUS_STYLES: Record<string, { label: string; className: string }> = {
  pending: {
    label: "Scheduled",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  processing: {
    label: "Sending",
    className: "bg-blue-50 text-blue-700 border-blue-200",
  },
  sent: {
    label: "Accepted by Provider",
    className: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  provider_unconfigured: {
    label: "Awaiting Provider",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  failed: {
    label: "Failed",
    className: "bg-red-50 text-red-700 border-red-200",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-gray-100 text-gray-600 border-gray-200",
  },
};

const subscribeHydration = () => () => { };

function formatScheduledTime(iso: string, useLocalTime: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    ...(useLocalTime ? {} : { timeZone: "UTC" }),
  });
}

/**
 * Follow Up Message editor & live preview matching Avtive.pdf Page 16.
 */
export function FollowUpMessageSection({
  profile,
  publicProfileUrl,
  initialConfig,
  scheduledJobs: initialJobs,
  tablesReady,
  providers,
}: FollowUpMessageSectionProps) {
  const [saved, setSaved] = useState(initialConfig);
  const [enabled, setEnabled] = useState(initialConfig.messageEnabled);
  const [platform, setPlatform] = useState<FollowUpPlatform>(
    initialConfig.messagePlatform
  );
  const [fromHeader, setFromHeader] = useState(initialConfig.messageFromHeader);
  const [messageBody, setMessageBody] = useState(initialConfig.messageBody);
  const [cta, setCta] = useState(initialConfig.messageCta);
  const [delayMinutes, setDelayMinutes] = useState(
    initialConfig.messageDelayMinutes
  );
  const [extraFields, setExtraFields] = useState<string[]>(
    initialConfig.messageExtraFields
  );
  const [delayOpen, setDelayOpen] = useState(true);
  const [tokenPickerOpen, setTokenPickerOpen] = useState(false);
  const [scheduledOpen, setScheduledOpen] = useState(true);
  const [jobs, setJobs] = useState(
    initialJobs.filter((job) => job.jobType === "follow_up_message")
  );
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const mounted = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false
  );
  const formSignature = useMemo(
    () =>
      JSON.stringify({
        enabled,
        platform,
        fromHeader,
        messageBody,
        cta,
        delayMinutes,
        extraFields,
      }),
    [enabled, platform, fromHeader, messageBody, cta, delayMinutes, extraFields]
  );
  const saveFeedback = useActionFeedback(formSignature);
  const [isCancelPending, startCancelTransition] = useTransition();
  const isPending = saveFeedback.isPending || isCancelPending;

  const [prevInitialConfig, setPrevInitialConfig] = useState(initialConfig);
  if (prevInitialConfig !== initialConfig) {
    setPrevInitialConfig(initialConfig);
    setSaved(initialConfig);
    setEnabled(initialConfig.messageEnabled);
    setPlatform(initialConfig.messagePlatform);
    setFromHeader(initialConfig.messageFromHeader);
    setMessageBody(initialConfig.messageBody);
    setCta(initialConfig.messageCta);
    setDelayMinutes(initialConfig.messageDelayMinutes);
    setExtraFields(initialConfig.messageExtraFields);
  }

  const [prevInitialJobs, setPrevInitialJobs] = useState(initialJobs);
  if (prevInitialJobs !== initialJobs) {
    setPrevInitialJobs(initialJobs);
    setJobs(initialJobs.filter((job) => job.jobType === "follow_up_message"));
  }

  const { hours, minutes } = splitDelayMinutes(delayMinutes);

  const handleHoursChange = (nextHours: number) => {
    const safeHours = Math.max(0, Math.min(720, Number.isNaN(nextHours) ? 0 : nextHours));
    setDelayMinutes(Math.min(43200, safeHours * 60 + minutes));
  };

  const handleMinutesChange = (nextMins: number) => {
    const safeMins = Math.max(0, Math.min(59, Number.isNaN(nextMins) ? 0 : nextMins));
    setDelayMinutes(Math.min(43200, hours * 60 + safeMins));
  };

  const insertToken = (token: string) => {
    const addition = messageBody.endsWith(" ") || !messageBody ? token : ` ${token}`;
    if (messageBody.length + addition.length <= 200) {
      setMessageBody((prev) => `${prev}${addition}`);
      if (!extraFields.includes(token)) {
        setExtraFields((prev) => [...prev, token]);
      }
    }
    setTokenPickerOpen(false);
  };

  const handleDiscard = () => {
    saveFeedback.reset();
    setEnabled(saved.messageEnabled);
    setPlatform(saved.messagePlatform);
    setFromHeader(saved.messageFromHeader);
    setMessageBody(saved.messageBody);
    setCta(saved.messageCta);
    setDelayMinutes(saved.messageDelayMinutes);
    setExtraFields(saved.messageExtraFields);
    setFeedback(null);
  };

  const handleSave = async () => {
    if (saveFeedback.isPending) return;
    setFeedback(null);
    saveFeedback.start();
    try {
      const nextFromHeader = fromHeader.trim() || profile.card.name;
      const result = await saveFollowUpMessageAction({
        messageEnabled: enabled,
        messagePlatform: platform,
        messageFromHeader: nextFromHeader,
        messageBody,
        messageCta: cta,
        messageDelayMinutes: delayMinutes,
        messageExtraFields: extraFields,
      });

      if (result.ok) {
        setSaved((prev) => ({
          ...prev,
          messageEnabled: enabled,
          messagePlatform: platform,
          messageFromHeader: nextFromHeader,
          messageBody,
          messageCta: cta,
          messageDelayMinutes: delayMinutes,
          messageExtraFields: extraFields,
        }));
        saveFeedback.succeed(
          JSON.stringify({
            enabled,
            platform,
            fromHeader,
            messageBody,
            cta,
            delayMinutes,
            extraFields,
          })
        );
        setFeedback({ type: "success", text: result.message });
      } else {
        saveFeedback.fail();
        setFeedback({ type: "error", text: result.message });
      }
    } catch {
      saveFeedback.fail();
      setFeedback({
        type: "error",
        text: "Could not save follow-up message settings. Please try again.",
      });
    }
  };

  const handleCancelJob = (jobId: string) => {
    setFeedback(null);
    startCancelTransition(async () => {
      try {
        const result = await cancelScheduledJobAction(jobId);
        if (result.ok) {
          setJobs((prev) =>
            prev.map((job) =>
              job.id === jobId ? { ...job, status: "cancelled" } : job
            )
          );
          setFeedback({ type: "success", text: result.message });
        } else {
          setFeedback({ type: "error", text: result.message });
        }
      } catch {
        setFeedback({
          type: "error",
          text: "Could not cancel scheduled follow-up. Please try again.",
        });
      }
    });
  };

  const renderedPreview = renderFollowUpTemplate(
    messageBody ||
    "Hi {{owner_name}} and {{lead_name}}, You both connected via Avtive.",
    {
      ownerName: profile.card.name,
      leadName: "New Connection",
      leadEmail: "connection@example.com",
      ownerTitle: profile.card.title,
      profileUrl: publicProfileUrl,
    }
  );

  const previewSlot = (
    <>
      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
        <div className="border-b border-gray-100 pb-3">
          <p className="text-[11px] font-medium text-gray-400">From</p>
          <p className="mt-1 text-sm font-semibold tracking-wide text-gray-900 uppercase">
            {fromHeader.trim() || profile.card.name}
          </p>
        </div>

        <div className="pt-4">
          <p className="text-[11px] font-medium text-gray-400">Message</p>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-gray-800">
            {renderedPreview}
          </p>

          <div className="mt-5 flex items-center justify-between gap-2">
            <span className="inline-flex h-9 items-center justify-center rounded-lg bg-[#335CFF] px-4 text-xs font-medium text-white">
              {cta || "Send Message"}
            </span>
            <span className="text-[11px] font-medium text-gray-400 capitalize">
              via {platform}
            </span>
          </div>
        </div>
      </div>

      {/* Scheduled Follow Up Message Card (PDF Page 16 bottom-right) */}
      <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
        <button
          type="button"
          onClick={() => setScheduledOpen((prev) => !prev)}
          className="flex w-full items-center justify-between text-left"
        >
          <span className="text-sm font-semibold text-gray-900">
            Scheduled Follow Up Message
          </span>
          <ChevronDown
            className={`size-4 text-gray-400 transition-transform ${scheduledOpen ? "rotate-180" : ""
              }`}
          />
        </button>

        {scheduledOpen ? (
          <div className="mt-3 space-y-2">
            {jobs.length === 0 ? (
              <p className="rounded-lg bg-[#F9FAFB] px-3 py-2.5 text-xs text-gray-500">
                No follow-up messages scheduled yet. New leads captured while
                enabled will appear here.
              </p>
            ) : (
              jobs.slice(0, 5).map((job) => {
                const badge =
                  JOB_STATUS_STYLES[job.status] ?? JOB_STATUS_STYLES.pending;
                return (
                  <div
                    key={job.id}
                    className="rounded-lg border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5 font-medium text-emerald-900">
                        <Clock className="size-3.5 shrink-0 text-emerald-600" />
                        <span className="truncate">{job.recipientLabel}</span>
                      </div>
                      <span className="shrink-0 font-medium text-emerald-800">
                        {formatScheduledTime(job.scheduledFor, mounted)}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-medium ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      {job.status === "pending" ? (
                        <button
                          type="button"
                          onClick={() => handleCancelJob(job.id)}
                          disabled={isPending}
                          className="text-[11px] font-medium text-gray-500 hover:text-red-600"
                        >
                          Cancel
                        </button>
                      ) : null}
                    </div>
                    {job.lastError ? (
                      <p className="mt-1 text-[11px] text-amber-800">
                        {job.lastError}
                      </p>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        ) : null}
      </div>
    </>
  );

  return (
    <LeadsWorkspaceShell
      activeSection="follow-up"
      profile={profile}
      tablesReady={tablesReady}
      previewSlot={previewSlot}
    >
      <div className="space-y-5">
        {/* Header Toggle Row */}
        <div className="flex items-start gap-3 border-b border-gray-100 pb-4">
          <Switch
            checked={enabled}
            onCheckedChange={setEnabled}
            disabled
            aria-disabled="true"
            aria-label="Enable Follow Up Message Templates"
            className="mt-0.5"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-sm font-semibold text-gray-900">
                Follow Up Message Templates
              </h1>
              <span className="rounded-full border border-gray-200 bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-500">
                Coming Soon
              </span>
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-gray-500">
              Prepare reusable post-meeting follow-up message drafts. Automated
              sending is coming soon.
            </p>
          </div>
        </div>

        {/* Honest V1 Channel Scope Banner */}
        <div className="flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900">
          <Info className="mt-0.5 size-4 shrink-0 text-[#335CFF]" />
          <p>
            <strong>Email is the automated follow-up channel in Avtive V1.</strong>{" "}
            WhatsApp, SMS, and LinkedIn templates are saved for reference and
            manual follow-up only and are not sent automatically in V1
            {providers.emailConfigured
              ? " — automated Email Follow-Up is ready under Follow Up Email."
              : " — configure your email provider under Follow Up Email for automated sending."}
          </p>
        </div>

        {/* Platform */}
        <div className="space-y-1.5">
          <label
            htmlFor="followup-platform"
            className="text-xs font-medium text-gray-700"
          >
            Platform <span className="text-[#335CFF]">*</span>
          </label>
          <select
            id="followup-platform"
            value={platform}
            onChange={(event) => {
              const next = event.target.value as FollowUpPlatform;
              setPlatform(next);
              const meta = FOLLOW_UP_PLATFORMS.find((p) => p.id === next);
              if (meta) setCta(meta.defaultCta);
            }}
            className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3.5 text-sm text-gray-800 focus:border-[#335CFF] focus:ring-3 focus:ring-[#335CFF]/20 focus:outline-none"
          >
            {FOLLOW_UP_PLATFORMS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        {/* From Header */}
        <div className="space-y-1.5">
          <label
            htmlFor="followup-from-header"
            className="text-xs font-medium text-gray-700"
          >
            From Header <span className="text-[#335CFF]">*</span>
          </label>
          <input
            id="followup-from-header"
            type="text"
            value={fromHeader}
            maxLength={80}
            onChange={(event) => setFromHeader(event.target.value)}
            placeholder={profile.card.name}
            className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3.5 text-sm text-gray-800 focus:border-[#335CFF] focus:ring-3 focus:ring-[#335CFF]/20 focus:outline-none"
          />
        </div>

        {/* Message Body with 0/200 counter */}
        <div className="space-y-1.5">
          <label
            htmlFor="followup-message-body"
            className="text-xs font-medium text-gray-700"
          >
            Message
          </label>
          <div className="relative">
            <textarea
              id="followup-message-body"
              rows={4}
              maxLength={200}
              value={messageBody}
              onChange={(event) => setMessageBody(event.target.value)}
              placeholder="Write your message"
              className="w-full resize-none rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 pb-6 text-sm text-gray-800 focus:border-[#335CFF] focus:ring-3 focus:ring-[#335CFF]/20 focus:outline-none"
            />
            <span className="pointer-events-none absolute right-3 bottom-2 text-[11px] text-gray-400">
              {messageBody.length}/200
            </span>
          </div>
        </div>

        {/* Call to action */}
        <div className="space-y-1.5">
          <label
            htmlFor="followup-cta"
            className="text-xs font-medium text-gray-700"
          >
            Call to action <span className="text-[#335CFF]">*</span>
          </label>
          <select
            id="followup-cta"
            value={cta}
            onChange={(event) => setCta(event.target.value)}
            className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3.5 text-sm text-gray-800 focus:border-[#335CFF] focus:ring-3 focus:ring-[#335CFF]/20 focus:outline-none"
          >
            {!FOLLOW_UP_CTA_OPTIONS.includes(
              cta as (typeof FOLLOW_UP_CTA_OPTIONS)[number]
            ) && cta ? (
              <option value={cta}>{cta}</option>
            ) : null}
            {FOLLOW_UP_CTA_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>

        {/* Schedule Follow Up Delay Card (PDF Page 16) */}
        <div className="rounded-xl border border-gray-200 p-3.5">
          <button
            type="button"
            onClick={() => setDelayOpen((prev) => !prev)}
            className="flex w-full items-center justify-between text-left"
          >
            <div>
              <p className="text-xs font-semibold text-gray-900">
                Schedule Follow Up Delay
              </p>
              <p className="text-[11px] text-gray-500">
                Delay after a new connection is captured
              </p>
            </div>
            <ChevronDown
              className={`size-4 text-gray-400 transition-transform ${delayOpen ? "rotate-180" : ""
                }`}
            />
          </button>

          {delayOpen ? (
            <div className="mt-3 space-y-2.5">
              <div className="flex items-center justify-between rounded-lg bg-[#F9FAFB] px-3 py-2 text-xs text-gray-600">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="size-3.5 text-gray-400" />
                  <span>Hours : Minutes</span>
                </span>
                <span className="font-mono font-semibold text-gray-800">
                  {formatDelayClock(delayMinutes)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="msg-delay-hours"
                    className="text-[11px] text-gray-500"
                  >
                    Hours
                  </label>
                  <input
                    id="msg-delay-hours"
                    type="number"
                    min={0}
                    max={720}
                    value={hours}
                    onChange={(event) =>
                      handleHoursChange(Number(event.target.value))
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-gray-200 px-2.5 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="msg-delay-minutes"
                    className="text-[11px] text-gray-500"
                  >
                    Minutes
                  </label>
                  <input
                    id="msg-delay-minutes"
                    type="number"
                    min={0}
                    max={59}
                    value={minutes}
                    onChange={(event) =>
                      handleMinutesChange(Number(event.target.value))
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-gray-200 px-2.5 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* + Add Field (Template Tokens) */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setTokenPickerOpen((prev) => !prev)}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#EEF2FF] text-xs font-semibold text-[#335CFF] transition-colors hover:bg-[#E0E7FF]"
          >
            <Plus className="size-3.5" />
            <span>Add Field</span>
          </button>

          {tokenPickerOpen ? (
            <div className="rounded-xl border border-gray-200 bg-white p-3 shadow-xs">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-medium text-gray-700">
                  Insert dynamic lead field
                </p>
                <button
                  type="button"
                  aria-label="Close field picker"
                  onClick={() => setTokenPickerOpen(false)}
                  className="text-gray-400 hover:text-gray-700"
                >
                  <X className="size-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {FOLLOW_UP_TEMPLATE_TOKENS.map((item) => (
                  <button
                    key={item.token}
                    type="button"
                    onClick={() => insertToken(item.token)}
                    className="rounded-md border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-xs font-medium text-[#335CFF] hover:bg-blue-100"
                  >
                    + {item.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {feedback ? (
          <Alert variant={feedback.type === "success" ? "success" : "error"}>
            {feedback.text}
          </Alert>
        ) : null}

        {/* Cancel / Update Actions */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            disabled
            aria-disabled="true"
            onClick={handleDiscard}
            className="inline-flex h-11 cursor-not-allowed items-center justify-center rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-400 opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled
            aria-disabled="true"
            onClick={() => void handleSave()}
            className="inline-flex h-11 cursor-not-allowed items-center justify-center rounded-xl bg-[#335CFF] text-sm font-semibold text-white opacity-50"
          >
            {saveFeedback.getLabel({
              idle: "Update (Coming Soon)",
              pending: "Updating...",
              saved: "Updated ✓",
              error: "Try Again",
            })}
          </button>
        </div>
      </div>
    </LeadsWorkspaceShell>
  );
}
