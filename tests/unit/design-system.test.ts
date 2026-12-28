import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { alertVariants } from "@/components/ui/alert"
import { deriveAvatarInitial } from "@/components/ui/avatar"
import { badgeVariants } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { clampProgressValue } from "@/components/ui/progress"

describe("Avtive first-party design system", () => {
  it("preserves #335cff brand primary and defines core semantic tokens in design-tokens.css", () => {
    const tokensPath = path.resolve(process.cwd(), "src/styles/design-tokens.css")
    const css = fs.readFileSync(tokensPath, "utf8")

    expect(css).toContain("--avtive-primary: #335cff;")
    expect(css).toContain("--avtive-primary-hover:")
    expect(css).toContain("--avtive-surface:")
    expect(css).toContain("--avtive-border:")
    expect(css).toContain("--avtive-success:")
    expect(css).toContain("--avtive-warning:")
    expect(css).toContain("--avtive-error:")
    expect(css).toContain("--avtive-focus-ring:")
    expect(css).not.toMatch(/alignui/i)
  })

  it("imports design-tokens.css inside globals.css", () => {
    const globalsPath = path.resolve(process.cwd(), "src/app/globals.css")
    const css = fs.readFileSync(globalsPath, "utf8")

    expect(css).toContain('@import "../styles/design-tokens.css";')
  })

  it("builds backward-compatible button variants including soft and md/xl sizes", () => {
    expect(buttonVariants({ variant: "default" })).toContain("var(--avtive-primary)")
    expect(buttonVariants({ variant: "soft" })).toContain("var(--avtive-primary-subtle)")
    expect(buttonVariants({ variant: "outline" })).toContain("var(--avtive-border-strong)")
    expect(buttonVariants({ size: "md" })).toContain("h-10")
    expect(buttonVariants({ size: "xl" })).toContain("h-11")
  })

  it("builds semantic badge and alert variants", () => {
    expect(badgeVariants({ variant: "success" })).toContain("var(--avtive-success-bg)")
    expect(badgeVariants({ variant: "warning" })).toContain("var(--avtive-warning-bg)")
    expect(badgeVariants({ variant: "error" })).toContain("var(--avtive-error-bg)")
    expect(alertVariants({ variant: "info" })).toContain("var(--avtive-text-muted)")
    expect(alertVariants({ variant: "error" })).toContain("var(--avtive-error-text)")
    expect(alertVariants({ variant: "success" })).toContain("bg-transparent")
    expect(alertVariants({ variant: "loading" })).toContain("var(--avtive-text-muted)")
  })

  it("derives safe uppercase initials for avatars", () => {
    expect(deriveAvatarInitial("Zainab", "Zainab")).toBe("Z")
    expect(deriveAvatarInitial("  alex ", "User")).toBe("A")
    expect(deriveAvatarInitial("", "Sam")).toBe("S")
    expect(deriveAvatarInitial("", "")).toBe("A")
  })

  it("clamps progress values safely between 0 and 100", () => {
    expect(clampProgressValue(-10)).toBe(0)
    expect(clampProgressValue(49.6)).toBe(50)
    expect(clampProgressValue(140)).toBe(100)
    expect(clampProgressValue(Number.NaN)).toBe(0)
  })

  it("defines every --avtive-* CSS variable referenced across src/", () => {
    const tokensCss = fs.readFileSync(
      path.resolve(process.cwd(), "src/styles/design-tokens.css"),
      "utf8"
    )
    const defined = new Set(
      [...tokensCss.matchAll(/(--avtive-[a-z0-9-]+)\s*:/g)].map((m) => m[1])
    )
    const missing: string[] = []
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) walk(full)
        else if (/\.(tsx?|css)$/.test(entry.name)) {
          const text = fs.readFileSync(full, "utf8")
          for (const match of text.matchAll(/var\((--avtive-[a-z0-9-]+)\)/g)) {
            if (!defined.has(match[1])) {
              missing.push(`${match[1]} in ${path.relative(process.cwd(), full)}`)
            }
          }
        }
      }
    }
    walk(path.resolve(process.cwd(), "src"))
    expect(missing).toEqual([])
  })

  it("keeps primary CTA buttons on brand #335CFF instead of off-brand purple #5B47FB", () => {
    const capture = fs.readFileSync(
      path.resolve(process.cwd(), "src/features/leads/components/LeadCaptureSection.tsx"),
      "utf8"
    )
    const modal = fs.readFileSync(
      path.resolve(process.cwd(), "src/features/leads/components/PublicLeadCaptureModal.tsx"),
      "utf8"
    )
    expect(capture).not.toContain("#5B47FB")
    expect(modal).not.toContain("#5B47FB")
  })
})
