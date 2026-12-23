import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, Lock } from "lucide-react";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import { lookupPublicCardBySlug } from "@/features/cards/cards.queries";
import { getCardShareEligibilityBySlug } from "@/features/cards/share-eligibility";
import { PublicCardClient } from "@/features/leads/components/PublicCardClient";
import { normalizePublicLeadSource } from "@/features/leads/leads.types";
import { resolveRequestSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

function StatusCard({
  icon,
  title,
  message,
  ctaLabel = "Back to avtive",
  ctaHref = "/",
}: {
  icon: "lock" | "error";
  title: string;
  message: string;
  ctaLabel?: string;
  ctaHref?: string;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F9FAFB] px-4 py-12">
      <div className="w-full max-w-md space-y-5 rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
        <div className="flex justify-center">
          <AvtiveLogo href="/" compact />
        </div>
        <div
          className={`mx-auto flex size-12 items-center justify-center rounded-full ${
            icon === "error"
              ? "bg-red-50 text-red-600"
              : "bg-amber-50 text-amber-600"
          }`}
        >
          {icon === "error" ? (
            <AlertTriangle className="size-5" />
          ) : (
            <Lock className="size-5" />
          )}
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-semibold text-gray-900">{title}</h1>
          <p className="text-sm text-gray-600">{message}</p>
        </div>
        <Link
          href={ctaHref}
          className="inline-flex h-10 items-center justify-center rounded-lg bg-[#335CFF] px-5 text-sm font-semibold text-white hover:bg-[#294EE0]"
        >
          {ctaLabel}
        </Link>
      </div>
    </main>
  );
}

/**
 * Public Digital Business Card route (`/p/[slug]`).
 * Distinguishes:
 * - Backend / RPC errors -> clean retryable unavailable screen (never misleading 404).
 * - Genuinely unknown or invalid slugs -> HTTP 404.
 * - Private cards -> locked private screen (no PII leaked).
 * - Incomplete cards (<100%) -> locked "Profile Not Yet Shared" screen (no PII leaked).
 * - Eligible public 100%-complete cards -> full public card without login.
 */
export default async function PublicDigitalCardPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ src?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const lookup = await lookupPublicCardBySlug(slug);

  if (lookup.status === "error") {
    return (
      <StatusCard
        icon="error"
        title="Unable to Load Card Right Now"
        message={lookup.message}
        ctaLabel="Back to avtive"
        ctaHref="/"
      />
    );
  }

  if (lookup.status === "not_found") {
    const eligibility = await getCardShareEligibilityBySlug(slug);

    if (eligibility.reason === "error") {
      return (
        <StatusCard
          icon="error"
          title="Unable to Load Card Right Now"
          message="We couldn't verify this digital business card right now. Please try again shortly."
        />
      );
    }

    if (eligibility.exists && !eligibility.isPublic) {
      return (
        <StatusCard
          icon="lock"
          title="This Card Is Private"
          message="The owner has turned off public sharing for this digital business card."
        />
      );
    }

    if (eligibility.exists && eligibility.completionPercent < 100) {
      return (
        <StatusCard
          icon="lock"
          title="Profile Not Yet Shared"
          message="This digital business card will be available once its owner completes 100% of their profile."
        />
      );
    }

    notFound();
  }

  const card = lookup.card;
  const eligibility = await getCardShareEligibilityBySlug(slug, card);

  if (eligibility.reason === "error") {
    return (
      <StatusCard
        icon="error"
        title="Unable to Load Card Right Now"
        message="We couldn't verify this digital business card right now. Please try again shortly."
      />
    );
  }

  if (!eligibility.isShareable) {
    return (
      <StatusCard
        icon="lock"
        title={
          eligibility.isPublic
            ? "Profile Not Yet Shared"
            : "This Card Is Private"
        }
        message={
          eligibility.isPublic
            ? "This digital business card will be available once its owner completes 100% of their profile."
            : "The owner has turned off public sharing for this digital business card."
        }
      />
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
          avtive
        </Link>
      </footer>
    </main>
  );
}
