import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { FAQSection } from "@/features/marketing/components/FAQSection";
import { FeatureSection } from "@/features/marketing/components/FeatureSection";
import { HeroSection } from "@/features/marketing/components/HeroSection";
import { HowItWorks } from "@/features/marketing/components/HowItWorks";
import { MarketingFooter } from "@/features/marketing/components/MarketingFooter";
import { MarketingNavbar } from "@/features/marketing/components/MarketingNavbar";
import { ScrollAnimation } from "@/features/marketing/components/ScrollAnimation";
import {
  getCanonicalMarketingOrigin,
  normalizeHostname,
} from "@/features/marketing/marketing-links";

const marketingOrigin = getCanonicalMarketingOrigin();

export const metadata: Metadata = {
  title: "avtive — Digital Business Card for Smarter Networking",
  description:
    "The Future of Networking Starts Here. Share your digital business card instantly with NFC, QR, and smart follow-ups.",
  openGraph: {
    title: "avtive — Digital Business Card for Smarter Networking",
    description:
      "Share your digital business card instantly with NFC, QR, AI smart notes, and automated follow-ups.",
    url: marketingOrigin,
    siteName: "avtive",
    type: "website",
    images: [
      {
        url: `${marketingOrigin}/avtive.png`,
        width: 1200,
        height: 630,
        alt: "avtive Digital Business Card",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "avtive — Digital Business Card for Smarter Networking",
    description:
      "The Future of Networking Starts Here. Share your digital business card instantly with NFC, QR, and smart follow-ups.",
    images: [`${marketingOrigin}/avtive.png`],
  },
};

export default async function HomePage() {
  const hdrs = await headers();
  const currentHost = normalizeHostname(
    hdrs.get("x-forwarded-host") || hdrs.get("host")
  );

  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <MarketingNavbar currentHost={currentHost} homeHref="/" />
      <main>
        <HeroSection currentHost={currentHost} />
        <FeatureSection />
        <ScrollAnimation />
        <HowItWorks currentHost={currentHost} />
        <FAQSection />
      </main>
      <MarketingFooter currentHost={currentHost} homeHref="/" />
    </Suspense>
  );
}
