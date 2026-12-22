"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { buildMarketingToAppHref } from "../marketing-links";
import { AccessPopup } from "./AccessPopup";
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
  const [isModalOpen, setIsModalOpen] = useState(false);
  const viewportWidth = useSyncExternalStore(
    subscribeViewport,
    getClientViewportWidth,
    getServerViewportWidth
  );
  const isMobile = viewportWidth > 0 && viewportWidth < 640;

  const registerHref = buildMarketingToAppHref("/register", {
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

        <div className="relative mx-auto h-[200px] w-[80%] md:h-[340px] xl:w-[70%]">
          <Image
            src="/betaaccess/launchingsoon.svg"
            fill
            alt="Avtive Launching Soon"
            priority
          />
        </div>

        <div className="absolute -bottom-1 h-[125px] w-full sm:-bottom-5 md:h-[180px] lg:-bottom-12 lg:h-[210px]">
          <Image src="/betaaccess/overlay.svg" alt="" fill priority />
        </div>
      </div>

      {/* Desktop / Mobile Animated Hands (mount active branch only to avoid hidden 6MB PNG fetches) */}
      {viewportWidth === 0 ? (
        <div className="h-[300px] sm:h-[500px] xl:h-[600px]" />
      ) : !isMobile ? (
        <div className="relative mx-auto -mt-10 h-[500px] max-w-[1800px] overflow-x-hidden lg:-mt-20 xl:h-[600px]">
          <motion.div
            className="absolute top-0 right-0 h-[350px] w-[380px] md:w-[480px] lg:w-[620px] xl:w-[750px] 2xl:w-[820px]"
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
            className="absolute bottom-0 h-[300px] w-[380px] md:w-[480px] lg:h-[310px] lg:w-[620px] xl:h-[320px] xl:w-[750px] 2xl:h-[450px] 2xl:w-[890px]"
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
        <div className="relative mx-auto -mt-20 h-[300px] w-full overflow-hidden">
          <motion.div
            className="absolute top-0 right-0 h-[200px] w-[240px]"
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
            className="absolute bottom-0 h-[180px] w-[230px]"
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

      {/* Heading & CTAs */}
      <div className="-mt-2 flex flex-col items-center justify-center px-4 text-center md:-mt-6 xl:-mt-10">
        <GradientHeading
          as="h1"
          heading="SOMETHING POWERFUL IS COMING!"
          styles="max-w-[800px] px-2 text-center text-[30px] md:text-[42px]"
        />
        <p className="mt-2 mb-8 px-2 text-lg font-medium text-graphite md:text-[24px]">
          Avtive Web Beta is live now and mobile apps are coming soon. Get ready
          to transform the way you connect.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            href={registerHref}
            className="inline-flex h-12 items-center justify-center rounded-md bg-[#335CFF] px-6 text-base font-medium text-white transition-colors hover:bg-[#294EE0]"
          >
            Create Account Now
          </Link>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex h-12 cursor-pointer items-center justify-center rounded-md bg-[#EB5757] px-6 py-2 text-base font-medium text-white transition-colors hover:bg-[#d86862]"
          >
            Join the Digital Business Card Waitlist
          </button>
        </div>

        <p className="mt-4 text-sm text-graphite">
          Already have an Avtive account?{" "}
          <Link
            href={loginHref}
            className="font-semibold text-deepblue underline underline-offset-2"
          >
            Login here
          </Link>
        </p>
      </div>

      <AccessPopup
        isOpen={isModalOpen}
        handleModalClose={() => setIsModalOpen(false)}
        registerHref={registerHref}
        consentSource="marketing_beta_access_waitlist"
      />
    </div>
  );
}
