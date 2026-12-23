"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import { Button } from "@/components/ui/button";

type WelcomeVirtualWorldProps = {
  fullName: string;
  initial?: string;
  avatarUrl?: string | null;
};

/**
 * Post-auth welcome screen with top-left official avtive logo, clean balanced
 * welcome heading, no avatar/pfp, and loading feedback on Continue.
 */
export function WelcomeVirtualWorld({ fullName }: WelcomeVirtualWorldProps) {
  const router = useRouter();
  const [navigating, setNavigating] = useState(false);
  const firstName = fullName.trim().split(/\s+/)[0] || "";

  const handleContinue = () => {
    setNavigating(true);
    router.push("/onboarding");
  };

  return (
    <main className="relative flex min-h-dvh flex-col bg-[radial-gradient(circle_at_28%_32%,#EEF9F6_0%,#F8FAFC_48%,#FFF6EE_100%)] px-6 py-6 sm:px-10 sm:py-8">
      <header className="flex w-full items-center justify-start">
        <AvtiveLogo href="/" />
      </header>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-7 pb-12 text-center">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight text-[#0A3E94] sm:text-4xl">
            {firstName ? `Welcome, ${firstName}` : "Welcome to avtive"}
          </h1>
        </div>

        <Button
          type="button"
          disabled={navigating}
          onClick={handleContinue}
          className="h-11 min-w-[180px] gap-2 rounded-lg bg-[#335CFF] px-8 text-sm font-semibold text-white shadow-xs hover:bg-[#294EE0]"
        >
          {navigating ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              <span>Opening setup...</span>
            </>
          ) : (
            <>
              <span>Continue</span>
              <ArrowRight className="size-4" />
            </>
          )}
        </Button>
      </div>
    </main>
  );
}
