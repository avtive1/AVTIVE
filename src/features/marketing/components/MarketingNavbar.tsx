"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Menu, X } from "lucide-react";
import { buildMarketingToAppHref } from "../marketing-links";
import { AccessPopup } from "./AccessPopup";
import { AnimatedButton } from "./AnimatedButton";
import { Container } from "./Container";

interface MarketingNavbarProps {
  currentHost?: string;
  homeHref?: string;
}

export function MarketingNavbar({
  currentHost = "",
  homeHref = "/",
}: MarketingNavbarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    return () => {
      document.body.style.overflow = "auto";
    };
  }, []);

  const anchorPrefix = homeHref === "/" ? "" : homeHref;
  const loginHref = buildMarketingToAppHref("/login", {
    source: "marketing_navbar",
    incomingParams: searchParams,
    currentHost,
  });
  const registerHref = buildMarketingToAppHref("/register", {
    source: "marketing_navbar",
    incomingParams: searchParams,
    currentHost,
  });

  const navLinks = [
    { href: `${anchorPrefix}#howitworks`, label: "How It Works" },
    { href: `${anchorPrefix}#feature`, label: "Features" },
    { href: `${anchorPrefix}#faqs`, label: "FAQs" },
    { href: "/beta-access", label: "Beta Access" },
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-gray-100/80 bg-white/95 backdrop-blur-xs">
      <Container>
        <div className="m-auto flex w-full max-w-[1160px] items-center justify-between gap-2 py-2 sm:gap-3 xl:px-4">
          <Link href={homeHref} aria-label="Avtive Home" className="shrink-0">
            <div className="relative flex h-[46px] w-[104px] items-center justify-center sm:h-[54px] sm:w-[128px] lg:w-[136px] xl:h-[60px] xl:w-[152px]">
              <Image
                src="/logo.svg"
                alt="Avtive"
                width={200}
                height={100}
                priority
              />
            </div>
          </Link>

          <nav
            aria-label="Marketing navigation"
            className="hidden items-center gap-0.5 lg:flex xl:gap-1"
          >
            {navLinks.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className={`rounded-md px-2.5 py-2 text-sm font-medium whitespace-nowrap transition-colors hover:bg-gray-100 hover:text-gray-900 xl:px-3.5 ${
                    active ? "bg-gray-100 text-gray-900" : "text-graphite"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2 xl:gap-2.5">
            <Link
              href={loginHref}
              className="inline-flex h-9 items-center rounded-[10px] border border-gray-200 bg-white px-3 text-xs font-semibold whitespace-nowrap text-gray-800 transition-colors hover:bg-gray-50 sm:h-10 sm:px-3.5 sm:text-sm"
            >
              Login
            </Link>

            <Link
              href={registerHref}
              className="hidden h-10 items-center rounded-[10px] bg-[#335CFF] px-3.5 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-[#294EE0] sm:inline-flex xl:px-4 xl:text-sm"
            >
              Create Account
            </Link>

            <div className="hidden md:block">
              <AnimatedButton
                onClick={() => setIsModalOpen(true)}
                className="whitespace-nowrap lg:px-3.5 lg:text-xs xl:px-4 xl:text-sm"
              >
                Join Waitlist
              </AnimatedButton>
            </div>

            <button
              type="button"
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex size-9 items-center justify-center rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 sm:size-10 lg:hidden"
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
                  className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-gray-200 bg-white text-sm font-semibold text-gray-800 hover:bg-gray-50"
                >
                  Login
                </Link>
                <Link
                  href={registerHref}
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0]"
                >
                  Create Account
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setIsModalOpen(true);
                  }}
                  className="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-lg bg-[#15363B] text-sm font-bold text-white hover:opacity-95"
                >
                  Join Waitlist
                </button>
              </div>
            </nav>
          </div>
        ) : null}
      </Container>

      <AccessPopup
        isOpen={isModalOpen}
        handleModalClose={() => setIsModalOpen(false)}
        registerHref={registerHref}
        consentSource="marketing_navbar_waitlist"
      />
    </header>
  );
}
