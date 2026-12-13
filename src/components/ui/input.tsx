import * as React from "react"

import { cn } from "@/lib/utils"

type InputSize = "default" | "sm" | "md" | "lg"

const INPUT_SIZE_CLASSES: Record<InputSize, string> = {
  default: "h-8 rounded-lg px-2.5 py-1",
  sm: "h-8 rounded-lg px-2.5 py-1 text-xs",
  md: "h-10 rounded-xl px-3 py-2 text-sm",
  lg: "h-11 rounded-xl px-3.5 py-2.5 text-sm",
}

function Input({
  className,
  type,
  inputSize = "default",
  ...props
}: React.ComponentProps<"input"> & {
  inputSize?: InputSize
}) {
  return (
    <input
      type={type}
      data-slot="input"
      data-size={inputSize}
      className={cn(
        "w-full min-w-0 border border-[var(--avtive-input-border)] bg-[var(--avtive-input-bg)] text-base text-[var(--avtive-text-primary)] transition-[color,border-color,box-shadow] duration-[var(--avtive-duration-fast)] outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-[var(--avtive-text-primary)] placeholder:text-[var(--avtive-text-placeholder)] focus-visible:border-[var(--avtive-primary)] focus-visible:ring-3 focus-visible:ring-[var(--avtive-primary)]/20 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-[var(--avtive-disabled-bg)] disabled:opacity-[var(--avtive-disabled-opacity)] aria-invalid:border-[var(--avtive-error)] aria-invalid:ring-3 aria-invalid:ring-[var(--avtive-error)]/20 md:text-sm",
        INPUT_SIZE_CLASSES[inputSize],
        className
      )}
      {...props}
    />
  )
}

export { Input }
