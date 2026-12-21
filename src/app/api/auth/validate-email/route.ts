import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { extractTrustedClientIp } from "@/lib/security/client-ip";
import { validateEmailDeliverability } from "@/lib/validation/email-domain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const validateEmailBodySchema = z.object({
  email: z.string().max(320),
});

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_HITS = 30;
const rateBuckets = new Map<string, number[]>();

function isRateLimited(ipKey: string): boolean {
  const now = Date.now();
  const cutoff = now - RATE_WINDOW_MS;
  const prev = rateBuckets.get(ipKey) ?? [];
  const recent = prev.filter((ts) => ts > cutoff);
  if (recent.length >= RATE_MAX_HITS) {
    rateBuckets.set(ipKey, recent);
    return true;
  }
  recent.push(now);
  rateBuckets.set(ipKey, recent);
  if (rateBuckets.size > 1000) {
    const oldest = rateBuckets.keys().next().value;
    if (oldest) rateBuckets.delete(oldest);
  }
  return false;
}

/**
 * Server-side email syntax & domain DNS/MX validation endpoint.
 * Does NOT check `auth.users` or leak whether an account exists.
 */
export async function POST(request: NextRequest) {
  const ip = extractTrustedClientIp(request);
  if (isRateLimited(`email-check:${ip}`)) {
    return NextResponse.json(
      {
        ok: false,
        error: "Too many validation attempts. Please wait a moment and try again.",
      },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }

  const parsed = validateEmailBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Please enter a valid email address." },
      { status: 400 }
    );
  }

  const result = await validateEmailDeliverability(parsed.data.email);
  if (!result.ok) {
    return NextResponse.json(
      {
        ok: false,
        status: result.status,
        normalizedEmail: result.normalizedEmail,
        error: result.message,
      },
      { status: 400 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      status: result.status,
      normalizedEmail: result.normalizedEmail,
      mailboxVerified: false,
    },
    { status: 200 }
  );
}
