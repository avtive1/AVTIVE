# AlignUI Design System v1.0 × Avtive — Design System Audit & Licence Gate

**Audit Date:** 2026-12-12  
**Status:** Audit Complete — **STOPPED AT LICENCE & APPROVAL GATE** (zero application source files modified)  
**AlignUI Figma Source:** `https://www.figma.com/design/ALPW1TLjWHiHslrDOsx1ZQ/AlignUI-Design-System-v1.0?node-id=8206-77820`  
**Avtive Figma Authority:** `https://www.figma.com/design/75XbitZT2EZhio58lz3wvK/Avtive?node-id=2-2759`  
**Avtive PDF Authority:** `docs/design-reference/Avtive.pdf` (91 pages)

---

## 1. Executive Summary & Design Authority Hierarchy

Per Avtive project governance:
1. **Avtive Figma & `Avtive.pdf`** define all screen layouts, workflows, and brand identity (`#335CFF` primary blue, white/light-grey surfaces, Inter typography).
2. **AlignUI Design System v1.0** is evaluated strictly as a **reusable design-system pattern and token reference**, NOT as a product redesign or template replacement.
3. **Existing Avtive source code** (`Next.js 16.2.7`, `React 19.2.4`, `Tailwind CSS v4`, `radix-ui ^1.4.3`, `shadcn ^4.10.0`, `lucide-react ^1.17.0`, `class-variance-authority ^0.7.1`) remains the working foundation.
4. **Licence Gate Outcome:** **CLARIFICATION REQUIRED BEFORE INTEGRATING PRO / FIGMA ASSETS.** Standard commercial SaaS apps are permitted under a paid seat license, **however** Section VI of the AlignUI User Software License Agreement prohibits *"Using the Materials to create Projects that are designed to allow a User to customize and build their own Projects using the Materials."* Because Avtive lets end-users customize and publish digital business cards, event badges, virtual backgrounds, and email signatures, written confirmation from AlignUI (and verification of an active paid seat license) is required before copying any protected AlignUI v1.0 Figma/Pro materials. AlignUI's **open-source Base Components** (MIT License) and **Avtive-authored semantic tokens / Radix UI primitives** remain safe to use independently.

---

## 2. Phase C — Licence & Compatibility Gate Findings

### 2.1 Verified Licensing Sources
1. **Inside AlignUI v1.0 Figma file (`8206:77820` → Frame `10370:75086`, Text `10370:75092`):**
   > *"You are permitted to utilize the AlignUI Design System in a range of projects, encompassing commercial ventures, client tasks, and personal endeavors. However, you are prohibited from reselling the file or integrating it into a product or UI kit for resale, as well as publishing or distributing it for free. For a comprehensive understanding of the terms and conditions governing the use of this design system, please review the full License Agreement provided by AlignUI..."*
2. **Published AlignUI, LLC User Software License Agreement (Section VI — Unauthorized Activities):**
   > Expressly prohibits: **"Using the Materials to create Projects that are designed to allow a User to customize and build their own Projects using the Materials."**
3. **Icons (`94:2196` → `6913:77555` & `10362:74373`):**
   - AlignUI v1.0 uses **RemixIcon** (free for commercial and non-commercial use under RemixIcon's open license with attribution). Avtive already uses **Lucide React** (`lucide-react`, ISC license) and does not need to switch.
4. **Fonts (`6624:77752` → `10384:77120`):**
   - Uses **Inter** and **Inter Display** by Rasmus Andersson (SIL Open Font License 1.1 — free for commercial SaaS use).

### 2.2 Risk Assessment for Avtive

| Resource Category | Applicable Licence | Permitted for Avtive Today? | Notes / Required Action |
|---|---|---|---|
| **AlignUI v1.0 Figma File (Pro Components, Widgets, Empty State Illustrations, Asset Packs)** | Proprietary — AlignUI, LLC User Software License Agreement | **Blocked pending verification** | 1) Confirm active paid Individual/Team/Startup license seat covering Avtive's team.<br>2) Obtain written confirmation from AlignUI that Avtive's **user-customizable digital business cards / badges / virtual backgrounds / email signatures** do not violate Section VI (*"allow a User to customize and build their own Projects"*). |
| **AlignUI Open-Source Base Components (Code)** | MIT License | **Permitted** | Standard MIT permissions (retain copyright notice if copied directly). |
| **Avtive-Authored Semantic Token Layer (`src/styles/design-tokens.css`) & Radix UI Primitives** | First-party Avtive code + MIT/ISC (`radix-ui`, `lucide-react`, `cva`, `Inter` OFL) | **Permitted** | Safe to implement immediately once approved, using Avtive's own `#335CFF` brand tokens and standard UI engineering patterns without copying AlignUI proprietary assets. |
| **HR Management (`3541:35964`) & Finance/Banking (`3541:35965`) Templates, Sector Widgets (`3541:35958`), Sector Empty State Illustrations (`3541:35962`)** | Proprietary + Out of Scope | **Strictly Excluded** | Do not copy or reference in Avtive. |

