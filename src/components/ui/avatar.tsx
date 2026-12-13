"use client"

import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const avatarVariants = cva(
  "relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-semibold",
  {
    variants: {
      size: {
        xs: "size-6 text-[10px]",
        sm: "size-8 text-xs",
        md: "size-10 text-sm",
        lg: "size-12 text-base",
        xl: "size-16 text-xl",
      },
      variant: {
        brand:
          "bg-[var(--avtive-primary)] text-[var(--avtive-primary-foreground)]",
        soft:
          "bg-[var(--avtive-primary-subtle)] text-[var(--avtive-primary)] border border-[var(--avtive-primary-border)]",
        gradient:
          "bg-gradient-to-br from-[#335CFF] to-[#1D4ED8] text-white",
      },
    },
    defaultVariants: {
      size: "md",
      variant: "brand",
    },
  }
)

function deriveAvatarInitial(fallback?: string, alt?: string): string {
  const source = fallback?.trim() || alt?.trim() || ""
  if (!source) return "A"
  return source.charAt(0).toUpperCase()
}

interface AvatarProps
  extends Omit<React.ComponentProps<"span">, "children">,
    VariantProps<typeof avatarVariants> {
  src?: string | null
  alt: string
  fallback?: string
  imgClassName?: string
}

function Avatar({
  src,
  alt,
  fallback,
  size = "md",
  variant = "brand",
  className,
  imgClassName,
  ...props
}: AvatarProps) {
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null)
  const normalizedSrc = src?.trim() || null
  const showImage = Boolean(normalizedSrc && failedSrc !== normalizedSrc)
  const initial = deriveAvatarInitial(fallback, alt)

  return (
    <span
      data-slot="avatar"
      data-size={size}
      className={cn(avatarVariants({ size, variant }), className)}
      {...props}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={normalizedSrc!}
          alt={alt}
          onError={() => setFailedSrc(normalizedSrc)}
          className={cn("h-full w-full object-cover", imgClassName)}
        />
      ) : (
        <span aria-label={alt}>{initial}</span>
      )}
    </span>
  )
}

export { Avatar, avatarVariants, deriveAvatarInitial }
export type { AvatarProps }
