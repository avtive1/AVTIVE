import { NextRequest, NextResponse } from "next/server";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

function sanitizeName(name: string): string {
  const cleaned = name
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return cleaned || "document";
}

/**
 * Private Identity Verification document upload endpoint (`POST /api/verification/upload`).
 * Stores files exclusively inside the private `identity-documents` bucket under `${user.id}/...`.
 * NEVER returns a public URL.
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
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form payload." }, { status: 400 });
  }

  const slot = String(formData.get("slot") ?? "document_front").trim();
  const allowedSlots = new Set([
    "document_front",
    "document_back",
    "selfie",
    "address_proof",
  ]);
  const safeSlot = allowedSlots.has(slot) ? slot : "document_front";

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided." }, { status: 400 });
  }

  if (file.size <= 0 || file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "Document must be under 10 MB." },
      { status: 400 }
    );
  }

  const mime = (file.type || "").split(";")[0].trim().toLowerCase();
  if (!ALLOWED_MIMES.has(mime)) {
    return NextResponse.json(
      { error: "Only JPG, PNG, WEBP, and PDF files are accepted." },
      { status: 400 }
    );
  }

  const storagePath = `${user.id}/${safeSlot}-${Date.now()}-${sanitizeName(file.name)}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error } = await supabase.storage
    .from("identity-documents")
    .upload(storagePath, buffer, {
      contentType: mime,
      upsert: false,
    });

  if (error) {
    return NextResponse.json(
      {
        error:
          error.message ||
          "Unable to upload verification document. Confirm the latest V1 migration has been applied.",
      },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      storagePath,
      fileName: file.name,
      slot: safeSlot,
    },
    { status: 201 }
  );
}