### 2.3 Exact Clarification Required from AlignUI (if copying Pro Figma/code materials)
1. Confirm the active AlignUI license tier & seat count owned by the Avtive organization.
2. Ask AlignUI in writing: *"Does our paid AlignUI license permit using AlignUI UI components strictly for our SaaS application chrome (auth, dashboard, settings forms) when our SaaS product allows end-users to customize and publish their own digital business cards (using Avtive's own card templates, not AlignUI's templates)?"*

---

## 3. Phase A — AlignUI Design System v1.0 Figma Inventory

Verified directly from Figma file `ALPW1TLjWHiHslrDOsx1ZQ` via Figma MCP.

### 3.1 Top-Level Document Structure

| Group | Page Name | Figma Page Node ID | Status in v1.0 | Avtive Relevance |
|---|---|---|---|---|
| Intro | Cover / Welcome / Get Started / Presentation Assets | `0:1`, `8206:77820`, `6624:77752`, `45:2252` | Available | Reference & licensing info |
| **Core Elements [1.0]** | Color Palette | `45:903` (`6694:84700`, `6704:114163`) | **Available** | High — semantic token naming pattern |
| **Core Elements [1.0]** | Typography | `1:4` (`6800:896`, `6809:2511`) | **Available** | High — Inter / Inter Display scale |
| **Core Elements [1.0]** | Icons | `94:2196` (`6814:54280`) | **Available** | Informational — RemixIcon (Avtive keeps Lucide) |
| **Core Elements [1.0]** | Grid System | `107:5826` (`6814:54629`, `6919:77930`) | **Available** | Medium — 1440px / 4px grid / 12-col |
| **Core Elements [1.0]** | Shadow | `119:3966` (`6946:4369`, `6938:53223`) | **Available** | High — 6 elevation tokens (`xs`–`2xl`) |
| **Core Elements [1.0]** | Assets | `123:6946` | **Available** | **Do not copy** (licensed asset pack) |
| **Core Elements [1.0]** | Motion & Animation ∙ `[Upcoming]` | `123:6945` | **UNAVAILABLE (Upcoming)** | Define Avtive's own timings |
| **Core Elements [1.0]** | Radius & Spacing ∙ `[Upcoming]` | `3541:35956` | **UNAVAILABLE (Upcoming)** | Derive from Avtive's Tailwind 4px scale |
| **Base Components [1.0]** | 29 Base Component Pages (see §3.3) | `123:6947` subtree | **Available** | Selective pattern alignment |
| **Product Components [1.0]** | Navigation (`Sidebar`, `Topbar`) | `3541:35957` (`5488:79402`, `5675:14669`) | **Available** | Reference for sidebar & topbar rhythm |
| **Product Components [1.0]** | Headers (`Page Header`, `Section Header`) | `3541:35959` (`5488:81027`, `6150:10657`) | **Available** | Reference for dashboard/tool headers |
| **Product Components [1.0]** | Widgets (`HR Management`, `Finance & Banking`) | `3541:35958` (`5509:84999`, `8386:44603`) | **Sector-only** | **Excluded** (HR/Finance only) |
| **Product Components [1.0]** | Empty States (`HR`, `Finance & Banking`) | `3541:35962` (`7244:14521`, `9038:183751`) | **Sector-only** | **Excluded illustrations**; adopt layout pattern only |
| **Sector-specific [1.0]** | HR Management / Finance & Banking / Sales (`Upcoming`) / Medical (`Upcoming`) | `3541:35964`–`3541:35967` | Out of scope | **Strictly Excluded** |
| **Coming Soon [WIP]** | Drawer, Feed, Charts, Pickers, Filter, Popover, Messages | `8025:4783` subtree | **UNAVAILABLE (WIP)** | Not finished in v1.0 |

