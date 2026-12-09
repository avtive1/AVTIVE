import Link from "next/link";
import { cn } from "@/lib/utils";

type AvtiveLogoProps = {
  className?: string;
  href?: string;
  compact?: boolean;
  subtitle?: string;
};

/**
 * Renders the vector Avtive brand emblem and wordmark derived directly from
 * public/images/brand/logo.svg without an opaque background rectangle.
 */
export function AvtiveLogo({
  className,
  href,
  compact = false,
  subtitle,
}: AvtiveLogoProps) {
  const content = (
    <div className={cn("inline-flex items-center gap-2.5", className)}>
      <svg
        viewBox="0 0 2262 2170"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn("shrink-0", compact ? "h-7 w-auto" : "h-8 w-auto")}
        aria-hidden="true"
      >
        <path
          d="M39.1631 246.323L457.86 1380.85L1345.42 1494.69L1127.39 896.556L548.548 819.374L880.414 348.585L39.1631 246.323Z"
          fill="#F5B51B"
        />
        <path
          d="M2261.92 250.182L1779.55 948.65L1482.41 381.39L1127.39 896.557L548.549 819.375L1059.86 90.036L2261.92 250.182Z"
          fill="#0FB287"
        />
        <path
          d="M1908.83 1174.4L1220.01 2170.01L814.817 1425.23L1345.42 1494.69L1127.39 896.554L1482.42 381.386L1908.83 1174.4Z"
          fill="#0A3E94"
        />
      </svg>

      <div className="flex flex-col leading-none">
        <span
          className={cn(
            "font-bold tracking-[-0.03em] text-[#15363B]",
            compact ? "text-xl" : "text-[26px]"
          )}
        >
          avtive
        </span>
        {subtitle ? (
          <span className="mt-0.5 text-[10px] font-medium tracking-tight text-[#15363B]/80">
            {subtitle}
          </span>
        ) : null}
      </div>
    </div>
  );

  if (href) {
    return (
      <Link
        href={href}
        aria-label="Avtive home"
        className="inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#335CFF] rounded-md"
      >
        {content}
      </Link>
    );
  }

  return content;
}
