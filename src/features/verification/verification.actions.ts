"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getActiveAccountSuspension } from "@/features/auth/auth.queries";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

const submitVerificationSchema = z.object({
  method: z.enum([
    "cnic",
    "passport",
    "selfie",
    "address_proof",
    "linkedin",
    "composite",
  ]),
  documentFrontPath: z.string().trim().max(300).optional().nullable(),
  documentBackPath: z.string().trim().max(300).optional().nullable(),
  selfiePath: z.string().trim().max(300).optional().nullable(),
  addressProofPath: z.string().trim().max(300).optional().nullable(),
  linkedinUrl: z
    .string()
    .trim()
    .max(240)
    .url("Please enter a valid LinkedIn profile URL.")
    .refine(
      (val) => /^https?:\/\//i.test(val),
      "LinkedIn URL must start with https:// or http://."
    )
    .optional()
    .or(z.literal("")),
  submissionNotes: z.string().trim().max(500).optional().default(""),
});

export type VerificationActionResult =
  | { ok: true; id: string; message: string }
  | { ok: false; message: string };

/**
 * Submits private identity verification evidence for Platform Admin review (`ONB.06–ONB.07`).
 * Always creates a `pending` record; users can never self-approve.
 */
export async function submitIdentityVerificationAction(
  input: z.infer<typeof submitVerificationSchema>
): Promise<VerificationActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const parsed = submitVerificationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ?? "Please review your verification submission.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }
  const suspension = await getActiveAccountSuspension(user.id);
  if (suspension.suspended) {
    return { ok: false, message: "Your account is currently suspended." };
  }

  const d = parsed.data;
  // Ensure every referenced storage path belongs strictly to this authenticated user's prefix
  // and contains no directory traversal segments.
  const paths = [
    d.documentFrontPath,
    d.documentBackPath,
    d.selfiePath,
    d.addressProofPath,
  ].filter((p): p is string => Boolean(p));

  for (const p of paths) {
    if (
      !p.startsWith(`${user.id}/`) ||
      p.includes("..") ||
      p.includes("\\")
    ) {
      return { ok: false, message: "Invalid verification document reference." };
    }
  }

  if (paths.length === 0 && !d.linkedinUrl) {
    return {
      ok: false,
      message:
        "Please upload at least one verification document or provide your LinkedIn profile URL.",
    };
  }

  // Prevent duplicate active pending submission
  const { data: activePending } = await supabase
    .from("identity_verifications")
    .select("id")
    .eq("user_id", user.id)
    .in("status", ["pending", "under_review"])
    .limit(1)
    .maybeSingle();

  if (activePending) {
    return {
      ok: false,
      message:
        "You already have a verification submission currently under review.",
    };
  }

  // Map "composite" (Full Verification Bundle) onto a primary DB-valid method so it works
  // against the live schema CHECK constraint (`cnic|passport|selfie|address_proof|email|linkedin`)
  // while preserving full multi-document bundle context in submission_notes.
  const resolvedDbMethod =
    d.method === "composite"
      ? d.documentFrontPath || d.documentBackPath
        ? "cnic"
        : d.selfiePath
          ? "selfie"
          : d.addressProofPath
            ? "address_proof"
            : "linkedin"
      : d.method;
  const bundlePrefix =
    d.method === "composite" ? "[Full Verification Bundle] " : "";
  const combinedNotes = `${bundlePrefix}${d.submissionNotes || ""}`.trim().slice(0, 500) || null;

  const { data: inserted, error } = await supabase
    .from("identity_verifications")
    .insert({
      user_id: user.id,
      method: resolvedDbMethod,
      document_front_path: d.documentFrontPath || null,
      document_back_path: d.documentBackPath || null,
      selfie_path: d.selfiePath || null,
      address_proof_path: d.addressProofPath || null,
      linkedin_url: d.linkedinUrl || null,
      submission_notes: combinedNotes,
      status: "pending",
    })
    .select("id")
    .single();

  if (error || !inserted) {
    return {
      ok: false,
      message:
        error?.code === "PGRST205" || error?.code === "42P01"
          ? "Identity verification requires applying the latest V1 database migration."
          : error?.message || "Could not submit verification.",
    };
  }

  revalidatePath("/verification");
  revalidatePath("/profile");
  return {
    ok: true,
    id: inserted.id,
    message:
      "Verification documents submitted privately for Platform Admin review.",
  };
}