### 3.2 Verified Core Elements Summary
- **Color Palette (`45:903` / `6694:84700` & `6704:114163`):** 10-step Neutral ramp (`#0a0d14` to `#ffffff`), 8 chromatic ramps (`blue`, `orange`, `yellow`, `red`, `green`, `purple`, `pink`, `teal`, each with `darker`/`dark`/`base`/`light`/`lighter`), and semantic roles (`bg/*`, `text/*`, `stroke/*`, `icon/*`, `state/*`). Exact hex values are documented in `docs/design-reference/alignui-avtive-token-map.md`.
- **Typography (`1:4` / `6800:896`):** Uses **Inter Display** (weight 500) for `Title/H1`–`H6` (`56px` down to `20px`) and **Inter** for `Label` (500), `Paragraph` (400), and uppercase `Subheading` (500). Avtive currently loads `Inter` via `next/font/google` in `src/app/layout.tsx`; keeping `Inter` avoids extra font payload while adopting the exact size/line-height/tracking hierarchy.
- **Grid System (`107:5826` / `6814:54629`, `6919:77930`):** `1440×900` web frame, `4px` base spacing grid (`6925:80336`), `272px` expanded sidebar (`6926:80347`) + `32px` margin + 12 columns × `70px` with `24px` gutter (`6926:81226`); collapsed sidebar `80px` + 12 columns × `86px` (`6933:65261`). *(Avtive currently uses `248px` desktop sidebar matching `Avtive.pdf` — keep `248px` per Avtive design authority.)*
- **Shadows (`119:3966` / `6946:4369`):** 6 regular drop-shadow tokens (`x-small` through `2x-large`), documented verbatim in the token map.
- **Motion & Animation (`123:6945`) & Radius & Spacing (`3541:35956`):** Explicitly marked **`[Upcoming]`** in AlignUI v1.0 and contain no finalized tokens.

### 3.3 Relevant Base Components Inventory (AlignUI v1.0)

| AlignUI Component | Figma Page Node | Key Sub-Sets / Verified Variants & States | Priority for Avtive |
|---|---|---|---|
| **Button** | `368:6898` (`1673:39255`, `3431:37517`, `1650:37281`, `515:7435`) | Primary, Neutral, Error; Filled, Stroke, Lighter, Ghost; Compact (`24`/`20`), Default sizes; States: Default, Hover, Focused, Disabled | **P0** (Refine existing `button.tsx`) |
| **Text Input** | `644:14419` (`1623:35910`, `9900:87249`, `1797:44684`) | Standard, Tag Input, Digit/OTP Input, Counter, Inline; Sizes: Medium (`40px`), Small (`36px`), X-Small (`32px`); States: Placeholder, Hover, Focus, Filled, Error, Disabled | **P0** (Refine existing `input.tsx`) |
| **Text Area** | `1750:44242` | Default, Hover, Focus, Filled, Error, Disabled, character counter | **P0** (Refine existing `textarea.tsx`) |
| **Checkbox / Radio / Switch** | `471:8720`, `471:8721`, `9258:103747` | Checked, Unchecked, Indeterminate (Checkbox), Hover, Focus, Disabled | **P0** (Reuse `checkbox.tsx`, `radio-group.tsx`; create `switch.tsx`) |
| **Select & Dropdown** | `530:8059` | Trigger sizes, searchable listbox, item states, divider, icon support | **P0** (Create shared `select.tsx` / `dropdown-menu.tsx` via `radix-ui`) |
| **Alert, Notification & Toast** | `1927:49480` (`3833:42072`) | Statuses: Information, Success, Warning, Error, Feature; Inline Alert, Notification card, Toast | **P0** (Create shared `alert.tsx` & `badge.tsx` to replace repeated ad-hoc banners) |
| **Badge & Tag** | `226:4831`, `1707:42852` | Filled, Light, Lighter, Stroke; Status colors; Removable tags (Skills/Services chips) | **P0** (Create shared `badge.tsx`) |
| **Progress Bar** | `2258:61208` | Linear bar with percentage & status colors (matches Avtive Phase 4 Red/Amber/Green completion bar) | **P1** (Create shared `progress.tsx`) |
| **Avatar** | `146:2423` | Image + initial fallback, sizes (`24`–`80px`), optional status dot | **P1** (Create shared `avatar.tsx` unifying sidebar/header/card/welcome initial fallbacks) |
| **Tab Menu** | `2333:73705` | Horizontal underline tabs & vertical sidebar menu tabs (matches My Card / Profile / Sharing / Leads tabs) | **P1** (Create shared `tabs.tsx` via `radix-ui`) |
| **Modal** | `4831:5556` | Header with icon, scrollable body, footer actions, overlay | **P1** (Reuse existing `dialog.tsx`) |
| **File Upload** | `3502:36492` | Dropzone, uploading progress, completed file row, error/retry | **P1** (Unify across Resume, Avatar/Cover, Card Scanner, Workspace Icon) |
| **Step Indicator** | `2511:72063` | Horizontal 4-step indicator (matches Avtive OnboardingStepper) | **P2** (Reuse `OnboardingStepper.tsx`) |
| **Tooltip / Breadcrumbs / Pagination / Table / Date Picker / Slider** | `440:15615`, `3502:36493`, `1907:47130`, `6139:29521`, `3502:36491`, `1907:55615` | Standard states & keyboard navigation | **P2** (Add selectively via `radix-ui` only where Avtive screens use them) |

