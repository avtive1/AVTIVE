"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import { buildMarketingToAppHref } from "../marketing-links";
import { Container } from "./Container";

interface MarketingNavbarProps {
  currentHost?: string;
  homeHref?: string;
}

export function MarketingNavbar({
  currentHost = "",
  homeHref = "/",
}: MarketingNavbarProps) {
  const searchParams = useSearchParams();
  const t = useTranslations("nav");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const anchorPrefix = homeHref === "/" ? "" : homeHref;
  const loginHref = buildMarketingToAppHref("/login", {
    source: "marketing_navbar",
    incomingParams: searchParams,
    currentHost,
  });
  const signupHref = buildMarketingToAppHref("/signup", {
    source: "marketing_navbar",
    incomingParams: searchParams,
    currentHost,
  });

  const navLinks = [
    { href: `${anchorPrefix}#howitworks`, label: t("howItWorks") },
    { href: `${anchorPrefix}#feature`, label: t("features") },
    { href: `${anchorPrefix}#faqs`, label: t("faqs") },
    { href: "/beta-access", label: t("betaAccess") },
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-gray-100/80 bg-white/95 backdrop-blur-xs">
      <Container>
        <div className="m-auto flex w-full max-w-[1160px] items-center justify-between gap-3 py-3 xl:px-4">
          <AvtiveLogo href={homeHref} className="shrink-0" />

          <nav
            aria-label="Marketing navigation"
            className="hidden items-center gap-1 lg:flex xl:gap-2"
          >
            {navLinks.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="rounded-md px-3.5 py-2 text-sm font-medium whitespace-nowrap text-graphite transition-colors hover:bg-gray-100 hover:text-gray-900"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href={loginHref}
              className="hidden h-10 items-center justify-center rounded-[10px] border border-gray-200 bg-white px-4 text-xs font-semibold whitespace-nowrap text-gray-800 transition-colors hover:border-gray-300 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#335CFF] focus-visible:ring-offset-2 sm:inline-flex sm:text-sm"
            >
              Log In
            </Link>
            <Link
              href={signupHref}
              className="inline-flex h-10 items-center justify-center rounded-[10px] bg-[#0A3E94] px-4 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition-colors hover:bg-[#083173] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A3E94] focus-visible:ring-offset-2 sm:px-5 sm:text-sm"
            >
              Sign Up
            </Link>

            <button
              type="button"
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex size-10 items-center justify-center rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 lg:hidden"
            >
              {mobileMenuOpen ? (
                <X className="size-5" />
              ) : (
                <Menu className="size-5" />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen ? (
          <div className="border-t border-gray-100 py-4 lg:hidden">
            <nav
              aria-label="Mobile marketing navigation"
              className="flex flex-col gap-1"
            >
              {navLinks.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-graphite hover:bg-gray-50 hover:text-gray-900"
                >
                  {item.label}
                </Link>
              ))}
              <div className="mt-3 flex flex-col gap-2 border-t border-gray-100 pt-3">
                <Link
                  href={loginHref}
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-gray-200 bg-white text-sm font-semibold text-gray-800 transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#335CFF] focus-visible:ring-offset-2"
                >
                  Log In
                </Link>
                <Link
                  href={signupHref}
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#0A3E94] text-sm font-semibold text-white transition-colors hover:bg-[#083173] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A3E94] focus-visible:ring-offset-2"
                >
                  Sign Up
                </Link>
              </div>
            </nav>
          </div>
        ) : null}
      </Container>
    </header>
  );
}
