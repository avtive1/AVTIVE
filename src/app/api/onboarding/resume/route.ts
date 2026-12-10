import { NextResponse, type NextRequest } from "next/server";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import {
  MAX_RESUME_BYTES,
  mimeForDocumentType,
  sanitizeStorageFilename,
  validateResumeFile,
  verifyServerResumeBuffer,
} from "@/features/onboarding/onboarding.schemas";
import type { ResumeStorageStatus } from "@/features/onboarding/onboarding.types";
import {
  extractResumeContentFromBuffer,
  parseResumeText,
  ResumeParseError,
} from "@/features/onboarding/resume-parser";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Authenticates the caller, validates PDF/DOCX/TXT magic bytes and size,
 * attempts private storage upload to `resumes/<auth.uid()>/...`, and extracts
 * structured onboarding fields locally without external AI APIs.
 */
export async function POST(request: NextRequest) {
  if (!isPublicSupabaseConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        code: "CONFIGURATION_ERROR",
        error:
          "Supabase is not configured in this environment. Configure environment variables before uploading resumes.",
      },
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
      {
        ok: false,
        code: "UNAUTHORIZED",
        error: "Your session has expired. Please sign in again to upload a resume.",
      },
      { status: 401 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      {
        ok: false,
        code: "UNSUPPORTED_FILE",
        error: "Invalid multipart form upload.",
      },
      { status: 400 }
    );
  }

  const fileEntry = formData.get("file");
  if (!(fileEntry instanceof File)) {
    return NextResponse.json(
      {
        ok: false,
        code: "UNSUPPORTED_FILE",
        error: "No resume file was received.",
      },
      { status: 400 }
    );
  }

  const clientStyleValidation = validateResumeFile({
    name: fileEntry.name,
    size: fileEntry.size,
    type: fileEntry.type,
  });

  if (!clientStyleValidation.ok) {
    const code =
      fileEntry.size > MAX_RESUME_BYTES
        ? "FILE_TOO_LARGE"
        : fileEntry.size <= 0
          ? "EMPTY_FILE"
          : "UNSUPPORTED_FILE";

    return NextResponse.json(
      {
        ok: false,
        code,
        error: clientStyleValidation.error,
      },
      { status: 400 }
    );
  }

  const docType = clientStyleValidation.file.extensionLabel;
  const canonicalMime = mimeForDocumentType(docType);
  const buffer = Buffer.from(await fileEntry.arrayBuffer());

  if (buffer.byteLength > MAX_RESUME_BYTES) {
    return NextResponse.json(
      {
        ok: false,
        code: "FILE_TOO_LARGE",
        error: "File exceeds the 10 MB maximum size limit.",
      },
      { status: 400 }
    );
  }

  const signatureCheck = verifyServerResumeBuffer(buffer, docType);
  if (!signatureCheck.valid) {
    return NextResponse.json(
      {
        ok: false,
        code: "UNREADABLE_FILE",
        error: signatureCheck.error,
      },
      { status: 400 }
    );
  }

  // Strictly scope private storage paths under the authenticated user's UUID.
  const sanitizedFileName = sanitizeStorageFilename(fileEntry.name);
  const objectPath = `${user.id}/${Date.now()}-${sanitizedFileName}`;

  const storageStatus: ResumeStorageStatus = {
    uploaded: false,
    bucket: "resumes",
    path: null,
  };

  try {
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from("resumes")
      .upload(objectPath, buffer, {
        contentType: canonicalMime,
        upsert: false,
      });

    if (uploadError) {
      storageStatus.error = uploadError.message;
    } else {
      storageStatus.uploaded = true;
      storageStatus.path = uploadData?.path ?? objectPath;
    }
  } catch (err) {
    storageStatus.error =
      err instanceof Error ? err.message : "Failed to upload to private storage.";
  }

  try {
    const extraction = await extractResumeContentFromBuffer(buffer, docType);
    const { parsed, extractedFieldCount, warnings: parseWarnings } = parseResumeText(
      extraction.text,
      { annotationLinks: extraction.links }
    );

    const warnings = [...extraction.warnings, ...parseWarnings];

    if (!storageStatus.uploaded) {
      warnings.unshift(
        `Private Supabase storage upload did not complete (${
          storageStatus.error ?? "bucket or policy unavailable"
        }). Extracted fields below are parsed locally for review only.`
      );
    }

    return NextResponse.json(
      {
        ok: true,
        fileName: sanitizedFileName,
        fileSize: buffer.byteLength,
        fileType: docType,
        extractionMethod: extraction.method,
        pagesProcessed: extraction.pagesProcessed,
        totalPages: extraction.totalPages,
        storage: storageStatus,
        parsed,
        extractedFieldCount,
        warnings,
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof ResumeParseError) {
      return NextResponse.json(
        {
          ok: false,
          code: error.code,
          error: error.message,
          storage: storageStatus,
        },
        { status: 422 }
      );
    }

    return NextResponse.json(
      {
        ok: false,
        code: "PARSE_FAILED",
        error:
          "Failed to parse the uploaded resume. Please try another file or enter your details manually.",
        storage: storageStatus,
      },
      { status: 500 }
    );
  }
}
