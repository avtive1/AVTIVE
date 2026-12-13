"use client"

import * as React from "react"
import { Checkbox as CheckboxPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"
import { CheckIcon } from "lucide-react"

function Checkbox({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "peer relative flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border border-[var(--avtive-input-border)] bg-[var(--avtive-input-bg)] transition-colors outline-none group-has-disabled/field:opacity-50 after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:border-[var(--avtive-primary)] focus-visible:ring-3 focus-visible:ring-[var(--avtive-primary)]/20 disabled:cursor-not-allowed disabled:opacity-[var(--avtive-disabled-opacity)] aria-invalid:border-[var(--avtive-error)] aria-invalid:ring-3 aria-invalid:ring-[var(--avtive-error)]/20 data-[state=checked]:border-[var(--avtive-primary)] data-[state=checked]:bg-[var(--avtive-primary)] data-[state=checked]:text-[var(--avtive-primary-foreground)]",
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current transition-none [&>svg]:size-3.5"
      >
        <CheckIcon
        />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
