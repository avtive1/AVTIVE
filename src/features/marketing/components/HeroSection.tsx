"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { buildMarketingToAppHref } from "../marketing-links";
import { GradientHeading } from "./GradientHeading";

function ProblemOverlay({ closeModal }: { closeModal: () => void }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Networking Problems"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 p-4"
    >
      <div className="relative min-h-[320px] w-full max-w-[360px] rounded-[31px] bg-[rgba(255,175,171,0.18)] backdrop-blur-[20px]">
        <button
          type="button"
          aria-label="Close problem dialog"
          onClick={closeModal}
          className="absolute top-2 right-4 cursor-pointer text-lg font-bold text-black transition-colors hover:text-gray-700"
        >
          ✕
        </button>
        <div className="flex flex-col gap-y-4 py-8">
          <div className="mx-6 flex items-center justify-center text-center sm:mx-10">
            <Image
              src="/animate-icons/error3.png"
              alt="Problem indicator"
              width={36}
              height={30}
              priority
              className="shrink-0 rotate-[-7.18deg] drop-shadow-[0px_6px_4px_rgba(0,0,0,0.25)] duration-1000"
            />
            <p className="ml-2 text-center text-base font-semibold">
              Missed follow-ups &amp; poor contact management
            </p>
          </div>
          <div className="mx-6 flex items-center justify-center text-center sm:mx-10">
            <Image
              src="/animate-icons/error3.png"
              alt="Problem indicator"
              width={36}
              height={30}
              priority
              className="shrink-0 rotate-[-7.18deg] drop-shadow-[0px_6px_4px_rgba(0,0,0,0.25)] duration-1000"
            />
            <p className="ml-2 text-center text-base font-semibold">
              Limited networking and outdated contact methods
            </p>
          </div>
          <div className="mx-6 flex items-center justify-center text-center sm:mx-10">
            <Image
              src="/animate-icons/error3.png"
              alt="Problem indicator"
              width={36}
              height={30}
              priority
              className="shrink-0 rotate-[-7.18deg] drop-shadow-[0px_6px_4px_rgba(0,0,0,0.25)] duration-1000"
            />
            <p className="ml-2 text-center text-base font-semibold">
              Awkward interactions and social anxiety
            </p>
          </div>

          <div className="relative mx-auto mr-6 flex items-center justify-start gap-2 rounded-[3px] border border-dashed border-[#E42B31] px-4 py-2 sm:mr-12 sm:px-5">
            <Image
              src="/hero/icons/error2.svg"
              alt="Warning"
              width={72}
              height={62}
              priority
              className="absolute -left-10 shrink-0"
            />
            <p className="max-w-[200px] pl-3 text-left text-base font-semibold">
              Time constraints and weak online presence
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function SolutionOverlay({ closeModal }: { closeModal: () => void }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Avtive Solutions"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 p-4"
    >
      <div className="relative min-h-[330px] w-full max-w-[340px] rounded-[31px] bg-[rgba(152,229,205,0.35)] backdrop-blur-[20px]">
        <button
          type="button"
          aria-label="Close solution dialog"
          onClick={closeModal}
          className="absolute top-2 right-4 cursor-pointer text-lg font-bold text-black transition-colors hover:text-gray-700"
        >
          ✕
        </button>
        <div className="flex flex-col gap-y-4 py-10">
          <div className="mx-6 flex items-center justify-center gap-2">
            <Image
              src="/hero/check.svg"
              alt="Check"
              width={43}
              height={40}
              className="shrink-0 duration-1000"
              priority
            />
            <p className="text-base font-semibold">
              Smart introductions and engagement tools
            </p>
          </div>
          <div className="mx-6 flex items-center justify-center gap-2">
            <Image
              src="/hero/check.svg"
              alt="Check"
              width={43}
              height={40}
              priority
              className="shrink-0 duration-1000"
            />
            <p className="text-base font-semibold">
              Interactive, SEO-optimized profiles with real-time updates
            </p>
          </div>
          <div className="mx-6 flex items-center justify-center gap-2">
            <Image
              src="/hero/check.svg"
              alt="Check"
              width={43}
              height={40}
              priority
              className="shrink-0 duration-1000"
            />
            <p className="text-base font-semibold">
              Digital business cards with auto-sync &amp; instant sharing
            </p>
          </div>
          <div className="mx-auto h-[45px] w-[calc(100%-24px)] max-w-[320px] rounded-full bg-gradient-to-r from-mintgreen to-deepblue p-[1px]">
            <div className="flex h-full w-full items-center justify-between rounded-full bg-[#E2F7F1] pr-[7px] pl-[19px]">
              <p className="text-[10px] font-semibold">
                AI-powered smart connections &amp; reminders
              </p>
              <div className="relative flex h-[27px] w-[58px] items-center justify-center rounded-full bg-white">
                <Image
                  src="/hero/icons/bell.svg"
                  alt="AI reminder"
                  width={20}
                  height={19}
                  className="h-fit"
                  priority
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface HeroSectionProps {
  currentHost?: string;
}

export function HeroSection({ currentHost = "" }: HeroSectionProps) {
  const searchParams = useSearchParams();
  const [isProblemOpen, setIsProblemOpen] = useState(false);
  const [isSolutionOpen, setIsSolutionOpen] = useState(false);

  const signupHref = buildMarketingToAppHref("/signup", {
    source: "marketing_hero",
    incomingParams: searchParams,
    currentHost,
  });
  const loginHref = buildMarketingToAppHref("/login", {
    source: "marketing_hero",
    incomingParams: searchParams,
    currentHost,
  });

  return (
    <section>
      {/* Hero Heading & Central App CTAs */}
      <div className="mt-10 px-4 text-center md:mt-[3.5rem]">
        <GradientHeading
          as="h1"
          heading="Digital Business Card for Smarter Networking"
          styles="max-w-[830px] text-[26px] sm:text-[40px] md:text-[60px]"
        />
        <p className="mx-auto mt-3 mb-6 max-w-[720px] text-base font-medium text-graphite md:text-2xl">
          Share your digital business card instantly with NFC, QR, and smart
          follow-ups
        </p>

        <div className="mb-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href={signupHref}
            className="inline-flex h-11 items-center justify-center rounded-[12px] bg-[#335CFF] px-7 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#294EE0] md:text-base"
          >
            Sign Up
          </Link>
          <Link
            href={loginHref}
            className="inline-flex h-11 items-center justify-center rounded-[12px] border border-gray-200 bg-white px-7 text-sm font-semibold text-gray-800 shadow-2xs transition-colors hover:border-gray-300 hover:bg-gray-50 md:text-base"
          >
            Log In
          </Link>
        </div>
      </div>

      {/* Desktop Hero Composition (lg+) */}
      <div className="relative mx-auto hidden min-h-[600px] w-full max-w-[1600px] items-center justify-center gap-5 overflow-x-clip px-4 pb-6 lg:flex lg:h-[660px] xl:h-[700px]">
        <div className="relative hidden h-full w-full lg:flex lg:justify-center">
          <Image
            src="/hero/color_background2.svg"
            alt="Avtive digital networking comparison backdrop"
            fill
            priority
            className="object-contain object-center"
          />

          {/* Right Solution Overlay */}
          <div className="absolute hidden lg:top-1/2 lg:right-6 lg:block lg:-translate-y-1/2 xl:right-20 2xl:right-32">
            <div className="flex w-[260px] flex-col gap-2.5 rounded-2xl border border-[#B3E8D8] bg-white/90 p-3.5 shadow-sm backdrop-blur-xs xl:w-[290px]">
              <div className="flex items-start gap-2">
                <Image
                  src="/animate-icons/tick.svg"
                  alt=""
                  height={20}
                  width={20}
                  priority
                  className="mt-0.5 shrink-0"
                />
                <p className="text-xs leading-snug font-semibold text-gray-900">
                  Digital business cards with auto-sync &amp; instant sharing
                </p>
              </div>
              <div className="flex items-start gap-2">
                <Image
                  src="/animate-icons/tick.svg"
                  alt=""
                  height={20}
                  width={20}
                  priority
                  className="mt-0.5 shrink-0"
                />
                <p className="text-xs leading-snug font-medium text-gray-800">
                  Smart introductions and engagement tools
                </p>
              </div>
              <div className="flex items-start gap-2">
                <Image
                  src="/animate-icons/tick.svg"
                  alt=""
                  height={20}
                  width={20}
                  priority
                  className="mt-0.5 shrink-0"
                />
                <p className="text-xs leading-snug font-medium text-gray-800">
                  Interactive, SEO-optimized profiles with real-time updates
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-full border border-[#0FB287]/40 bg-[#E2F7F1] px-3 py-1.5">
                <p className="text-[11px] leading-tight font-semibold text-[#15363B]">
                  AI-powered smart connections &amp; reminders
                </p>
                <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-white">
                  <Image
                    src="/hero/icons/bell.svg"
                    alt="AI reminder"
                    width={14}
                    height={14}
                    priority
                  />
                </span>
              </div>
            </div>
          </div>

          {/* Left Problem Overlay */}
          <div className="absolute hidden lg:top-1/2 lg:left-6 lg:block lg:-translate-y-1/2 xl:left-20 2xl:left-32">
            <div className="flex w-[250px] flex-col gap-2.5 xl:w-[275px]">
              <Card className="flex flex-row items-center gap-2.5 rounded-2xl border border-red-100 bg-white/90 px-3.5 py-2.5 shadow-sm backdrop-blur-xs">
                <Image
                  src="/animate-icons/error3.png"
                  alt="Missed follow-up problem"
                  width={26}
                  height={24}
                  priority
                  className="shrink-0"
                />
                <p className="text-left text-xs leading-snug font-semibold text-gray-900">
                  Missed follow-ups &amp; poor contact management
                </p>
              </Card>
              <Card className="flex flex-row items-center gap-2.5 rounded-2xl border border-dashed border-[#E42B31]/60 bg-white/90 px-3.5 py-2.5 shadow-sm backdrop-blur-xs">
                <Image
                  src="/animate-icons/error3.png"
                  alt="Time constraints warning"
                  width={26}
                  height={24}
                  priority
                  className="shrink-0"
                />
                <p className="text-left text-xs leading-snug font-semibold text-gray-900">
                  Time constraints and weak online presence
                </p>
              </Card>
              <Card className="flex flex-row items-center gap-2.5 rounded-2xl border border-red-100 bg-white/90 px-3.5 py-2.5 shadow-sm backdrop-blur-xs">
                <Image
                  src="/animate-icons/error3.png"
                  alt="Outdated contact methods"
                  width={26}
                  height={24}
                  priority
                  className="shrink-0"
                />
                <p className="text-left text-xs leading-snug font-semibold text-gray-900">
                  Limited networking and outdated contact methods
                </p>
              </Card>
              <Card className="flex flex-row items-center gap-2.5 rounded-2xl border border-red-100 bg-white/90 px-3.5 py-2.5 shadow-sm backdrop-blur-xs">
                <Image
                  src="/animate-icons/error3.png"
                  alt="Awkward interactions"
                  width={26}
                  height={24}
                  priority
                  className="shrink-0"
                />
                <p className="text-left text-xs leading-snug font-semibold text-gray-900">
                  Awkward interactions and social anxiety
                </p>
              </Card>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile / Tablet Hero Composition (< lg) */}
      <div className="relative lg:hidden">
        <Image
          src="/hero/Mobile_bg.svg"
          alt="Avtive mobile networking overview"
          width={900}
          height={900}
          sizes="100vw"
          priority
          className="mt-10 block h-auto w-full object-cover lg:hidden"
        />
        <div className="absolute top-[50%] left-2 sm:left-10 lg:hidden">
          <Button
            type="button"
            className="h-[24px] rounded-[5px] bg-[#FFD2CF] px-2 text-[11px] font-semibold text-black hover:bg-[#FFD2CF]"
            onClick={() => setIsProblemOpen(true)}
          >
            Problem
          </Button>
        </div>
        <div className="absolute top-[50%] right-2 sm:right-10 lg:hidden">
          <Button
            type="button"
            className="h-[24px] rounded-[5px] bg-[#B3E8D8] px-2 text-[11px] font-semibold text-black hover:bg-[#B3E8D8]"
            onClick={() => setIsSolutionOpen(true)}
          >
            Solution
          </Button>
        </div>

        {isProblemOpen ? (
          <ProblemOverlay closeModal={() => setIsProblemOpen(false)} />
        ) : null}
        {isSolutionOpen ? (
          <SolutionOverlay closeModal={() => setIsSolutionOpen(false)} />
        ) : null}
      </div>
    </section>
  );
}
