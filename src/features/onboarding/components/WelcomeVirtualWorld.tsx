import Link from "next/link";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import { Button } from "@/components/ui/button";

type WelcomeVirtualWorldProps = {
  fullName: string;
  initial: string;
  avatarUrl?: string | null;
};

/**
 * Post-auth welcome splash matching Avtive.pdf Page 9 ("Welcome to the Virtual World !").
 */
export function WelcomeVirtualWorld({
  fullName,
  initial,
  avatarUrl,
}: WelcomeVirtualWorldProps) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[radial-gradient(circle_at_28%_32%,#EEF9F6_0%,#F8FAFC_48%,#FFF6EE_100%)] px-6 py-12 text-center">
      <div className="flex w-full max-w-md flex-col items-center gap-6">
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatarUrl}
            alt={fullName}
            className="size-24 rounded-full border-4 border-white/90 object-cover shadow-md sm:size-28"
          />
        ) : (
          <div
            aria-label={fullName}
            className="flex size-24 items-center justify-center rounded-full border-4 border-white/90 bg-linear-to-br from-[#335CFF] via-[#3A6DF0] to-[#1E3A8A] text-3xl font-semibold text-white shadow-md sm:size-28 sm:text-4xl"
          >
            {initial}
          </div>
        )}

        <AvtiveLogo subtitle="Redefining Networking" />

        <h1 className="text-2xl font-semibold tracking-tight text-[#0F3D8A] sm:text-[26px]">
          Welcome to the Virtual World !
        </h1>

        <Link href="/onboarding">
          <Button className="h-10 min-w-[140px] rounded-lg bg-[#335CFF] px-8 text-sm font-medium text-white shadow-2xs hover:bg-[#294EE0]">
            Continue
          </Button>
        </Link>
      </div>
    </main>
  );
}
