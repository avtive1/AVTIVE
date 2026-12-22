"use client";

import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import confetti from "canvas-confetti";
import { motion } from "framer-motion";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { GradientHeading } from "./GradientHeading";

interface SuccessModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  registerHref: string;
}

export function SuccessModal({
  open,
  onOpenChange,
  registerHref,
}: SuccessModalProps) {
  useEffect(() => {
    if (!open) return;

    const duration = 3000;
    const animationEnd = Date.now() + duration;
    const defaults = {
      startVelocity: 30,
      spread: 360,
      ticks: 60,
      zIndex: 70,
      colors: ["#EB5757", "#FFD700", "#00CED1", "#FF69B4", "#32CD32"],
    };

    const randomInRange = (min: number, max: number) =>
      Math.random() * (max - min) + min;

    const interval = setInterval(() => {
      const timeLeft = animationEnd - Date.now();
      if (timeLeft <= 0) {
        clearInterval(interval);
        return;
      }

      const particleCount = 50 * (timeLeft / duration);
      confetti({
        ...defaults,
        particleCount,
        origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 },
      });
      confetti({
        ...defaults,
        particleCount,
        origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 },
      });
    }, 250);

    return () => clearInterval(interval);
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95%] rounded-2xl bg-white px-4 py-10 md:w-[60%] md:max-w-[600px] md:px-12 md:py-10">
        <DialogTitle className="sr-only">
          Early Access Waitlist Confirmed
        </DialogTitle>
        <div className="flex flex-col items-center text-center">
          <div className="relative h-[60px] w-[160px] md:h-[60px] md:w-[180px]">
            <Image src="/full_logo.svg" alt="Avtive logo" fill priority />
          </div>

          <motion.div
            className="relative h-[200px] w-[200px]"
            initial={{ scale: 0.3, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{
              type: "spring",
              stiffness: 60,
              damping: 12,
              duration: 1.2,
            }}
          >
            <Image
              src="/handshake.png"
              alt="Welcome to Avtive Early Access"
              fill
              className="object-contain"
              priority
            />
          </motion.div>

          <GradientHeading
            heading="WELCOME TO AVTIVE EARLY ACCESS!"
            styles="mt-2 max-w-[520px] text-center text-[30px] md:text-[42px]"
          />

          <p className="mt-3 mb-6 max-w-[420px] text-center text-sm text-graphite md:text-base">
            Thanks for joining the waitlist! Want to build your digital business
            card right away?
          </p>

          <Link
            href={registerHref}
            className="inline-flex h-11 items-center justify-center rounded-lg bg-[#335CFF] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#294EE0]"
          >
            Create Your Avtive Account
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  );
}
