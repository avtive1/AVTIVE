import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const progressTrackVariants = cva(
  "relative w-full overflow-hidden rounded-full bg-[var(--avtive-border)]",
  {
    variants: {
      size: {
        sm: "h-1.5",
        md: "h-2",
      },
    },
    defaultVariants: {
      size: "md",
    },
  }
)

const progressBarVariants = cva(
  "h-full rounded-full transition-[width,background-color] duration-500 ease-out motion-reduce:transition-none",
  {
    variants: {
      tone: {
        primary: "bg-[var(--avtive-primary)]",
        low: "bg-[var(--avtive-error)]",
        medium: "bg-[var(--avtive-warning)]",
        complete: "bg-[var(--avtive-success)]",
      },
    },
    defaultVariants: {
      tone: "primary",
    },
  }
)

interface ProgressProps
  extends React.ComponentProps<"div">,
    VariantProps<typeof progressTrackVariants>,
    VariantProps<typeof progressBarVariants> {
  value?: number
  indeterminate?: boolean
  barClassName?: string
}

function clampProgressValue(value?: number): number {
  if (typeof value !== "number" || Number.isNaN(value)) return 0
  return Math.max(0, Math.min(100, Math.round(value)))
}

function Progress({
  value = 0,
  indeterminate = false,
  tone = "primary",
  size = "md",
  className,
  barClassName,
  ...props
}: ProgressProps) {
  const clamped = clampProgressValue(value)

  return (
    <div
      data-slot="progress"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : clamped}
      className={cn(progressTrackVariants({ size }), className)}
      {...props}
    >
      <div
        data-slot="progress-indicator"
        className={cn(
          progressBarVariants({ tone }),
          indeterminate && "w-1/3 animate-pulse motion-reduce:animate-none",
          barClassName
        )}
        style={indeterminate ? undefined : { width: `${clamped}%` }}
      />
    </div>
  )
}

export { Progress, clampProgressValue }
export type { ProgressProps }
