import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getActiveAccountSuspension } from "@/features/auth/auth.queries";
import {
  extractAvtiveSlug,
  normalizeEmail,
  normalizeHandle,
  normalizePhone,
  normalizeWebsiteUrl,
  type CardMatchApiResponse,
  type PlatformMatchedProfile,
} from "@/features/dashboard/card-scanner.helpers";
import { getSiteUrl, isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const cardMatchRequestSchema = z.object({
  name: z.string().trim().max(120).optional().default(""),
  email: z.string().trim().max(160).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  company: z.string().trim().max(120).optional().default(""),
  website: z.string().trim().max(240).optional().default(""),
  handle: z.string().trim().max(120).optional().default(""),
  title: z.string().trim().max(120).optional().default(""),
});

function getConfiguredSiteHosts(): string[] {
  try {
    const parsed = new URL(getSiteUrl());
    return parsed.hostname ? [parsed.hostname] : [];
  } catch {
    return [];
  }
}

/**
 * Authenticated business card platform-user matcher (`POST /api/dashboard/card-scan/match`).
 * Matches strictly by exact normalized identifiers in priority order:
 *   1. Explicit Avtive profile URL or Avtive handle
 *   2. Normalized email (`contact_information.email`)
 *   3. Normalized phone (`contact_information.phone` + `country_code`)
 * Never performs fuzzy name-only matching, never exposes private user data, and excludes the caller.
 */
export async function POST(request: NextRequest) {
  if (!isPublicSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase backend is not configured." },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Please sign in to search for registered Avtive profiles." },
      { status: 401 }
    );
  }
  const suspension = await getActiveAccountSuspension(user.id);
  if (suspension.suspended) {
    return NextResponse.json({ error: "Account suspended." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = cardMatchRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Please check the submitted card details.",
      },
      { status: 400 }
    );
  }

  const raw = parsed.data;
  const normalizedEmail = normalizeEmail(raw.email);
  const normalizedPhone = normalizePhone(raw.phone);
  const normalizedWebsite = normalizeWebsiteUrl(raw.website);
  const normalizedHandle = normalizeHandle(raw.handle);
  const avtiveSlug = extractAvtiveSlug(
    { handle: raw.handle, website: raw.website },
    getConfiguredSiteHosts()
  );

  const externalFallback: CardMatchApiResponse = {
    matchType: "EXTERNAL_CONTACT",
    contact: {
      name: raw.name,
      email: normalizedEmail ?? "",
      phone: normalizedPhone ?? "",
      company: raw.company,
      website: normalizedWebsite ?? "",
      handle: normalizedHandle ?? "",
    },
  };

  // Never match by name or company alone — require at least one exact identifier
  if (!avtiveSlug && !normalizedEmail && !normalizedPhone) {
    return NextResponse.json(externalFallback, { status: 200 });
  }

  try {
    const { data: rpcResult, error } = await supabase.rpc(
      "match_public_profile_from_card",
      {
        p_avtive_slug: avtiveSlug,
        p_email: normalizedEmail,
        p_phone: normalizedPhone,
      }
    );

    if (error) {
      if (
        error.code === "PGRST202" ||
        error.code === "42883" ||
        error.code === "PGRST205" ||
        error.code === "42P01"
      ) {
        return NextResponse.json(
          {
            error:
              "Platform profile matching migration has not been applied to Supabase yet.",
          },
          { status: 503 }
        );
      }
      return NextResponse.json(
        { error: "Could not check Avtive profiles right now. Please try again." },
        { status: 500 }
      );
    }

    const result = (rpcResult ?? {}) as {
      status?: string;
      profile?: Partial<PlatformMatchedProfile> | null;
    };

    if (result.status === "rate_limited") {
      return NextResponse.json(
        {
          error:
            "Too many profile match attempts. Please wait a few minutes before retrying.",
        },
        { status: 429 }
      );
    }

    if (result.status === "unauthenticated") {
      return NextResponse.json(
        { error: "Please sign in to search for registered Avtive profiles." },
        { status: 401 }
      );
    }

    if (
      result.status === "matched" &&
      result.profile &&
      typeof result.profile.usernameSlug === "string" &&
      result.profile.usernameSlug.trim()
    ) {
      const slug = result.profile.usernameSlug.trim();
      const responsePayload: CardMatchApiResponse = {
        matchType: "PLATFORM_USER",
        profile: {
          name:
            typeof result.profile.name === "string" && result.profile.name.trim()
              ? result.profile.name.trim()
              : "Avtive Member",
          title:
            typeof result.profile.title === "string"
              ? result.profile.title.trim()
              : "",
          organization:
            typeof result.profile.organization === "string"
              ? result.profile.organization.trim()
              : "",
          usernameSlug: slug,
          profileUrl: `/p/${encodeURIComponent(slug)}`,
          avatarUrl:
            typeof result.profile.avatarUrl === "string" &&
            result.profile.avatarUrl.trim()
              ? result.profile.avatarUrl.trim()
              : null,
        },
      };
      return NextResponse.json(responsePayload, { status: 200 });
    }

    return NextResponse.json(externalFallback, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Unexpected error while checking Avtive profiles." },
      { status: 500 }
    );
  }
}
