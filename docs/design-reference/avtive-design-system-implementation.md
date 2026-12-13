# Avtive — First-Party Design System Implementation

**Branch:** `feat/avtive-first-party-design-system`  
**Stack:** Next.js 16.2.7 (App Router) · React 19.2.4 · TypeScript · Tailwind CSS v4 · Radix UI (`radix-ui ^1.4.3`) · `lucide-react ^1.17.0` · `class-variance-authority ^0.7.1`  
**Licence Status:** **AlignUI Pro integration remains blocked pending written commercial SaaS permission.** Every token and component documented here is 100% independently authored first-party Avtive code.

---

## 1. Implementation Objective & Design Authority

This implementation establishes a consistent, maintainable, responsive, and accessible first-party design system across Avtive without rebuilding the application, altering approved workflows, or installing additional npm packages.

**Design authority hierarchy followed:**
1. Avtive original Figma (`75XbitZT2EZhio58lz3wvK`)
2. Approved screen reference (`docs/design-reference/Avtive.pdf`)
3. Existing working Avtive codebase & Supabase architecture
4. First-party semantic design tokens (`src/styles/design-tokens.css`) and shared components (`src/components/ui/`)

**Preserved brand invariants:**
- Brand primary blue: `#335CFF`
- Font family: `Inter` via Next.js `next/font/google` (`--font-sans`)
- Light-theme product identity (no dark mode introduced)
- Existing routes, Supabase Auth/DB queries, API contracts, and business logic untouched

---

## 2. Existing Architecture Findings & Component Classification

- **Dependencies:** `radix-ui ^1.4.3` already bundles `Dialog`, `Checkbox`, `RadioGroup`, `Label`, `Separator`, `Slot`, `Switch`, and `Tabs`. Zero new npm dependencies were installed.
- **Reuse without structural change:** `label.tsx`, `separator.tsx`
- **Refined (100% backward-compatible):** `button.tsx`, `input.tsx`, `textarea.tsx`, `card.tsx`, `dialog.tsx`, `checkbox.tsx`, `radio-group.tsx`
  - Fixed a real Radix state selector bug in `checkbox.tsx` and `radio-group.tsx` where `data-checked:` did not match Radix UI's `data-state="checked"` attribute.
- **Created (missing first-party primitives):** `alert.tsx`, `badge.tsx`, `avatar.tsx`, `progress.tsx`, `switch.tsx`, `empty-state.tsx`, `tabs.tsx`

---

## 3. First-Party Token Architecture

All Avtive semantic CSS variables live in `src/styles/design-tokens.css` and are imported into `src/app/globals.css` alongside Tailwind CSS v4 `@theme inline` mappings (`--color-brand-primary`, `--color-brand-primary-hover`, `--color-brand-primary-subtle`, `--color-surface-canvas`).

| Category | Token | Value | Source |
| :--- | :--- | :--- | :--- |
| Brand Primary | `--avtive-primary` | `#335cff` | `[Production]` |
| Brand Hover | `--avtive-primary-hover` | `#294ee0` | `[Production]` |
| Brand Active | `--avtive-primary-active` | `#1e40af` | `[Derived]` |
| Brand Foreground | `--avtive-primary-foreground` | `#ffffff` | `[Production]` |
| Brand Subtle | `--avtive-primary-subtle` | `#eef2ff` | `[Production]` |
| Brand Subtle Hover | `--avtive-primary-subtle-hover` | `#e0e7ff` | `[Production]` |
| Brand Border | `--avtive-primary-border` | `#bfdbfe` | `[Production]` |
| Background | `--avtive-bg` | `#f9fafb` | `[Production]` |
| Surface | `--avtive-surface` | `#ffffff` | `[Production]` |
| Surface Subtle | `--avtive-surface-subtle` | `#f9fafb` | `[Production]` |
| Surface Muted | `--avtive-surface-muted` | `#f3f4f6` | `[Production]` |
| Text Primary | `--avtive-text-primary` | `#111827` | `[Production]` |
| Text Secondary | `--avtive-text-secondary` | `#4b5563` | `[Production]` |
| Text Muted | `--avtive-text-muted` | `#6b7280` | `[Production]` |
| Border / Strong | `--avtive-border` / `--avtive-border-strong` | `#e5e7eb` / `#d1d5db` | `[Production]` |
| Input Border / Bg | `--avtive-input-border` / `--avtive-input-bg` | `#e5e7eb` / `#ffffff` | `[Production]` |
| Success | `--avtive-success` / `-bg` / `-border` / `-text` | `#10b981` / `#ecfdf5` / `#a7f3d0` / `#047857` | `[Production]` |
| Warning | `--avtive-warning` / `-bg` / `-border` / `-text` | `#f59e0b` / `#fffbeb` / `#fde68a` / `#92400e` | `[Production]` |
| Error | `--avtive-error` / `-bg` / `-border` / `-text` | `#ef4444` / `#fef2f2` / `#fecaca` / `#b91c1c` | `[Production]` |
| Info | `--avtive-info` / `-bg` / `-border` / `-text` | `#335cff` / `#eff6ff` / `#bfdbfe` / `#1e40af` | `[Production]` |
| Typography | `--avtive-text-{display,page,section,card,body,small,caption}-size` | `32px` down to `11px` (`Inter`) | `[Production]` / `[Derived]` |
| Spacing | `--avtive-space-{1,2,3,4,5,6,8}` | `4px` to `32px` (4px grid) | `[Production]` |
| Radii | `--avtive-radius-{sm,md,lg,xl,full}` | `6px`, `8px`, `12px`, `16px`, `9999px` | `[Production]` |
| Elevation | `--avtive-shadow-{xs,sm,md,lg}` | Restrained light-surface shadows | `[Derived]` |
| Focus & Motion | `--avtive-focus-ring`, `--avtive-duration-{fast,normal,slow}` | `3px` brand ring; `150ms` / `220ms` / `450ms` | `[Derived]` |

