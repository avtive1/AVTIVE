"use client";

import { useState } from "react";
import { Globe } from "lucide-react";

type CountryFlagProps = {
  iso?: string | null;
  size?: "sm" | "md";
  className?: string;
};

/**
 * Cross-platform crisp country flag image (works on Windows where Unicode
 * regional indicator emojis render as monochrome letters like "PK" / "US").
 * Gracefully falls back to a neutral Globe icon if no ISO code is supplied
 * or if the flag image fails to load.
 */
export function CountryFlag({
  iso,
  size = "sm",
  className = "",
}: CountryFlagProps) {
  const normalized = (iso ?? "").trim().toLowerCase();
  const isValidIso = /^[a-z]{2}$/.test(normalized);
  const [failedIso, setFailedIso] = useState<string | null>(null);

  const dims =
    size === "md"
      ? { width: 20, height: 15, box: "h-[15px] w-[20px]" }
      : { width: 18, height: 13, box: "h-[13px] w-[18px]" };

  if (!isValidIso || failedIso === normalized) {
    return (
      <Globe
        aria-hidden="true"
        className={`size-3.5 shrink-0 text-gray-400 ${className}`}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://flagcdn.com/w40/${normalized}.png`}
      srcSet={`https://flagcdn.com/w80/${normalized}.png 2x`}
      alt=""
      aria-hidden="true"
      width={dims.width}
      height={dims.height}
      loading="lazy"
      decoding="async"
      onError={() => setFailedIso(normalized)}
      className={`${dims.box} shrink-0 rounded-[2px] border border-gray-200/80 object-cover ${className}`}
    />
  );
}
