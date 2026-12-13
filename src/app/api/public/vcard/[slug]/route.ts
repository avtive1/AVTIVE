import { NextResponse, type NextRequest } from "next/server";
import { getPublicCardBySlug } from "@/features/cards/cards.queries";
import { generateVCardString } from "@/features/cards/cards.types";
import { getSiteUrl } from "@/lib/env";

export const runtime = "nodejs";

/**
 * Generates and downloads an RFC vCard (.vcf) contact file for a published public card slug.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const card = await getPublicCardBySlug(slug);

  if (!card) {
    return NextResponse.json(
      { ok: false, error: "Public profile not found." },
      { status: 404 }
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
