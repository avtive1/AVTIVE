import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react"

import { cn } from "@/lib/utils"

const alertVariants = cva(
  "flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm leading-relaxed",
  {
    variants: {
      variant: {
        info: "border-[var(--avtive-info-border)] bg-[var(--avtive-info-bg)] text-[var(--avtive-info-text)]",
        success:
          "border-[var(--avtive-success-border)] bg-[var(--avtive-success-bg)] text-[var(--avtive-success-text)]",
        warning:
          "border-[var(--avtive-warning-border)] bg-[var(--avtive-warning-bg)] text-[var(--avtive-warning-text)]",
        error:
          "border-[var(--avtive-error-border)] bg-[var(--avtive-error-bg)] text-[var(--avtive-error-text)]",
      },
    },
    defaultVariants: {
      variant: "info",
    },
  }
)

const DEFAULT_ICONS = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: AlertCircle,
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
  ...props
}: AlertProps) {
  const resolvedVariant: AlertVariant = variant ?? "info"
  const DefaultIcon = DEFAULT_ICONS[resolvedVariant]
  const resolvedRole =
    role ?? (resolvedVariant === "error" || resolvedVariant === "warning" ? "alert" : "status")

  return (
    <div
      data-slot="alert"
      data-variant={resolvedVariant}
      role={resolvedRole}
      className={cn(alertVariants({ variant: resolvedVariant }), className)}
      {...props}
    >
      {icon !== false ? (
        <span className="mt-0.5 shrink-0" aria-hidden="true">
          {icon ?? <DefaultIcon className="size-4" />}
        </span>
      ) : null}
      <div className="min-w-0 flex-1 space-y-1">
        {title ? <p className="font-semibold leading-snug">{title}</p> : null}
        {children ? <div className="break-words">{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

export { Alert, alertVariants }
export type { AlertProps, AlertVariant }
