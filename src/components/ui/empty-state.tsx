import * as React from "react"

import { cn } from "@/lib/utils"

interface EmptyStateProps extends React.ComponentProps<"div"> {
  icon?: React.ReactNode
  title: string
  description?: string
  action?: React.ReactNode
  compact?: boolean
}

function EmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
  className,
  ...props
}: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--avtive-border-strong)] bg-[var(--avtive-surface-subtle)] text-center",
        compact ? "px-4 py-6" : "px-6 py-10",
        className
      )}
      {...props}
    >
      {icon ? (
        <div
          className={cn(
            "mb-3 flex items-center justify-center rounded-full border border-[var(--avtive-border)] bg-[var(--avtive-surface)] text-[var(--avtive-text-muted)] shadow-[var(--avtive-shadow-xs)]",
            compact ? "size-9" : "size-11"
          )}
          aria-hidden="true"
        >
          {icon}
        </div>
      ) : null}
      <p className="text-sm font-semibold text-[var(--avtive-text-primary)]">{title}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--avtive-text-muted)]">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

export { EmptyState }
export type { EmptyStateProps }
