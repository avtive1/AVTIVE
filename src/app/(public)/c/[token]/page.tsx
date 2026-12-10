import crypto from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import { ConnectionResponseCard } from "@/features/leads/components/ConnectionResponseCard";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type InviteSummaryJson = {
  status?: string;
  contact_name?: string;
  owner_name?: string;
  owner_title?: string | null;
  owner_slug?: string | null;
};

/**
 * Recipient connection Accept / Reject confirmation route (`/c/[token]`).
 */
export default async function ConnectionResponsePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const cleanToken = token.trim();
  if (cleanToken.length < 16 || !isPublicSupabaseConfigured()) {
    notFound();
  }

  const tokenHash = crypto
    .createHash("sha256")
    .update(cleanToken)
    .digest("hex");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_connection_invite_summary", {
    p_token_hash: tokenHash,
  });

  if (error || !data || typeof data !== "object") {
    notFound();
  }

  const summary = data as InviteSummaryJson;
  const status =
    summary.status === "accepted" || summary.status === "rejected"
      ? summary.status
      : "pending";

  return (
    <main className="flex min-h-screen flex-col items-center justify-between bg-[#F3F4F6] px-4 py-10">
      <div className="w-full max-w-[440px]">
        <div className="mb-6 flex justify-center">
          <AvtiveLogo href="/" />
        </div>

        <ConnectionResponseCard
          token={cleanToken}
          ownerName={summary.owner_name || "Avtive Member"}
          ownerTitle={summary.owner_title ?? null}
          ownerSlug={summary.owner_slug ?? null}
          contactName={summary.contact_name || "Guest"}
          initialStatus={status}
        />
      </div>

      <footer className="mt-8 text-center text-xs text-gray-500">
        Powered by{" "}
        <Link href="/" className="font-semibold text-gray-800 hover:underline">
          Avtive
        </Link>
      </footer>
    </main>
  );
}
