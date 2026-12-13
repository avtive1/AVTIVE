# AlignUI Design System v1.0 → Avtive Semantic Token Map

**Source File:** `AlignUI Design System v1.0` (`ALPW1TLjWHiHslrDOsx1ZQ`)  
**Brand Authority:** Avtive (`#335CFF` primary blue preserved; Avtive Figma & `Avtive.pdf` override AlignUI defaults wherever they differ)  
**Verification Method:** All AlignUI token names and values below were extracted directly via Figma MCP (`get_variable_defs` & `get_metadata`) on 2026-12-12. No values were invented.

---

## 1. Color Tokens

### 1.1 Brand Primary (Avtive Preserved Override)

| AlignUI v1.0 Token | AlignUI v1.0 Value | Avtive Semantic Token (`src/styles/design-tokens.css`) | Avtive Value | Mapped Component / Property | Source Figma Node |
|---|---|---|---|---|---|
| `blue/base` | `#375dfb` | `--avtive-primary` | **`#335CFF`** *(Avtive brand preserved)* | Primary buttons, active tab border, links, focus accents | `6704:114163` / `6694:84700` |
| `blue/dark` | `#253ea7` | `--avtive-primary-hover` | **`#294EE0`** *(Avtive brand hover)* | Primary button hover state | `6704:114163` / `6694:84700` |
| `blue/darker` | `#162664` | `--avtive-primary-active` | **`#1E3A8A`** | Pressed / deep brand accent | `6704:114163` / `6694:84700` |
| `blue/light` | `#c2d6ff` | `--avtive-primary-soft` | `#c2d6ff` | Focus rings, selected borders | `6704:114163` / `6694:84700` |
| `blue/lighter` | `#ebf1ff` | `--avtive-primary-subtle` | `#EEF2FF` *(Avtive tint)* | Secondary blue CTAs, active nav highlights | `6704:114163` / `6694:84700` |

### 1.2 Surface & Background Tokens

| AlignUI v1.0 Token | AlignUI v1.0 Value | Avtive Semantic Token | Avtive Value | Mapped Component / Property | Source Figma Node |
|---|---|---|---|---|---|
| `bg/white-0` | `#ffffff` | `--avtive-surface` | `#ffffff` | Cards, modals, sidebar, header, inputs | `6704:114163` |
| `bg/weak-100` | `#f6f8fa` | `--avtive-bg-canvas` | `#F9FAFB` *(or `#f6f8fa`)* | Workspace page canvas, subtle inset panels | `6704:114163` |
| `bg/soft-200` | `#e2e4e9` | `--avtive-bg-muted` | `#e2e4e9` | Disabled tracks, subtle dividers, skeleton fills | `6704:114163` |
| `bg/surface-700` | `#20232d` | `--avtive-surface-inverse` | `#20232d` | Tooltips, locked dark pills | `6704:114163` |
| `bg/strong-900` | `#0a0d14` | `--avtive-bg-strong` | `#0a0d14` | High-contrast dark card header (`basic-classic`) | `6704:114163` |

### 1.3 Text & Icon Tokens

| AlignUI v1.0 Token | AlignUI v1.0 Value | Avtive Semantic Token | Avtive Value | Mapped Component / Property | Source Figma Node |
|---|---|---|---|---|---|
| `text/main-900` | `#0a0d14` | `--avtive-text-primary` | `#0a0d14` | Headings, primary labels, input values | `6704:114163` |
| `text/sub-500` | `#525866` | `--avtive-text-secondary` | `#525866` | Descriptions, helper text, secondary nav items | `6704:114163` |
| `text/soft-400` | `#868c98` | `--avtive-text-muted` | `#868c98` | Placeholders, captions, timestamps, section headers | `6704:114163` |
| `text/disabled-300` | `#cdd0d5` | `--avtive-text-disabled` | `#cdd0d5` | Disabled input text & disabled buttons | `6704:114163` |
| `text/white-0` | `#ffffff` | `--avtive-text-inverse` | `#ffffff` | Text on primary/dark buttons & badges | `6704:114163` |
| `icon/strong-900` | `#0a0d14` | `--avtive-icon-strong` | `#0a0d14` | Active icons, close buttons | `6704:114163` |
| `icon/sub-500` | `#525866` | `--avtive-icon-secondary` | `#525866` | Default navigation & action icons | `6704:114163` |
| `icon/soft-400` | `#868c98` | `--avtive-icon-muted` | `#868c98` | Input prefixes, chevrons, metadata icons | `6704:114163` |
| `icon/disabled-300` | `#cdd0d5` | `--avtive-icon-disabled` | `#cdd0d5` | Disabled button/control icons | `6704:114163` |

