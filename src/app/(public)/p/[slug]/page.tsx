import Link from "next/link";
import { notFound } from "next/navigation";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import { getPublicCardBySlug } from "@/features/cards/cards.queries";
import { PublicCardClient } from "@/features/leads/components/PublicCardClient";
import { normalizePublicLeadSource } from "@/features/leads/leads.types";
import { getSiteUrl } from "@/lib/env";

export const dynamic = "force-dynamic";

/**
 * Public Individual Digital Business Card route (`/p/[slug]`) matching Avtive.pdf Pages 56–57.
 * Reads strictly whitelisted public card + Lead Capture fields via `get_public_card` RPC;
 * returns 404 when private or missing.
 */
export default async function PublicDigitalCardPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ src?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const card = await getPublicCardBySlug(slug);

  if (!card) {
    notFound();
  }

  let profileUrl = `/p/${encodeURIComponent(card.usernameSlug)}`;
  try {
    profileUrl = `${getSiteUrl()}/p/${encodeURIComponent(card.usernameSlug)}`;
  } catch {
    // Keep relative URL when site URL env is unset
  }

  const hasExplicitShareSource = Boolean(query.src && query.src.trim());
  const source = normalizePublicLeadSource(query.src);

  return (
    <main className="flex min-h-screen flex-col items-center justify-between bg-[#F3F4F6] px-4 py-8 sm:py-12">
      <div className="w-full max-w-[420px] space-y-4">
        <div className="flex items-center justify-between px-1">
          <AvtiveLogo href="/" />
          <a
            href={`/api/public/vcard/${encodeURIComponent(card.usernameSlug)}`}
            className="text-xs font-medium text-[#335CFF] hover:underline"
          >
            Download .vcf
          </a>
        </div>

        <PublicCardClient
          card={card}
          profileUrl={profileUrl}
          source={source}
          autoOpenLeadCapture={hasExplicitShareSource}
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
