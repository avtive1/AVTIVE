"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import type { ExtractedSocialLink } from "@/features/onboarding/onboarding.types";
import { useActionFeedback } from "@/hooks/useActionFeedback";
import { saveSocialLinksAction } from "../profile.actions";
import { SUPPORTED_SOCIAL_PLATFORMS } from "../profile.schemas";
import { MissingFieldBadge } from "./MissingFieldBadge";

type SocialLinksFormSectionProps = {
  links: ExtractedSocialLink[];
  savedLinks: ExtractedSocialLink[];
  missingSocialLinks?: boolean;
  onChange: (next: ExtractedSocialLink[]) => void;
  onSaved: (saved: ExtractedSocialLink[]) => void;
};

/**
 * Profile Settings -> Social Links manager matching Avtive.pdf Page 35.
 */
export function SocialLinksFormSection({
  links,
  savedLinks,
  missingSocialLinks = false,
  onChange,
  onSaved,
}: SocialLinksFormSectionProps) {
  const formSignature = useMemo(() => JSON.stringify(links), [links]);
  const saveFeedback = useActionFeedback(formSignature);
  const saving = saveFeedback.isPending;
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
    saveFeedback.reset();
    onChange(savedLinks);
    setFormError("");
    setStatusMessage("Restored last saved social links.");
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;
    setFormError("");
    setStatusMessage("");
    saveFeedback.start();

    try {
      const nonEmpty = links.filter((item) => item.username.trim().length > 0);
      const result = await saveSocialLinksAction({ links: nonEmpty });

      if (!result.ok) {
        setFormError(result.formError);
        saveFeedback.fail();
        return;
      }

      const normalized = result.data?.links ?? nonEmpty;
      onSaved(normalized);
      saveFeedback.succeed(JSON.stringify(normalized));
      setStatusMessage(result.message);
    } catch {
      setFormError("Network error while saving social links. Please try again.");
      saveFeedback.fail();
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <div className="border-b border-gray-100 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold text-gray-900">Social Links</h2>
          {missingSocialLinks ? <MissingFieldBadge label="Required" /> : null}
        </div>
        <p className="text-xs text-gray-500">
          {missingSocialLinks
            ? "Add at least one social profile link to complete your digital card."
            : "Manage your social media connections. Enter a username or full profile URL."}
        </p>
      </div>

      <div className="space-y-4">
        {links.length === 0 ? (
          <EmptyState
            compact
            title="No social links added yet"
            description='Click "Add Social Link" below to display social icons on your digital card.'
          />
        ) : (
          links.map((row, idx) => {
            const meta =
              SUPPORTED_SOCIAL_PLATFORMS.find((p) => p.id === row.platform) ??
              SUPPORTED_SOCIAL_PLATFORMS[0];

            return (
              <div key={`${row.platform}-${idx}`} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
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
                    className="h-11 max-w-full min-w-0 rounded-xl border border-gray-200 bg-white px-3 text-xs font-medium text-gray-800 outline-none focus:border-[#335CFF] focus:ring-3 focus:ring-[#335CFF]/20"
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

                <div className="flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white focus-within:border-[#335CFF] focus-within:ring-3 focus-within:ring-[#335CFF]/20 sm:flex-row sm:items-center">
                  {!/^https?:\/\//i.test(row.username.trim()) ? (
                    <span className="truncate border-b border-gray-200 bg-[#F9FAFB] px-3 py-1.5 text-[11px] text-gray-500 sm:shrink-0 sm:border-r sm:border-b-0 sm:py-2.5 sm:text-xs">
                      {meta.domainPrefix}
                    </span>
                  ) : null}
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
                    className="h-11 w-full min-w-0 flex-1 px-3 text-sm text-gray-900 outline-none"
                  />
                </div>
              </div>
            );
          })
        )}

        {availablePlatforms.length > 0 ? (
          <Button
            type="button"
            variant="soft"
            size="md"
            onClick={handleAddRow}
            className="w-full text-xs font-semibold"
          >
            <Plus className="size-4" />
            <span>Add Social Link</span>
          </Button>
        ) : null}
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
          {saveFeedback.getLabel({
            idle: "Update",
            pending: "Updating...",
            saved: "Updated ✓",
            error: "Try Again",
          })}
        </Button>
      </div>
    </form>
  );
}
