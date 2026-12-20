import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getActiveAccountSuspension,
  getPlatformAdminRecord,
} from "@/features/auth/auth.queries";
import { isServerSupabaseAdminConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Platform Admin-only private verification evidence viewer (`GET /api/admin/verification-doc`).
 * Verifies the caller has an active row in `public.platform_admins`, validates the verification ID
 * and slot, and issues a 60-second signed URL without exposing public links.
 */
export async function GET(request: NextRequest) {
  if (!isServerSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Admin service is not configured." },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const suspension = await getActiveAccountSuspension(user.id);
  if (suspension.suspended) {
    return NextResponse.json({ error: "Account suspended" }, { status: 403 });
  }

  const adminRecord = await getPlatformAdminRecord(user.id);
  if (
    !adminRecord.isAdmin ||
    !adminRecord.adminRole ||
    (adminRecord.adminRole !== "super_admin" &&
      adminRecord.adminRole !== "verifier")
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const verificationId = request.nextUrl.searchParams.get("id")?.trim() ?? "";
  const slot = request.nextUrl.searchParams.get("slot")?.trim() ?? "document_front";

  if (!z.string().uuid().safeParse(verificationId).success) {
    return NextResponse.json({ error: "Invalid verification ID." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: row } = await admin
    .from("identity_verifications")
    .select(
      "document_front_path, document_back_path, selfie_path, address_proof_path"
    )
    .eq("id", verificationId)
    .maybeSingle();

  if (!row) {
    return NextResponse.json({ error: "Verification not found." }, { status: 404 });
  }

  const pathBySlot: Record<string, string | null> = {
    document_front: row.document_front_path,
    document_back: row.document_back_path,
    selfie: row.selfie_path,
    address_proof: row.address_proof_path,
  };
  const storagePath = pathBySlot[slot] ?? null;

  if (!storagePath) {
    return NextResponse.json({ error: "Document slot not uploaded." }, { status: 404 });
  }

  const { data: signed, error } = await admin.storage
    .from("identity-documents")
    .createSignedUrl(storagePath, 60);

  if (error || !signed?.signedUrl) {
    return NextResponse.json(
      { error: "Could not generate signed document URL." },
      { status: 500 }
    );
  }

  return NextResponse.redirect(signed.signedUrl);
}