### 1.4 Border / Stroke Tokens

| AlignUI v1.0 Token | AlignUI v1.0 Value | Avtive Semantic Token | Avtive Value | Mapped Component / Property | Source Figma Node |
|---|---|---|---|---|---|
| `stroke/soft-200` | `#e2e4e9` | `--avtive-border` | `#e2e4e9` | Card borders, sidebar/header dividers, default input border | `6704:114163` |
| `stroke/sub-300` | `#cdd0d5` | `--avtive-border-strong` | `#cdd0d5` | Hover input border, checkbox/radio border | `6704:114163` |
| `stroke/strong-900` | `#0a0d14` | `--avtive-border-focus-neutral` | `#0a0d14` | High-contrast active outline | `6704:114163` |
| `stroke/disabled-100` | `#f6f8fa` | `--avtive-border-disabled` | `#f6f8fa` | Disabled container borders | `6704:114163` |

### 1.5 Semantic Status Tokens

| AlignUI v1.0 Token | AlignUI v1.0 Value | Avtive Semantic Token | Mapped Component / Property | Source Figma Node |
|---|---|---|---|---|
| `state/success` (`green/base`) | `#38c793` | `--avtive-success` | 100% completion bar, success alerts, verified badges | `6704:114163` / `6694:84700` |
| `green/lighter` / `green/dark` | `#effaf6` / `#2d9f75` | `--avtive-success-bg` / `--avtive-success-text` | Success alert/badge surface & readable text | `6694:84700` |
| `state/warning` (`orange/base`) | `#f17b2c` | `--avtive-warning` | 50–99% completion bar, warning banners | `6704:114163` / `6694:84700` |
| `orange/lighter` / `orange/dark` | `#fef3eb` / `#c2540a` | `--avtive-warning-bg` / `--avtive-warning-text` | Warning alert surface & readable text | `6694:84700` |
| `state/error` (`red/base`) | `#df1c41` | `--avtive-error` | 0–49% completion bar, form validation errors, destructive actions | `6704:114163` / `6694:84700` |
| `red/lighter` / `red/dark` | `#fdedf0` / `#af1d38` | `--avtive-error-bg` / `--avtive-error-text` | Error alert surface & readable text | `6694:84700` |
| `state/information` (`blue/base`) | `#375dfb` | `--avtive-info` (`#335CFF`) | Info callouts, tips, provider guidance notices | `6704:114163` |
| `state/away` (`yellow/base`) | `#f2ae40` | `--avtive-pending` | Pending connection & invitation status badges | `6704:114163` / `6694:84700` |
| `state/verified` (`teal/base`) | `#35b9e9` | `--avtive-verified` | Verified badge / linked account indicator | `6704:114163` / `6694:84700` |

---

## 2. Typography Tokens (Verified from `1:4` → `6800:896`)

> Note: AlignUI v1.0 uses `Inter Display` (weight 500) for `Title/H1–H6` and `Inter` for `Label`, `Paragraph`, and `Subheading`. Avtive currently loads `Inter` via `next/font/google` (`--font-sans`). Recommended mapping keeps `Inter` (`var(--font-sans)`) across all styles to avoid extra font network requests while matching the verified size, weight, line-height, and tracking scale.

