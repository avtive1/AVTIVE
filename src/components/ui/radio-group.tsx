"use client"

import * as React from "react"
import { RadioGroup as RadioGroupPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"

function RadioGroup({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
  return (
    <RadioGroupPrimitive.Root
      data-slot="radio-group"
      className={cn("grid w-full gap-2", className)}
      {...props}
    />
  )
}

function RadioGroupItem({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Item>) {
  return (
    <RadioGroupPrimitive.Item
      data-slot="radio-group-item"
      className={cn(
        "group/radio-group-item peer relative flex aspect-square size-4 shrink-0 cursor-pointer rounded-full border border-[var(--avtive-input-border)] bg-[var(--avtive-input-bg)] outline-none after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:border-[var(--avtive-primary)] focus-visible:ring-3 focus-visible:ring-[var(--avtive-primary)]/20 disabled:cursor-not-allowed disabled:opacity-[var(--avtive-disabled-opacity)] aria-invalid:border-[var(--avtive-error)] aria-invalid:ring-3 aria-invalid:ring-[var(--avtive-error)]/20 data-[state=checked]:border-[var(--avtive-primary)] data-[state=checked]:bg-[var(--avtive-primary)] data-[state=checked]:text-[var(--avtive-primary-foreground)]",
        className
      )}
      {...props}
    >
      <RadioGroupPrimitive.Indicator
        data-slot="radio-group-indicator"
        className="flex size-4 items-center justify-center"
      >
        <span className="absolute top-1/2 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-foreground" />
      </RadioGroupPrimitive.Indicator>
    </RadioGroupPrimitive.Item>
  )
}

export { RadioGroup, RadioGroupItem }
