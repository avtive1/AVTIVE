import { Suspense } from "react";
import dynamic from "next/dynamic";
import type { Metadata } from "next";
import { FeatureSection } from "@/features/marketing/components/FeatureSection";
import { HeroSection } from "@/features/marketing/components/HeroSection";
import { MarketingFooter } from "@/features/marketing/components/MarketingFooter";
import { MarketingNavbar } from "@/features/marketing/components/MarketingNavbar";
import { getCanonicalMarketingOrigin } from "@/features/marketing/marketing-links";

const ScrollAnimation = dynamic(() =>
  import("@/features/marketing/components/ScrollAnimation").then((m) => ({
    default: m.ScrollAnimation,
  }))
);
const HowItWorks = dynamic(() =>
  import("@/features/marketing/components/HowItWorks").then((m) => ({
    default: m.HowItWorks,
  }))
);
const FAQSection = dynamic(() =>
  import("@/features/marketing/components/FAQSection").then((m) => ({
    default: m.FAQSection,
  }))
);

const marketingOrigin = getCanonicalMarketingOrigin();

export const metadata: Metadata = {
  title: "avtive",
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

export default function HomePage() {
  const currentHost = "www.avtive.app";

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
