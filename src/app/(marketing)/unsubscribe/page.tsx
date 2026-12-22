import { Suspense } from "react";
import type { Metadata } from "next";
import { UnsubscribeView } from "@/features/marketing/components/UnsubscribeView";

export const metadata: Metadata = {
  title: "Unsubscribe | Avtive",
  description: "Manage your Avtive marketing email preferences.",
  robots: { index: false, follow: false },
};

export default function UnsubscribePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#e8f3e9] text-sm text-graphite">
          Loading unsubscribe preferences...
        </div>
      }
    >
      <UnsubscribeView homeHref="/" />
    </Suspense>
  );
}
