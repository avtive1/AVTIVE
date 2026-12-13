import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Loader2 } from "lucide-react"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform] duration-[var(--avtive-duration-fast)] outline-none select-none focus-visible:border-[var(--avtive-primary)] focus-visible:ring-3 focus-visible:ring-[var(--avtive-primary)]/20 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-[var(--avtive-disabled-opacity)] aria-invalid:border-[var(--avtive-error)] aria-invalid:ring-3 aria-invalid:ring-[var(--avtive-error)]/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--avtive-primary)] text-[var(--avtive-primary-foreground)] hover:bg-[var(--avtive-primary-hover)] active:bg-[var(--avtive-primary-active)]",
        soft:
          "bg-[var(--avtive-primary-subtle)] text-[var(--avtive-primary)] hover:bg-[var(--avtive-primary-subtle-hover)]",
        outline:
          "border-[var(--avtive-border-strong)] bg-[var(--avtive-surface)] text-[var(--avtive-text-primary)] hover:bg-[var(--avtive-surface-subtle)] hover:text-[var(--avtive-text-primary)] aria-expanded:bg-[var(--avtive-surface-subtle)]",
        secondary:
          "bg-[var(--avtive-surface-muted)] text-[var(--avtive-text-primary)] hover:bg-slate-200/75 aria-expanded:bg-slate-200/75",
        ghost:
          "text-[var(--avtive-text-secondary)] hover:bg-[var(--avtive-surface-muted)] hover:text-[var(--avtive-text-primary)] aria-expanded:bg-[var(--avtive-surface-muted)]",
        destructive:
          "bg-[var(--avtive-error-bg)] text-[var(--avtive-error)] hover:bg-red-100 focus-visible:border-[var(--avtive-error)] focus-visible:ring-[var(--avtive-error)]/20",
        link: "text-[var(--avtive-primary)] underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-8 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        md: "h-10 gap-2 rounded-xl px-4 text-sm has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        lg: "h-9 gap-1.5 px-3 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5",
        xl: "h-11 gap-2 rounded-xl px-5 text-sm font-semibold",
        icon: "size-8",
        "icon-xs":
          "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  loading = false,
  disabled,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    loading?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"
  const isDisabled = Boolean(disabled || loading)

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      aria-busy={loading || undefined}
      disabled={!asChild ? isDisabled : undefined}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading ? (
            <Loader2
              className="size-4 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
          ) : null}
          {children}
        </>
      )}
    </Comp>
  )
}

export { Button, buttonVariants }
