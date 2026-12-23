"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Trash2, Upload } from "lucide-react";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import { Button } from "@/components/ui/button";
import { MAX_PROFILE_MEDIA_BYTES } from "@/features/profile/profile.schemas";
import { saveOnboardingAvatar } from "../onboarding.actions";

type ProfilePhotoStepProps = {
  fullName: string;
  initial: string;
  initialAvatarUrl?: string | null;
};

/**
 * Dedicated optional profile-photo step shown after email verification
 * and before the Welcome Celebration screen.
 */
export function ProfilePhotoStep({
  fullName,
  initial,
  initialAvatarUrl = null,
}: ProfilePhotoStepProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [uploadedPath, setUploadedPath] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const cleanupUnsavedUpload = async (pathToDelete: string | null) => {
    if (!pathToDelete) return;
    await fetch("/api/profile/media", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: pathToDelete }),
    }).catch(() => {});
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setErrorMessage("");
    setStatusMessage("");

    if (file.size > MAX_PROFILE_MEDIA_BYTES) {
      setErrorMessage("Image exceeds the 5 MB limit. Please choose a smaller photo.");
      return;
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setErrorMessage("Please upload a JPEG, PNG, or WebP image.");
      return;
    }

    const previousUrl = avatarUrl;
    const localPreviewUrl = URL.createObjectURL(file);
    setAvatarUrl(localPreviewUrl);
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("kind", "avatar");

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
        setAvatarUrl(previousUrl);
        setErrorMessage(
          json.error || "Unable to upload that image. Please try another file."
        );
        return;
      }

      if (uploadedPath) {
        void cleanupUnsavedUpload(uploadedPath);
      }

      setUploadedPath(json.path ?? null);
      setAvatarUrl(json.url);
      setStatusMessage("Photo uploaded. Preview it below or continue.");
    } catch {
      URL.revokeObjectURL(localPreviewUrl);
      setAvatarUrl(previousUrl);
      setErrorMessage("Network error while uploading image. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = async () => {
    setErrorMessage("");
    setStatusMessage("");
    const pathToDelete = uploadedPath;
    setUploadedPath(null);
    setAvatarUrl(null);
    if (pathToDelete) {
      await cleanupUnsavedUpload(pathToDelete);
    }
  };

  const handleContinue = async () => {
    if (uploading || saving || skipping) return;
    setErrorMessage("");
    if (!avatarUrl) {
      setSaving(true);
      router.push("/onboarding/welcome");
      window.setTimeout(() => setSaving(false), 3000);
      return;
    }

    setSaving(true);
    try {
      const result = await saveOnboardingAvatar(avatarUrl);
      if (!result.ok) {
        setErrorMessage(result.formError);
        setSaving(false);
        return;
      }
      setUploadedPath(null);
      router.push(result.redirectTo);
      router.refresh();
      window.setTimeout(() => setSaving(false), 4000);
    } catch {
      setErrorMessage("Unable to save your profile picture right now.");
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    if (uploading || saving || skipping) return;
    setSkipping(true);
    try {
      if (uploadedPath) {
        await cleanupUnsavedUpload(uploadedPath);
        setUploadedPath(null);
      }
      router.push("/onboarding/welcome");
      window.setTimeout(() => setSkipping(false), 3000);
    } catch {
      setSkipping(false);
    }
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[radial-gradient(circle_at_28%_32%,#EEF9F6_0%,#F8FAFC_48%,#FFF6EE_100%)] px-4 py-10 sm:px-6">
      <div className="w-full max-w-md rounded-2xl border border-gray-200/90 bg-white p-6 text-center shadow-sm sm:p-8">
        <div className="mb-6 flex justify-center">
          <AvtiveLogo subtitle="Redefining Networking" />
        </div>

        <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">
          Add your profile picture
        </h1>
        <p className="mt-1.5 text-sm text-gray-500">
          Help people recognize you on your digital business card. You can
          always add or update this later.
        </p>

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => void handleFileChange(e)}
          className="hidden"
          aria-label="Select profile picture"
        />

        {/* Circular Avatar Preview or Initial Fallback */}
        <div className="mt-7 flex flex-col items-center">
          <div className="relative">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl}
                alt={fullName}
                className="size-28 rounded-full border-4 border-white object-cover shadow-md ring-1 ring-gray-200"
              />
            ) : (
              <div
                aria-label={fullName}
                className="flex size-28 items-center justify-center rounded-full border-4 border-white bg-linear-to-br from-[#335CFF] via-[#3A6DF0] to-[#1E3A8A] text-4xl font-semibold text-white shadow-md ring-1 ring-blue-100"
              >
                {initial}
              </div>
            )}

            <button
              type="button"
              disabled={uploading || saving}
              onClick={() => inputRef.current?.click()}
              aria-label={
                avatarUrl ? "Replace profile picture" : "Upload profile picture"
              }
              className="absolute right-0 bottom-0 inline-flex size-9 items-center justify-center rounded-full border-2 border-white bg-[#335CFF] text-white shadow-sm transition-colors hover:bg-[#294EE0] disabled:opacity-60"
            >
              {uploading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Camera className="size-4" />
              )}
            </button>
          </div>

          <p className="mt-3 text-xs text-gray-500">
            JPEG, PNG, or WebP — up to 5 MB
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={uploading || saving}
              onClick={() => inputRef.current?.click()}
              className="h-9 gap-1.5 rounded-lg border-gray-200 px-3.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              {uploading ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Upload className="size-3.5" />
              )}
              <span>{avatarUrl ? "Replace Photo" : "Upload Photo"}</span>
            </Button>

            {avatarUrl ? (
              <Button
                type="button"
                variant="outline"
                disabled={uploading || saving}
                onClick={() => void handleRemove()}
                className="h-9 gap-1.5 rounded-lg border-gray-200 px-3 text-xs font-medium text-red-600 hover:bg-red-50 hover:text-red-700"
              >
                <Trash2 className="size-3.5" />
                <span>Remove</span>
              </Button>
            ) : null}
          </div>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-left text-xs text-red-700"
          >
            {errorMessage}
          </div>
        ) : null}

        {statusMessage ? (
          <div
            role="status"
            className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-left text-xs text-emerald-700"
          >
            {statusMessage}
          </div>
        ) : null}

        <div className="mt-7 flex flex-col gap-2.5">
          <Button
            type="button"
            disabled={uploading || saving || skipping}
            onClick={() => void handleContinue()}
            className="h-11 w-full gap-2 rounded-xl bg-[#335CFF] text-sm font-medium text-white shadow-2xs hover:bg-[#294EE0]"
          >
            {saving ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                <span>{avatarUrl ? "Saving..." : "Opening..."}</span>
              </>
            ) : (
              <span>{avatarUrl ? "Save & Continue" : "Continue"}</span>
            )}
          </Button>

          <Button
            type="button"
            variant="ghost"
            disabled={uploading || saving || skipping}
            onClick={() => void handleSkip()}
            className="h-10 w-full gap-1.5 rounded-xl text-xs font-medium text-gray-500 hover:bg-gray-50 hover:text-gray-800"
          >
            {skipping ? (
              <>
                <Loader2 className="size-3.5 animate-spin text-[#335CFF]" />
                <span>Opening...</span>
              </>
            ) : (
              <span>Skip for now</span>
            )}
          </Button>
        </div>
      </div>
    </main>
  );
}
