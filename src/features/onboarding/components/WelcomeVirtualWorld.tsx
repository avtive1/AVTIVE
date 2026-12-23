"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import confetti from "canvas-confetti";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, Loader2 } from "lucide-react";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import { Button } from "@/components/ui/button";

type WelcomeVirtualWorldProps = {
  fullName: string;
  initial?: string;
  avatarUrl?: string | null;
};

/**
 * Post-auth onboarding welcome screen with top-left official avtive logo,
 * a subtle reduced-motion-safe celebration (animated checkmark + light confetti burst),
 * concise welcome copy, no avatar/pfp, and loading feedback on Continue.
 */
export function WelcomeVirtualWorld({ fullName }: WelcomeVirtualWorldProps) {
  const router = useRouter();
  const t = useTranslations("onboarding");
  const tCommon = useTranslations("common");
  const prefersReducedMotion = useReducedMotion();
  const [navigating, setNavigating] = useState(false);
  const firstName = fullName.trim().split(/\s+/)[0] || "";

  useEffect(() => {
    if (prefersReducedMotion || typeof window === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const timer = window.setTimeout(() => {
      try {
        confetti({
          particleCount: 48,
          spread: 62,
          startVelocity: 28,
          scalar: 0.85,
          gravity: 0.9,
          ticks: 180,
          origin: { x: 0.5, y: 0.42 },
          colors: ["#335CFF", "#0A3E94", "#FB8C24", "#1FC16B"],
          disableForReducedMotion: true,
        });
      } catch {
        // Ignore canvas errors in headless or restricted environments
      }
    }, 180);

    return () => window.clearTimeout(timer);
  }, [prefersReducedMotion]);

  const handleContinue = () => {
    if (navigating) return;
    setNavigating(true);
    router.push("/onboarding");
    window.setTimeout(() => setNavigating(false), 4000);
  };

  return (
    <main className="relative flex min-h-dvh flex-col bg-[radial-gradient(circle_at_28%_32%,#EEF9F6_0%,#F8FAFC_48%,#FFF6EE_100%)] px-6 py-6 sm:px-10 sm:py-8">
      <header className="flex w-full items-center justify-start">
        <AvtiveLogo href="/" />
      </header>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-6 pb-12 text-center">
        <motion.div
          initial={prefersReducedMotion ? false : { scale: 0.72, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { type: "spring", stiffness: 280, damping: 20 }
          }
          aria-hidden="true"
          className="relative flex size-16 items-center justify-center rounded-full bg-[#EBF0FF] ring-8 ring-[#EBF0FF]/55"
        >
          {!prefersReducedMotion ? (
            <motion.span
              initial={{ scale: 1, opacity: 0.45 }}
              animate={{ scale: 1.45, opacity: 0 }}
              transition={{ duration: 0.9, delay: 0.15, ease: "easeOut" }}
              className="pointer-events-none absolute inset-0 rounded-full bg-[#335CFF]/30"
            />
          ) : null}
          <span className="relative z-10 flex size-11 items-center justify-center rounded-full bg-[#335CFF] text-white shadow-sm">
            <Check className="size-6 stroke-[2.75]" />
          </span>
        </motion.div>

        <motion.div
          initial={prefersReducedMotion ? false : { y: 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { duration: 0.35, delay: 0.1, ease: "easeOut" }
          }
          className="space-y-2"
        >
          <h1 className="text-3xl font-semibold tracking-tight text-[#0A3E94] sm:text-4xl">
            {firstName ? t("welcomeNamed", { name: firstName }) : t("welcomeGeneric")}
          </h1>
          <p className="text-sm font-medium text-gray-500">
            {t("accountReady")}
          </p>
        </motion.div>

        <motion.div
          initial={prefersReducedMotion ? false : { y: 8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { duration: 0.3, delay: 0.18, ease: "easeOut" }
          }
        >
          <Button
            type="button"
            disabled={navigating}
            onClick={handleContinue}
            className="h-11 min-w-[180px] gap-2 rounded-lg bg-[#335CFF] px-8 text-sm font-semibold text-white shadow-xs hover:bg-[#294EE0]"
          >
            {navigating ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                <span>{t("openingSetup")}</span>
              </>
            ) : (
              <>
                <span>{tCommon("continue")}</span>
                <ArrowRight className="size-4" />
              </>
            )}
          </Button>
        </motion.div>
      </div>
    </main>
  );
}