---

## 4. Phase B — Existing Avtive Codebase UI Audit

### 4.1 Current Stack & Configuration (Preserve Unchanged)
- **Framework:** `next 16.2.7` (App Router), `react 19.2.4`, `typescript ^5`
- **Styling:** `tailwindcss ^4`, `@tailwindcss/postcss ^4`, `tw-animate-css ^1.4.0`, `tailwind-merge ^3.6.0`, `class-variance-authority ^0.7.1`, `clsx ^2.1.1`
- **UI Primitives:** Unified `radix-ui ^1.4.3` package (already installed — includes Switch, Tabs, Tooltip, DropdownMenu, Select, Progress, Avatar, Popover primitives with ZERO new npm dependencies required!)
- **Icons:** `lucide-react ^1.17.0` (consistent across all 55+ feature components)
- **Fonts:** `Inter` via `next/font/google` bound to `--font-sans` in `src/app/layout.tsx`
- **CSS Variables (`src/app/globals.css`):** Uses OKLCH shadcn variables (`--background`, `--foreground`, `--primary: oklch(0.518 0.207 264)`, `--border`, `--input`, `--ring`, `--destructive`) plus `.dark` block (currently unused in UI).

### 4.2 Existing Shared Components (`src/components/ui/`) Inventory

| File | Current Implementation | Audit Verdict |
|---|---|---|
| `src/components/ui/button.tsx` | CVA variants (`default`, `outline`, `secondary`, `ghost`, `destructive`, `link`), sizes (`xs`, `sm`, `default`, `lg`, `icon*`), `Slot.Root` (`asChild`) | **Refine** — add `h-10`/`h-11` form-aligned sizes and bind to `--color-brand-primary` (`#335CFF`) so feature forms stop hardcoding `bg-[#335CFF] hover:bg-[#294EE0]`. |
| `src/components/ui/input.tsx` | Standard styled `<input>` (`h-8`, `rounded-lg`, `border-input`, `aria-invalid`) | **Refine** — add `size` variants (`sm` 36px, `md` 40px, `lg` 44px) and consistent focus/error ring tokens so forms stop overriding `h-11 rounded-xl border-gray-200` on every field. |
| `src/components/ui/textarea.tsx` | Standard styled `<textarea>` (`resize-none`, `aria-invalid`) | **Refine** — align padding, radius, and focus/error states with `Input`. |
| `src/components/ui/checkbox.tsx` | `radix-ui` `CheckboxPrimitive` + `CheckIcon` | **Reuse as-is** (already accessible with expanded touch hit-area `after:-inset-x-3 after:-inset-y-2`). |
| `src/components/ui/radio-group.tsx` | `radix-ui` `RadioGroupPrimitive` | **Reuse as-is** (use inside General Settings & Lead Capture where appropriate). |
| `src/components/ui/dialog.tsx` | `radix-ui` `DialogPrimitive` | **Refine** — align border-radius (`rounded-2xl`), backdrop blur, and mobile safe padding with `OnboardingModalShell`. |
| `src/components/ui/card.tsx` | Composable `Card` / `CardHeader` / `CardTitle` / `CardContent` / `CardFooter` | **Reuse & refine** — align default border (`border-border-soft` instead of `ring-foreground/10`) and subtle `shadow-xs` to match Avtive's `rounded-2xl border border-gray-200 bg-white` cards. |
| `src/components/ui/label.tsx` | `radix-ui` `LabelPrimitive` | **Reuse as-is**. |
| `src/components/ui/separator.tsx` | `radix-ui` `SeparatorPrimitive` | **Reuse as-is**. |

