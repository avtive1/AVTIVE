"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { buildMarketingToAppHref } from "../marketing-links";
import { GradientHeading } from "./GradientHeading";

interface BetaAccessSectionProps {
  currentHost?: string;
  homeHref?: string;
}

function subscribeViewport(cb: () => void) {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
}

function getClientViewportWidth() {
  return window.innerWidth;
}

function getServerViewportWidth() {
  return 0;
}

export function BetaAccessSection({
  currentHost = "",
  homeHref = "/",
}: BetaAccessSectionProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [showBackButton, setShowBackButton] = useState(false);
  const viewportWidth = useSyncExternalStore(
    subscribeViewport,
    getClientViewportWidth,
    getServerViewportWidth
  );
  const isMobile = viewportWidth > 0 && viewportWidth < 640;

  const signupHref = buildMarketingToAppHref("/signup", {
    source: "marketing_beta_access",
    incomingParams: searchParams,
    currentHost,
  });
  const loginHref = buildMarketingToAppHref("/login", {
    source: "marketing_beta_access",
    incomingParams: searchParams,
    currentHost,
  });

  useEffect(() => {
    const timer = setTimeout(() => setShowBackButton(true), 5000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="mb-20">
      <div className="relative mt-5 md:mt-10">
        <div className="mb-0 flex h-[40px] justify-center sm:mb-5 md:mb-7 md:h-[44px]">
          <Button
            type="button"
            onClick={() => router.push(homeHref)}
            className={`bg-[#FFEEED] px-5 text-base font-medium text-black transition-opacity duration-300 hover:bg-[#FFEEED] ${
              showBackButton ? "opacity-100" : "opacity-0"
            }`}
          >
            Back to Home
          </Button>
        </div>

        {/* Branded Welcome wordmark matching the original AVTIVE outlined gradient styling */}
        <div className="relative z-10 mx-auto flex h-[150px] w-[92%] max-w-[1156px] items-center justify-center sm:h-[190px] md:h-[260px] xl:w-[70%]">
          <svg
            viewBox="0 0 1156 260"
            className="h-full w-full select-none"
            role="img"
            aria-label="Welcome"
          >
            <defs>
              <linearGradient
                id="avtive-beta-welcome-gradient"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#0FB287" />
                <stop offset="100%" stopColor="#0A3E94" />
              </linearGradient>
            </defs>
            <text
              x="50%"
              y="56%"
              textAnchor="middle"
              dominantBaseline="middle"
              fill="none"
              stroke="url(#avtive-beta-welcome-gradient)"
              strokeWidth="4"
              letterSpacing="12"
              className="font-extrabold"
              style={{
                fontFamily: "var(--font-sans), sans-serif",
                fontSize: "176px",
              }}
            >
              WELCOME
            </text>
          </svg>
        </div>

        <div className="pointer-events-none absolute -bottom-1 h-[110px] w-full sm:-bottom-5 md:h-[170px] lg:-bottom-12 lg:h-[200px]">
          <Image src="/betaaccess/overlay.svg" alt="" fill priority />
        </div>
      </div>

      {/* Desktop / Mobile Animated Hands (mount active branch only to avoid hidden 6MB PNG fetches) */}
      {viewportWidth === 0 ? (
        <div className="h-[280px] sm:h-[460px] xl:h-[540px]" />
      ) : !isMobile ? (
        <div className="relative mx-auto -mt-10 h-[460px] max-w-[1800px] overflow-x-hidden lg:-mt-16 xl:h-[540px]">
          <motion.div
            className="absolute top-0 right-0 h-[330px] w-[380px] md:w-[480px] lg:w-[620px] xl:w-[750px] 2xl:w-[820px]"
            initial={{ x: "100%", opacity: 0 }}
            whileInView={{ x: 0, opacity: 1 }}
            transition={{ duration: 1, ease: "easeOut", delay: 0.2 }}
            viewport={{ once: true }}
          >
            <Image
              src="/launching/righthand.png"
              alt="Right hand"
              fill
              sizes="(max-width: 768px) 380px, (max-width: 1280px) 620px, 820px"
              className="object-contain object-right-top"
            />
          </motion.div>

          <motion.div
            className="absolute bottom-0 h-[280px] w-[380px] md:w-[480px] lg:h-[300px] lg:w-[620px] xl:h-[320px] xl:w-[750px] 2xl:h-[420px] 2xl:w-[890px]"
            initial={{ x: "-100%", opacity: 0 }}
            whileInView={{ x: 0, opacity: 1 }}
            transition={{ duration: 1, ease: "easeOut" }}
            viewport={{ once: true }}
          >
            <Image
              src="/launching/lefthand.png"
              alt="Left hand"
              fill
              sizes="(max-width: 768px) 380px, (max-width: 1280px) 620px, 890px"
              className="object-contain object-left-bottom"
            />
          </motion.div>
        </div>
      ) : (
        <div className="relative mx-auto -mt-14 h-[280px] w-full overflow-hidden">
          <motion.div
            className="absolute top-0 right-0 h-[190px] w-[240px]"
            initial={{ x: "100%", opacity: 0 }}
            whileInView={{ x: 0, opacity: 1 }}
            transition={{ duration: 1, ease: "easeOut", delay: 0.2 }}
            viewport={{ once: true }}
          >
            <Image
              src="/launching/smallrighthand.png"
              alt="Right hand"
              fill
              sizes="240px"
              className="object-contain object-right-top"
            />
          </motion.div>

          <motion.div
            className="absolute bottom-0 h-[170px] w-[230px]"
            initial={{ x: "-100%", opacity: 0 }}
            whileInView={{ x: 0, opacity: 1 }}
            transition={{ duration: 1, ease: "easeOut" }}
            viewport={{ once: true }}
          >
            <Image
              src="/launching/lefthand.png"
              alt="Left hand"
              fill
              sizes="230px"
              className="object-contain object-left-bottom"
            />
          </motion.div>
        </div>
      )}

      {/* Heading & Unified Auth CTA */}
      <div className="mt-2 flex flex-col items-center justify-center px-4 text-center md:mt-0 xl:-mt-4">
        <GradientHeading
          as="h1"
          heading="SOMETHING POWERFUL IS COMING!"
          styles="max-w-[800px] px-2 text-center text-[30px] md:text-[42px]"
        />
        <p className="mt-3 mb-8 max-w-[700px] px-2 text-lg font-medium text-graphite md:text-[24px]">
          Avtive Web Beta is live now and mobile apps are coming soon. Get ready
          to transform the way you connect.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            href={signupHref}
            className="inline-flex h-12 items-center justify-center rounded-[12px] bg-[#335CFF] px-8 text-base font-semibold text-white shadow-xs transition-colors hover:bg-[#294EE0]"
          >
            Sign Up
          </Link>
          <Link
            href={loginHref}
            className="inline-flex h-12 items-center justify-center rounded-[12px] border border-gray-200 bg-white px-8 text-base font-semibold text-gray-800 shadow-2xs transition-colors hover:border-gray-300 hover:bg-gray-50"
          >
            Log In
          </Link>
        </div>
      </div>
    </div>
  );
}
