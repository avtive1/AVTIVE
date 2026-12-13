"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { Check, Sparkles } from "lucide-react";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import { Button } from "@/components/ui/button";

type WelcomeVirtualWorldProps = {
  fullName: string;
  initial: string;
  avatarUrl?: string | null;
};

type ConfettiPiece = {
  id: number;
  left: string;
  top: string;
  color: string;
  width: string;
  height: string;
  x: string;
  y: string;
  rot: string;
  delay: string;
  dur: string;
};

const CONFETTI_PIECES: ConfettiPiece[] = [
  { id: 1, left: "14%", top: "18%", color: "#335CFF", width: "8px", height: "8px", x: "18px", y: "110px", rot: "160deg", delay: "40ms", dur: "2200ms" },
  { id: 2, left: "24%", top: "12%", color: "#10B981", width: "6px", height: "11px", x: "-14px", y: "120px", rot: "-140deg", delay: "120ms", dur: "2400ms" },
  { id: 3, left: "35%", top: "16%", color: "#F59E0B", width: "9px", height: "6px", x: "22px", y: "105px", rot: "190deg", delay: "80ms", dur: "2100ms" },
  { id: 4, left: "46%", top: "10%", color: "#60A5FA", width: "7px", height: "7px", x: "-16px", y: "115px", rot: "120deg", delay: "160ms", dur: "2350ms" },
  { id: 5, left: "58%", top: "14%", color: "#335CFF", width: "6px", height: "10px", x: "16px", y: "125px", rot: "-180deg", delay: "60ms", dur: "2300ms" },
  { id: 6, left: "68%", top: "18%", color: "#34D399", width: "8px", height: "8px", x: "-20px", y: "110px", rot: "150deg", delay: "140ms", dur: "2200ms" },
  { id: 7, left: "78%", top: "12%", color: "#FB923C", width: "9px", height: "6px", x: "14px", y: "120px", rot: "-150deg", delay: "90ms", dur: "2450ms" },
  { id: 8, left: "86%", top: "20%", color: "#818CF8", width: "7px", height: "9px", x: "-18px", y: "108px", rot: "175deg", delay: "180ms", dur: "2250ms" },
  { id: 9, left: "28%", top: "24%", color: "#38BDF8", width: "6px", height: "6px", x: "20px", y: "92px", rot: "130deg", delay: "220ms", dur: "2050ms" },
  { id: 10, left: "52%", top: "20%", color: "#FBBF24", width: "7px", height: "7px", x: "-12px", y: "98px", rot: "-125deg", delay: "200ms", dur: "2150ms" },
  { id: 11, left: "72%", top: "25%", color: "#335CFF", width: "8px", height: "5px", x: "15px", y: "95px", rot: "145deg", delay: "260ms", dur: "2100ms" },
  { id: 12, left: "20%", top: "28%", color: "#10B981", width: "6px", height: "9px", x: "-10px", y: "88px", rot: "-170deg", delay: "280ms", dur: "2200ms" },
];

/**
 * Post-auth welcome celebration matching Avtive.pdf Page 9 ("Welcome to the Virtual World !"),
 * enhanced with a subtle, motion-safe first-time celebration and smooth avatar entrance.
 */
export function WelcomeVirtualWorld({
  fullName,
  initial,
  avatarUrl,
}: WelcomeVirtualWorldProps) {
  const firstName = fullName.trim().split(/\s+/)[0] || "there";

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_28%_32%,#EEF9F6_0%,#F8FAFC_48%,#FFF6EE_100%)] px-6 py-12 text-center">
      {/* Subtle decorative confetti burst (disabled automatically under prefers-reduced-motion) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden"
      >
        {CONFETTI_PIECES.map((piece) => (
          <span
            key={piece.id}
            className="avtive-confetti-piece absolute rounded-xs"
            style={
              {
                left: piece.left,
                top: piece.top,
                width: piece.width,
                height: piece.height,
                backgroundColor: piece.color,
                "--confetti-x": piece.x,
                "--confetti-y": piece.y,
                "--confetti-rot": piece.rot,
                "--confetti-delay": piece.delay,
                "--confetti-dur": piece.dur,
              } as CSSProperties
            }
          />
        ))}
      </div>

      <div className="relative z-10 flex w-full max-w-md flex-col items-center gap-6">
        <div className="avtive-avatar-enter relative flex items-center justify-center">
          <span
            aria-hidden="true"
            className="avtive-halo-ring absolute inset-0 rounded-full border-2 border-[#335CFF]/35 motion-reduce:hidden"
          />

          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarUrl}
              alt={fullName}
              className="relative size-24 rounded-full border-4 border-white/95 object-cover shadow-md sm:size-28"
            />
          ) : (
            <div
              aria-label={fullName}
              className="relative flex size-24 items-center justify-center rounded-full border-4 border-white/95 bg-linear-to-br from-[#335CFF] via-[#3A6DF0] to-[#1E3A8A] text-3xl font-semibold text-white shadow-md sm:size-28 sm:text-4xl"
            >
              {initial}
            </div>
          )}

          <span
            aria-hidden="true"
            className="avtive-badge-enter absolute -right-0.5 -bottom-0.5 inline-flex size-8 items-center justify-center rounded-full border-2 border-white bg-emerald-500 text-white shadow-sm"
          >
            <Check className="size-4 stroke-[3]" />
          </span>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/90 px-3 py-1 text-xs font-medium text-emerald-700">
          <Sparkles className="size-3.5 text-emerald-600" />
          <span>You&apos;re all set, {firstName}</span>
        </span>

        <AvtiveLogo subtitle="Redefining Networking" />

        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F3D8A] sm:text-[26px]">
            Welcome to the Virtual World !
          </h1>
          <p className="text-sm text-gray-500">
            Let&apos;s set up your digital business card in just a few quick
            steps.
          </p>
        </div>

        <Button
          asChild
          className="h-11 min-w-[164px] rounded-lg bg-[#335CFF] px-8 text-sm font-medium text-white shadow-2xs hover:bg-[#294EE0]"
        >
          <Link href="/onboarding">Continue</Link>
        </Button>
      </div>
    </main>
  );
}
