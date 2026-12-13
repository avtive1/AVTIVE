import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { isExternalOAuthProviderConfigured } from "@/features/dashboard/integrations.queries";
import type { LinkedPlatformId } from "@/features/dashboard/integrations.types";
import { getSiteUrl, isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_PROVIDERS = new Set<LinkedPlatformId>([
  "google",
  "linkedin",
  "instagram",
  "facebook",
  "x",
]);

function getBaseSiteUrl(request: NextRequest): string {
  try {
    return getSiteUrl();
  } catch {
    return request.nextUrl.origin;
  }
}

/**
 * Initiates a verified server-side OAuth authorization flow for Linked Accounts
 * (`GET /api/linked-accounts/[provider]/connect`).
 * Never fakes connected status when provider OAuth credentials are missing.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider: rawProvider } = await context.params;
  const provider = rawProvider.trim().toLowerCase() as LinkedPlatformId;
  const siteUrl = getBaseSiteUrl(request);
  const returnUrl = new URL("/dashboard/linked-accounts", siteUrl);

  if (!ALLOWED_PROVIDERS.has(provider)) {
    returnUrl.searchParams.set("error", "unsupported_provider");
    return NextResponse.redirect(returnUrl);
  }

  if (!isPublicSupabaseConfigured()) {
    returnUrl.searchParams.set("error", "supabase_unconfigured");
    return NextResponse.redirect(returnUrl);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(new URL("/login", siteUrl));
  }

  const configCheck = isExternalOAuthProviderConfigured(provider);
  if (!configCheck.configured) {
    returnUrl.searchParams.set("error", "provider_unconfigured");
    returnUrl.searchParams.set("provider", provider);
    return NextResponse.redirect(returnUrl);
  }

  if (provider === "google") {
    const { data, error } = await supabase.auth.linkIdentity({
      provider: "google",
      options: {
        redirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent(
          "/dashboard/linked-accounts?connected=google"
        )}`,
      },
    });

    if (error || !data?.url) {
      returnUrl.searchParams.set("error", "oauth_init_failed");
      returnUrl.searchParams.set("provider", "google");
      return NextResponse.redirect(returnUrl);
    }

    return NextResponse.redirect(data.url);
  }

  const state = crypto.randomBytes(24).toString("hex");
  const callbackUrl = `${siteUrl}/api/linked-accounts/${provider}/callback`;
  let authorizeUrl: URL;

  if (provider === "instagram") {
    returnUrl.searchParams.set("error", "instagram_business_api_required");
    returnUrl.searchParams.set("provider", "instagram");
    return NextResponse.redirect(returnUrl);
  }

  if (provider === "linkedin") {
    authorizeUrl = new URL("https://www.linkedin.com/oauth/v2/authorization");
    authorizeUrl.searchParams.set("response_type", "code");
    authorizeUrl.searchParams.set(
      "client_id",
      process.env.LINKEDIN_CLIENT_ID!.trim()
    );
    authorizeUrl.searchParams.set("redirect_uri", callbackUrl);
    authorizeUrl.searchParams.set("scope", "openid profile email");
    authorizeUrl.searchParams.set("state", state);
  } else if (provider === "facebook") {
    authorizeUrl = new URL("https://www.facebook.com/v21.0/dialog/oauth");
    authorizeUrl.searchParams.set(
      "client_id",
      process.env.META_APP_ID!.trim()
    );
    authorizeUrl.searchParams.set("redirect_uri", callbackUrl);
    authorizeUrl.searchParams.set("scope", "public_profile");
    authorizeUrl.searchParams.set("state", state);
  } else {
    // X (Twitter) OAuth 2.0 PKCE
    const codeVerifier = crypto.randomBytes(32).toString("base64url");
    const codeChallenge = crypto
      .createHash("sha256")
      .update(codeVerifier)
      .digest("base64url");
    authorizeUrl = new URL("https://twitter.com/i/oauth2/authorize");
    authorizeUrl.searchParams.set("response_type", "code");
    authorizeUrl.searchParams.set(
      "client_id",
      process.env.X_CLIENT_ID!.trim()
    );
    authorizeUrl.searchParams.set("redirect_uri", callbackUrl);
    authorizeUrl.searchParams.set("scope", "users.read offline.access");
    authorizeUrl.searchParams.set("state", state);
    authorizeUrl.searchParams.set("code_challenge", codeChallenge);
    authorizeUrl.searchParams.set("code_challenge_method", "S256");

    const response = NextResponse.redirect(authorizeUrl);
    response.cookies.set(`avtive_oauth_state_${provider}`, `${state}.${codeVerifier}`, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/api/linked-accounts",
      maxAge: 600,
    });
    return response;
  }

  const response = NextResponse.redirect(authorizeUrl);
  response.cookies.set(`avtive_oauth_state_${provider}`, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/linked-accounts",
    maxAge: 600,
  });
  return response;
}
