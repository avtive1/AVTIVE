import { redirect } from "next/navigation";
import { sanitizeRedirectPath } from "@/features/auth/auth.schemas";

const ALLOWED_ATTRIBUTION_KEYS = [
  "source",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "ref",
  "accountType",
  "email",
] as const;

type WelcomePageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * Legacy /welcome entry screen retired per product requirements.
 * Redirects to /signup while preserving approved attribution params and safe `next` paths.
 */
export default async function WelcomePage({ searchParams }: WelcomePageProps) {
  const sp = (await searchParams) ?? {};
  const qs = new URLSearchParams();

  for (const key of ALLOWED_ATTRIBUTION_KEYS) {
    const raw = sp[key];
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (typeof value === "string" && value.trim()) {
      qs.set(key, value.trim());
    }
  }

  const rawNext = Array.isArray(sp.next) ? sp.next[0] : sp.next;
  if (typeof rawNext === "string" && rawNext.trim()) {
    const safeNext = sanitizeRedirectPath(rawNext, "");
    if (safeNext) {
      qs.set("next", safeNext);
    }
  }

  const query = qs.toString();
  redirect(query ? `/signup?${query}` : "/signup");
}
