import { NextRequest, NextResponse } from "next/server";
import { getActiveAccountSuspension } from "@/features/auth/auth.queries";
import { scanBusinessCardImageBuffer } from "@/features/dashboard/card-scanner";
import { hasModulePermission } from "@/features/workspaces/permissions";
import { resolveActiveWorkspaceContext } from "@/features/workspaces/workspaces.queries";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_SCAN_BYTES = 10 * 1024 * 1024; // 10 MB matching private card-scans bucket
const ALLOWED_IMAGE_MIME = new Map<string, string>([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

function detectImageSignature(buffer: Buffer): "image/jpeg" | "image/png" | "image/webp" | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

function sanitizeFilename(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 64);
}

/**
 * Authenticated business card OCR upload & extraction route (`POST /api/dashboard/card-scan`).
 * Stores scan photo privately under `card-scans/<auth.uid()>/...` and extracts contact fields
 * locally with offline tesseract.js without sending photos to external services.
 */
export async function POST(request: NextRequest) {
  if (!isPublicSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase backend is not configured." },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Please sign in to scan business cards." },
      { status: 401 }
    );
  }
  const suspension = await getActiveAccountSuspension(user.id);
  if (suspension.suspended) {
    return NextResponse.json({ error: "Account suspended." }, { status: 403 });
  }
  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  if (
    wsCtx.workspaceId &&
    !hasModulePermission({
      role: wsCtx.role,
      module: "contacts",
      action: "create",
      moduleOverrides: wsCtx.modulePermissions,
      viewerShares: wsCtx.viewerShares,
    })
  ) {
    return NextResponse.json(
      { error: "You do not have permission to scan cards into this workspace." },
      { status: 403 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart form data with an image file." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Please select or capture a business card image." },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_SCAN_BYTES) {
    return NextResponse.json(
      { error: "Card image must be between 1 byte and 10 MB." },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const detectedMime = detectImageSignature(buffer);
  if (!detectedMime || !ALLOWED_IMAGE_MIME.has(detectedMime)) {
    return NextResponse.json(
      {
        error:
          "Unsupported image format. Please upload a valid JPEG, PNG, or WebP photo.",
      },
      { status: 400 }
    );
  }

  const ext = ALLOWED_IMAGE_MIME.get(detectedMime)!;
  const safeBase = sanitizeFilename(file.name.replace(/\.[^.]+$/, "") || "card");
  const storagePath = `${user.id}/${Date.now()}-${safeBase}.${ext}`;

  let storedPath: string | null = null;
  let storageWarning: string | null = null;

  const { error: uploadError } = await supabase.storage
    .from("card-scans")
    .upload(storagePath, buffer, {
      contentType: detectedMime,
      upsert: false,
    });

  if (uploadError) {
    storageWarning = uploadError.message?.toLowerCase().includes("bucket")
      ? "Private card-scans storage bucket is not available yet; OCR ran locally without storing the image."
      : "Could not save the card image to private storage; OCR ran locally without storing the image.";
  } else {
    storedPath = storagePath;
  }

  const ocr = await scanBusinessCardImageBuffer(buffer);
  if (!ocr.ok) {
    console.error("[dashboard/card-scan] local OCR did not extract card text", {
      reason: ocr.reason,
      mime: detectedMime,
      bytes: buffer.length,
    });
    return NextResponse.json(
      {
        error: ocr.errorMessage,
        reason: ocr.reason,
        storagePath: storedPath,
        storageWarning,
      },
      { status: 422 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      card: ocr.card,
      confidence: ocr.confidence,
      lowConfidenceWarning: ocr.lowConfidenceWarning,
      storagePath: storedPath,
      storageWarning,
    },
    { status: 200 }
  );
}
