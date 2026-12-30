"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import {
  Briefcase,
  Building2,
  CheckCircle2,
  CloudOff,
  Contact,
  FileText,
  Globe,
  Mail,
  Phone,
  RefreshCw,
  User,
  X,
} from "lucide-react";
import { PhoneInput } from "@/components/ui/phone-input";
import { useModalFocusTrap } from "@/lib/accessibility/use-modal-focus";
import { validateEmailSyntaxAndStructure } from "@/lib/validation/email-syntax";
import { validateAndNormalizePhone } from "@/lib/validation/phone";
import type {
  LeadCaptureConfig,
  PublicLeadSource,
} from "../leads.types";
import {
  createClientSubmissionId,
  enqueueOfflineLead,
  flushOfflineLeadQueue,
  hydrateOfflineLeadQueueFromIdb,
  readOfflineLeadQueue,
  subscribeOfflineLeadQueue,
  type QueuedLeadSubmission,
} from "../offline-queue";

type PublicLeadCaptureModalProps = {
  open: boolean;
  onClose: () => void;
  slug: string;
  ownerName: string;
  source: PublicLeadSource;
  config: LeadCaptureConfig;
  blocking?: boolean;
};

type SubmitState =
  | { kind: "idle" }
  | {
      kind: "synced";
      duplicate: boolean;
      responseUrl: string | null;
      followUpScheduled: boolean;
    }
  | { kind: "queued_offline"; queuedCount: number }
  | { kind: "error"; message: string };

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Visitor-facing Lead Capture modal on `/p/[slug]` (PDF Pages 30, 48).
 * Supports real online persistence plus transparent offline local queueing & auto-sync on reconnect.
 */
