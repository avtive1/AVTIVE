"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";

interface UnsubscribeViewProps {
  homeHref?: string;
}

export function UnsubscribeView({ homeHref = "/" }: UnsubscribeViewProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  const token = searchParams.get("token")?.trim() ?? "";
  const userId = searchParams.get("userId")?.trim() ?? "";

  const handleUnsubscribe = async () => {
    if (!token && !userId) {
      setError("Invalid unsubscribe link. Please use the link from your email.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/marketing/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: token || undefined,
          userId: userId || undefined,
          reason: reason.trim() || undefined,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !payload.ok) {
        setError(
          payload.error ||
            "Failed to process your unsubscribe request. Please try again later."
        );
        return;
      }
      setSuccess(true);
    } catch {
      setError("Failed to unsubscribe. Please try again later.");
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[#e8f3e9] px-4 py-10">
        <Card className="w-full max-w-lg gap-4 rounded-xl bg-white px-6 py-10 text-center shadow-md">
          <div className="relative mx-auto h-[40px] w-[150px]">
            <Image src="/logo.svg" alt="Avtive" fill priority />
          </div>
          <div className="space-y-1">
            <h1 className="m-auto max-w-md bg-gradient-to-r from-mintgreen to-deepblue bg-clip-text text-2xl font-extrabold text-transparent">
              Unsubscribed Successfully
            </h1>
            <p className="mx-auto max-w-sm text-base text-graphite">
              You have been unsubscribed from Avtive marketing and waitlist
              emails.
            </p>
          </div>
          <div className="mt-5">
            <button
              type="button"
              onClick={() => router.push(homeHref)}
              className="inline-flex h-11 cursor-pointer items-center justify-center rounded-md bg-[#EB5757] px-6 text-base font-medium text-white hover:bg-[#d86862]"
            >
              Return to Homepage
            </button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[#e8f3e9] px-4 py-10">
      <Card className="w-full max-w-lg gap-4 rounded-xl bg-white px-6 py-10 text-center shadow-md">
        <div className="relative mx-auto h-[40px] w-[150px]">
          <Image src="/logo.svg" alt="Avtive" fill priority />
        </div>

        <div className="space-y-1">
          <h1 className="m-auto max-w-[250px] bg-gradient-to-r from-mintgreen to-deepblue bg-clip-text text-2xl font-extrabold text-transparent">
            Unsubscribe
          </h1>
          <p className="mx-auto max-w-sm text-base text-graphite">
            We are sorry to see you go! Are you sure you wish to unsubscribe
            from Avtive marketing emails?
          </p>
        </div>

        {error ? (
          <p role="alert" className="mt-2 text-sm font-medium text-red-600">
            {error}
          </p>
        ) : null}

        <div className="mt-6 space-y-4">
          <div className="mx-auto max-w-sm space-y-2 text-left">
            <label
              htmlFor="unsubscribe-reason"
              className="block text-base font-semibold text-graphite"
            >
              Could you tell us why you&apos;re unsubscribing?
            </label>
            <Textarea
              id="unsubscribe-reason"
              placeholder="Enter your reason..."
              maxLength={500}
              className="h-[100px] w-full resize-none overflow-y-auto border border-[#ccc] text-base focus-visible:border-mintgreen focus-visible:ring-0 focus-visible:ring-offset-0"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => router.push(homeHref)}
              disabled={loading}
              className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md bg-[#DDDDDD] px-5 text-base font-medium text-black hover:bg-[#C4C4C4] disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleUnsubscribe}
              disabled={loading}
              className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md bg-[#EB5757] px-5 text-base font-medium text-white hover:bg-[#d86862] disabled:opacity-60"
            >
              {loading ? "Processing..." : "Unsubscribe"}
            </button>
          </div>
        </div>
      </Card>
    </div>
  );
}
