import * as React from "react"

import { cn } from "@/lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "w-full min-w-0 resize-none rounded-xl border border-[var(--avtive-input-border)] bg-[var(--avtive-input-bg)] px-3.5 py-2.5 text-base text-[var(--avtive-text-primary)] transition-[color,border-color,box-shadow] duration-[var(--avtive-duration-fast)] outline-none placeholder:text-[var(--avtive-text-placeholder)] focus-visible:border-[var(--avtive-primary)] focus-visible:ring-3 focus-visible:ring-[var(--avtive-primary)]/20 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-[var(--avtive-disabled-bg)] disabled:opacity-[var(--avtive-disabled-opacity)] aria-invalid:border-[var(--avtive-error)] aria-invalid:ring-3 aria-invalid:ring-[var(--avtive-error)]/20 md:text-sm",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
