import { getFullUserProfile } from "@/features/profile/profile.queries";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type {
  IdentityVerificationRecord,
  VerificationMethod,
  VerificationStatus,
} from "./verification.types";

export type VerificationBundle = {
  profile: UserProfileBundle;
  submissions: IdentityVerificationRecord[];
  isVerified: boolean;
  emailVerified: boolean;
  tablesReady: boolean;
};

export async function getVerificationBundle(): Promise<VerificationBundle> {
  const profile = await getFullUserProfile();

  if (!isPublicSupabaseConfigured()) {
    return {
      profile,
      submissions: [],
      isVerified: false,
      emailVerified: false,
      tablesReady: false,
    };
  }

  const supabase = await createClient();
  const [authRes, verRes] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("identity_verifications")
      .select(
        "id, method, document_front_path, document_back_path, selfie_path, address_proof_path, linkedin_url, submission_notes, status, reviewer_notes, submitted_at, reviewed_at"
      )
      .eq("user_id", profile.userId)
      .order("submitted_at", { ascending: false })
      .limit(10),
  ]);

  const emailVerified = Boolean(authRes.data.user?.email_confirmed_at);

  if (
    verRes.error &&
    (verRes.error.code === "PGRST205" ||
      verRes.error.code === "42P01" ||
      verRes.error.message?.includes("schema cache"))
  ) {
    return {
      profile,
      submissions: [],
      isVerified: false,
      emailVerified,
      tablesReady: false,
    };
  }

  const submissions: IdentityVerificationRecord[] = (verRes.data ?? []).map(
    (row) => ({
      id: row.id,
      method: row.method as VerificationMethod,
      hasDocumentFront: Boolean(row.document_front_path),
      hasDocumentBack: Boolean(row.document_back_path),
      hasSelfie: Boolean(row.selfie_path),
      hasAddressProof: Boolean(row.address_proof_path),
      linkedinUrl: row.linkedin_url,
      submissionNotes: row.submission_notes,
      status: row.status as VerificationStatus,
      reviewerNotes: row.reviewer_notes,
      submittedAt: row.submitted_at,
      reviewedAt: row.reviewed_at,
    })
  );

  const isVerified = submissions.some((s) => s.status === "approved");

  return {
    profile,
    submissions,
    isVerified,
    emailVerified,
    tablesReady: true,
  };
}
