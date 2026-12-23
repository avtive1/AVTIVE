"use client";

import { useState } from "react";
import { ChevronLeft, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

type BackButtonProps = {
  fallbackHref?: string;
};

export function BackButton({ fallbackHref = "/" }: BackButtonProps) {
  const router = useRouter();
  const tCommon = useTranslations("common");
  const [pending, setPending] = useState(false);

  const handleBack = () => {
    if (pending) return;
    setPending(true);
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push(fallbackHref);
    }
    window.setTimeout(() => setPending(false), 1200);
  };

  return (
    <Button
      type="button"
      variant="outline"
      disabled={pending}
      onClick={handleBack}
      className="h-9 gap-1.5 rounded-lg border-gray-200 bg-white px-3 text-sm font-medium text-gray-700 shadow-2xs hover:bg-gray-50 hover:text-gray-900 disabled:opacity-75"
    >
      {pending ? (
        <Loader2 className="size-4 animate-spin text-[#335CFF]" />
      ) : (
        <ChevronLeft className="size-4 text-gray-500" />
      )}
      <span>{tCommon("back")}</span>
    </Button>
  );
}
