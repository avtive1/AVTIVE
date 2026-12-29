"use client";

import { useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { ChevronDown, Clock, Info, Paperclip, Plus, Trash2, Upload, X } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Switch } from "@/components/ui/switch";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import { useActionFeedback } from "@/hooks/useActionFeedback";
import {
  cancelScheduledJobAction,
  saveFollowUpEmailAction,
} from "../leads.actions";
import {
  FOLLOW_UP_TEMPLATE_TOKENS,
  formatDelayClock,
  renderFollowUpTemplate,
  splitDelayMinutes,
  type FollowUpAttachment,
  type FollowUpConfig,
  type ProviderAvailability,
  type ScheduledJobSummary,
} from "../leads.types";
import { LeadsWorkspaceShell } from "./LeadsWorkspaceShell";

type FollowUpEmailSectionProps = {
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

const subscribeHydration = () => () => {};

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
 * Follow Up Email editor & live preview matching Avtive.pdf Page 53.
 */
export function FollowUpEmailSection({
  profile,
  publicProfileUrl,
  initialConfig,
  scheduledJobs: initialJobs,
  tablesReady,
  providers,
}: FollowUpEmailSectionProps) {
  const [saved, setSaved] = useState(initialConfig);
  const [enabled, setEnabled] = useState(initialConfig.emailEnabled);
  const [emailTo, setEmailTo] = useState(initialConfig.emailTo);
  const [emailCc, setEmailCc] = useState(initialConfig.emailCc);
  const [subject, setSubject] = useState(initialConfig.emailSubject);
  const [body, setBody] = useState(initialConfig.emailBody);
  const [delayMinutes, setDelayMinutes] = useState(
    initialConfig.emailDelayMinutes
  );
  const [extraFields, setExtraFields] = useState<string[]>(
    initialConfig.emailExtraFields
  );
  const [attachments, setAttachments] = useState<FollowUpAttachment[]>(
    initialConfig.emailAttachments ?? []
  );
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [attachmentUploaded, setAttachmentUploaded] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [delayOpen, setDelayOpen] = useState(true);
  const [tokenPickerOpen, setTokenPickerOpen] = useState(false);
  const [scheduledOpen, setScheduledOpen] = useState(true);
  const [jobs, setJobs] = useState(
    initialJobs.filter((job) => job.jobType === "follow_up_email")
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
        emailTo,
        emailCc,
        subject,
        body,
        delayMinutes,
        extraFields,
        attachments,
      }),
    [enabled, emailTo, emailCc, subject, body, delayMinutes, extraFields, attachments]
  );
  const saveFeedback = useActionFeedback(formSignature);
  const [isCancelPending, startCancelTransition] = useTransition();
  const isPending = saveFeedback.isPending || isCancelPending;

  const [prevInitialConfig, setPrevInitialConfig] = useState(initialConfig);
  if (prevInitialConfig !== initialConfig) {
    setPrevInitialConfig(initialConfig);
    setSaved(initialConfig);
    setEnabled(initialConfig.emailEnabled);
    setEmailTo(initialConfig.emailTo);
    setEmailCc(initialConfig.emailCc);
    setSubject(initialConfig.emailSubject);
    setBody(initialConfig.emailBody);
    setDelayMinutes(initialConfig.emailDelayMinutes);
    setExtraFields(initialConfig.emailExtraFields);
    setAttachments(initialConfig.emailAttachments ?? []);
  }

  const [prevInitialJobs, setPrevInitialJobs] = useState(initialJobs);
  if (prevInitialJobs !== initialJobs) {
    setPrevInitialJobs(initialJobs);
    setJobs(initialJobs.filter((job) => job.jobType === "follow_up_email"));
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
    const addition = body.endsWith(" ") || !body ? token : ` ${token}`;
    if (body.length + addition.length <= 200) {
      setBody((prev) => `${prev}${addition}`);
      if (!extraFields.includes(token)) {
        setExtraFields((prev) => [...prev, token]);
      }
    }
    setTokenPickerOpen(false);
  };

  const handleDiscard = () => {
    saveFeedback.reset();
    setAttachmentUploaded(false);
    setEnabled(saved.emailEnabled);
    setEmailTo(saved.emailTo);
    setEmailCc(saved.emailCc);
    setSubject(saved.emailSubject);
    setBody(saved.emailBody);
    setDelayMinutes(saved.emailDelayMinutes);
    setExtraFields(saved.emailExtraFields);
    setAttachments(saved.emailAttachments ?? []);
    setFeedback(null);
  };

  const handleUploadAttachment = async (file: File) => {
    if (attachments.length >= 5) {
      setFeedback({
        type: "error",
        text: "You can attach up to 5 files to a follow-up email template.",
      });
      return;
    }
    setUploadingAttachment(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/leads/attachments", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        attachment?: FollowUpAttachment;
      };
      if (!res.ok || !data.ok || !data.attachment) {
        setFeedback({
          type: "error",
          text: data.error || "Unable to upload attachment.",
        });
        return;
      }
      setAttachments((prev) => [...prev, data.attachment!]);
      setAttachmentUploaded(true);
      setFeedback({
        type: "success",
        text: `Attached ${data.attachment.name}. Click Update to save this template.`,
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Attachment upload failed. Please check your connection and try again.",
      });
    } finally {
      setUploadingAttachment(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleRemoveAttachment = (path: string) => {
    setAttachments((prev) => prev.filter((item) => item.path !== path));
    void fetch(`/api/leads/attachments?path=${encodeURIComponent(path)}`, {
      method: "DELETE",
    }).catch(() => {});
  };

  const handleSave = async () => {
    if (saveFeedback.isPending) return;
    setFeedback(null);
    saveFeedback.start();
    try {
      const result = await saveFollowUpEmailAction({
        emailEnabled: enabled,
        emailTo: emailTo.trim(),
        emailCc: emailCc.trim(),
        emailSubject: subject.trim(),
        emailBody: body,
        emailDelayMinutes: delayMinutes,
        emailExtraFields: extraFields,
        emailAttachments: attachments,
      });

      if (result.ok) {
        setSaved((prev) => ({
          ...prev,
          emailEnabled: enabled,
          emailTo: emailTo.trim(),
          emailCc: emailCc.trim(),
          emailSubject: subject.trim(),
          emailBody: body,
          emailDelayMinutes: delayMinutes,
          emailExtraFields: extraFields,
          emailAttachments: attachments,
        }));
        setAttachmentUploaded(false);
        saveFeedback.succeed(
          JSON.stringify({
            enabled,
            emailTo,
            emailCc,
            subject,
            body,
            delayMinutes,
            extraFields,
            attachments,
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
        text: "Could not save follow-up email settings. Please try again.",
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

  const templateVars = {
    ownerName: profile.card.name,
    leadName: "New Connection",
    leadEmail: "connection@example.com",
    ownerTitle: profile.card.title,
    profileUrl: publicProfileUrl,
  };

  const renderedSubject = renderFollowUpTemplate(
    subject || "{{owner_name}} <> {{lead_name}}",
    templateVars
  );
  const renderedBody = renderFollowUpTemplate(
    body || "Hi {{owner_name}} and {{lead_name}}, You both connected via Avtive.",
    templateVars
  );

  const previewSlot = (
    <>
      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
        <div className="border-b border-gray-100 pb-3">
          <p className="text-[11px] font-medium text-gray-400">From</p>
          <p className="mt-1 text-sm font-semibold tracking-wide text-gray-900 uppercase">
            {profile.card.name}
          </p>
        </div>

        <div className="border-b border-gray-100 py-3">
          <p className="text-[11px] font-medium text-gray-400">Subject</p>
          <p className="mt-1 text-sm font-semibold text-gray-900">
            {renderedSubject}
          </p>
        </div>

        <div className="pt-3.5">
          <p className="text-[11px] font-medium text-gray-400">Message</p>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-gray-800">
            {renderedBody}
          </p>

          {attachments.length > 0 ? (
            <div className="mt-3 space-y-1.5 border-t border-gray-100 pt-3">
              <p className="text-[11px] font-medium text-gray-400">
                Attachments ({attachments.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {attachments.map((file) => (
                  <span
                    key={file.path}
                    className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-gray-50 px-2 py-1 text-[11px] text-gray-700"
                  >
                    <Paperclip className="size-3 text-gray-400" />
                    <span className="max-w-[160px] truncate">{file.name}</span>
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          <div className="mt-5">
            <span className="inline-flex h-9 items-center justify-center rounded-lg bg-[#335CFF] px-4 text-xs font-medium text-white">
              Send Email
            </span>
          </div>
        </div>
      </div>

      {/* Scheduled Follow Up Email Card (PDF Page 53 bottom-right) */}
      <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
        <button
          type="button"
          onClick={() => setScheduledOpen((prev) => !prev)}
          className="flex w-full items-center justify-between text-left"
        >
          <span className="text-sm font-semibold text-gray-900">
            Scheduled Follow Up Email
          </span>
          <ChevronDown
            className={`size-4 text-gray-400 transition-transform ${
              scheduledOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {scheduledOpen ? (
          <div className="mt-3 space-y-2">
            {jobs.length === 0 ? (
              <p className="rounded-lg bg-[#F9FAFB] px-3 py-2.5 text-xs text-gray-500">
                No follow-up emails scheduled yet. Captured leads with email
                addresses will queue here automatically.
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
      activeSection="follow-up-email"
      profile={profile}
      tablesReady={tablesReady}
      previewSlot={previewSlot}
    >
      <div className="space-y-5">
        <div className="flex items-start gap-3 border-b border-gray-100 pb-4">
          <Switch
            checked={enabled}
            onCheckedChange={setEnabled}
            disabled
            aria-disabled="true"
            aria-label="Enable Follow Up Email"
            className="mt-0.5"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-sm font-semibold text-gray-900">
                Follow Up Email
              </h1>
              <span className="rounded-full border border-gray-200 bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-500">
                Coming Soon
              </span>
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-gray-500">
              When enabled, a follow-up email is scheduled automatically after a
              new lead connects. Edit the message and timing below.
            </p>
          </div>
        </div>

        {!providers.emailConfigured ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900">
            <Info className="mt-0.5 size-4 shrink-0 text-[#335CFF]" />
            <p>
              <strong>Email provider awaiting credentials:</strong> Follow-up
              emails are saved and scheduled persistently, while real dispatch
              requires <code>RESEND_API_KEY</code>, <code>EMAIL_FROM</code>, and{" "}
              <code>CRON_SECRET</code>. Delivery is never simulated.
            </p>
          </div>
        ) : null}

        {/* To */}
        <div className="space-y-1.5">
          <label
            htmlFor="email-to"
            className="text-xs font-medium text-gray-700"
          >
            To <span className="text-[#335CFF]">*</span>
          </label>
          <input
            id="email-to"
            type="text"
            maxLength={160}
            value={emailTo}
            onChange={(event) => setEmailTo(event.target.value)}
            placeholder="{{lead_email}}"
            className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3.5 text-sm text-gray-800 focus:border-[#335CFF] focus:ring-3 focus:ring-[#335CFF]/20 focus:outline-none"
          />
        </div>

        {/* CC Recipients */}
        <div className="space-y-1.5">
          <label
            htmlFor="email-cc"
            className="text-xs font-medium text-gray-700"
          >
            Cc Recipients
          </label>
          <input
            id="email-cc"
            type="text"
            maxLength={320}
            value={emailCc}
            onChange={(event) => setEmailCc(event.target.value)}
            placeholder="name@example.com"
            className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3.5 text-sm text-gray-800 focus:border-[#335CFF] focus:ring-3 focus:ring-[#335CFF]/20 focus:outline-none"
          />
        </div>

        {/* Subject */}
        <div className="space-y-1.5">
          <label
            htmlFor="email-subject"
            className="text-xs font-medium text-gray-700"
          >
            Subject <span className="text-[#335CFF]">*</span>
          </label>
          <input
            id="email-subject"
            type="text"
            maxLength={160}
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            placeholder="{{owner_name}} <> {{lead_name}} | Avtive"
            className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3.5 text-sm text-gray-800 focus:border-[#335CFF] focus:ring-3 focus:ring-[#335CFF]/20 focus:outline-none"
          />
        </div>

        {/* Message Body */}
        <div className="space-y-1.5">
          <label
            htmlFor="email-body"
            className="text-xs font-medium text-gray-700"
          >
            Message
          </label>
          <div className="relative">
            <textarea
              id="email-body"
              rows={4}
              maxLength={200}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder="Write your message"
              className="w-full resize-none rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 pb-6 text-sm text-gray-800 focus:border-[#335CFF] focus:ring-3 focus:ring-[#335CFF]/20 focus:outline-none"
            />
            <span className="pointer-events-none absolute right-3 bottom-2 text-[11px] text-gray-400">
              {body.length}/200
            </span>
          </div>
        </div>

        {/* Schedule Follow Up Delay */}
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
                Delay after a new lead submits contact info
              </p>
            </div>
            <ChevronDown
              className={`size-4 text-gray-400 transition-transform ${
                delayOpen ? "rotate-180" : ""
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
                    htmlFor="email-delay-hours"
                    className="text-[11px] text-gray-500"
                  >
                    Hours
                  </label>
                  <input
                    id="email-delay-hours"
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
                    htmlFor="email-delay-minutes"
                    className="text-[11px] text-gray-500"
                  >
                    Minutes
                  </label>
                  <input
                    id="email-delay-minutes"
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

        {/* Email Attachments (private follow-up-attachments bucket) */}
        <div className="space-y-2 rounded-xl border border-gray-200 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-gray-900">
                Attachments ({attachments.length}/5)
              </p>
              <p className="text-[11px] text-gray-500">
                PDF, DOCX, PNG, JPEG, or TXT files up to 10 MB each. Stored privately per workspace.
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt,.png,.jpg,.jpeg"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) {
                  void handleUploadAttachment(file);
                }
              }}
            />
            <button
              type="button"
              disabled={uploadingAttachment || attachments.length >= 5}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              <Upload className="size-3.5" />
              <span>
                {uploadingAttachment
                  ? "Uploading..."
                  : attachmentUploaded
                    ? "Uploaded ✓"
                    : "Attach File"}
              </span>
            </button>
          </div>

          {attachments.length > 0 ? (
            <ul className="space-y-1.5 pt-1">
              {attachments.map((file) => (
                <li
                  key={file.path}
                  className="flex items-center justify-between gap-2 rounded-lg border border-gray-100 bg-[#F9FAFB] px-2.5 py-1.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-1.5 text-gray-700">
                    <Paperclip className="size-3.5 shrink-0 text-gray-400" />
                    <span className="truncate font-medium">{file.name}</span>
                    <span className="shrink-0 text-[11px] text-gray-400">
                      ({Math.max(1, Math.round(file.size / 1024))} KB)
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove attachment ${file.name}`}
                    onClick={() => handleRemoveAttachment(file.path)}
                    className="inline-flex size-6 shrink-0 items-center justify-center rounded text-gray-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {/* + Add Field */}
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