export function PublicLeadCaptureModal({
  open,
  onClose,
  slug,
  ownerName,
  source,
  config,
  blocking = false,
}: PublicLeadCaptureModalProps) {
  const enabledFields = useMemo(
    () =>
      config.fields
        .filter((field) => field.enabled)
        .sort((a, b) => a.order - b.order),
    [config.fields]
  );

  const [values, setValues] = useState<Record<string, string>>({});
  const [phoneCountryCodes, setPhoneCountryCodes] = useState<Record<string, string>>({});
  const [communicationConsent, setCommunicationConsent] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const queuedItems = useSyncExternalStore(
    subscribeOfflineLeadQueue,
    () => readOfflineLeadQueue(slug),
    () => []
  );
  const queuedCount = queuedItems.length;
  const hasSyncFailed = queuedItems.some(
    (item) => item.syncStatus === "sync_failed"
  );
  const [submitState, setSubmitState] = useState<SubmitState>({ kind: "idle" });
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (!open) {
      setSubmitState({ kind: "idle" });
    }
  }

  const handleSyncOfflineQueue = useCallback(async () => {
    if (readOfflineLeadQueue(slug).length === 0) return;
    setSyncingQueue(true);
    try {
      const result = await flushOfflineLeadQueue(slug);
      if (result.syncedIds.length > 0 || result.duplicateIds.length > 0) {
        setSubmitState({
          kind: "synced",
          duplicate:
            result.syncedIds.length === 0 && result.duplicateIds.length > 0,
          responseUrl: null,
          followUpScheduled: false,
        });
      }
    } finally {
      setSyncingQueue(false);
    }
  }, [slug]);

  useEffect(() => {
    const syncOnlineState = () => setIsOnline(navigator.onLine);
    syncOnlineState();
    void (async () => {
      const hydrated = await hydrateOfflineLeadQueueFromIdb();
      if (
        navigator.onLine &&
        hydrated.some(
          (item) =>
            item.slug === slug && item.syncStatus !== "sync_failed"
        )
      ) {
        void handleSyncOfflineQueue();
      }
    })();

    const onOnline = () => {
      setIsOnline(true);
      void handleSyncOfflineQueue();
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [handleSyncOfflineQueue, slug]);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const canDismiss =
    !blocking ||
    submitState.kind === "synced" ||
    submitState.kind === "queued_offline";
  const handleTrapClose = useCallback(() => {
    if (canDismiss) onClose();
  }, [canDismiss, onClose]);
  useModalFocusTrap(open, dialogRef, handleTrapClose);

  // Strictly lock document scrolling behind the modal on both desktop and mobile touch
  useEffect(() => {
    if (!open) return;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    document.body.style.overscrollBehavior = "none";
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitState({ kind: "idle" });

    // Validate required enabled fields, email syntax, and max lengths before online or offline queueing
    for (const field of enabledFields) {
      const val = (values[field.key] ?? "").trim();
      if (field.required && !val) {
        setSubmitState({
          kind: "error",
          message: `${field.label} is required.`,
        });
        return;
      }
      if (val && field.type === "email") {
        const emailCheck = validateEmailSyntaxAndStructure(val);
        if (!emailCheck.valid) {
          setSubmitState({
            kind: "error",
            message: emailCheck.message,
          });
          return;
        }
      }
      if (val && field.type === "phone") {
        const phoneCheck = validateAndNormalizePhone({
          countryCode: phoneCountryCodes[field.key] ?? "+1",
          phone: val,
        });
        if (!phoneCheck.valid) {
          setSubmitState({
            kind: "error",
            message: phoneCheck.message,
          });
          return;
        }
      }
      if (val.length > 300) {
        setSubmitState({
          kind: "error",
          message: `${field.label} must be 300 characters or fewer.`,
        });
        return;
      }
    }

    const firstTextField = enabledFields.find(
      (field) =>
        field.type === "text" &&
        field.key !== "location" &&
        field.key !== "email" &&
        field.key !== "phone"
    );
    const visitorName =
      (values.full_name ?? values.name ?? "").trim() ||
      (firstTextField ? (values[firstTextField.key] ?? "").trim() : "");
    const visitorEmail = (values.email ?? "").trim();
    const rawVisitorPhone = (values.phone ?? "").trim();
    const normalizedPhoneRes = rawVisitorPhone
      ? validateAndNormalizePhone({
          countryCode: phoneCountryCodes.phone ?? "+1",
          phone: rawVisitorPhone,
        })
      : null;
    const visitorPhone =
      normalizedPhoneRes &&
      normalizedPhoneRes.valid &&
      !normalizedPhoneRes.empty
        ? normalizedPhoneRes.international
        : rawVisitorPhone;
    const location = (values.location ?? "").trim();

    if (!visitorName) {
      setSubmitState({
        kind: "error",
        message: "Please provide your name.",
      });
      return;
    }

    if (visitorName.length > 120) {
      setSubmitState({
        kind: "error",
        message: "Name must be 120 characters or fewer.",
      });
      return;
    }

    if (visitorEmail && (!SIMPLE_EMAIL_REGEX.test(visitorEmail) || visitorEmail.length > 160)) {
      setSubmitState({
        kind: "error",
        message: "Please enter a valid email address.",
      });
      return;
    }

    if (visitorPhone.length > 40) {
      setSubmitState({
        kind: "error",
        message: "Phone number must be 40 characters or fewer.",
      });
      return;
    }

    if (location.length > 120) {
      setSubmitState({
        kind: "error",
        message: "Location must be 120 characters or fewer.",
      });
      return;
    }

    const customFields: Record<string, string> = {};
    for (const field of enabledFields) {
      if (
        field.key !== "full_name" &&
        field.key !== "email" &&
        field.key !== "phone" &&
        field.key !== "location"
      ) {
        const val = (values[field.key] ?? "").trim();
        if (val) {
          customFields[field.key] = val;
        }
      }
    }

    const clientSubmissionId = createClientSubmissionId();
    const payload: QueuedLeadSubmission = {
      clientSubmissionId,
      slug,
      source,
      visitorName,
      visitorEmail,
      visitorPhone,
      location,
      customFields,
      communicationConsent,
      submittedOfflineAt: new Date().toISOString(),
    };

    // Offline path: queue locally and honestly report that server sync is pending
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      const queue = enqueueOfflineLead(payload);
      const countForSlug = queue.filter((item) => item.slug === slug).length;
      setValues({});
      setSubmitState({ kind: "queued_offline", queuedCount: countForSlug });
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/public/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          submittedOfflineAt: null,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        status?: string;
        responseUrl?: string | null;
        followUpScheduled?: boolean;
        error?: string;
      } | null;

      if (response.status === 201 || response.status === 200) {
        setValues({});
        setSubmitState({
          kind: "synced",
          duplicate: response.status === 200,
          responseUrl: data?.responseUrl ?? null,
          followUpScheduled: Boolean(data?.followUpScheduled),
        });
        return;
      }

      setSubmitState({
        kind: "error",
        message: data?.error || "Could not submit your details. Please try again.",
      });
    } catch {
      // Genuine network failure: preserve data in offline queue without losing user input
      const queue = enqueueOfflineLead(payload);
      const countForSlug = queue.filter((item) => item.slug === slug).length;
      setValues({});
      setSubmitState({ kind: "queued_offline", queuedCount: countForSlug });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="public-lead-capture-title"
      onClick={(event) => {
        if (canDismiss && event.target === event.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden overscroll-none bg-black/55 p-4 backdrop-blur-xs"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative max-h-[90dvh] w-full max-w-[420px] overflow-y-auto overscroll-contain rounded-[24px] border border-gray-200 bg-white p-6 shadow-2xl outline-none"
      >
        {canDismiss ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close contact exchange form"
            className="absolute top-4 right-4 inline-flex size-8 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="size-4" />
          </button>
        ) : null}

        <div className="flex flex-col items-center border-b border-gray-100 pb-4 text-center">
          <div className="mb-3 flex size-12 items-center justify-center rounded-full border border-gray-100 bg-[#F9FAFB] shadow-2xs">
            <Contact className="size-5 text-gray-800" />
          </div>
          <h2
            id="public-lead-capture-title"
            className="text-lg font-semibold text-gray-900"
          >
            {config.headerText || `Share your info with ${ownerName}`}
          </h2>
          <span
            className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              isOnline
                ? "bg-emerald-50 text-emerald-700"
                : "bg-amber-100 text-amber-800"
            }`}
          >
            <span
              className={`size-1.5 rounded-full ${
                isOnline ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
            <span>{isOnline ? "Online" : "Offline"}</span>
          </span>
        </div>

        {/* Offline Queue Status Bar */}
        {queuedCount > 0 ? (
          <div
            role="status"
            className={`mt-4 flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs ${
              hasSyncFailed
                ? "border-red-200 bg-red-50 text-red-900"
                : "border-amber-200 bg-amber-50 text-amber-900"
            }`}
          >
            <div className="flex items-center gap-2">
              <CloudOff className="size-4 shrink-0" />
              <span>
                {queuedCount} {hasSyncFailed ? "Sync Failed" : "Pending Sync"}
              </span>
            </div>
            <button
              type="button"
              disabled={syncingQueue}
              onClick={() => void handleSyncOfflineQueue()}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-current/20 bg-white px-2 py-1 text-[11px] font-medium hover:bg-gray-50 disabled:opacity-60"
            >
              <RefreshCw
                className={`size-3 ${syncingQueue ? "animate-spin" : ""}`}
              />
              <span>{syncingQueue ? "Syncing..." : "Sync Now"}</span>
            </button>
          </div>
        ) : null}

        {submitState.kind === "synced" ? (
          <div className="mt-5 space-y-4 text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="size-6" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-gray-900">
                {submitState.duplicate
                  ? "Already Synced"
                  : "Contact Shared with " + ownerName}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-gray-600">
                {submitState.duplicate
                  ? "Your contact submission was already synchronized — no duplicate connection was created."
                  : `Your details were saved to ${ownerName}'s Avtive connections as pending.${
                      submitState.followUpScheduled
                        ? " A follow-up has been scheduled."
                        : ""
                    }`}
              </p>
            </div>

            {submitState.responseUrl ? (
              <Link
                href={submitState.responseUrl}
                className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-xs font-semibold text-[#335CFF] hover:bg-blue-100"
              >
                Confirm or Manage Connection Status
              </Link>
            ) : null}

            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[#335CFF] text-sm font-medium text-white hover:bg-[#294EE0]"
            >
              View Digital Card
            </button>
          </div>
        ) : submitState.kind === "queued_offline" ? (
          <div className="mt-5 space-y-4 text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <CloudOff className="size-6" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-gray-900">
                Pending Sync
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-gray-600">
                Your details have been saved. Your connection request will be
                sent when internet is available.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-gray-900 text-sm font-medium text-white hover:bg-gray-800"
            >
              Return to Card
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5" noValidate>
            {enabledFields.map((field) => {
              const Icon =
                field.key === "company"
                  ? Building2
                  : field.key === "designation"
                    ? Briefcase
                    : field.type === "email"
                      ? Mail
                      : field.type === "phone"
                        ? Phone
                        : field.type === "url"
                          ? Globe
                          : field.type === "textarea"
                            ? FileText
                            : User;

              return (
                <div key={field.id} className="space-y-1">
                  <label
                    htmlFor={`public-lead-${field.key}`}
                    className="text-xs font-medium text-gray-700"
                  >
                    {field.label}
                    {field.required ? (
                      <span className="ml-0.5 text-[#335CFF]">*</span>
                    ) : null}
                  </label>

                  {field.type === "textarea" ? (
                    <textarea
                      id={`public-lead-${field.key}`}
                      rows={3}
                      maxLength={300}
                      required={field.required}
                      value={values[field.key] ?? ""}
                      onChange={(event) =>
                        setValues((prev) => ({
                          ...prev,
                          [field.key]: event.target.value,
                        }))
                      }
                      placeholder={field.placeholder}
                      className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-[#335CFF] focus:outline-none"
                    />
                  ) : field.type === "phone" ? (
                    <PhoneInput
                      id={`public-lead-${field.key}`}
                      size="md"
                      countryCode={phoneCountryCodes[field.key] ?? "+1"}
                      phone={values[field.key] ?? ""}
                      onChange={({ countryCode, phone }) => {
                        setPhoneCountryCodes((prev) => ({
                          ...prev,
                          [field.key]: countryCode,
                        }));
                        setValues((prev) => ({
                          ...prev,
                          [field.key]: phone,
                        }));
                      }}
                      placeholder={field.placeholder || "Phone number"}
                    />
                  ) : (
                    <div className="relative">
                      <Icon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
                      <input
                        id={`public-lead-${field.key}`}
                        type={
                          field.type === "email"
                            ? "email"
                            : field.type === "url"
                              ? "url"
                              : "text"
                        }
                        maxLength={field.type === "email" ? 160 : 300}
                        required={field.required}
                        value={values[field.key] ?? ""}
                        onChange={(event) =>
                          setValues((prev) => ({
                            ...prev,
                            [field.key]: event.target.value,
                          }))
                        }
                        placeholder={field.placeholder}
                        className="h-10 w-full rounded-lg border border-gray-200 pr-3 pl-9 text-sm text-gray-900 focus:border-[#335CFF] focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              );
            })}

            <label className="flex items-start gap-2 rounded-lg bg-[#F9FAFB] p-2.5 text-xs text-gray-600">
              <input
                type="checkbox"
                checked={communicationConsent}
                onChange={(event) =>
                  setCommunicationConsent(event.target.checked)
                }
                className="mt-0.5 size-3.5 rounded border-gray-300 text-[#335CFF]"
              />
              <span>
                Allow {ownerName} to send a follow-up message or email regarding
                this connection.
              </span>
            </label>

            {submitState.kind === "error" ? (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
              >
                {submitState.message}
              </p>
            ) : null}

            <div className="rounded-xl border border-gray-200 bg-[#F9FAFB] px-3 py-2.5 text-xs text-gray-700">
              <p className="font-semibold text-gray-900">
                Would you like to confirm this connection?
              </p>
              <p className="mt-0.5 text-[11px] text-gray-500">
                Submitting sends a pending connection request to {ownerName}.
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#335CFF] text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#294EE0] disabled:opacity-60"
            >
              {submitting ? "Sending..." : config.buttonText || "Connect"}
            </button>

            <p className="text-center text-[11px] text-gray-500">
              {config.disclaimerText ||
                "Avtive does not share or sell your data"}
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