---

## 4. Shared Component Inventory (`src/components/ui/`)

| Component | File | Purpose | Variants / Props | Key States & Accessibility | Dependencies | Applied In |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Button** | `src/components/ui/button.tsx` | Primary, secondary, soft, outline, ghost, destructive, and link actions | `variant`: `default`, `soft`, `outline`, `secondary`, `ghost`, `destructive`, `link`; `size`: `default`, `xs`, `sm`, `md`, `lg`, `xl`, `icon*`; `loading`, `asChild` | `aria-busy`, focus-visible brand ring, disabled opacity, reduced-motion spinner | `radix-ui` (`Slot`), `cva`, `lucide-react` | Auth, Dashboard, Profile, Cards, Sharing, Leads, Tools |
| **Input** | `src/components/ui/input.tsx` | Single-line form text input | `inputSize`: `default`, `sm`, `md`, `lg` | Focus ring, `aria-invalid` error ring, disabled bg | `cn` | Auth, Profile, Cards, Leads, Tools |
| **Textarea** | `src/components/ui/textarea.tsx` | Multi-line form text input | Native textarea props | Focus ring, `aria-invalid` error ring, disabled bg | `cn` | Profile, Leads, Tools |
| **Checkbox** | `src/components/ui/checkbox.tsx` | Accessible boolean checkbox | Radix Checkbox props | Fixed `data-[state=checked]` brand fill, focus ring, enlarged touch target | `radix-ui` (`Checkbox`), `lucide-react` | `LoginForm`, `UserInfoFormSection` |
| **RadioGroup** | `src/components/ui/radio-group.tsx` | Accessible single-choice radio group | Radix RadioGroup props | Fixed `data-[state=checked]` brand fill, keyboard arrow nav, focus ring | `radix-ui` (`RadioGroup`) | Onboarding & selection forms |
| **Card** | `src/components/ui/card.tsx` | Elevated content container | `size`: `default`, `sm` + Header/Title/Description/Action/Content/Footer | Token border, surface, `rounded-2xl`, restrained shadow | `cn` | Workspace panels & cards |
| **Dialog** | `src/components/ui/dialog.tsx` | Accessible modal dialog | Radix Dialog primitives | Mobile `w-[calc(100%-2rem)]`, `max-h-[90dvh] overflow-y-auto`, ESC close, focus ring | `radix-ui` (`Dialog`), `lucide-react` | Modals across workspace |
| **Alert** | `src/components/ui/alert.tsx` | Inline status, warning, info, and error banners | `variant`: `info`, `success`, `warning`, `error`; `title`, `icon`, `action` | Semantic `role="alert"` / `role="status"`, default status icons | `cva`, `lucide-react` | Auth forms, Connection History, Profile, General Settings, Sharing, Leads, Tools |
| **Badge** | `src/components/ui/badge.tsx` | Compact status and category pills | `variant`: `default`, `primary`, `success`, `warning`, `error`, `neutral`; `size`: `sm`, `md` | Token-backed semantic contrast | `cva` | Dashboard Header, Connection History, General Settings, Lead Capture, Tool Shell, Linked Accounts |
| **Avatar** | `src/components/ui/avatar.tsx` | User/contact avatar with automatic initial fallback | `size`: `xs`, `sm`, `md`, `lg`, `xl`; `variant`: `brand`, `soft`, `gradient`; `src`, `alt`, `fallback` | Graceful image error fallback to uppercase initial; never renders broken image | `cva` | `DashboardSidebar`, `VCardWidget`, `UserInfoFormSection` |
| **Progress** | `src/components/ui/progress.tsx` | Linear progress bar | `value`, `indeterminate`, `tone`: `primary`, `low`, `medium`, `complete`; `size`: `sm`, `md` | `role="progressbar"`, ARIA min/max/now, `motion-reduce:transition-none` | `cva` | `DashboardHeader` (Red/Amber/Green profile completion) |
| **Switch** | `src/components/ui/switch.tsx` | Accessible on/off toggle switch | Radix Switch props | Keyboard Space/Enter, `role="switch"`, `data-[state=checked]` brand fill, focus ring | `radix-ui` (`Switch`) | `LeadCaptureSection`, `FollowUpMessageSection`, `FollowUpEmailSection`, `AutoReminderWorkspace` |
| **EmptyState** | `src/components/ui/empty-state.tsx` | Consistent empty list/state panel | `icon`, `title`, `description`, `action`, `compact` | Pure Avtive light styling; zero third-party illustrations | `cn` | `ConnectionHistoryWidget`, `SocialLinksFormSection` |
| **Tabs** | `src/components/ui/tabs.tsx` | Accessible tabbed navigation | `variant`: `pills`, `underline` | Radix keyboard arrow navigation, responsive horizontal overflow | `radix-ui` (`Tabs`) | Available across workspace tabs |

