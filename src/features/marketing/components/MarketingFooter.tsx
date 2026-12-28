"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import { buildMarketingToAppHref } from "../marketing-links";

interface MarketingFooterProps {
  currentHost?: string;
  homeHref?: string;
}

export function MarketingFooter({
  currentHost = "",
  homeHref = "/",
}: MarketingFooterProps) {
  const searchParams = useSearchParams();
  const anchorPrefix = homeHref === "/" ? "" : homeHref;
  const signupHref = buildMarketingToAppHref("/signup", {
    source: "marketing_footer",
    incomingParams: searchParams,
    currentHost,
  });
  const loginHref = buildMarketingToAppHref("/login", {
    source: "marketing_footer",
    incomingParams: searchParams,
    currentHost,
  });

  return (
    <footer className="border-t border-gray-100 bg-[#F8FBFF] py-12">
      <div className="m-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="grid w-full grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Logo */}
          <div className="flex flex-col items-center gap-3 md:items-start">
            <AvtiveLogo href={homeHref} />
            <p className="max-w-[240px] text-center text-sm leading-relaxed text-graphite md:text-left">
              Collect and share your digital business card anywhere with NFC,
              QR, and smart follow-ups.
            </p>
          </div>

          {/* Navigation Links */}
          <div className="flex flex-col items-center gap-3 md:items-start">
            <h2 className="text-sm font-semibold tracking-wide text-gray-900 uppercase">
              Product
            </h2>
            <Link
              href={`${anchorPrefix}#howitworks`}
              className="text-sm font-medium text-gray-700 transition-colors hover:text-[#335CFF]"
            >
              How it works
            </Link>
            <Link
              href={`${anchorPrefix}#feature`}
              className="text-sm font-medium text-gray-700 transition-colors hover:text-[#335CFF]"
            >
              Features
            </Link>
            <Link
              href={`${anchorPrefix}#faqs`}
              className="text-sm font-medium text-gray-700 transition-colors hover:text-[#335CFF]"
            >
              Frequently Asked
            </Link>
            <Link
              href="/beta-access"
              className="text-sm font-medium text-gray-700 transition-colors hover:text-[#335CFF]"
            >
              Beta Access
            </Link>
            <Link
              href={signupHref}
              className="text-sm font-medium text-gray-700 transition-colors hover:text-[#335CFF]"
            >
              Sign Up
            </Link>
            <Link
              href={loginHref}
              className="text-sm font-medium text-gray-700 transition-colors hover:text-[#335CFF]"
            >
              Log In
            </Link>
            <Link
              href="/privacy-policy"
              className="text-sm font-medium text-gray-700 transition-colors hover:text-[#335CFF]"
            >
              Privacy Policy
            </Link>
            <Link
              href="/terms-of-service"
              className="text-sm font-medium text-gray-700 transition-colors hover:text-[#335CFF]"
            >
              Terms of Service
            </Link>
          </div>

          {/* Contact Section */}
          <div className="flex flex-col items-center gap-2.5 md:items-start">
            <h2 className="text-sm font-semibold tracking-wide text-gray-900 uppercase">
              Get in touch
            </h2>

            <a
              href="https://wa.me/923223315222"
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full max-w-[280px] items-center justify-between gap-3 rounded-xl bg-[#0A3E94] px-4 py-3 text-white transition-opacity hover:opacity-95"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold">Have Questions?</p>
                <p className="text-xs text-white/85">Chat with us on WhatsApp</p>
              </div>
              <Image
                src="/whatsapp.svg"
                alt="WhatsApp"
                width={26}
                height={26}
                className="shrink-0"
              />
            </a>

            <a
              href="tel:+923223315222"
              className="w-full max-w-[280px] rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-left text-gray-900 transition-colors hover:border-[#335CFF]/40"
            >
              <p className="text-xs font-medium text-gray-500">Call us</p>
              <p className="text-sm font-semibold">+923223315222</p>
            </a>

            <a
              href="mailto:info@avtive.app"
              className="w-full max-w-[280px] rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-left text-gray-900 transition-colors hover:border-[#335CFF]/40"
            >
              <p className="text-xs font-medium text-gray-500">Email us</p>
              <p className="text-sm font-semibold">info@avtive.app</p>
            </a>
          </div>

          {/* Mobile App Status & Social */}
          <div className="flex flex-col items-center gap-3 md:items-start">
            <h2 className="text-sm font-semibold tracking-wide text-gray-900 uppercase">
              Web App &amp; Social
            </h2>
            <p className="max-w-[260px] text-center text-sm leading-relaxed text-graphite md:text-left">
              Use avtive directly in your browser on desktop and mobile. Native
              iOS and Android apps are in development.
            </p>
            <div className="mt-1 flex items-center gap-3">
              {[
                {
                  href: "https://www.facebook.com/avtiveapp/",
                  src: "/social/facebook.svg",
                  alt: "Facebook",
                },
                {
                  href: "https://www.instagram.com/avtive.app/",
                  src: "/social/instagram.svg",
                  alt: "Instagram",
                },
                {
                  href: "https://www.linkedin.com/company/avtive/?viewAsMember=true",
                  src: "/social/linkedin.svg",
                  alt: "LinkedIn",
                },
              ].map(({ href, src, alt }) => (
                <Link
                  key={alt}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition-transform duration-200 hover:scale-105"
                >
                  <Image src={src} alt={alt} width={36} height={36} />
                </Link>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-10 border-t border-gray-200 pt-6 text-center">
          <p className="text-sm text-[#15363B]">
            &copy; 2026 Avtive (Private) Limited. All Rights Reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