### 4.3 Style Conflicts & Repeated Ad-Hoc Patterns Found in `src/features/`
1. **Hardcoded hex values repeated across 40+ feature files:** `#335CFF`, `#294EE0`, `#EEF2FF`, `#F9FAFB`, `#F3F4F6`, `#0F3D8A` are written inline instead of semantic CSS variables.
2. **Duplicated inline alerts & status banners:** Every form (`RegisterForm`, `UserInfoFormSection`, `ContactInfoFormSection`, `SmartNotesWorkspace`, `WorkspacesManager`, `ChatbotWorkspace`) repeats raw `<div role="alert" className="rounded-lg border border-red-200 bg-red-50 ...">` instead of a single `<Alert variant="error | success | warning | info" />`.
3. **Duplicated initial-fallback avatars:** Implemented separately in `DashboardSidebar`, `WelcomeVirtualWorld`, `ProfilePhotoStep`, `UserInfoFormSection`, `VCardWidget`, `CardLivePreview`, and `WorkspacesManager`.
4. **Native `<select>` & custom `<div role="menu">` popovers:** Used across `ContactInfoFormSection`, `SocialLinksFormSection`, `ExpertiseSkillsFormSection`, `WorkspaceSelectorDropdown`, and `DashboardHeader` — can be unified onto accessible `radix-ui` primitives without adding packages.
5. **Default `Input`/`Button` heights (`h-8`) vs Avtive screen heights (`h-10`/`h-11`):** Every form currently overrides `h-8` with `h-10` or `h-11`, causing inconsistent vertical rhythm.

### 4.4 Genuinely Needed New Shared Primitives (Zero Extra Dependencies — Using Existing `radix-ui`)
1. `src/components/ui/alert.tsx` (variants: `info`, `success`, `warning`, `error`)
2. `src/components/ui/badge.tsx` (variants: `neutral`, `primary`, `success`, `warning`, `error`, `locked`)
3. `src/components/ui/avatar.tsx` (image + consistent first-letter fallback + sizes `xs`–`xl`)
4. `src/components/ui/progress.tsx` (smooth animated bar with `low`/`medium`/`complete` semantic colors)
5. `src/components/ui/switch.tsx` (via existing `radix-ui` Switch primitive — replaces custom toggle buttons in Lead Capture / Follow-Up / Reminders)
6. `src/components/ui/empty-state.tsx` (standardized centered icon + title + description + optional action button for empty connections, notes, reminders, social links)
7. `src/components/ui/tabs.tsx` (via existing `radix-ui` Tabs primitive for horizontal & vertical section menus)

---

## 5. Recommended Incremental Implementation Order (Post-Approval)

> **Do NOT execute until Licence Gate (§2) is resolved and scope is approved.**

1. **Stage 1 — Semantic Token Foundation (Zero visual regressions):** Add `src/styles/design-tokens.css` imported by `src/app/globals.css`, preserving `#335CFF` as Avtive's primary brand color and keeping existing OKLCH variables intact.
2. **Stage 2 — Core Primitives Refinement & Additions:** Refine `button.tsx`, `input.tsx`, `textarea.tsx`, `card.tsx`, `dialog.tsx` (backward-compatible APIs) and add `alert.tsx`, `badge.tsx`, `avatar.tsx`, `progress.tsx`, `switch.tsx`, `empty-state.tsx` using existing `radix-ui`.
3. **Stage 3 — Incremental Screen Adoption:**
   - Auth & Onboarding (`LoginForm`, `RegisterForm`, `ForgotPasswordForm`, `VerifyEmailForm`, `ProfilePhotoStep`)
   - Dashboard Shell (`DashboardSidebar`, `WorkspaceSelectorDropdown`, `DashboardHeader`, `ConnectionHistoryWidget`, empty states)
   - My Card (`GeneralSettingsEditor`, `ProfileSettingsEditor`, 4 form sections)
   - Sharing & Leads (`SharingWorkspaceShell`, `LeadsWorkspaceShell`, switches & alerts)
   - Dashboard Tools (`SmartNotesWorkspace`, `CardScannerWorkspace`, `ChatbotWorkspace`, `AutoReminderWorkspace`, `LinkedAccountsWorkspace`, `WorkspacesManager`)
4. **Stage 4 — Full Regression & Multi-Viewport Verification:** Run `lint`, `typecheck`, `test`, `build`, and verify `320px`, `360px`, `375px`, `390px`, `430px`, `768px`, `1024px`, `1366px`, and `1440px` against `Avtive.pdf`.
