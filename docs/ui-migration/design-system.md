# Unified Design System — Genesis OS

## 1. Design Philosophy

Genesis OS serves Ghanaian JHS/SHS/Basic schools across high-density administrative workflows (finance ledgers, grading matrices, timetables), focused teacher workspaces (lesson planning, attendance), and student/learner experiences.

The unified design system replaces four competing CSS dialects (`variables.css`, `index.css`, `sixty-thirty-ten.css`, `neu.css`) with a **single semantic token layer** aligned with the Genesis OS 60-30-10 surface hierarchy:
- **60% Canvas**: Deep, calm background (`--bg-canvas`) that reduces eye strain.
- **30% Content Surfaces**: Distinct layered cards, sidebars, and tables (`--bg-surface`, `--bg-surface-raised`) with crisp `1px` borders — reserving `backdrop-filter` strictly for overlays, sticky headers, and popovers.
- **10% Purposeful Accent**: High-clarity cyan/sky (`--accent-primary`) for interactive focus and primary actions, paired with semantic status colors and restrained Genesis Gold (`--accent-gold`) for institutional distinction.

---

## 2. Color Tokens (Light & Dark Parity)

All colors are defined as CSS custom properties in `src/styles/tokens.css` and mapped into Tailwind CSS `@theme` utilities.

### Dark Mode (Default)
| Token | Value | Role |
|---|---|---|
| `--bg-canvas` | `#071321` | App & page background |
| `--bg-surface` | `#0f1d30` | Cards, panels, tables |
| `--bg-surface-raised` | `#162840` | Hover states, elevated popovers, modals |
| `--bg-surface-sunken` | `#040d18` | Inputs, code blocks, table headers |
| `--border-subtle` | `rgba(148, 163, 184, 0.16)` | Default card/divider hairline |
| `--border-strong` | `rgba(148, 163, 184, 0.32)` | Hover/active borders |
| `--text-primary` | `#f1f5f9` | Headings & primary copy (WCAG AAA on canvas) |
| `--text-secondary` | `#cbd5e1` | Body copy & table cells |
| `--text-muted` | `#94a3b8` | Labels, metadata, timestamps (4.5:1+ on surface) |
| `--accent-primary` | `#38bdf8` | Primary interactive accent |
| `--accent-primary-hover` | `#0ea5e9` | Hover/pressed primary |
| `--accent-primary-soft` | `rgba(56, 189, 248, 0.12)` | Active nav pills, soft badges |
| `--accent-gold` | `#d4a017` | Institutional crest / milestone accents |

### Light Mode (`[data-theme='light']`)
| Token | Value | Role |
|---|---|---|
| `--bg-canvas` | `#f1f5f9` | Soft slate canvas |
| `--bg-surface` | `#ffffff` | Crisp white cards |
| `--bg-surface-raised` | `#f8fafc` | Subtle elevated panels |
| `--bg-surface-sunken` | `#e2e8f0` | Recessed input/table header wells |
| `--border-subtle` | `#d7e0ea` | Default divider |
| `--border-strong` | `#aab9c9` | Hover/active border |
| `--text-primary` | `#0f172a` | Deep slate headings |
| `--text-secondary` | `#334155` | Body copy |
| `--text-muted` | `#64748b` | Secondary labels |
| `--accent-primary` | `#0284c7` | Accessible deep sky |
| `--accent-primary-soft` | `rgba(2, 132, 199, 0.10)` | Active nav pills, soft badges |

### Semantic Status Tokens
- **Success**: `#10b981` (dark) / `#059669` (light) + `12%` soft tint
- **Warning**: `#f59e0b` (dark) / `#d97706` (light) + `12%` soft tint
- **Danger**: `#ef4444` (dark) / `#dc2626` (light) + `12%` soft tint
- **Info**: `#38bdf8` (dark) / `#0284c7` (light) + `12%` soft tint

---

## 3. Typography Scale & Weights

- **UI Sans**: `'Inter', system-ui, -apple-system, sans-serif` (clean tabular legibility for finance & grades)
- **Display / Headings**: `'Plus Jakarta Sans', 'Inter', sans-serif` (modern geometric warmth)
- **Mono**: `'JetBrains Mono', ui-monospace, monospace` (admission numbers, ledger codes, receipts)

| Role | Size | Line Height | Weight | Tracking |
|---|---|---|---|---|
| Page Title (`h1`) | `clamp(1.375rem, 1.2rem + 0.7vw, 1.75rem)` | `1.2` | `700` | `-0.02em` |
| Section Heading (`h2`) | `clamp(1.125rem, 1.05rem + 0.35vw, 1.375rem)` | `1.25` | `600` | `-0.015em` |
| Card Title (`h3`) | `1rem` (16px) | `1.35` | `600` | `-0.01em` |
| Body | `0.875rem` (14px) / `0.9375rem` (15px) | `1.5` | `400` | `0` |
| Input (Mobile) | `1rem` (16px min to prevent iOS auto-zoom) | `1.4` | `400` | `0` |
| Eyebrow / Label | `0.6875rem` (11px) | `1.2` | `700` | `0.08em` (uppercase) |

---

## 4. Spacing, Radii, Shadows & Elevations

- **Spacing Scale** (4px base): `4px (1)`, `8px (2)`, `12px (3)`, `16px (4)`, `20px (5)`, `24px (6)`, `32px (8)`, `40px (10)`, `48px (12)`.
- **Border Radius**:
  - `--radius-sm`: `6px` (badges, inner controls)
  - `--radius-md`: `10px` (buttons, inputs, nav items)
  - `--radius-lg`: `14px` (cards, dropdowns)
  - `--radius-xl`: `20px` (modals, drawers, bottom sheets)
  - `--radius-full`: `9999px` (pills, avatars)
- **Shadows & Elevation**:
  - **Level 0 (Canvas)**: Flat `--bg-canvas`
  - **Level 1 (Surface)**: `--bg-surface` + `1px solid var(--border-subtle)` + `0 1px 2px rgba(0,0,0,0.12)`
  - **Level 2 (Raised / Sticky)**: `--bg-surface-raised` + `0 8px 24px -8px rgba(0,0,0,0.35)`
  - **Level 3 (Overlay / Modal / Popover)**: `--bg-surface-raised` + `0 20px 48px -12px rgba(0,0,0,0.55)`

---

## 5. Responsive Breakpoints & Component Sizing

| Breakpoint | Width | Layout Behavior |
|---|---|---|
| `xs` (Small Mobile) | `< 480px` | Single-column, bottom sheets, 16px+ inputs, 44×44px min touch targets |
| `sm` (Mobile) | `480px – 767px` | Bottom tab bar (`MobileNav`), compact cards |
| `md` (Tablet) | `768px – 1023px` | Collapsible drawer sidebar, 2-column grids |
| `lg` (Laptop) | `1024px – 1279px` | Persistent sidebar (`260px`), 2–3 column grids |
| `xl` (Desktop) | `1280px – 1535px` | Full split panes, 4-column KPI grids |
| `2xl` (Ultrawide) | `≥ 1536px` | `max-width: 1440px` centered content container |

### Focus & Interaction States
- Every interactive element uses `:focus-visible` with `2px solid var(--accent-primary)` and `2px` offset (never `outline: none` without replacement).
- Minimum interactive hit target: `44px × 44px` on touch viewports; `36px–40px` height on dense desktop toolbars.
