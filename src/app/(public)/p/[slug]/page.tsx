import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import { getPublicCardBySlug } from "@/features/cards/cards.queries";
import { getCardShareEligibilityBySlug } from "@/features/cards/share-eligibility";
import { PublicCardClient } from "@/features/leads/components/PublicCardClient";
import { normalizePublicLeadSource } from "@/features/leads/leads.types";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { resolveRequestSiteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Public Individual Digital Business Card route (`/p/[slug]`).
 * Enforces the mandatory 100% profile completion rule for public visitors while
 * allowing authenticated owners to privately preview their card as they finish setup.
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

  const eligibility = await getCardShareEligibilityBySlug(slug, card);
  let viewerIsOwner = false;
  if (!eligibility.isShareable && isPublicSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      viewerIsOwner = Boolean(
        user?.id && eligibility.ownerUserId && user.id === eligibility.ownerUserId
      );
    } catch {
      viewerIsOwner = false;
    }
  }

  if (!eligibility.isShareable && !viewerIsOwner) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[#F9FAFB] px-4 py-12">
        <div className="w-full max-w-md space-y-5 rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          <div className="flex justify-center">
            <AvtiveLogo href="/" compact />
          </div>
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <Lock className="size-5" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-semibold text-gray-900">
              Profile Not Yet Shared
            </h1>
            <p className="text-sm text-gray-600">
              This digital business card will be available once its owner
              completes 100% of their profile.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex h-10 items-center justify-center rounded-lg bg-[#335CFF] px-5 text-sm font-semibold text-white hover:bg-[#294EE0]"
          >
            Back to avtive
          </Link>
        </div>
      </main>
    );
  }

  const siteUrl = await resolveRequestSiteUrl();
  const profileUrl = `${siteUrl}/p/${encodeURIComponent(card.usernameSlug)}`;

  const hasExplicitShareSource = Boolean(query.src && query.src.trim());
  const source = normalizePublicLeadSource(query.src);

  return (
    <main className="flex min-h-screen flex-col items-center justify-between bg-[#F3F4F6] px-4 py-8 sm:py-12">
      <div className="w-full max-w-[420px] space-y-4">
        <div className="flex items-center justify-between px-1">
          <AvtiveLogo href="/" />
          {eligibility.isShareable ? (
            <a
              href={`/api/public/vcard/${encodeURIComponent(card.usernameSlug)}`}
              className="text-xs font-medium text-[#335CFF] hover:underline"
            >
              Download .vcf
            </a>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
              <Lock className="size-3" />
              Private Preview
            </span>
          )}
        </div>

        {!eligibility.isShareable && viewerIsOwner ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            <p className="font-semibold">
              Public sharing is locked ({eligibility.completionPercent}% complete)
            </p>
            <p className="mt-0.5 text-amber-800">
              Complete 100% of your profile before others can view or save this
              card.{" "}
              <Link
                href="/profile"
                className="font-semibold underline underline-offset-2"
              >
                Complete Profile
              </Link>
            </p>
          </div>
        ) : null}

        <PublicCardClient
          card={
            eligibility.isShareable
              ? card
              : {
                  ...card,
                  leadCapture: card.leadCapture
                    ? { ...card.leadCapture, enabled: false }
                    : undefined,
                }
          }
          profileUrl={profileUrl}
          source={source}
          autoOpenLeadCapture={eligibility.isShareable && hasExplicitShareSource}
        />
      </div>

      <footer className="mt-8 text-center text-xs text-gray-500">
        Powered by{" "}
        <Link href="/" className="font-semibold text-gray-800 hover:underline">
          avtive
        </Link>
      </footer>
    </main>
  );
}
