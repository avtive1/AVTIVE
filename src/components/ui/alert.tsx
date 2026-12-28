import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { AlertCircle, AlertTriangle, Check, Info, Loader2 } from "lucide-react"

import { cn } from "@/lib/utils"

const alertVariants = cva(
  "flex items-start gap-2 bg-transparent py-1 text-[13px] leading-snug",
  {
    variants: {
      variant: {
        info: "text-[var(--avtive-text-muted)]",
        success: "font-medium text-[var(--avtive-text-secondary)]",
        warning:
          "border-l-2 border-[var(--avtive-warning)] pl-2.5 text-[var(--avtive-text-secondary)]",
        error:
          "border-l-2 border-[var(--avtive-error)] pl-2.5 text-[var(--avtive-error-text)]",
        loading: "text-[var(--avtive-text-muted)]",
      },
    },
    defaultVariants: {
      variant: "info",
    },
  }
)

const ICON_COLOR_CLASSES = {
  info: "text-[var(--avtive-primary)]",
  success: "text-[var(--avtive-success-text)]",
  warning: "text-[var(--avtive-warning-text)]",
  error: "text-[var(--avtive-error-text)]",
  loading: "text-[var(--avtive-primary)]",
} as const

const DEFAULT_ICONS = {
  info: Info,
  success: Check,
  warning: AlertTriangle,
  error: AlertCircle,
  loading: Loader2,
} as const

type AlertVariant = NonNullable<VariantProps<typeof alertVariants>["variant"]>

interface AlertProps
  extends Omit<React.ComponentProps<"div">, "title">,
    VariantProps<typeof alertVariants> {
  title?: React.ReactNode
  icon?: React.ReactNode | false
  action?: React.ReactNode
}

function Alert({
  className,
  variant = "info",
  title,
  icon,
  action,
  children,
  role,
  "aria-live": ariaLive,
  ...props
}: AlertProps) {
  const resolvedVariant: AlertVariant = variant ?? "info"
  const DefaultIcon = DEFAULT_ICONS[resolvedVariant]
  const resolvedRole =
    role ??
    (resolvedVariant === "error" || resolvedVariant === "warning"
      ? "alert"
      : "status")
  const resolvedAriaLive =
    ariaLive ??
    (resolvedVariant === "error" || resolvedVariant === "warning"
      ? "assertive"
      : "polite")

  return (
    <div
      data-slot="alert"
      data-variant={resolvedVariant}
      role={resolvedRole}
      aria-live={resolvedAriaLive}
      className={cn(alertVariants({ variant: resolvedVariant }), className)}
      {...props}
    >
      {icon !== false ? (
        <span
          className={cn("mt-0.5 shrink-0", ICON_COLOR_CLASSES[resolvedVariant])}
          aria-hidden="true"
        >
          {icon ?? (
            <DefaultIcon
              className={cn(
                "size-4",
                resolvedVariant === "loading" && "animate-spin"
              )}
            />
          )}
        </span>
      ) : null}
      <div className="min-w-0 flex-1 space-y-0.5">
        {title ? (
          <p className="font-semibold leading-snug text-[var(--avtive-text-primary)]">
            {title}
          </p>
        ) : null}
        {children ? <div className="break-words">{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

export { Alert, alertVariants }
export type { AlertProps, AlertVariant }