---

## 5. Feature Screens Updated

- **Authentication:** `RegisterForm.tsx`, `LoginForm.tsx`, `ForgotPasswordForm.tsx` — unified `<Alert>` banners, loading `<Button>` states, fixed Radix `<Checkbox>`.
- **Dashboard:** `DashboardHeader.tsx`, `DashboardSidebar.tsx`, `ConnectionHistoryWidget.tsx`, `VCardWidget.tsx`, `DashboardToolShell.tsx` — `<Progress>` completion bar, `<Badge>` status pills, broken-image-safe `<Avatar>`, `<EmptyState>`, `<Alert>`.
- **My Card & Profile:** `UserInfoFormSection.tsx`, `ContactInfoFormSection.tsx`, `SocialLinksFormSection.tsx`, `ExpertiseSkillsFormSection.tsx`, `GeneralSettingsEditor.tsx` — `<Avatar>`, `<Alert>`, `<Badge>`, `<EmptyState>`, `<Button variant="soft">` and loading `<Button size="xl">`.
- **Sharing & Leads:** `SharingWorkspaceShell.tsx`, `LeadsWorkspaceShell.tsx`, `LeadCaptureSection.tsx`, `FollowUpMessageSection.tsx`, `FollowUpEmailSection.tsx` — `<Alert>` notices, `<Badge>`, and Radix `<Switch>` toggles replacing hand-rolled buttons.
- **Dashboard Tools:** `AutoReminderWorkspace.tsx`, `LinkedAccountsWorkspace.tsx`, and all 6 tools via `DashboardToolShell.tsx` — `<Alert>`, `<Badge>`, `<Switch>`, `<Button>`.

---

## 6. Verification Results

- `npm run typecheck`: **PASS** (`tsc --noEmit`, 0 errors)
- `npm run lint`: **PASS** (`eslint`, 0 errors, 0 warnings)
- `npm test`: **PASS** (27/27 test files, 140/140 tests including 6 new tests in `tests/unit/design-system.test.ts`)
- `npm run build`: **PASS** (`next build --webpack`, 49 routes compiled cleanly)

---

## 7. Remaining Issues & Licence Notes

- **Live Browser Viewport Verification:** Chrome remote debugging (`DevToolsActivePort`) is not enabled on this local Windows workstation, so live multi-viewport screenshot capture could not be executed in this session. All responsive rules (`min-[360px]`, `sm:`, `md:`, `lg:`, `xl:`, `w-[calc(100%-2rem)]`, `max-h-[90dvh]`) were verified in code and compiled cleanly.
- **Commercial Licence Gate:** **AlignUI Pro integration remains blocked pending written commercial SaaS permission.** Existing research documents (`docs/design-reference/alignui-v1-audit.md` and `docs/design-reference/alignui-avtive-token-map.md`) are preserved for reference only.
