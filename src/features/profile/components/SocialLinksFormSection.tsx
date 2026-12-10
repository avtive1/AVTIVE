"use client";

import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ExtractedSocialLink } from "@/features/onboarding/onboarding.types";
import { saveSocialLinksAction } from "../profile.actions";
import { SUPPORTED_SOCIAL_PLATFORMS } from "../profile.schemas";

type SocialLinksFormSectionProps = {
  links: ExtractedSocialLink[];
  savedLinks: ExtractedSocialLink[];
  onChange: (next: ExtractedSocialLink[]) => void;
  onSaved: (saved: ExtractedSocialLink[]) => void;
};

/**
 * Profile Settings -> Social Links manager matching Avtive.pdf Page 35.
 */
export function SocialLinksFormSection({
  links,
  savedLinks,
  onChange,
  onSaved,
}: SocialLinksFormSectionProps) {
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const usedPlatforms = new Set(links.map((item) => item.platform));
  const availablePlatforms = SUPPORTED_SOCIAL_PLATFORMS.filter(
    (p) => !usedPlatforms.has(p.id)
  );

  const handleAddRow = () => {
    const nextPlatform = availablePlatforms[0];
    if (!nextPlatform) return;
    onChange([...links, { platform: nextPlatform.id, username: "" }]);
  };

  const handleDiscard = () => {
    onChange(savedLinks);
    setFormError("");
    setStatusMessage("Restored last saved social links.");
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError("");
    setStatusMessage("");
    setSaving(true);

    try {
      const nonEmpty = links.filter((item) => item.username.trim().length > 0);
      const result = await saveSocialLinksAction({ links: nonEmpty });

      if (!result.ok) {
        setFormError(result.formError);
        return;
      }

      const normalized = result.data?.links ?? nonEmpty;
      onSaved(normalized);
      setStatusMessage(result.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <div className="border-b border-gray-100 pb-3">
        <h2 className="text-base font-semibold text-gray-900">Social Links</h2>
        <p className="text-xs text-gray-500">
          Manage your social media connections. Enter a username or full profile
          URL.
        </p>
      </div>

      <div className="space-y-4">
        {links.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 bg-[#F9FAFB] px-4 py-6 text-center text-xs text-gray-500">
            No social links added yet. Click &ldquo;Add Social Link&rdquo; below
            to display social icons on your digital card.
          </div>
        ) : (
          links.map((row, idx) => {
            const meta =
              SUPPORTED_SOCIAL_PLATFORMS.find((p) => p.id === row.platform) ??
              SUPPORTED_SOCIAL_PLATFORMS[0];

            return (
              <div key={`${row.platform}-${idx}`} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <select
                    aria-label={`Select platform for social link ${idx + 1}`}
                    value={row.platform}
                    onChange={(e) => {
                      const nextPlatform = e.target.value;
                      onChange(
                        links.map((item, i) =>
                          i === idx ? { ...item, platform: nextPlatform } : item
                        )
                      );
                    }}
                    className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-semibold text-gray-800 outline-none focus:border-[#335CFF]"
                  >
                    {SUPPORTED_SOCIAL_PLATFORMS.map((opt) => (
                      <option
                        key={opt.id}
                        value={opt.id}
                        disabled={
                          opt.id !== row.platform && usedPlatforms.has(opt.id)
                        }
                      >
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    aria-label={`Remove ${meta.label} link`}
                    onClick={() =>
                      onChange(links.filter((_, i) => i !== idx))
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-gray-400 hover:text-red-600"
                  >
                    <Trash2 className="size-3.5" />
                    <span>Remove</span>
                  </button>
                </div>

                <div className="flex items-center overflow-hidden rounded-xl border border-gray-200 bg-white focus-within:border-[#335CFF]">
                  <span className="shrink-0 border-r border-gray-200 bg-[#F9FAFB] px-3 py-2.5 text-xs text-gray-500">
                    {meta.domainPrefix}
                  </span>
                  <input
                    type="text"
                    aria-label={`${meta.label} profile URL or username`}
                    value={row.username}
                    onChange={(e) =>
                      onChange(
                        links.map((item, i) =>
                          i === idx
                            ? { ...item, username: e.target.value }
                            : item
                        )
                      )
                    }
                    placeholder={meta.placeholder}
                    className="h-11 min-w-0 flex-1 px-3 text-sm text-gray-900 outline-none"
                  />
                </div>
              </div>
            );
          })
        )}

        {availablePlatforms.length > 0 ? (
          <Button
            type="button"
            variant="outline"
            onClick={handleAddRow}
            className="h-10 w-full gap-1.5 rounded-xl border-blue-100 bg-[#EEF2FF] text-xs font-semibold text-[#335CFF] hover:bg-[#E0E7FF]"
          >
            <Plus className="size-4" />
            <span>Add Social Link</span>
          </Button>
        ) : null}
      </div>

      {formError ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
        >
          {formError}
        </div>
      ) : null}

      {statusMessage ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700"
        >
          {statusMessage}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 border-t border-gray-100 pt-5">
        <Button
          type="button"
          variant="outline"
          disabled={saving}
          onClick={handleDiscard}
          className="h-11 rounded-xl border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={saving}
          className="h-11 rounded-xl bg-[#335CFF] text-sm font-medium text-white hover:bg-[#294EE0]"
        >
          {saving ? "Updating..." : "Update"}
        </Button>
      </div>
    </form>
  );
}
