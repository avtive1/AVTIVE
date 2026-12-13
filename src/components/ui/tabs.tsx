"use client"

import * as React from "react"
import { Tabs as TabsPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"

function Tabs({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn("flex flex-col gap-4", className)}
      {...props}
    />
  )
}

function TabsList({
  className,
  variant = "pills",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> & {
  variant?: "pills" | "underline"
}) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(
        "inline-flex max-w-full items-center overflow-x-auto",
        variant === "pills"
          ? "gap-1 rounded-xl border border-[var(--avtive-border)] bg-[var(--avtive-surface-subtle)] p-1"
          : "gap-4 border-b border-[var(--avtive-border)]",
        className
      )}
      {...props}
    />
  )
}

function TabsTrigger({
  className,
  variant = "pills",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger> & {
  variant?: "pills" | "underline"
}) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      data-variant={variant}
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-[var(--avtive-primary)]/20 disabled:pointer-events-none disabled:opacity-[var(--avtive-disabled-opacity)]",
        variant === "pills"
          ? "rounded-lg px-3 py-1.5 text-[var(--avtive-text-secondary)] hover:text-[var(--avtive-text-primary)] data-[state=active]:bg-[var(--avtive-surface)] data-[state=active]:text-[var(--avtive-text-primary)] data-[state=active]:shadow-[var(--avtive-shadow-xs)]"
          : "-mb-px border-b-2 border-transparent px-1 pb-2.5 text-[var(--avtive-text-muted)] hover:text-[var(--avtive-text-primary)] data-[state=active]:border-[var(--avtive-primary)] data-[state=active]:text-[var(--avtive-primary)]",
        className
      )}
      {...props}
    />
  )
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("min-w-0 flex-1 outline-none", className)}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent }
