import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import { BackButton } from "./BackButton";
import { LanguageSelector } from "./LanguageSelector";

export const AUTH_PORTRAIT_ARTWORK = {
  src: "/images/marketing/auth-hero-portrait.png",
  alt: "Professional checking her smartphone while holding coffee outside a modern building",
  width: 1024,
  height: 1536,
} as const;

type AuthSplitLayoutProps = {
  children: ReactNode;
  variant?: "light" | "cloud";
  topRight?: ReactNode;
  backFallbackHref?: string;
  showBackButton?: boolean;
  showHandArtwork?: boolean;
  leftArtwork?: {
    src: string;
    alt: string;
    width: number;
    height: number;
  };
};

/**
 * Shared 50/50 authentication and Welcome Back split layout aligned with the
 * approved Avtive Figma screens and Avtive_Product_Workflow_v0.2.md.
 */
export function AuthSplitLayout({
  children,
  variant = "light",
  topRight,
  backFallbackHref = "/",
  showBackButton = true,
  showHandArtwork = false,
  leftArtwork,
}: AuthSplitLayoutProps) {
  const isPortraitHeroLayout = Boolean(leftArtwork);

  if (isPortraitHeroLayout && leftArtwork) {
    return (
      <div className="flex min-h-screen w-full flex-col overflow-x-hidden bg-white lg:flex-row">
        {/* Left Panel: full-height edge-to-edge portrait photograph + transparent top-left Avtive logo ONLY */}
        <aside className="relative flex w-full shrink-0 flex-col bg-[#F9FAFB] lg:sticky lg:top-0 lg:h-dvh lg:w-1/2 lg:overflow-hidden">
          <div className="flex w-full items-center justify-start px-5 py-4 lg:pointer-events-none lg:absolute lg:top-10 lg:left-10 lg:z-20 lg:w-auto lg:p-0">
            <Link
              href="/"
              aria-label="Avtive home"
              className="pointer-events-auto inline-flex shrink-0 items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#335CFF]"
            >
              <Image
                src="/images/brand/avtive-logo-transparent.png"
                alt="avtive"
                width={1390}
                height={310}
                priority
                className="block h-7 w-auto object-contain lg:h-8"
              />
            </Link>
          </div>

          <div
            className="relative flex h-[380px] w-full items-center justify-center overflow-hidden sm:h-[440px] lg:h-full lg:w-full"
            data-testid="signup-hero-artwork"
          >
            {/* Base sharp portrait photograph */}
            <Image
              src={leftArtwork.src}
              alt={leftArtwork.alt}
              fill
              priority
              sizes="(min-width: 1024px) 50vw, 100vw"
              className="block object-contain object-center lg:object-cover lg:object-bottom"
            />
          </div>

          {/* Subtle top blurred edge + soft light gradient fade behind original colored logo */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 hidden overflow-hidden lg:block"
            style={{
              WebkitMaskImage:
                "linear-gradient(to bottom, black 0%, black 8%, rgba(0,0,0,0.65) 16%, rgba(0,0,0,0.2) 24%, transparent 32%)",
              maskImage:
                "linear-gradient(to bottom, black 0%, black 8%, rgba(0,0,0,0.65) 16%, rgba(0,0,0,0.2) 24%, transparent 32%)",
            }}
          >
            <Image
              src={leftArtwork.src}
              alt=""
              fill
              priority
              sizes="50vw"
              className="scale-[1.03] object-cover object-bottom blur-[14px]"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-white/90 via-white/70 via-15% to-transparent to-32%" />
          </div>

          {/* Subtle bottom blurred edge + smooth gradient transition */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 hidden overflow-hidden lg:block"
            style={{
              WebkitMaskImage:
                "linear-gradient(to top, black 0%, black 4%, rgba(0,0,0,0.45) 10%, transparent 18%)",
              maskImage:
                "linear-gradient(to top, black 0%, black 4%, rgba(0,0,0,0.45) 10%, transparent 18%)",
            }}
          >
            <Image
              src={leftArtwork.src}
              alt=""
              fill
              priority
              sizes="50vw"
              className="scale-[1.03] object-cover object-bottom blur-[10px]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-white/30 via-transparent via-12% to-transparent" />
          </div>
        </aside>

        {/* Right Content Panel */}
        <main className="flex w-full min-w-0 flex-1 flex-col justify-between bg-white px-5 py-6 sm:px-8 lg:min-h-dvh lg:w-1/2 lg:px-12 lg:py-8">
          {/* Top Action Bar */}
          {showBackButton || topRight ? (
            <div className="mx-auto flex w-full max-w-[440px] flex-wrap items-center justify-between gap-3">
              {showBackButton ? (
                <BackButton fallbackHref={backFallbackHref} />
              ) : (
                <span />
              )}
              {topRight ? (
                <div className="flex items-center gap-2">{topRight}</div>
              ) : null}
            </div>
          ) : (
            <div className="h-2" />
          )}

          {/* Centered Form Area */}
          <div className="flex flex-1 items-center justify-center py-6 sm:py-8">
            <div className="w-full max-w-[392px]">{children}</div>
          </div>

          {/* Bottom Footer Bar */}
          <div className="mx-auto flex w-full max-w-[440px] items-center justify-between gap-2 pt-2">
            <p className="text-xs text-gray-400 lg:invisible">
              &copy; 2026 Avtive (Private) Limited
            </p>
            <LanguageSelector />
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-white">
      {/* Desktop Left Branding Panel */}
      <aside
        className={`relative hidden lg:flex lg:w-1/2 flex-col justify-between overflow-hidden ${variant === "cloud"
            ? "p-10 bg-gradient-to-br from-[#dae4ed] via-[#eef2f6] to-[#e9ddd6]"
            : "p-10 bg-[#F9FAFB]"
          }`}
      >
        {variant === "cloud" ? (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -left-24 size-96 rounded-full bg-sky-200/45 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-0 bottom-10 size-96 rounded-full bg-amber-100/50 blur-3xl"
            />
            {showHandArtwork ? (
              <div className="relative z-10 flex items-center justify-between">
                <AvtiveLogo href="/" />
                <span className="rounded-full border border-white/70 bg-white/65 px-3 py-1 text-[11px] font-medium text-gray-600 backdrop-blur-xs">
                  Smart Digital Networking
                </span>
              </div>
            ) : (
              <div className="relative z-10 h-8" />
            )}

            <div className="relative z-10 flex flex-1 flex-col items-center justify-center py-6">
              {showHandArtwork ? (
                <div
                  dir="ltr"
                  className="relative flex w-full max-w-[640px] flex-col items-center justify-center py-6"
                  data-testid="welcome-hand-artwork"
                >
                  {/* Original Avtive website/Figma hand artwork flanking the Avtive brand mark */}
                  <div className="relative flex w-full items-center justify-center">
                    <div className="relative z-20 flex flex-col items-center gap-3 rounded-2xl border border-white/80 bg-white/80 px-6 py-4 shadow-sm backdrop-blur-sm">
                      <AvtiveLogo />
                      <p className="text-xs font-medium text-gray-600">
                        Tap, scan, or share your digital card anywhere
                      </p>
                    </div>
                  </div>

                  <div className="relative mt-6 grid w-full grid-cols-2 items-center gap-2">
                    <div className="-ml-10 flex items-center justify-start overflow-visible">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/images/brand/lefthand.png"
                        alt="Person holding a phone to share their Avtive digital business card"
                        className="h-auto w-full max-w-[300px] object-contain drop-shadow-md select-none"
                      />
                    </div>
                    <div className="-mr-10 flex items-center justify-end overflow-visible">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/images/brand/righthand.png"
                        alt="Person holding a phone to receive an Avtive digital business card"
                        className="h-auto w-full max-w-[300px] object-contain drop-shadow-md select-none"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <AvtiveLogo />
              )}
            </div>
          </>
        ) : (
          <div className="relative z-10">
            <AvtiveLogo href="/" />
          </div>
        )}

        <p className="relative z-10 text-xs text-gray-600">
          &copy; 2026 Avtive (Private) Limited
        </p>
      </aside>

      {/* Right Content Panel */}
      <main className="flex w-full min-w-0 flex-col justify-between bg-white px-5 py-6 sm:px-8 lg:w-1/2 lg:px-12 lg:py-8">
        {/* Mobile Brand Header */}
        <div className="mx-auto mb-4 flex w-full max-w-[440px] flex-col gap-3 lg:hidden">
          <div className="flex items-center justify-between">
            <AvtiveLogo href="/" compact />
          </div>
          {showHandArtwork ? (
            <div
              dir="ltr"
              className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#dae4ed] via-[#eef2f6] to-[#e9ddd6] px-3 py-3"
              aria-hidden="true"
            >
              <div className="grid grid-cols-2 items-center gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/brand/lefthand.png"
                  alt=""
                  className="-ml-3 h-auto w-full max-w-[175px] object-contain select-none"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/brand/righthand.png"
                  alt=""
                  className="-mr-3 ml-auto h-auto w-full max-w-[175px] object-contain select-none"
                />
              </div>
            </div>
          ) : null}
        </div>

        {/* Top Action Bar */}
        {showBackButton || topRight ? (
          <div className="mx-auto flex w-full max-w-[440px] flex-wrap items-center justify-between gap-3">
            {showBackButton ? (
              <BackButton fallbackHref={backFallbackHref} />
            ) : (
              <span />
            )}
            {topRight ? (
              <div className="flex items-center gap-2">{topRight}</div>
            ) : null}
          </div>
        ) : (
          <div className="h-2" />
        )}

        {/* Centered Form Area */}
        <div className="flex flex-1 items-center justify-center py-6 sm:py-8">
          <div className="w-full max-w-[392px]">{children}</div>
        </div>

        {/* Bottom Footer Bar */}
        <div className="mx-auto flex w-full max-w-[440px] items-center justify-between gap-2 pt-2">
          <p className="text-xs text-gray-400 lg:invisible">
            &copy; 2026 Avtive (Private) Limited
          </p>
          <LanguageSelector />
        </div>
      </main>
    </div>
  );
}
