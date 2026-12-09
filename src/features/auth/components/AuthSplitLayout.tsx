import type { ReactNode } from "react";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import { BackButton } from "./BackButton";
import { LanguageSelector } from "./LanguageSelector";

type AuthSplitLayoutProps = {
  children: ReactNode;
  variant?: "light" | "cloud";
  topRight?: ReactNode;
  backFallbackHref?: string;
};

/**
 * Shared 50/50 authentication and account-entry split layout matching
 * Avtive.pdf Pages 2-5, 18, 19-22, 31-32, 45, and 55.
 */
export function AuthSplitLayout({
  children,
  variant = "light",
  topRight,
  backFallbackHref = "/",
}: AuthSplitLayoutProps) {
  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-white">
      {/* Desktop Left Branding Panel */}
      <aside
        className={`relative hidden lg:flex lg:w-1/2 flex-col justify-between p-10 overflow-hidden ${
          variant === "cloud"
            ? "bg-gradient-to-br from-[#dae4ed] via-[#eef2f6] to-[#e9ddd6]"
            : "bg-[#F9FAFB]"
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
            <div className="relative z-10 h-8" />
            <div className="relative z-10 flex flex-1 items-center justify-center">
              <AvtiveLogo className="scale-125" />
            </div>
          </>
        ) : (
          <div className="relative z-10">
            <AvtiveLogo href="/" />
          </div>
        )}

        <p className="relative z-10 text-xs text-gray-500">
          &copy; 2026 Avtive (Private) Limited
        </p>
      </aside>

      {/* Right Content Panel */}
      <main className="flex w-full min-w-0 flex-col justify-between bg-white px-5 py-6 sm:px-8 lg:w-1/2 lg:px-12 lg:py-8">
        {/* Mobile Brand Header */}
        <div className="mx-auto mb-4 flex w-full max-w-[440px] items-center justify-between lg:hidden">
          <AvtiveLogo href="/" compact />
        </div>

        {/* Top Action Bar */}
        <div className="mx-auto flex w-full max-w-[440px] flex-wrap items-center justify-between gap-3">
          <BackButton fallbackHref={backFallbackHref} />
          {topRight ? <div className="flex items-center gap-2">{topRight}</div> : null}
        </div>

        {/* Centered Form Area */}
        <div className="flex flex-1 items-center justify-center py-8">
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
