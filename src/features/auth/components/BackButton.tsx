"use client";

import { ChevronLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

type BackButtonProps = {
  fallbackHref?: string;
};

export function BackButton({ fallbackHref = "/" }: BackButtonProps) {
  const router = useRouter();

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push(fallbackHref);
  };

  return (
    <Button
      type="button"
      variant="outline"
      onClick={handleBack}
      className="h-9 gap-1.5 rounded-lg border-gray-200 bg-white px-3 text-sm font-medium text-gray-700 shadow-2xs hover:bg-gray-50 hover:text-gray-900"
    >
      <ChevronLeft className="size-4 text-gray-500" />
      <span>Back</span>
    </Button>
  );
}
