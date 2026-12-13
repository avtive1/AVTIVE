import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1 rounded-full border font-semibold whitespace-nowrap transition-colors",
  {
    variants: {
      variant: {
        default:
          "border-[var(--avtive-border)] bg-[var(--avtive-surface-muted)] text-[var(--avtive-text-secondary)]",
        primary:
          "border-[var(--avtive-primary-border)] bg-[var(--avtive-primary-subtle)] text-[var(--avtive-primary)]",
        success:
          "border-[var(--avtive-success-border)] bg-[var(--avtive-success-bg)] text-[var(--avtive-success-text)]",
        warning:
          "border-[var(--avtive-warning-border)] bg-[var(--avtive-warning-bg)] text-[var(--avtive-warning-text)]",
        error:
          "border-[var(--avtive-error-border)] bg-[var(--avtive-error-bg)] text-[var(--avtive-error-text)]",
        neutral:
          "border-slate-200 bg-white text-slate-600",
      },
      size: {
        sm: "px-2 py-0.5 text-[11px] leading-4",
        md: "px-2.5 py-0.5 text-xs leading-4",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "md",
    },
  }
)

type BadgeProps = React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>

function Badge({ className, variant = "default", size = "md", ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      data-variant={variant}
      data-size={size}
      className={cn(badgeVariants({ variant, size }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
export type { BadgeProps }
