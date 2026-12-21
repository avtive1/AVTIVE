import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { UnsubscribeView } from "@/features/marketing/components/UnsubscribeView";
import {
  isMarketingHostname,
  normalizeHostname,
} from "@/features/marketing/marketing-links";

export const metadata: Metadata = {
  title: "Unsubscribe | Avtive",
  description: "Manage your Avtive marketing email preferences.",
  robots: { index: false, follow: false },
};

export default async function UnsubscribePage() {
  const hdrs = await headers();
  const currentHost = normalizeHostname(
    hdrs.get("x-avtive-marketing-host") ||
      hdrs.get("x-forwarded-host") ||
      hdrs.get("host")
  );
  const homeHref = isMarketingHostname(currentHost) ? "/" : "/marketing";

  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#e8f3e9] text-sm text-graphite">
          Loading unsubscribe preferences...
        </div>
      }
    >
      <UnsubscribeView homeHref={homeHref} />
    </Suspense>
  );
}
