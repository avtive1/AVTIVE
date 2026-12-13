"use client";

import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type {
  AdditionalEmailEntry,
  AdditionalPhoneEntry,
} from "@/features/cards/cards.types";
import { saveContactInfoAction } from "../profile.actions";
import { COUNTRY_DIAL_CODES } from "../profile.schemas";

export type ContactFormValues = {
  email: string;
  countryCode: string;
  phone: string;
  address: string;
  website: string;
  additionalEmails: AdditionalEmailEntry[];
  additionalPhones: AdditionalPhoneEntry[];
};

type ContactInfoFormSectionProps = {
  values: ContactFormValues;
  savedValues: ContactFormValues;
  onChange: (next: ContactFormValues) => void;
  onSaved: (saved: ContactFormValues) => void;
};

/**
 * Profile Settings -> Contact Information matching Avtive.pdf Page 25
 * with primary contact fields plus multiple additional email/phone entries.
 */
export function ContactInfoFormSection({
  values,
  savedValues,
  onChange,
  onSaved,
}: ContactInfoFormSectionProps) {
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const addExtraEmail = () => {
    if (values.additionalEmails.length >= 5) return;
    onChange({
      ...values,
      additionalEmails: [
        ...values.additionalEmails,
        {
          id: `email-${Date.now()}`,
          label: "Secondary",
          value: "",
        },
      ],
    });
  };

  const addExtraPhone = () => {
    if (values.additionalPhones.length >= 5) return;
    onChange({
      ...values,
      additionalPhones: [
        ...values.additionalPhones,
        {
          id: `phone-${Date.now()}`,
          label: "Work",
          countryCode: values.countryCode || "+1",
          value: "",
        },
      ],
    });
  };

  const handleDiscard = () => {
    onChange(savedValues);
    setFieldErrors({});
    setFormError("");
    setStatusMessage("Restored last saved contact details.");
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError("");
    setStatusMessage("");
    setSaving(true);

    try {
      const cleanedEmails = values.additionalEmails.filter((item) =>
        item.value.trim()
      );
      const cleanedPhones = values.additionalPhones.filter((item) =>
        item.value.trim()
      );
      const result = await saveContactInfoAction({
        ...values,
        additionalEmails: cleanedEmails,
        additionalPhones: cleanedPhones,
      });

      if (!result.ok) {
        setFieldErrors(result.fieldErrors ?? {});
        setFormError(result.formError);
        return;
      }

      const nextSaved = {
        ...values,
        additionalEmails: cleanedEmails,
        additionalPhones: cleanedPhones,
      };
      onSaved(nextSaved);
      setStatusMessage(result.message);
    } catch {
      setFormError("Network error while saving contact information. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <div className="border-b border-gray-100 pb-3">
        <h2 className="text-base font-semibold text-gray-900">
          Contact Information
        </h2>
        <p className="text-xs text-gray-500">
          Enter your contact details for communication.
        </p>
      </div>

      {/* Primary Email */}
      <div className="space-y-1.5">
        <Label
          htmlFor="contact-email"
          className="text-xs font-medium text-gray-800"
        >
          Email Address <span className="text-[#335CFF]">*</span>
        </Label>
        <Input
          id="contact-email"
          type="email"
          value={values.email}
          onChange={(e) => onChange({ ...values, email: e.target.value })}
          placeholder="you@example.com"
          aria-invalid={Boolean(fieldErrors.email)}
          className="h-11 rounded-xl border-gray-200 bg-white text-sm"
        />
        {fieldErrors.email ? (
          <p role="alert" className="text-xs text-red-600">
            {fieldErrors.email}
          </p>
        ) : null}
      </div>

      {/* Additional Emails */}
      <div className="space-y-2.5">
        {values.additionalEmails.map((entry) => (
          <div
            key={entry.id}
            className="flex flex-col gap-2 rounded-xl border border-gray-100 bg-gray-50/50 p-2.5 sm:flex-row sm:items-center sm:border-0 sm:bg-transparent sm:p-0"
          >
            <div className="flex items-center gap-2 sm:contents">
              <Input
                aria-label="Additional email label"
                value={entry.label}
                onChange={(e) =>
                  onChange({
                    ...values,
                    additionalEmails: values.additionalEmails.map((item) =>
                      item.id === entry.id
                        ? { ...item, label: e.target.value }
                        : item
                    ),
                  })
                }
                placeholder="Label"
                className="h-10 min-w-0 flex-1 rounded-xl border-gray-200 bg-white text-xs sm:w-28 sm:flex-none"
              />
              <button
                type="button"
                aria-label={`Remove email ${entry.value || entry.label}`}
                onClick={() =>
                  onChange({
                    ...values,
                    additionalEmails: values.additionalEmails.filter(
                      (item) => item.id !== entry.id
                    ),
                  })
                }
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-400 hover:border-red-200 hover:text-red-600 sm:order-3"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
            <Input
              aria-label="Additional email address"
              type="email"
              value={entry.value}
              onChange={(e) =>
                onChange({
                  ...values,
                  additionalEmails: values.additionalEmails.map((item) =>
                    item.id === entry.id
                      ? { ...item, value: e.target.value }
                      : item
                  ),
                })
              }
              placeholder="other@example.com"
              className="h-10 min-w-0 flex-1 rounded-xl border-gray-200 bg-white text-xs sm:order-2"
            />
          </div>
        ))}

        {values.additionalEmails.length < 5 ? (
          <button
            type="button"
            onClick={addExtraEmail}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#335CFF] hover:underline"
          >
            <Plus className="size-3.5" />
            <span>Add another email</span>
          </button>
        ) : null}
      </div>

      {/* Primary Phone */}
      <div className="space-y-1.5">
        <Label
          htmlFor="contact-phone"
          className="text-xs font-medium text-gray-800"
        >
          Phone Number <span className="text-gray-400">(Optional)</span>
        </Label>
        <div className="flex flex-col gap-2 min-[380px]:flex-row">
          <select
            aria-label="Phone country code"
            value={values.countryCode}
            onChange={(e) =>
              onChange({ ...values, countryCode: e.target.value })
            }
            className="h-11 w-full shrink-0 rounded-xl border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-800 outline-none focus:border-[#335CFF] min-[380px]:w-auto min-[380px]:max-w-[140px]"
          >
            {COUNTRY_DIAL_CODES.map((dial) => (
              <option key={dial.code} value={dial.code}>
                {dial.label}
              </option>
            ))}
            {values.countryCode &&
            !COUNTRY_DIAL_CODES.some((d) => d.code === values.countryCode) ? (
              <option value={values.countryCode}>{values.countryCode}</option>
            ) : null}
          </select>
          <Input
            id="contact-phone"
            type="tel"
            value={values.phone}
            onChange={(e) => onChange({ ...values, phone: e.target.value })}
            placeholder="(000) 000-0000"
            className="h-11 min-w-0 flex-1 rounded-xl border-gray-200 bg-white text-sm"
          />
        </div>
      </div>

      {/* Additional Phones */}
      <div className="space-y-2.5">
        {values.additionalPhones.map((entry) => (
          <div
            key={entry.id}
            className="flex flex-col gap-2 rounded-xl border border-gray-100 bg-gray-50/50 p-2.5 sm:flex-row sm:items-center sm:border-0 sm:bg-transparent sm:p-0"
          >
            <div className="flex items-center gap-2 sm:contents">
              <Input
                aria-label="Additional phone country code"
                value={entry.countryCode}
                onChange={(e) =>
                  onChange({
                    ...values,
                    additionalPhones: values.additionalPhones.map((item) =>
                      item.id === entry.id
                        ? { ...item, countryCode: e.target.value }
                        : item
                    ),
                  })
                }
                placeholder="+1"
                className="h-10 min-w-0 flex-1 rounded-xl border-gray-200 bg-white text-xs sm:w-20 sm:flex-none"
              />
              <button
                type="button"
                aria-label={`Remove phone ${entry.value || entry.label}`}
                onClick={() =>
                  onChange({
                    ...values,
                    additionalPhones: values.additionalPhones.filter(
                      (item) => item.id !== entry.id
                    ),
                  })
                }
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-400 hover:border-red-200 hover:text-red-600 sm:order-3"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
            <Input
              aria-label="Additional phone number"
              type="tel"
              value={entry.value}
              onChange={(e) =>
                onChange({
                  ...values,
                  additionalPhones: values.additionalPhones.map((item) =>
                    item.id === entry.id
                      ? { ...item, value: e.target.value }
                      : item
                  ),
                })
              }
              placeholder="(000) 000-0000"
              className="h-10 min-w-0 flex-1 rounded-xl border-gray-200 bg-white text-xs sm:order-2"
            />
          </div>
        ))}

        {values.additionalPhones.length < 5 ? (
          <button
            type="button"
            onClick={addExtraPhone}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#335CFF] hover:underline"
          >
            <Plus className="size-3.5" />
            <span>Add another phone number</span>
          </button>
        ) : null}
      </div>

      {/* Website */}
      <div className="space-y-1.5">
        <Label
          htmlFor="contact-website"
          className="text-xs font-medium text-gray-800"
        >
          Website <span className="text-gray-400">(Optional)</span>
        </Label>
        <Input
          id="contact-website"
          value={values.website}
          onChange={(e) => onChange({ ...values, website: e.target.value })}
          placeholder="https://yourwebsite.com"
          aria-invalid={Boolean(fieldErrors.website)}
          className="h-11 rounded-xl border-gray-200 bg-white text-sm"
        />
        {fieldErrors.website ? (
          <p role="alert" className="text-xs text-red-600">
            {fieldErrors.website}
          </p>
        ) : null}
      </div>

      {/* Address */}
      <div className="space-y-1.5">
        <Label
          htmlFor="contact-address"
          className="text-xs font-medium text-gray-800"
        >
          Address
        </Label>
        <Textarea
          id="contact-address"
          rows={3}
          value={values.address}
          onChange={(e) => onChange({ ...values, address: e.target.value })}
          placeholder="Enter your full address here..."
          className="rounded-xl border-gray-200 bg-white text-sm"
        />
      </div>

      {formError ? (
        <Alert variant="error" className="text-xs">
          {formError}
        </Alert>
      ) : null}

      {statusMessage ? (
        <Alert variant="success" className="text-xs">
          {statusMessage}
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-3 border-t border-gray-100 pt-5 min-[360px]:grid-cols-2">
        <Button
          type="button"
          variant="outline"
          size="xl"
          disabled={saving}
          onClick={handleDiscard}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          size="xl"
          loading={saving}
        >
          {saving ? "Updating..." : "Update"}
        </Button>
      </div>
    </form>
  );
}
