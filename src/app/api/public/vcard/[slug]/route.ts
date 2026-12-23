import { NextResponse, type NextRequest } from "next/server";
import { lookupPublicCardBySlug } from "@/features/cards/cards.queries";
import { getCardShareEligibilityBySlug } from "@/features/cards/share-eligibility";
import { generateVCardString } from "@/features/cards/cards.types";
import { getSiteUrl } from "@/lib/env";

export const runtime = "nodejs";

/**
 * Generates and downloads an RFC vCard (.vcf) contact file for a published public card slug.
 * Blocks download with HTTP 403 until profile completion reaches 100%.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const lookup = await lookupPublicCardBySlug(slug);

  if (lookup.status === "error") {
    return NextResponse.json(
      { ok: false, error: lookup.message },
      { status: 503 }
    );
  }

  if (lookup.status === "not_found") {
    const eligibility = await getCardShareEligibilityBySlug(slug);
    if (eligibility.exists && !eligibility.isShareable) {
      return NextResponse.json(
        {
          ok: false,
          error: eligibility.isPublic
            ? "Profile must be 100% complete before sharing or downloading a vCard."
            : "This profile is private and cannot be downloaded.",
          completionPercent: eligibility.completionPercent,
        },
        { status: 403 }
      );
    }
    return NextResponse.json(
      { ok: false, error: "Public profile not found." },
      { status: 404 }
    );
  }

  const card = lookup.card;

  const eligibility = await getCardShareEligibilityBySlug(slug, card);
  if (!eligibility.isShareable) {
    return NextResponse.json(
      {
        ok: false,
        error: "Profile must be 100% complete before sharing or downloading a vCard.",
        completionPercent: eligibility.completionPercent,
      },
      { status: 403 }
    );
  }

  let siteUrl = request.nextUrl.origin.replace(/\/+$/, "");
  try {
    siteUrl = getSiteUrl();
  } catch {
    // Fall back to incoming request origin when NEXT_PUBLIC_SITE_URL is unset
  }
  const profileUrl = `${siteUrl}/p/${encodeURIComponent(card.usernameSlug)}`;

  const vcf = generateVCardString(card, profileUrl);
  const safeFilename = `${card.usernameSlug.replace(/[^a-z0-9-]/gi, "") || "contact"}.vcf`;

  return new NextResponse(vcf, {
    status: 200,
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safeFilename}"`,
      "Cache-Control": "no-store",
    },
  });
}