| AlignUI v1.0 Style | Family / Weight | Size / Line Height | Letter Spacing | Avtive Semantic Role | Mapped UI Usage | Source Node |
|---|---|---|---|---|---|---|
| `Title/H1 Title` | Inter Display / 500 | `56px` / `64px` | `-1%` (`-0.01em`) | `--text-display` | Display hero headings (when needed) | `6800:896` |
| `Title/H4 Title` | Inter Display / 500 | `32px` / `40px` | `0%` | `--text-page-title-lg` | Auth / Onboarding main page headings | `6800:896` |
| `Title/H5 Title` | Inter Display / 500 | `24px` / `32px` | `0%` | `--text-page-title` | Welcome screen & workspace page titles | `6800:896` |
| `Title/H6 Title` | Inter Display / 500 | `20px` / `28px` | `0%` | `--text-section-title` | Dashboard header user name & tool headings | `6800:896` |
| `Label/Medium` | Inter / 500 | `16px` / `24px` | `-1.1%` (`-0.011em`) | `--text-card-title` | Card headings, modal titles | `6800:896` |
| `Label/Small` | Inter / 500 | `14px` / `20px` | `-0.6%` (`-0.006em`) | `--text-label` | Buttons, nav links, form section tabs | `6800:896` |
| `Label/X Small` | Inter / 500 | `12px` / `16px` | `0%` | `--text-label-xs` | Form field labels, compact buttons, badges | `6800:896` |
| `Paragraph/Medium` | Inter / 400 | `16px` / `24px` | `-1.1%` (`-0.011em`) | `--text-body-lg` | Intro subtitles | `6800:896` |
| `Paragraph/Small` | Inter / 400 | `14px` / `20px` | `-0.6%` (`-0.006em`) | `--text-body` | Standard body text, input text, chat messages | `6800:896` |
| `Paragraph/X Small` | Inter / 400 | `12px` / `16px` | `0%` | `--text-body-sm` | Helper text, card metadata, alert copy | `6800:896` |
| `Subheading/X Small` | Inter / 500 (UPPER) | `12px` / `16px` | `+4%` (`0.04em`) | `--text-caption-upper` | Sidebar `TOOLS`, `SELECT MENU` labels | `6800:896` |
| `Subheading/2X Small` | Inter / 500 (UPPER) | `11px` / `12px` | `+2%` (`0.02em`) | `--text-micro-upper` | Compact section tags & pill captions | `6800:896` |

---

## 3. Shadow / Elevation Tokens (Verified from `119:3966` → `6946:4369`)

| AlignUI v1.0 Effect | Exact Figma Value | Avtive Semantic Token | Mapped Component / Property | Source Node |
|---|---|---|---|---|
| `regular-shadow/x-small` | `0 1px 2px 0 #E4E5E73D` | `--avtive-shadow-xs` | Inputs, buttons, cards, workspace selector pill | `6946:4369` |
| `regular-shadow/small` | `0 2px 4px 0 #1B1C1D0A` | `--avtive-shadow-sm` | Interactive cards, floating avatars | `6946:4369` |
| `regular-shadow/medium` | `0 16px 32px -12px #585C5F1A` | `--avtive-shadow-md` | Dropdown menus, workspace switcher, notification panel | `6946:4369` |
| `regular-shadow/large` | `0 16px 40px -8px #585C5F29` | `--avtive-shadow-lg` | Modals, mobile navigation drawer, public card | `6946:4369` |
| `regular-shadow/x-large` | `0 24px 56px -4px #585C5F29` | `--avtive-shadow-xl` | High-elevation dialog overlays | `6946:4369` |
| `regular-shadow/2x-large` | `0 40px 96px -8px #585C5F33` | `--avtive-shadow-2xl` | Full-focus showcase overlays | `6946:4369` |

---

## 4. Grid, Spacing, Radius & Motion Tokens

| Category | AlignUI v1.0 Status | Verified Value / Avtive Mapping | Source Node |
|---|---|---|---|
| **Base Grid Unit** | Verified (`107:5826`) | `4px` increment (`--avtive-space-unit: 4px`) | `6925:80336` |
| **Desktop Canvas / Grid** | Verified (`107:5826`) | `1440×900`, 12 columns, `24px` gutter, `32px` margin (`max-w-[1440px]`) | `6919:77976`, `6926:81226` |
| **Desktop Sidebar Width** | Verified (`272px` expanded / `80px` collapsed) | Keep Avtive's `248px` (`Avtive.pdf` authority) | `6926:80347` |
| **Radius & Spacing Scale** | **`[Upcoming]` — Unavailable in v1.0** | Preserve Avtive Tailwind scale: `8px` (`rounded-lg` buttons/badges), `12px` (`rounded-xl` inputs/rows), `16px` (`rounded-2xl` cards/modals), `9999px` (`rounded-full` avatars/pills) | `3541:35956` (Upcoming) |
| **Motion & Animation** | **`[Upcoming]` — Unavailable in v1.0** | Define Avtive tokens: `150ms` fast hover/focus, `250ms` modal/dropdown, `500ms` progress bar (`motion-reduce:transition-none`) | `123:6945` (Upcoming) |
| **Responsive Breakpoints** | Tailwind CSS v4 (Avtive) | `320px` (narrow mobile), `360px` (`min-[360px]`), `640px` (`sm`), `768px` (`md`), `1024px` (`lg`), `1280px` (`xl`), `1440px` (`max-w-[1440px]`) | Avtive codebase |
