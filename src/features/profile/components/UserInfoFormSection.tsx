"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Check, Copy, ImagePlus, Loader2, Trash2, Upload } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ProfileMissingFields } from "@/features/dashboard/dashboard.utils";
import { useActionFeedback } from "@/hooks/useActionFeedback";
import { formatCityCountry } from "@/lib/location/location-utils";
import { saveUserInfoAction } from "../profile.actions";
import {
  MAX_PROFILE_MEDIA_BYTES,
  type UserInfoInput,
} from "../profile.schemas";
import { CityCountryFields } from "./CityCountryFields";
import { MissingFieldBadge } from "./MissingFieldBadge";

export type UserInfoFormValues = {
  name: string;
  title: string;
  organization: string;
  city: string;
  country: string;
  location: string;
  about: string;
  usernameSlug: string;
  isPublic: boolean;
  avatarUrl: string | null;
  coverUrl: string | null;
};

type UserInfoFormSectionProps = {
  values: UserInfoFormValues;
  savedValues: UserInfoFormValues;
  missingFields?: ProfileMissingFields;
  focusMissing?: boolean;
  onChange: (next: UserInfoFormValues) => void;
  onSaved: (saved: UserInfoFormValues) => void;
};

/**
 * Profile Settings -> User Info form matching Avtive.pdf Page 12 with real image uploads,
 * immediate preview, replace/remove, 0/200 About counter, and Supabase persistence.
 */
