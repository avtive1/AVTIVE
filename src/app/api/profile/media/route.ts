import { NextResponse, type NextRequest } from "next/server";
import { getActiveAccountSuspension } from "@/features/auth/auth.queries";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import {
  MAX_PROFILE_MEDIA_BYTES,
  verifyImageMagicBytes,
} from "@/features/profile/profile.schemas";

export const runtime = "nodejs";

const ALLOWED_KINDS = new Set([
  "avatar",
  "cover",
  "qr-logo",
  "virtual-background",
  "signature-banner",
  "workspace-icon",
]);

function sanitizeImageBaseName(name: string): string {
  const withoutPath = name.replace(/^.*[\\/]/, "");
  const stem = withoutPath.replace(/\.[^.]+$/, "");
  const clean = stem
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return clean || "image";
}

/**
 * Authenticated profile media upload endpoint supporting avatar, cover, QR logo,
 * virtual background, and email signature images under `profile-media/<auth.uid()>/<kind>/...`.
 */
export async function POST(request: NextRequest) {
  if (!isPublicSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Supabase storage is not configured." },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { ok: false, error: "Authentication required to upload profile images." },
      { status: 401 }
    );
  }
  const suspension = await getActiveAccountSuspension(user.id);
  if (suspension.suspended) {
    return NextResponse.json(
      { ok: false, error: "Account suspended." },
      { status: 403 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Expected multipart form upload." },
      { status: 400 }
    );
  }

  const kindRaw = String(formData.get("kind") ?? "avatar").trim().toLowerCase();
  if (!ALLOWED_KINDS.has(kindRaw)) {
    return NextResponse.json(
      { ok: false, error: "Unsupported media upload category." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { ok: false, error: "No image file provided." },
      { status: 400 }
    );
  }

  if (file.size === 0) {
    return NextResponse.json(
      { ok: false, error: "Uploaded image file is empty." },
      { status: 400 }
    );
  }

  if (file.size > MAX_PROFILE_MEDIA_BYTES) {
    return NextResponse.json(
      { ok: false, error: "Image exceeds the 5 MB upload limit." },
      { status: 413 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const check = verifyImageMagicBytes(buffer);
  if (!check.valid) {
    return NextResponse.json(
      { ok: false, error: check.error },
      { status: 400 }
    );
  }

  const safeStem = sanitizeImageBaseName(file.name);
  const objectPath = `${user.id}/${kindRaw}/${Date.now()}-${safeStem}.${check.ext}`;

  const { error: uploadError } = await supabase.storage
    .from("profile-media")
    .upload(objectPath, buffer, {
      contentType: check.mime,
      upsert: false,
    });

  if (uploadError) {
    console.error("[profile/media] storage upload failed", {
      code: (uploadError as { statusCode?: string }).statusCode ?? "unknown",
    });
    return NextResponse.json(
      {
        ok: false,
        error:
          uploadError.message?.toLowerCase().includes("not found")
            ? "Profile media storage is temporarily unavailable."
            : "Failed to upload image to storage. Please try again.",
      },
      { status: 502 }
    );
  }

  const { data: publicUrlData } = supabase.storage
    .from("profile-media")
    .getPublicUrl(objectPath);

  return NextResponse.json(
    {
      ok: true,
      path: objectPath,
      url: publicUrlData.publicUrl,
      mime: check.mime,
      size: buffer.byteLength,
    },
    { status: 200 }
  );
}

/**
 * Deletes an authenticated user's own uploaded media file from `profile-media`.
 */
export async function DELETE(request: NextRequest) {
  if (!isPublicSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Supabase storage is not configured." },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { ok: false, error: "Authentication required." },
      { status: 401 }
    );
  }

  let body: { path?: string };
  try {
    body = (await request.json()) as { path?: string };
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400 }
    );
  }

  const objectPath = (body.path ?? "").trim();
  if (!objectPath || !objectPath.startsWith(`${user.id}/`) || objectPath.includes("..")) {
    return NextResponse.json(
      { ok: false, error: "Forbidden storage object path." },
      { status: 403 }
    );
  }

  const { error } = await supabase.storage
    .from("profile-media")
    .remove([objectPath]);

  if (error) {
    console.error("[profile/media] storage delete failed");
    return NextResponse.json(
      { ok: false, error: "Failed to delete media. Please try again." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true }, { status: 200 });
}
