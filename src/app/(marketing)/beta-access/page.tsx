import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { BetaAccessSection } from "@/features/marketing/components/BetaAccessSection";
import { MarketingFooter } from "@/features/marketing/components/MarketingFooter";
import { MarketingNavbar } from "@/features/marketing/components/MarketingNavbar";
import {
  isMarketingHostname,
  normalizeHostname,
} from "@/features/marketing/marketing-links";

export const metadata: Metadata = {
  title: "Beta Access | Avtive",
  description:
    "Join Avtive Beta Access and mobile app waitlist. Transform the way you connect with smart digital business cards.",
};

export default async function BetaAccessPage() {
  const hdrs = await headers();
  const currentHost = normalizeHostname(
    hdrs.get("x-avtive-marketing-host") ||
      hdrs.get("x-forwarded-host") ||
      hdrs.get("host")
  );
  const homeHref = isMarketingHostname(currentHost) ? "/" : "/marketing";

  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <MarketingNavbar currentHost={currentHost} homeHref={homeHref} />
      <main>
        <BetaAccessSection currentHost={currentHost} homeHref={homeHref} />
      </main>
      <MarketingFooter currentHost={currentHost} homeHref={homeHref} />
    </Suspense>
  );
}