export function UserInfoFormSection({
  values,
  savedValues,
  missingFields,
  focusMissing = false,
  onChange,
  onSaved,
}: UserInfoFormSectionProps) {
  const [copiedUrl, setCopiedUrl] = useState(false);

  const publicUrl = values.usernameSlug.trim()
    ? `https://www.avtive.app/p/${values.usernameSlug.trim()}`
    : "";

  const handleCopyPublicUrl = async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const latestValuesRef = useRef<UserInfoFormValues>(values);

  useEffect(() => {
    latestValuesRef.current = values;
  }, [values]);

  useEffect(() => {
    if (!focusMissing) return;
    const firstMissingId = !values.name.trim()
      ? "profile-name"
      : !values.title.trim()
        ? "profile-title"
        : !values.organization.trim()
          ? "profile-organization"
          : !values.about.trim()
            ? "profile-about"
            : null;
    if (!firstMissingId) return;
    const el = document.getElementById(firstMissingId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.focus({ preventScroll: true });
    }
    // Only focus on initial deep-link arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusMissing]);

  const showMissingAvatar = Boolean(missingFields?.avatarUrl || !values.avatarUrl?.trim());
  const showMissingName = !values.name.trim();
  const showMissingTitle = !values.title.trim();
  const showMissingOrg = !values.organization.trim();
  const showMissingAbout = !values.about.trim();

  const [uploadingKind, setUploadingKind] = useState<"avatar" | "cover" | null>(
    null
  );
  const [avatarUploaded, setAvatarUploaded] = useState(false);
  const [coverUploaded, setCoverUploaded] = useState(false);
  const [uploadedPaths, setUploadedPaths] = useState<{
    avatar?: string;
    cover?: string;
  }>({});
  const formSignature = useMemo(
    () =>
      JSON.stringify({
        name: values.name,
        title: values.title,
        organization: values.organization,
        city: values.city,
        country: values.country,
        location: values.location,
        about: values.about,
        usernameSlug: values.usernameSlug,
        isPublic: values.isPublic,
        avatarUrl: values.avatarUrl,
        coverUrl: values.coverUrl,
      }),
    [values]
  );
  const saveFeedback = useActionFeedback(formSignature);
  const saving = saveFeedback.isPending;
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const handleImageUpload = async (
    kind: "avatar" | "cover",
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setFormError("");
    setStatusMessage("");

    if (file.size > MAX_PROFILE_MEDIA_BYTES) {
      setFormError("Image exceeds the 5 MB limit.");
      return;
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setFormError("Only JPEG, PNG, and WebP images are supported.");
      return;
    }

    // Immediate client preview via local object URL before upload completes
    const localPreviewUrl = URL.createObjectURL(file);
    const fieldKey = kind === "avatar" ? "avatarUrl" : "coverUrl";
    const previousUrl = latestValuesRef.current[fieldKey];
    onChange({
      ...latestValuesRef.current,
      [fieldKey]: localPreviewUrl,
    });

    setUploadingKind(kind);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("kind", kind);

      const response = await fetch("/api/profile/media", {
        method: "POST",
        body: formData,
      });

      const json = (await response.json()) as {
        ok: boolean;
        url?: string;
        path?: string;
        error?: string;
      };

      URL.revokeObjectURL(localPreviewUrl);

      if (!response.ok || !json.ok || !json.url) {
        onChange({
          ...latestValuesRef.current,
          [fieldKey]: previousUrl,
        });
        setFormError(json.error || "Image upload failed.");
        return;
      }

      // Remove previously uploaded unsaved replacement if present
      const priorPath = uploadedPaths[kind];
      if (priorPath) {
        void fetch("/api/profile/media", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: priorPath }),
        });
      }

      setUploadedPaths((prev) => ({ ...prev, [kind]: json.path }));
      if (kind === "avatar") setAvatarUploaded(true);
      if (kind === "cover") setCoverUploaded(true);
      onChange({
        ...latestValuesRef.current,
        [fieldKey]: json.url,
      });
      setStatusMessage(
        `${kind === "avatar" ? "Profile picture" : "Cover photo"} uploaded. Click Update to save to your card.`
      );
    } catch {
      URL.revokeObjectURL(localPreviewUrl);
      onChange({
        ...latestValuesRef.current,
        [fieldKey]: previousUrl,
      });
      setFormError("Network error while uploading image.");
    } finally {
      setUploadingKind(null);
    }
  };

  const handleRemoveImage = async (kind: "avatar" | "cover") => {
    const trackedPath = uploadedPaths[kind];
    if (trackedPath) {
      void fetch("/api/profile/media", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: trackedPath }),
      });
      setUploadedPaths((prev) => ({ ...prev, [kind]: undefined }));
    }

    if (kind === "avatar") setAvatarUploaded(false);
    if (kind === "cover") setCoverUploaded(false);
    onChange({
      ...values,
      [kind === "avatar" ? "avatarUrl" : "coverUrl"]: null,
    });
    setStatusMessage(
      `${kind === "avatar" ? "Profile picture" : "Cover photo"} removed. Click Update to confirm.`
    );
  };

  const handleDiscard = () => {
    for (const orphanPath of Object.values(uploadedPaths)) {
      if (orphanPath) {
        void fetch("/api/profile/media", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: orphanPath }),
        });
      }
    }
    setUploadedPaths({});
    setAvatarUploaded(false);
    setCoverUploaded(false);
    saveFeedback.reset();
    onChange(savedValues);
    setFieldErrors({});
    setFormError("");
    setStatusMessage("Restored last saved User Info.");
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;
    setFieldErrors({});
    setFormError("");
    setStatusMessage("");
    saveFeedback.start();

    try {
      const composedLocation =
        formatCityCountry(values.city, values.country) || values.location;
      const payload: UserInfoInput = {
        name: values.name,
        title: values.title,
        organization: values.organization,
        city: values.city,
        country: values.country,
        location: composedLocation,
        about: values.about,
        usernameSlug: values.usernameSlug,
        isPublic: values.isPublic,
        avatarUrl: values.avatarUrl,
        coverUrl: values.coverUrl,
      };
      const result = await saveUserInfoAction(payload);
      if (!result.ok) {
        setFieldErrors(result.fieldErrors ?? {});
        setFormError(result.formError);
        saveFeedback.fail();
        return;
      }

      const finalSaved: UserInfoFormValues = {
        ...values,
        location: composedLocation,
        usernameSlug: result.data?.usernameSlug ?? values.usernameSlug,
      };
      const finalSig = JSON.stringify({
        name: finalSaved.name,
        title: finalSaved.title,
        organization: finalSaved.organization,
        city: finalSaved.city,
        country: finalSaved.country,
        location: finalSaved.location,
        about: finalSaved.about,
        usernameSlug: finalSaved.usernameSlug,
        isPublic: finalSaved.isPublic,
        avatarUrl: finalSaved.avatarUrl,
        coverUrl: finalSaved.coverUrl,
      });
      setUploadedPaths({});
      setAvatarUploaded(false);
      setCoverUploaded(false);
      onSaved(finalSaved);
      saveFeedback.succeed(finalSig);
      setStatusMessage(result.message);
    } catch {
      setFormError("Network error while saving profile information. Please try again.");
      saveFeedback.fail();
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      {/* Profile Picture Row (Page 12) */}
      <div className="flex flex-col items-start gap-3.5 min-[360px]:flex-row min-[360px]:items-center sm:gap-4">
        <input
          ref={avatarInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => void handleImageUpload("avatar", e)}
          className="hidden"
          aria-label="Upload profile picture"
        />

        <Avatar
          src={values.avatarUrl}
          alt={values.name || "Profile preview"}
          fallback={values.name || "A"}
          size="xl"
          variant="gradient"
          className="border border-[var(--avtive-border)]"
        />

        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-gray-900">
                Profile Picture
              </p>
              {showMissingAvatar ? <MissingFieldBadge label="Required" /> : null}
            </div>
            <p className="text-xs text-gray-500">
              {showMissingAvatar
                ? "Add a profile picture to complete your digital card (JPEG, PNG, or WebP up to 5 MB)."
                : "JPEG, PNG, or WebP up to 5 MB."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={uploadingKind !== null}
              onClick={() => avatarInputRef.current?.click()}
              className="h-8 gap-1.5 rounded-lg border-gray-200 bg-white px-3 text-xs font-medium text-gray-700"
            >
              {uploadingKind === "avatar" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : avatarUploaded ? (
                <Check className="size-3.5" />
              ) : (
                <Upload className="size-3.5" />
              )}
              <span>
                {uploadingKind === "avatar"
                  ? "Uploading..."
                  : avatarUploaded
                    ? "Uploaded ✓"
                    : values.avatarUrl
                      ? "Replace"
                      : "Upload"}
              </span>
            </Button>

            {values.avatarUrl ? (
              <Button
                type="button"
                variant="outline"
                disabled={uploadingKind !== null}
                onClick={() => void handleRemoveImage("avatar")}
                className="h-8 gap-1 rounded-lg border-gray-200 px-2.5 text-xs font-medium text-red-600 hover:bg-red-50 hover:text-red-700"
              >
                <Trash2 className="size-3.5" />
                <span>Remove</span>
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Cover Photo Dropzone (Page 12) */}
      <div className="space-y-2">
        <input
          ref={coverInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => void handleImageUpload("cover", e)}
          className="hidden"
          aria-label="Upload cover photo"
        />

        <div className="relative overflow-hidden rounded-xl border border-dashed border-gray-200 bg-[#F9FAFB]">
          {values.coverUrl ? (
            <div className="relative h-36 w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={values.coverUrl}
                alt="Cover photo preview"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-x-2.5 bottom-2.5 flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={uploadingKind !== null}
                  onClick={() => coverInputRef.current?.click()}
                  className="h-8 rounded-lg border-white/60 bg-white/95 px-3 text-xs font-medium text-gray-800 shadow-xs"
                >
                  {uploadingKind === "cover"
                    ? "Uploading..."
                    : coverUploaded
                      ? "Uploaded ✓"
                      : "Replace Cover"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={uploadingKind !== null}
                  onClick={() => void handleRemoveImage("cover")}
                  className="h-8 rounded-lg border-white/60 bg-white/95 px-2.5 text-xs font-medium text-red-600 shadow-xs"
                >
                  Remove
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center px-4 py-7 text-center">
              <ImagePlus className="mb-2 size-5 text-gray-400" />
              <p className="text-sm font-semibold text-gray-800">Cover Photo</p>
              <p className="mt-0.5 text-xs text-gray-500">
                Select an image to display behind your digital card header.
              </p>
              <Button
                type="button"
                variant="outline"
                disabled={uploadingKind !== null}
                onClick={() => coverInputRef.current?.click()}
                className="mt-3 h-8 gap-1.5 rounded-lg border-gray-200 bg-white px-3.5 text-xs font-medium text-gray-700"
              >
                {uploadingKind === "cover" ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : coverUploaded ? (
                  <Check className="size-3.5" />
                ) : (
                  <Upload className="size-3.5" />
                )}
                <span>
                  {uploadingKind === "cover"
                    ? "Uploading..."
                    : coverUploaded
                      ? "Uploaded ✓"
                      : "Upload"}
                </span>
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Text Fields */}
      <div className="space-y-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Label htmlFor="profile-name" className="text-xs font-medium text-gray-800">
                Your Name <span className="text-[#335CFF]">*</span>
              </Label>
              {showMissingName ? <MissingFieldBadge label="Required" /> : null}
            </div>
            <span className="text-[11px] text-gray-400">
              {values.name.length}/120
            </span>
          </div>
          <Input
            id="profile-name"
            maxLength={120}
            value={values.name}
            onChange={(e) => onChange({ ...values, name: e.target.value })}
            placeholder="Enter your full name"
            aria-invalid={Boolean(fieldErrors.name)}
            aria-required="true"
            className="h-11 rounded-xl border-gray-200 bg-white text-sm"
          />
          {showMissingName && !fieldErrors.name ? (
            <p className="text-[11px] text-gray-500">
              Add your full name so contacts recognize you.
            </p>
          ) : null}
          {fieldErrors.name ? (
            <p role="alert" className="text-xs text-red-600">
              {fieldErrors.name}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Label htmlFor="profile-title" className="text-xs font-medium text-gray-800">
                Title <span className="text-[#335CFF]">*</span>
              </Label>
              {showMissingTitle ? <MissingFieldBadge label="Required" /> : null}
            </div>
            <span className="text-[11px] text-gray-400">
              {values.title.length}/120
            </span>
          </div>
          <Input
            id="profile-title"
            maxLength={120}
            value={values.title}
            onChange={(e) => onChange({ ...values, title: e.target.value })}
            placeholder="Add your job title"
            aria-invalid={Boolean(fieldErrors.title)}
            aria-required="true"
            className="h-11 rounded-xl border-gray-200 bg-white text-sm"
          />
          {showMissingTitle && !fieldErrors.title ? (
            <p className="text-[11px] text-gray-500">
              Add your role or designation to complete your profile.
            </p>
          ) : null}
          {fieldErrors.title ? (
            <p role="alert" className="text-xs text-red-600">
              {fieldErrors.title}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Label
                htmlFor="profile-organization"
                className="text-xs font-medium text-gray-800"
              >
                Organization
              </Label>
              {showMissingOrg ? <MissingFieldBadge /> : null}
            </div>
            <span className="text-[11px] text-gray-400">
              {values.organization.length}/120
            </span>
          </div>
          <Input
            id="profile-organization"
            maxLength={120}
            value={values.organization}
            onChange={(e) =>
              onChange({ ...values, organization: e.target.value })
            }
            placeholder="Add your organization"
            className="h-11 rounded-xl border-gray-200 bg-white text-sm"
          />
          {showMissingOrg ? (
            <p className="text-[11px] text-gray-500">
              Add your company or organization for 100% completion.
            </p>
          ) : null}
        </div>

        <CityCountryFields
          city={values.city}
          country={values.country}
          legacyLocation={values.location}
          disabled={saving}
          cityError={fieldErrors.city}
          countryError={fieldErrors.country}
          onChange={({ city, country }) =>
            onChange({
              ...values,
              city,
              country,
              location: formatCityCountry(city, country),
            })
          }
        />

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Label
                htmlFor="profile-about"
                className="text-xs font-medium text-gray-800"
              >
                About
              </Label>
              {showMissingAbout ? <MissingFieldBadge /> : null}
            </div>
            <span className="text-[11px] text-gray-400">
              {values.about.length}/200
            </span>
          </div>
          <Textarea
            id="profile-about"
            rows={4}
            maxLength={200}
            value={values.about}
            onChange={(e) =>
              onChange({ ...values, about: e.target.value.slice(0, 200) })
            }
            placeholder="Add your professional summary..."
            className="rounded-xl border-gray-200 bg-white text-sm"
          />
          <p className="text-[11px] text-gray-500">
            {showMissingAbout
              ? "Add a short professional summary to complete your profile."
              : "Please briefly explain your background here."}
          </p>
          {fieldErrors.about ? (
            <p role="alert" className="text-xs text-red-600">
              {fieldErrors.about}
            </p>
          ) : null}
        </div>

        {/* Public Card Handle (Read-Only Auto-Generated) & Visibility */}
        <div className="space-y-3 rounded-xl border border-gray-100 bg-[#F9FAFB] p-3.5">
          <div className="space-y-1.5">
            <Label
              htmlFor="profile-public-url"
              className="text-xs font-medium text-gray-800"
            >
              Public Profile URL
            </Label>
            <div className="flex min-w-0 items-center gap-2">
              <div
                id="profile-public-url"
                aria-readonly="true"
                className="flex h-10 min-w-0 flex-1 items-center overflow-hidden rounded-xl border border-gray-200 bg-gray-50 px-3 text-xs text-gray-700"
              >
                <span className="truncate">
                  {publicUrl || "Generated automatically when you save your profile"}
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!publicUrl}
                onClick={() => void handleCopyPublicUrl()}
                className="h-10 shrink-0 rounded-xl border-gray-200 px-3 text-xs"
              >
                {copiedUrl ? (
                  <>
                    <Check className="size-3.5 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </Button>
            </div>
            <p className="text-[11px] text-gray-500">
              Your public profile link is generated automatically and stays
              consistent across shared links and QR codes.
            </p>
            {fieldErrors.usernameSlug ? (
              <p role="alert" className="text-xs text-red-600">
                {fieldErrors.usernameSlug}
              </p>
            ) : null}
          </div>

          <label className="flex cursor-pointer items-start gap-2 text-xs leading-relaxed text-gray-700">
            <Checkbox
              checked={values.isPublic}
              onCheckedChange={(checked) =>
                onChange({ ...values, isPublic: Boolean(checked) })
              }
              className="mt-0.5 shrink-0"
            />
            <span>Make my digital business card publicly reachable at this link</span>
          </label>
        </div>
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
          disabled={uploadingKind !== null}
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
