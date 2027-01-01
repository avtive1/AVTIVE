import { NextResponse, type NextRequest } from "next/server";
import { getActiveAccountSuspension } from "@/features/auth/auth.queries";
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
  assessResumeDocument,
  extractResumeContentFromBuffer,
  NOT_A_RESUME_ERROR_MESSAGE,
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
  const suspension = await getActiveAccountSuspension(user.id);
  if (suspension.suspended) {
    return NextResponse.json(
      { ok: false, code: "FORBIDDEN", error: "Account suspended." },
      { status: 403 }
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

  const fileEntries = formData.getAll("file");
  if (fileEntries.length > 1) {
    return NextResponse.json(
      {
        ok: false,
        code: "UNSUPPORTED_FILE",
        error: "Please upload only one resume file at a time.",
      },
      { status: 400 }
    );
  }

  const fileEntry = fileEntries[0];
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

  // Parse before uploading so unreadable/failed scans never leave orphaned objects in Storage.
  const startedAt = Date.now();
  let extraction: Awaited<ReturnType<typeof extractResumeContentFromBuffer>>;
  let parsed: ReturnType<typeof parseResumeText>["parsed"];
  let extractedFieldCount: number;
  let parseWarnings: string[];

  try {
    extraction = await extractResumeContentFromBuffer(buffer, docType);
    const parsedResult = parseResumeText(extraction.text, {
      annotationLinks: extraction.links,
    });
    const assessment = assessResumeDocument(
      extraction.text,
      parsedResult.parsed,
      extraction.method
    );

    if (!assessment.isResume) {
      if (assessment.status === "ambiguous") {
        throw new ResumeParseError(
          "AMBIGUOUS_RESUME",
          assessment.reason ||
            "OCR readability was too low to confirm resume details. Please retry with a clearer file or enter details manually."
        );
      }
      throw new ResumeParseError(
        "NOT_A_RESUME",
        assessment.reason || NOT_A_RESUME_ERROR_MESSAGE
      );
    }

    parsed = parsedResult.parsed;
    extractedFieldCount = parsedResult.extractedFieldCount;
    parseWarnings = parsedResult.warnings;
  } catch (error) {
    if (error instanceof ResumeParseError) {
      console.warn("[onboarding/resume] parse rejected", {
        stage: "parse",
        fileType: docType,
        code: error.code,
        durationMs: Date.now() - startedAt,
      });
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

    console.error("[onboarding/resume] unexpected parse error", {
      stage: "parse",
      fileType: docType,
      errorName: error instanceof Error ? error.name : "UnknownError",
      durationMs: Date.now() - startedAt,
    });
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

  try {
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from("resumes")
      .upload(objectPath, buffer, {
        contentType: canonicalMime,
        upsert: false,
      });

    if (uploadError) {
      console.error("[onboarding/resume] private storage upload failed");
      storageStatus.error = "Private storage bucket or policy is currently unavailable.";
    } else {
      storageStatus.uploaded = true;
      storageStatus.path = uploadData?.path ?? objectPath;
    }
  } catch {
    console.error("[onboarding/resume] unexpected private storage upload error");
    storageStatus.error = "Failed to upload to private storage.";
  }

  const warnings = [...extraction.warnings, ...parseWarnings];

  if (!storageStatus.uploaded) {
    warnings.unshift(
      `Private Supabase storage upload did not complete (${
        storageStatus.error ?? "bucket or policy unavailable"
      }). Extracted fields below are parsed locally for review only.`
    );
  }

  const missingFields: string[] = [];
  if (!parsed.fullName.trim()) missingFields.push("Full Name");
  if (!parsed.jobTitle.trim()) missingFields.push("Job Title");
  if (!parsed.organization.trim()) missingFields.push("Organization");
  if (!parsed.email.trim()) missingFields.push("Email");
  if (!parsed.phone.trim()) missingFields.push("Phone");
  if (!parsed.location?.trim()) missingFields.push("Location");
  if (!parsed.about.trim()) missingFields.push("About");
  if (parsed.skills.length === 0) missingFields.push("Skills");

  // Persist user-scoped onboarding draft to PostgreSQL so refresh/route-changes/OAuth
  // recover extracted fields reliably (strictly scoped to user.id via RLS, 7-day TTL).
  try {
    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + 7 * 24 * 60 * 60 * 1000
    ).toISOString();
    await supabase.from("onboarding_resume_drafts").upsert(
      {
        user_id: user.id,
        source: "resume",
        file_name: sanitizedFileName,
        file_size: buffer.byteLength,
        mime_type: canonicalMime,
        extraction_method: extraction.method,
        storage_path: storageStatus.path,
        parsed_fields: parsed as unknown as import("@/types/database.types").Json,
        edited_fields: {},
        warnings: warnings as unknown as import("@/types/database.types").Json,
        missing_fields: missingFields as unknown as import("@/types/database.types").Json,
        expires_at: expiresAt,
        updated_at: now.toISOString(),
      },
      { onConflict: "user_id" }
    );
  } catch {
    // Graceful fallback if Migration #17 has not yet been applied
  }

  console.info("[onboarding/resume] parsed successfully", {
    stage: "complete",
    fileType: docType,
    method: extraction.method,
    pagesProcessed: extraction.pagesProcessed,
    totalPages: extraction.totalPages,
    extractedFieldCount,
    missingFieldsCount: missingFields.length,
    storageUploaded: storageStatus.uploaded,
    durationMs: Date.now() - startedAt,
  });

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
      missingFields,
      warnings,
    },
    { status: 200 }
  );
}
