import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { isExternalOAuthProviderConfigured } from "@/features/dashboard/integrations.queries";
import type { LinkedPlatformId } from "@/features/dashboard/integrations.types";
import { getSiteUrl, isPublicSupabaseConfigured } from "@/lib/env";
import { encryptOAuthToken } from "@/lib/security/token-crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXTERNAL_PROVIDERS = new Set<LinkedPlatformId>([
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
 * OAuth 2.0 callback for external Linked Accounts (`GET /api/linked-accounts/[provider]/callback`).
 * Validates CSRF state, exchanges code server-side, encrypts tokens with AES-256-GCM into
 * server-only `public.linked_account_secrets`, and records verified status in `public.linked_accounts`.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider: rawProvider } = await context.params;
  const provider = rawProvider.trim().toLowerCase() as LinkedPlatformId;
  const siteUrl = getBaseSiteUrl(request);
  const returnUrl = new URL("/dashboard/linked-accounts", siteUrl);

  const clearStateAndRedirect = (url: URL) => {
    const res = NextResponse.redirect(url);
    res.cookies.set(`avtive_oauth_state_${provider}`, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/api/linked-accounts",
      maxAge: 0,
    });
    return res;
  };

  if (!EXTERNAL_PROVIDERS.has(provider) || !isPublicSupabaseConfigured()) {
    returnUrl.searchParams.set("error", "unsupported_provider");
    return clearStateAndRedirect(returnUrl);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return clearStateAndRedirect(new URL("/login", siteUrl));
  }

  if (provider === "instagram") {
    returnUrl.searchParams.set("error", "instagram_business_api_required");
    returnUrl.searchParams.set("provider", "instagram");
    return clearStateAndRedirect(returnUrl);
  }

  const configCheck = isExternalOAuthProviderConfigured(provider);
  if (!configCheck.configured) {
    returnUrl.searchParams.set("error", "provider_unconfigured");
    returnUrl.searchParams.set("provider", provider);
    return clearStateAndRedirect(returnUrl);
  }

  const code = request.nextUrl.searchParams.get("code")?.trim();
  const returnedState = request.nextUrl.searchParams.get("state")?.trim();
  const cookieVal = request.cookies.get(`avtive_oauth_state_${provider}`)?.value;
  const [expectedState, codeVerifier] = (cookieVal ?? "").split(".");

  const statesMatch = (() => {
    if (!returnedState || !expectedState) return false;
    const a = Buffer.from(returnedState, "utf8");
    const b = Buffer.from(expectedState, "utf8");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  })();

  if (!code || !statesMatch) {
    returnUrl.searchParams.set("error", "oauth_state_mismatch");
    returnUrl.searchParams.set("provider", provider);
    return clearStateAndRedirect(returnUrl);
  }

  if (provider === "x" && !codeVerifier) {
    returnUrl.searchParams.set("error", "oauth_state_mismatch");
    returnUrl.searchParams.set("provider", provider);
    return clearStateAndRedirect(returnUrl);
  }

  const callbackUrl = `${siteUrl}/api/linked-accounts/${provider}/callback`;

  try {
    let accessToken = "";
    let refreshToken: string | null = null;
    let expiresInSeconds: number | null = null;
    let providerAccountId = "";
    let accountHandle: string | null = null;
    let profileUrl = "";

    if (provider === "linkedin") {
      const tokenRes = await fetch(
        "https://www.linkedin.com/oauth/v2/accessToken",
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            grant_type: "authorization_code",
            code,
            redirect_uri: callbackUrl,
            client_id: process.env.LINKEDIN_CLIENT_ID!.trim(),
            client_secret: process.env.LINKEDIN_CLIENT_SECRET!.trim(),
          }),
        }
      );
      const tokenJson = (await tokenRes.json().catch(() => null)) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
      } | null;
      if (!tokenRes.ok || !tokenJson?.access_token) {
        throw new Error("LinkedIn token exchange failed.");
      }
      accessToken = tokenJson.access_token;
      refreshToken = tokenJson.refresh_token ?? null;
      expiresInSeconds = tokenJson.expires_in ?? null;

      const userInfoRes = await fetch("https://api.linkedin.com/v2/userinfo", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const profile = (await userInfoRes.json().catch(() => null)) as {
        sub?: string;
        name?: string;
        email?: string;
      } | null;
      if (!userInfoRes.ok || !profile?.sub) {
        throw new Error("LinkedIn user profile lookup failed.");
      }
      providerAccountId = profile.sub;
      accountHandle = profile.name || profile.email || "LinkedIn Account";
      profileUrl = "https://www.linkedin.com/feed/";
    } else if (provider === "facebook") {
      const tokenRes = await fetch(
        "https://graph.facebook.com/v21.0/oauth/access_token",
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            client_id: process.env.META_APP_ID!.trim(),
            client_secret: process.env.META_APP_SECRET!.trim(),
            redirect_uri: callbackUrl,
            code,
          }),
        }
      );
      const tokenJson = (await tokenRes.json().catch(() => null)) as {
        access_token?: string;
        expires_in?: number;
      } | null;
      if (!tokenRes.ok || !tokenJson?.access_token) {
        throw new Error("Meta OAuth token exchange failed.");
      }
      accessToken = tokenJson.access_token;
      expiresInSeconds = tokenJson.expires_in ?? null;

      const meRes = await fetch(
        "https://graph.facebook.com/me?fields=id,name",
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      const meJson = (await meRes.json().catch(() => null)) as {
        id?: string;
        name?: string;
      } | null;
      if (!meRes.ok || !meJson?.id) {
        throw new Error("Meta profile lookup failed.");
      }
      providerAccountId = meJson.id;
      accountHandle = meJson.name || "Facebook account";
      profileUrl = "https://www.facebook.com/";
    } else if (provider === "x") {
      const basic = Buffer.from(
        `${process.env.X_CLIENT_ID!.trim()}:${process.env.X_CLIENT_SECRET!.trim()}`
      ).toString("base64");
      const tokenRes = await fetch("https://api.twitter.com/2/oauth2/token", {
        method: "POST",
        headers: {
          Authorization: `Basic ${basic}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          redirect_uri: callbackUrl,
          code_verifier: codeVerifier || "",
        }),
      });
      const tokenJson = (await tokenRes.json().catch(() => null)) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
      } | null;
      if (!tokenRes.ok || !tokenJson?.access_token) {
        throw new Error("X OAuth token exchange failed.");
      }
      accessToken = tokenJson.access_token;
      refreshToken = tokenJson.refresh_token ?? null;
      expiresInSeconds = tokenJson.expires_in ?? null;

      const meRes = await fetch("https://api.twitter.com/2/users/me", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const meJson = (await meRes.json().catch(() => null)) as {
        data?: { id?: string; username?: string };
      } | null;
      if (!meRes.ok || !meJson?.data?.id) {
        throw new Error("X profile lookup failed.");
      }
      providerAccountId = meJson.data.id;
      accountHandle = meJson.data.username
        ? `@${meJson.data.username}`
        : "X Account";
      profileUrl = meJson.data.username
        ? `https://x.com/${encodeURIComponent(meJson.data.username)}`
        : "https://x.com/";
    }

    // Encrypt tokens BEFORE writing linked_accounts so encryption failures never create orphaned connected rows
    const encryptedAccessToken = encryptOAuthToken(accessToken);
    const encryptedRefreshToken = refreshToken
      ? encryptOAuthToken(refreshToken)
      : null;

    const admin = createAdminClient();
    const { data: linkedRow, error: upsertError } = await admin
      .from("linked_accounts")
      .upsert(
        {
          user_id: user.id,
          provider,
          provider_account_id: providerAccountId,
          account_handle: accountHandle,
          profile_url: profileUrl,
          status: "connected",
          connected_at: new Date().toISOString(),
        },
        { onConflict: "user_id,provider" }
      )
      .select("id")
      .single();

    if (upsertError || !linkedRow) {
      throw new Error(upsertError?.message || "Failed to save linked account.");
    }

    const expiresAt = expiresInSeconds
      ? new Date(Date.now() + expiresInSeconds * 1000).toISOString()
      : null;

    const { error: secretError } = await admin.from("linked_account_secrets").upsert(
      {
        linked_account_id: linkedRow.id,
        encrypted_access_token: encryptedAccessToken,
        encrypted_refresh_token: encryptedRefreshToken,
        expires_at: expiresAt,
      },
      { onConflict: "linked_account_id" }
    );

    if (secretError) {
      await admin
        .from("linked_accounts")
        .delete()
        .eq("id", linkedRow.id)
        .eq("user_id", user.id);
      throw new Error(secretError.message || "Failed to store encrypted OAuth credentials.");
    }

    returnUrl.searchParams.set("connected", provider);
    return clearStateAndRedirect(returnUrl);
  } catch {
    returnUrl.searchParams.set("error", "oauth_exchange_failed");
    returnUrl.searchParams.set("provider", provider);
    return clearStateAndRedirect(returnUrl);
  }
}
