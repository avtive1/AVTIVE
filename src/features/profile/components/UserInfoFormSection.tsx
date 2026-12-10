"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { ImagePlus, Loader2, Trash2, Upload, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveUserInfoAction } from "../profile.actions";
import {
  MAX_PROFILE_MEDIA_BYTES,
  sanitizeSlugInput,
  type UserInfoInput,
} from "../profile.schemas";

export type UserInfoFormValues = {
  name: string;
  title: string;
  organization: string;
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
  onChange,
  onSaved,
}: UserInfoFormSectionProps) {
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const [uploadingKind, setUploadingKind] = useState<"avatar" | "cover" | null>(
    null
  );
  const [uploadedPaths, setUploadedPaths] = useState<{
    avatar?: string;
    cover?: string;
  }>({});
  const [saving, setSaving] = useState(false);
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
    const previousUrl = kind === "avatar" ? values.avatarUrl : values.coverUrl;
    onChange({
      ...values,
      [kind === "avatar" ? "avatarUrl" : "coverUrl"]: localPreviewUrl,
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
          ...values,
          [kind === "avatar" ? "avatarUrl" : "coverUrl"]: previousUrl,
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
      onChange({
        ...values,
        [kind === "avatar" ? "avatarUrl" : "coverUrl"]: json.url,
      });
      setStatusMessage(
        `${kind === "avatar" ? "Profile picture" : "Cover photo"} uploaded. Click Update to save to your card.`
      );
    } catch {
      URL.revokeObjectURL(localPreviewUrl);
      onChange({
        ...values,
        [kind === "avatar" ? "avatarUrl" : "coverUrl"]: previousUrl,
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

    onChange({
      ...values,
      [kind === "avatar" ? "avatarUrl" : "coverUrl"]: null,
    });
    setStatusMessage(
      `${kind === "avatar" ? "Profile picture" : "Cover photo"} removed. Click Update to confirm.`
    );
  };

  const handleDiscard = () => {
    onChange(savedValues);
    setFieldErrors({});
    setFormError("");
    setStatusMessage("Restored last saved User Info.");
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError("");
    setStatusMessage("");
    setSaving(true);

    try {
      const payload: UserInfoInput = {
        name: values.name,
        title: values.title,
        organization: values.organization,
        location: values.location,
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
        return;
      }

      const finalSaved: UserInfoFormValues = {
        ...values,
        usernameSlug: result.data?.usernameSlug ?? values.usernameSlug,
      };
      setUploadedPaths({});
      onSaved(finalSaved);
      setStatusMessage(result.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      {/* Profile Picture Row (Page 12) */}
      <div className="flex flex-wrap items-center gap-4">
        <input
          ref={avatarInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => void handleImageUpload("avatar", e)}
          className="hidden"
          aria-label="Upload profile picture"
        />

        {values.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={values.avatarUrl}
            alt={values.name || "Profile preview"}
            className="size-16 shrink-0 rounded-full border border-gray-200 object-cover"
          />
        ) : (
          <div className="flex size-16 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-gray-100 text-gray-400">
            <User className="size-7" />
          </div>
        )}

        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <p className="text-sm font-semibold text-gray-900">
              Profile Picture
            </p>
            <p className="text-xs text-gray-500">
              JPEG, PNG, or WebP up to 5 MB.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={uploadingKind !== null}
              onClick={() => avatarInputRef.current?.click()}
              className="h-8 gap-1.5 rounded-lg border-gray-200 px-3 text-xs font-medium text-gray-700"
            >
              {uploadingKind === "avatar" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Upload className="size-3.5" />
              )}
              <span>{values.avatarUrl ? "Replace" : "Upload"}</span>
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
              <div className="absolute right-3 bottom-3 flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={uploadingKind !== null}
                  onClick={() => coverInputRef.current?.click()}
                  className="h-8 rounded-lg border-white/60 bg-white/95 px-3 text-xs font-medium text-gray-800 shadow-xs"
                >
                  Replace Cover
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
                ) : (
                  <Upload className="size-3.5" />
                )}
                <span>Upload</span>
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Text Fields */}
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="profile-name" className="text-xs font-medium text-gray-800">
            Your Name <span className="text-[#335CFF]">*</span>
          </Label>
          <Input
            id="profile-name"
            value={values.name}
            onChange={(e) => onChange({ ...values, name: e.target.value })}
            placeholder="Enter your name"
            aria-invalid={Boolean(fieldErrors.name)}
            className="h-11 rounded-xl border-gray-200 bg-white text-sm"
          />
          {fieldErrors.name ? (
            <p role="alert" className="text-xs text-red-600">
              {fieldErrors.name}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="profile-title" className="text-xs font-medium text-gray-800">
            Title <span className="text-[#335CFF]">*</span>
          </Label>
          <Input
            id="profile-title"
            value={values.title}
            onChange={(e) => onChange({ ...values, title: e.target.value })}
            placeholder="Enter your designation"
            aria-invalid={Boolean(fieldErrors.title)}
            className="h-11 rounded-xl border-gray-200 bg-white text-sm"
          />
          {fieldErrors.title ? (
            <p role="alert" className="text-xs text-red-600">
              {fieldErrors.title}
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label
              htmlFor="profile-organization"
              className="text-xs font-medium text-gray-800"
            >
              Organization <span className="text-gray-400">(Optional)</span>
            </Label>
            <Input
              id="profile-organization"
              value={values.organization}
              onChange={(e) =>
                onChange({ ...values, organization: e.target.value })
              }
              placeholder="Where you work"
              className="h-11 rounded-xl border-gray-200 bg-white text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="profile-location"
              className="text-xs font-medium text-gray-800"
            >
              Location <span className="text-gray-400">(Optional)</span>
            </Label>
            <Input
              id="profile-location"
              value={values.location}
              onChange={(e) =>
                onChange({ ...values, location: e.target.value })
              }
              placeholder="City, Country"
              className="h-11 rounded-xl border-gray-200 bg-white text-sm"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label
              htmlFor="profile-about"
              className="text-xs font-medium text-gray-800"
            >
              About <span className="text-gray-400">(Optional)</span>
            </Label>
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
            placeholder="Describe your background..."
            className="rounded-xl border-gray-200 bg-white text-sm"
          />
          <p className="text-[11px] text-gray-500">
            Please briefly explain your background here.
          </p>
          {fieldErrors.about ? (
            <p role="alert" className="text-xs text-red-600">
              {fieldErrors.about}
            </p>
          ) : null}
        </div>

        {/* Public Card Handle & Visibility */}
        <div className="space-y-3 rounded-xl border border-gray-100 bg-[#F9FAFB] p-3.5">
          <div className="space-y-1.5">
            <Label
              htmlFor="profile-slug"
              className="text-xs font-medium text-gray-800"
            >
              Public Profile URL Handle
            </Label>
            <div className="flex items-center overflow-hidden rounded-lg border border-gray-200 bg-white">
              <span className="border-r border-gray-200 bg-gray-50 px-3 py-2.5 text-xs text-gray-500">
                /p/
              </span>
              <input
                id="profile-slug"
                type="text"
                value={values.usernameSlug}
                onChange={(e) =>
                  onChange({
                    ...values,
                    usernameSlug: sanitizeSlugInput(e.target.value),
                  })
                }
                placeholder="your-handle"
                className="h-10 min-w-0 flex-1 px-3 text-xs text-gray-900 outline-none"
              />
            </div>
            {fieldErrors.usernameSlug ? (
              <p role="alert" className="text-xs text-red-600">
                {fieldErrors.usernameSlug}
              </p>
            ) : null}
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-gray-700">
            <Checkbox
              checked={values.isPublic}
              onCheckedChange={(checked) =>
                onChange({ ...values, isPublic: Boolean(checked) })
              }
            />
            <span>Make my digital business card publicly reachable at this link</span>
          </label>
        </div>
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
          disabled={saving || uploadingKind !== null}
          className="h-11 rounded-xl bg-[#335CFF] text-sm font-medium text-white hover:bg-[#294EE0]"
        >
          {saving ? "Updating..." : "Update"}
        </Button>
      </div>
    </form>
  );
}
