import type { ReactNode } from "react";
import Image from "next/image";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import { BackButton } from "./BackButton";
import { LanguageSelector } from "./LanguageSelector";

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
  const isCleanHeroLayout = Boolean(showHandArtwork && leftArtwork);

  if (isCleanHeroLayout && leftArtwork) {
    return (
      <div className="flex min-h-dvh w-full items-center justify-center overflow-x-hidden bg-gradient-to-br from-[#7A313C] via-[#682630] to-[#4E1B23] p-4 sm:p-6 lg:p-10">
        <div className="mx-auto flex w-full max-w-[1180px] flex-col overflow-hidden rounded-[28px] bg-white shadow-[0_28px_80px_-24px_rgba(24,8,12,0.5)] lg:min-h-[680px] lg:flex-row">
          {/* Left Panel: ONLY transparent Avtive logo + complete uncropped girl photograph */}
          <aside className="flex w-full shrink-0 flex-col items-center justify-between bg-white px-5 pt-7 pb-4 sm:px-8 sm:pt-8 lg:w-[54%] lg:justify-between lg:border-r lg:border-gray-100 lg:px-8 lg:py-10">
            <div className="flex w-full items-center justify-center">
              <Image
                src="/images/brand/avtive-logo-transparent.png"
                alt="avtive"
                width={632}
                height={160}
                priority
                className="block h-8 w-auto object-contain sm:h-9"
              />
            </div>

            <div
              className="mt-6 flex w-full flex-1 items-center justify-center lg:mt-0"
              data-testid="signup-hero-artwork"
            >
              <div className="relative aspect-[2000/750] w-full">
                <Image
                  src={leftArtwork.src}
                  alt={leftArtwork.alt}
                  width={leftArtwork.width}
                  height={leftArtwork.height}
                  priority
                  sizes="(min-width: 1024px) 54vw, 100vw"
                  className="block h-full w-full rounded-xl object-contain object-center"
                />
              </div>
            </div>

            <div className="hidden h-9 lg:block" aria-hidden="true" />
          </aside>

          {/* Right Panel: Clean White Authentication Form */}
          <main className="flex w-full min-w-0 flex-1 flex-col justify-between bg-white px-5 py-6 sm:px-8 lg:px-12 lg:py-8">
            {showBackButton || topRight ? (
              <div className="mx-auto flex w-full max-w-[420px] flex-wrap items-center justify-between gap-3">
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

            <div className="flex flex-1 items-center justify-center py-6 sm:py-8">
              <div className="w-full max-w-[392px]">{children}</div>
            </div>

            <div className="mx-auto flex w-full max-w-[420px] items-center justify-end pt-2">
              <LanguageSelector />
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-white">
      {/* Desktop Left Branding Panel */}
      <aside
        className={`relative hidden lg:flex lg:w-1/2 flex-col justify-between overflow-hidden ${
          variant === "cloud"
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
