"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BadgeCheck,
  CheckCircle2,
  Clock,
  FileCheck2,
  Info,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";
import { DashboardToolShell } from "@/features/dashboard/components/DashboardToolShell";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import { validateAndNormalizePhone } from "@/lib/validation/phone";
import { submitIdentityVerificationAction } from "../verification.actions";
import {
  VERIFICATION_METHODS,
  type IdentityVerificationRecord,
  type VerificationMethod,
  type VerificationStatus,
} from "../verification.types";

type VerificationWorkspaceProps = {
  profile: UserProfileBundle;
  initialSubmissions: IdentityVerificationRecord[];
  isVerified: boolean;
  emailVerified: boolean;
  tablesReady: boolean;
};

const STATUS_BADGE: Record<
  VerificationStatus,
  { label: string; className: string }
> = {
  pending: {
    label: "Pending Review",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
  under_review: {
    label: "Under Review",
    className: "border-blue-200 bg-blue-50 text-[#335CFF]",
  },
  approved: {
    label: "Verified",
    className: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  rejected: {
    label: "Rejected",
    className: "border-red-200 bg-red-50 text-red-700",
  },
  resubmission_required: {
    label: "Resubmission Required",
    className: "border-amber-300 bg-amber-50 text-amber-900",
  },
};

export function VerificationWorkspace({
  profile,
  initialSubmissions,
  isVerified,
  emailVerified,
  tablesReady,
}: VerificationWorkspaceProps) {
  const [submissions, setSubmissions] =
    useState<IdentityVerificationRecord[]>(initialSubmissions);
  const [method, setMethod] = useState<VerificationMethod>("cnic");
  const [documentFront, setDocumentFront] = useState<{
    path: string;
    name: string;
  } | null>(null);
  const [documentBack, setDocumentBack] = useState<{
    path: string;
    name: string;
  } | null>(null);
  const [selfie, setSelfie] = useState<{ path: string; name: string } | null>(
    null
  );
  const [addressProof, setAddressProof] = useState<{
    path: string;
    name: string;
  } | null>(null);
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [submissionNotes, setSubmissionNotes] = useState("");
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const hasActivePending = submissions.some(
    (s) => s.status === "pending" || s.status === "under_review"
  );

  const handleUploadSlot = async (
    slot: "document_front" | "document_back" | "selfie" | "address_proof",
    file: File | null
  ) => {
    if (!file) return;
    setUploadingSlot(slot);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append("slot", slot);
      formData.append("file", file);
      const res = await fetch("/api/verification/upload", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        storagePath?: string;
        fileName?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.ok || !data.storagePath) {
        setFeedback({
          type: "error",
          text: data?.error || "Could not upload document.",
        });
        return;
      }
      const entry = { path: data.storagePath, name: data.fileName || file.name };
      if (slot === "document_front") setDocumentFront(entry);
      if (slot === "document_back") setDocumentBack(entry);
      if (slot === "selfie") setSelfie(entry);
      if (slot === "address_proof") setAddressProof(entry);
    } catch {
      setFeedback({ type: "error", text: "Upload failed. Please retry." });
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await submitIdentityVerificationAction({
        method,
        documentFrontPath: documentFront?.path ?? null,
        documentBackPath: documentBack?.path ?? null,
        selfiePath: selfie?.path ?? null,
        addressProofPath: addressProof?.path ?? null,
        linkedinUrl: linkedinUrl.trim(),
        submissionNotes: submissionNotes.trim(),
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.message });
        return;
      }
      const now = new Date().toISOString();
      setSubmissions((prev) => [
        {
          id: res.id,
          method,
          hasDocumentFront: Boolean(documentFront),
          hasDocumentBack: Boolean(documentBack),
          hasSelfie: Boolean(selfie),
          hasAddressProof: Boolean(addressProof),
          linkedinUrl: linkedinUrl.trim() || null,
          submissionNotes: submissionNotes.trim() || null,
          status: "pending",
          reviewerNotes: null,
          submittedAt: now,
          reviewedAt: null,
        },
        ...prev,
      ]);
      setDocumentFront(null);
      setDocumentBack(null);
      setSelfie(null);
      setAddressProof(null);
      setLinkedinUrl("");
      setSubmissionNotes("");
      setFeedback({ type: "success", text: res.message });
    });
  };

  const completionPercent =
    profile.personalProfileCompletionPercent ??
    profile.profileCompletionPercent;
  const isProfileComplete = completionPercent >= 100;
  const rawPhone = (profile.card.contact.phone ?? "").trim();
  const rawCountryCode = (profile.card.contact.countryCode ?? "+1").trim();
  const phoneCheck = rawPhone
    ? validateAndNormalizePhone({ countryCode: rawCountryCode, phone: rawPhone })
    : { valid: false as const };
  const isPhoneValid = phoneCheck.valid;

  const verificationRequirements = [
    {
      id: "profile",
      label: "Complete Profile",
      satisfied: isProfileComplete,
      detail: isProfileComplete
        ? "All required profile fields are complete."
        : `${completionPercent}% complete — finish required fields to qualify.`,
      href:
        profile.personalNextIncompleteHref ??
        profile.nextIncompleteProfileHref ??
        "/profile",
      actionLabel: "Update Profile",
    },
    {
      id: "email",
      label: "Valid Email Address",
      satisfied: emailVerified,
      detail: emailVerified
        ? "Confirmed by your authentication provider."
        : "Email confirmation is still pending.",
      href: "/account",
      actionLabel: "Review Account",
    },
    {
      id: "phone",
      label: "Valid Phone Number",
      satisfied: isPhoneValid,
      detail: isPhoneValid
        ? "Formatted and validated with country code."
        : "Add a valid phone number with country code.",
      href: "/profile/contact",
      actionLabel: "Update Phone",
    },
  ];

  return (
    <DashboardToolShell
      profile={profile}
      notifications={profile.notifications ?? []}
      title="Verification"
      subtitle="Review the three V1 verification requirements for your Avtive profile."
      badge={isVerified ? "Verified Profile" : "Unverified"}
      activeNav="verification"
    >
      <section
        aria-label="Verification requirements checklist"
        className="mb-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6"
      >
        <div className="mb-4">
          <h2 className="text-base font-semibold text-gray-900">
            Verification Checklist
          </h2>
          <p className="mt-0.5 text-xs text-gray-500">
            Your V1 verification status is checked across these three
            requirements only.
          </p>
        </div>

        <ul className="divide-y divide-gray-100">
          {verificationRequirements.map((req) => (
            <li
              key={req.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span
                  role="img"
                  aria-label={req.satisfied ? "Satisfied" : "Incomplete"}
                  className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full ${
                    req.satisfied
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {req.satisfied ? (
                    <CheckCircle2 className="size-4" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="size-4" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900">
                    {req.label}
                  </p>
                  <p className="text-xs text-gray-500">{req.detail}</p>
                </div>
              </div>
              {!req.satisfied ? (
                <Link
                  href={req.href}
                  className="shrink-0 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  {req.actionLabel}
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      {!tablesReady ? (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Identity verification requires applying the latest V1 database migration.
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Submission Form */}
        <section className="space-y-5 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
            <div className="flex items-center gap-3">
              <div
                className={`flex size-10 items-center justify-center rounded-xl ${
                  isVerified
                    ? "bg-emerald-50 text-emerald-600"
                    : "bg-blue-50 text-[#335CFF]"
                }`}
              >
                <BadgeCheck className="size-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-gray-900">
                  {isVerified
                    ? "Your Avtive Identity is Verified"
                    : "Submit Verification Evidence"}
                </h3>
                <p className="text-xs text-gray-500">
                  Documents are stored in a private bucket accessible only to
                  you and authorized Avtive reviewers.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="rounded-full bg-gray-100 px-2.5 py-1 font-medium text-gray-700">
                Personal Profile{" "}
                {profile.personalProfileCompletionPercent ??
                  profile.profileCompletionPercent}
                % complete
              </span>
              <span
                className={`rounded-full px-2.5 py-1 font-medium ${
                  emailVerified
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-amber-50 text-amber-800"
                }`}
              >
                {emailVerified ? "Email Confirmed" : "Email Pending"}
              </span>
            </div>
          </div>

          {(profile.personalProfileCompletionPercent ??
            profile.profileCompletionPercent) < 100 ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/70 p-3.5 text-xs text-blue-950">
              <Info className="mt-0.5 size-4 shrink-0 text-[#335CFF]" />
              <p>
                <strong>Recommended before verification:</strong> Your personal
                profile is currently{" "}
                <strong>
                  {profile.personalProfileCompletionPercent ??
                    profile.profileCompletionPercent}
                  %
                </strong>{" "}
                complete. Completing your personal profile helps reviewers
                verify faster.{" "}
                <Link
                  href={
                    profile.personalNextIncompleteHref ??
                    profile.nextIncompleteProfileHref
                  }
                  className="font-semibold text-[#335CFF] underline"
                >
                  {profile.personalNextIncompleteLabel ??
                    profile.nextIncompleteProfileLabel}
                </Link>
                .
              </p>
            </div>
          ) : null}

          {isVerified ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
              <p className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="size-4 text-emerald-600" />
                <span>Verified Badge Active</span>
              </p>
              <p className="mt-1 leading-relaxed">
                Your public Avtive digital card displays the official Verified
                Badge automatically.
              </p>
            </div>
          ) : hasActivePending ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              <p className="flex items-center gap-1.5 font-semibold">
                <Clock className="size-4 text-amber-600" />
                <span>Submission Under Platform Review</span>
              </p>
              <p className="mt-1 leading-relaxed">
                Your verification submission is queued for Platform Admin review.
                You will receive a notification once a decision is recorded.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-medium text-gray-700">
                  Verification Method
                </label>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {VERIFICATION_METHODS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setMethod(opt.id)}
                      className={`rounded-xl border p-3 text-left transition-all ${
                        method === opt.id
                          ? "border-[#335CFF] bg-blue-50/50 ring-2 ring-[#335CFF]/20"
                          : "border-gray-200 bg-white hover:border-gray-300"
                      }`}
                    >
                      <p className="text-xs font-semibold text-gray-900">
                        {opt.label}
                      </p>
                      <p className="mt-0.5 text-[11px] text-gray-500">
                        {opt.description}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(
                  [
                    {
                      slot: "document_front" as const,
                      label: "ID Front / Passport Page",
                      state: documentFront,
                    },
                    {
                      slot: "document_back" as const,
                      label: "ID Back (if applicable)",
                      state: documentBack,
                    },
                    {
                      slot: "selfie" as const,
                      label: "Live Selfie / Portrait",
                      state: selfie,
                    },
                    {
                      slot: "address_proof" as const,
                      label: "Address Proof (PDF/Image)",
                      state: addressProof,
                    },
                  ] as const
                ).map(({ slot, label, state }) => (
                  <label
                    key={slot}
                    className="flex cursor-pointer flex-col justify-between gap-2 rounded-xl border border-dashed border-gray-300 bg-[#F9FAFB] p-3 text-xs hover:border-[#335CFF] hover:bg-blue-50/30"
                  >
                    <span className="font-medium text-gray-700">{label}</span>
                    {state ? (
                      <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                        <FileCheck2 className="size-3.5 shrink-0" />
                        <span className="truncate">{state.name}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-gray-500">
                        <Upload className="size-3.5 shrink-0" />
                        <span>
                          {uploadingSlot === slot
                            ? "Uploading privately..."
                            : "Upload JPG, PNG, WEBP, or PDF"}
                        </span>
                      </span>
                    )}
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,.pdf"
                      className="hidden"
                      onChange={(e) =>
                        void handleUploadSlot(slot, e.target.files?.[0] ?? null)
                      }
                    />
                  </label>
                ))}
              </div>

              <div>
                <label
                  htmlFor="ver-linkedin"
                  className="text-xs font-medium text-gray-700"
                >
                  LinkedIn Profile URL (optional)
                </label>
                <input
                  id="ver-linkedin"
                  type="url"
                  value={linkedinUrl}
                  onChange={(e) => setLinkedinUrl(e.target.value)}
                  placeholder="https://www.linkedin.com/in/your-handle"
                  className="mt-1 h-9 w-full rounded-lg border border-gray-200 px-3 text-xs text-gray-800 focus:border-[#335CFF] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="ver-notes"
                  className="text-xs font-medium text-gray-700"
                >
                  Additional Notes for Reviewer (optional)
                </label>
                <textarea
                  id="ver-notes"
                  rows={2}
                  maxLength={500}
                  value={submissionNotes}
                  onChange={(e) => setSubmissionNotes(e.target.value)}
                  placeholder="Any helpful context for verifying your name or organization"
                  className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-xs text-gray-800 focus:border-[#335CFF] focus:outline-none"
                />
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

              <button
                type="submit"
                disabled={isPending || Boolean(uploadingSlot)}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#335CFF] text-xs font-semibold text-white hover:bg-[#294EE0] disabled:opacity-50"
              >
                <ShieldCheck className="size-4" />
                <span>
                  {isPending ? "Submitting..." : "Submit for Verification Review"}
                </span>
              </button>
            </form>
          )}
        </section>

        {/* Submission History & Badge Info */}
        <aside className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
            <h3 className="text-sm font-semibold text-gray-900">
              Verified Badge Preview
            </h3>
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-gray-100 bg-[#F9FAFB] p-3.5">
              <span className="text-sm font-bold text-gray-900">
                {profile.card.name}
              </span>
              {isVerified ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-[#335CFF]">
                  <BadgeCheck className="size-3.5" />
                  <span>Verified</span>
                </span>
              ) : (
                <span className="rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-medium text-gray-600">
                  Badge appears after approval
                </span>
              )}
            </div>
            <p className="mt-2.5 text-[11px] leading-relaxed text-gray-500">
              Note: Strict KYC provider integration &amp; mandatory-vs-optional
              verification policy rules are configurable per Founder policy.
            </p>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
            <h3 className="text-sm font-semibold text-gray-900">
              Submission History ({submissions.length})
            </h3>
            {submissions.length === 0 ? (
              <p className="mt-3 rounded-xl bg-[#F9FAFB] p-4 text-center text-xs text-gray-500">
                No verification submissions yet.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {submissions.map((sub) => {
                  const badge =
                    STATUS_BADGE[sub.status] ?? STATUS_BADGE.pending;
                  return (
                    <div
                      key={sub.id}
                      className="rounded-xl border border-gray-100 bg-[#F9FAFB] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-gray-900 uppercase">
                          {sub.method.replace("_", " ")}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-gray-500">
                        Submitted {new Date(sub.submittedAt).toLocaleString()}
                      </p>
                      {sub.reviewerNotes ? (
                        <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-gray-200 bg-white p-2 text-[11px] text-gray-700">
                          {sub.status === "rejected" ||
                          sub.status === "resubmission_required" ? (
                            <XCircle className="mt-0.5 size-3.5 shrink-0 text-red-500" />
                          ) : (
                            <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                          )}
                          <span>Reviewer note: {sub.reviewerNotes}</span>
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>
    </DashboardToolShell>
  );
}
