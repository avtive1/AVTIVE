import { NextResponse, type NextRequest } from "next/server";
import { forgotPasswordSchema } from "@/features/auth/auth.schemas";
import { getSiteUrl, isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

const NON_ENUMERATING_SUCCESS_MESSAGE =
  "If an account exists for that email, a password reset link has been requested.";

/**
 * Non-enumerating password reset request endpoint backed by Supabase Auth.
 */
export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }

  const parsed = forgotPasswordSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Please enter a valid email address." },
      { status: 400 }
    );
  }

  if (!isPublicSupabaseConfigured()) {
    return NextResponse.json(
      {
        error:
          "Authentication service is not configured yet. Configure Supabase environment variables to continue.",
      },
      { status: 503 }
    );
  }

  try {
    const supabase = await createClient();
    const normalizedEmail = parsed.data.email.toLowerCase();
    let siteUrl: string;
    try {
      siteUrl = getSiteUrl();
    } catch {
      siteUrl = new URL(request.url).origin;
    }

    const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
      redirectTo: `${siteUrl}/auth/callback?next=/update-password`,
    });

    if (error) {
      const status =
        typeof error.status === "number" && error.status === 429 ? 429 : 502;
      return NextResponse.json(
        {
          error:
            status === 429
              ? "Too many password reset requests. Please try again later."
              : "Unable to process password reset request right now.",
        },
        { status }
      );
    }

    return NextResponse.json(
      { message: NON_ENUMERATING_SUCCESS_MESSAGE },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to process password reset request." },
      { status: 500 }
    );
  }
}
