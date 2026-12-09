"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveWorkDetails } from "../onboarding.actions";
import { workDetailsSchema } from "../onboarding.schemas";
import { OnboardingShell } from "./OnboardingShell";

type AddDetailsFormProps = {
  fullName: string;
  initial: string;
  avatarUrl?: string | null;
  initialTitle?: string;
  initialOrganization?: string;
  linkedinUrl?: string;
};

/**
 * Step 3 onboarding work details form matching Avtive.pdf Page 7 ("Where do you work?").
 */
export function AddDetailsForm({
  fullName,
  initial,
  avatarUrl,
  initialTitle = "",
  initialOrganization = "",
  linkedinUrl = "",
}: AddDetailsFormProps) {
  const router = useRouter();
  const [title, setTitle] = useState(initialTitle);
  const [organization, setOrganization] = useState(initialOrganization);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError("");

    const parsed = workDetailsSchema.safeParse({ title, organization });
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setLoading(true);
    try {
      const result = await saveWorkDetails(parsed.data);
      if (!result.ok) {
        setFieldErrors(result.fieldErrors ?? {});
        setFormError(result.formError);
        return;
      }

      router.push(result.redirectTo);
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <OnboardingShell
      currentStep={3}
      initial={initial}
      fullName={fullName}
      avatarUrl={avatarUrl}
      backFallbackHref="/onboarding"
    >
      <div className="w-full max-w-[380px]">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 sm:text-[26px]">
            Where do you work?
          </h1>
          <p className="text-sm text-gray-500">
            Add title and organization to your digital business card.
          </p>
        </div>

        {linkedinUrl ? (
          <div className="mt-4 rounded-lg border border-blue-100 bg-blue-50/70 px-3 py-2 text-xs text-blue-800">
            LinkedIn URL attached:{" "}
            <span className="font-medium break-words">{linkedinUrl}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label
              htmlFor="onboarding-title"
              className="text-xs font-medium text-gray-800"
            >
              Title <span className="text-[#335CFF]">*</span>
            </Label>
            <Input
              id="onboarding-title"
              type="text"
              placeholder="Enter your title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (fieldErrors.title) {
                  setFieldErrors((prev) => ({ ...prev, title: "" }));
                }
              }}
              aria-invalid={Boolean(fieldErrors.title)}
              className={`h-11 rounded-lg bg-white text-sm ${
                fieldErrors.title
                  ? "border-red-500 focus-visible:ring-red-200"
                  : "border-gray-200 focus-visible:ring-blue-100"
              }`}
            />
            {fieldErrors.title ? (
              <p role="alert" className="text-xs font-medium text-red-600">
                {fieldErrors.title}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="onboarding-organization"
              className="text-xs font-medium text-gray-800"
            >
              Organization <span className="text-[#335CFF]">*</span>
            </Label>
            <Input
              id="onboarding-organization"
              type="text"
              placeholder="Enter organization name"
              value={organization}
              onChange={(e) => {
                setOrganization(e.target.value);
                if (fieldErrors.organization) {
                  setFieldErrors((prev) => ({ ...prev, organization: "" }));
                }
              }}
              aria-invalid={Boolean(fieldErrors.organization)}
              className={`h-11 rounded-lg bg-white text-sm ${
                fieldErrors.organization
                  ? "border-red-500 focus-visible:ring-red-200"
                  : "border-gray-200 focus-visible:ring-blue-100"
              }`}
            />
            {fieldErrors.organization ? (
              <p role="alert" className="text-xs font-medium text-red-600">
                {fieldErrors.organization}
              </p>
            ) : null}
          </div>

          {formError ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {formError}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3 pt-8">
            <Link href="/onboarding" className="w-full">
              <Button
                type="button"
                variant="outline"
                className="h-11 w-full rounded-lg border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </Button>
            </Link>

            <Button
              type="submit"
              disabled={loading}
              className="h-11 w-full rounded-lg bg-[#335CFF] text-sm font-medium text-white hover:bg-[#294EE0]"
            >
              {loading ? "Saving..." : "Update"}
            </Button>
          </div>
        </form>
      </div>
    </OnboardingShell>
  );
}
