# GENESIS OS: UI DESIGN SYSTEM & WORKFLOW CONTRACT

> **Status:** reconciled against the shipped frontend. Every token, radius and shadow value
> below is copied from the source files named in §6. This revision **removed** several tokens
> and shadow recipes present in an earlier draft that were never implemented — see the notes
> closing §2 and §4.

## 1. REAL-WORLD DESIGN BENCHMARKS & INSPIRATIONS
All AI models and developer workflows generating code or concepts for Genesis OS MUST draw layout logic and visual patterns from these real-world platforms:
- **Layout Density & Speed**: Mirror **Linear.app** (keyboard-first workflows, compact data tables, 1px subtle strokes).
- **Search & Jump Filter**: Mirror **Raycast.com** (instant search/filter input placed directly ABOVE active data workspace).
- **Visual Rhythm & Typography**: Mirror **Vercel.com** (high typographic contrast, strict 8px-grid spatial hierarchy).
- **Status & Diagnostic Badges**: Mirror **Stripe Dashboard** (tinted pill badges with 15% opacity fills and high-contrast text labels).
- **Tactile Depth & Calm**: Mirror **Reflect.app** (soft squircle radii, deep slate base tones, zero pure black `#000000`).

---

## 2. SURFACE SYSTEM: TWO LAYERS, NEVER MIXED

Genesis OS ships **two** surface layers. Pick the layer that matches the view and build only
from that layer's tokens. The two are not interchangeable.

### Layer A — Glass / Aurora (default dashboard chrome)

Used by dashboards, admin tables, sidebars and the Daily Assessment workspace.

| Token | Dark (default) | Light (`[data-theme='light']`) |
|---|---|---|
| `--color-background` (canvas) | `#020617` | `#f1f5f9` |
| `--color-surface` (card) | `#0f172a` | `#ffffff` |
| `--color-surface-hover` | `#1e293b` | `#f8fafc` |
| `--glass-bg` * | `rgba(15, 23, 42, 0.7)` | `rgba(255, 255, 255, 0.7)` |
| `--glass-border` * | `rgba(255, 255, 255, 0.08)` | `rgba(148, 163, 184, 0.15)` |
| `--glass-blur` | `blur(20px) saturate(180%)` | (same) |

Glass surfaces are separated by a **1px `--glass-border` stroke**, not by drop shadows. Depth on
this layer comes from that stroke plus `backdrop-filter: var(--glass-blur)`.

> Layer A cards may use a **flat tint** — `rgba(255, 255, 255, 0.02–0.05)` — in place of a shadow.
> This is the shipped behaviour in `.daily-table-card`, `.quick-keypad-panel` and `.tag-pill`.

### Layer B — Soft UI / Neumorphic (`PortalFrontEnd/src/css/neu.css`)

Used by the student app-shell, finance and report-card surfaces. Soft-UI elements sit on
`--neu-surface` and are extruded with **dual opposing shadows** (one dark, one light), never
with a contrasting fill.

| Token | Dark (default) | Light (`[data-theme='light']`) |
|---|---|---|
| `--neu-surface` | `#0b1220` | `#e2e8f0` |
| `--neu-surface-raised` | `#131c2e` | `#eef2f7` |
| `--neu-surface-inset` | `#0a101c` | `#dbe2ec` |
| `--neu-radius` | `20px` | (same) |
| `--neu-radius-sm` | `14px` | (same) |
| `--neu-radius-pill` | `9999px` | (same) |
| `--neu-transition` | `0.35s cubic-bezier(0.16, 1, 0.3, 1)` | (same) |

**Shadow recipes — always reference the token, never hand-roll the value:**

| Token | Dark (default) | Light |
|---|---|---|
| `--neu-shadow-raised` | `6px 6px 14px rgba(0,0,0,0.55), -6px -6px 14px rgba(255,255,255,0.04)` | `6px 6px 14px rgba(163,177,198,0.6), -6px -6px 14px rgba(255,255,255,0.9)` |
| `--neu-shadow-raised-sm` | `4px 4px 10px rgba(0,0,0,0.5), -4px -4px 10px rgba(255,255,255,0.03)` | `4px 4px 10px rgba(163,177,198,0.55), -4px -4px 10px rgba(255,255,255,0.85)` |
| `--neu-shadow-inset` | `inset 4px 4px 10px rgba(0,0,0,0.55), inset -4px -4px 10px rgba(255,255,255,0.04)` | `inset 4px 4px 10px rgba(163,177,198,0.6), inset -4px -4px 10px rgba(255,255,255,0.9)` |
| `--neu-shadow-inset-sm` | `inset 2px 2px 6px rgba(0,0,0,0.5), inset -2px -2px 6px rgba(255,255,255,0.03)` | `inset 2px 2px 6px rgba(163,177,198,0.55), inset -2px -2px 6px rgba(255,255,255,0.85)` |

**Build from the primitives, do not re-invent them:** `.neu-card`, `.neu-card--inset`,
`.neu-button` (`--primary` / `--gold` / `--danger` / `--ghost`), `.neu-icon-btn` (`--sm`),
`.neu-tabs` + `.neu-tab` (`--active`), `.neu-stat`, `.neu-toggle`, `.neu-list-item`,
`.neu-chip` (`--primary` / `--success` / `--warning` / `--danger`), `.neu-checkbox`,
`.neu-table-wrap` + `.neu-table`, `.neu-pill-badge`.

**Never mix layers.** Do not apply a `--neu-shadow-*` to a `--glass-*` surface, and do not
apply a glass stroke to a `.neu-*` primitive.

> **Removed in this revision:** the previous draft mandated a `#1a1f2c` canvas
> (`--bg-neumorphic`) and three hand-written `box-shadow` recipes
> (`-6px -6px 14px rgba(255,255,255,0.05), 8px 8px 18px rgba(0,0,0,0.65)` and friends).
> Neither the colour nor any of those recipes existed anywhere in the codebase. Use the tables
> above.

---

## 3. SPATIAL SEQUENCE & HUMAN MENTAL MODEL
Every interactive view MUST follow this top-to-bottom mental model without exception:
1. **Context Header**: Title, class/subject context, and primary action buttons (`Save Marks`).
   On the Daily Tests view this zone also hosts the violet `Smart Capture` action, which is
   disabled until a test is selected and shows a 🔒 chip when the plan lacks `grade_entry_ai`.
2. **Term Pulse Strip** (Daily Tests only): six compact stat tiles — Tests Recorded, Marks
   Captured, Class Average (with momentum trend), Awaiting Marks (clickable → opens that test),
   Strongest Test, Needs Attention — plus a footnote row (cadence, SBA mapping, type mix).
   Derived entirely from the assessments payload; no extra request.
3. **Instant Search / Filter**: Raycast-style instant search bar, placed ABOVE the roster.
   Shipped placeholder copy: `Type student name or ID to jump directly...`
4. **Active Data Table**: Student rows with score cells and absent toggles.
5. **Sticky Quick-Tap Rail**: Active-student focal badge (`Grading:` + counter) followed by
   keypad buttons rendered `0 → maxScore` **ascending** (capped at `15`), then `+1` / `+5` when
   `maxScore > 15`, then `Abs` and `Clr`. The rail sits at the side of the roster and is
   `position: sticky` inside the roster card, so the keypad stays in reach for the whole class and
   only scrolls once the last student row is reached. Below `1080px` it docks to the bottom of the
   viewport as a horizontally scrolling strip. Keep the roster card on `overflow: clip` — a
   `hidden`/`auto` overflow makes the card a scrollport and silently kills the sticky pin.
6. **Contextual Intelligence Sidebar**: Live Next-Day Action Deck. Two tabs ship:
   `Next-Day Actions` (Pacing Thermometer, "Call to My Table" callouts, Absentee Catch-Up queue) and
   `Mastery & Distribution`.

---

## 3b. CANONICAL DAILY-TEST MARK SHEET

`Smart Capture` on the Daily Tests view extracts a **fixed 3-column layout**. The same definition
drives the on-screen format card, the printed sheet, the Excel export, and the
`templateHint` sent to `POST /vision/extract-data/` — keep them in lockstep
(`MARK_SHEET_COLUMNS` in `DailyAssessmentManager.jsx` is the single source of truth).

| Row | Content |
|---|---|
| 1 | Title line — the test name and its maximum |
| 2 | Meta line — Date · Type · Topic |
| 3 | **Header row**: `Admission #` · `Full Name` · `Score` |
| 4+ | One student per row, in the class-list order the API already returns (surname-alphabetical) |

Rules that the extraction depends on:

- `Score` is `0 → maxScore`; decimals are allowed.
- A **blank** score cell means absent / not marked. It must never be written as `0` — this is what
  keeps absentees from being zeroed, because the extractor drops rows with no numeric value.
- The `Admission #` must be written exactly as printed so rows match the roster.
- `score` is the only accepted field name for this single-column sheet
  (`ALLOWED_GRADE_FIELDS` in `portal/api/vision_views.py`); the 60-char `criteria.labels` cap is why
  the layout is conveyed via `templateHint` rather than the label.

---

## 4. SEMANTIC COLOR TOKENS

Use the tokens below. Do not hand-write hex values into component CSS.

### Canvas, surface, text, stroke

| Purpose | Token | Dark (default) | Light |
|---|---|---|---|
| Canvas | `--color-background` | `#020617` | `#f1f5f9` |
| Card surface | `--color-surface` | `#0f172a` | `#ffffff` |
| Primary text | `--color-text-primary` | `#f8fafc` | `#020617` |
| Secondary text | `--color-text-secondary` | `#e2e8f0` | `#0f172a` |
| Muted / metadata | `--color-text-muted` | `#94a3b8` | `#475569` |
| Hairline stroke * | `--glass-border` | `rgba(255, 255, 255, 0.08)` | `rgba(148, 163, 184, 0.15)` |

\* See §6 — `src/index.css` redefines a handful of these after `variables.css` loads.

### Semantic status tokens

| Intent | Token | Dark (default) | Light |
|---|---|---|---|
| Action / active focus | `--primary-accent` | `#38bdf8` | `#0284c7` |
| Action, numeric form | `--primary-accent-rgb` | `56, 189, 248` | `2, 132, 199` |
| Brand primary | `--color-primary` | `#1a5490` | `#38bdf8` |
| Mastered / high performance | `--accent-emerald` | `#10b981` | `#10b981` |
| Developing / review needed | `--accent-gold` | `#f59e0b` | `#f59e0b` |
| Success / on track | `--color-success` | `#4caf50` | `#22c55e` |
| Warning | `--color-warning` | `#ff9800` | `#eab308` |
| Critical / remedial alert | `--color-danger` | `#d32f2f` | `#ef4444` |
| Imperial / ceremonial gold | `--genesis-gold` | `#d4a017` | `#d4a017` |

Tinted status panels use the **pre-tinted** `--card-bg-*` fills — `--card-bg-success`,
`--card-bg-warning`, `--card-bg-danger`, `--card-bg-primary`, `--card-bg-secondary` — rather
than composing `rgba()` by hand.

Short aliases exist: `--text-main` maps to the primary text colour. `--text-muted` also exists
but note it is **not** the same value as `--color-text-muted` in dark mode — see §6.

> **Removed in this revision:** `--bg-neumorphic` (`#1a1f2c`), `--accent-primary`,
> `--status-mastered`, `--status-developing`, `--status-critical`, `--border-subtle`,
> `--radius-card` and `--shadow-pressed`. None of these was ever defined in the codebase. The
> intents they described are met by the tokens in the two tables above.

---

## 5. COMPONENT CONSTRUCTION CONSTRAINTS

- **Touch targets**: interactive controls MUST be at least **44 × 44px**.
- **Radii**: use the scale — `--radius-xs` 4px, `--radius-sm` 6px, `--radius-md` 12px,
  `--radius-lg` 16px, `--radius-xl` 24px, `--radius-full` 9999px. Cards use 12–16px
  (`--radius-md` / `--radius-lg`); Soft-UI primitives use `--neu-radius` (20px) or
  `--neu-radius-sm` (14px). Never draw sharp 90° boxes.
- **Spacing**: the base unit is `--spacing-unit: 8px`. Use the scale — `xs` 4px, `sm` 8px,
  `md` 16px, `lg` 24px, `xl` 32px, `2xl` 40px, `3xl` 48px, `4xl` 64px. New and refactored code
  MUST land on these steps.
- **Typography**: `--font-main` (`Outfit`) is the global default. `--font-family-base` (`Inter`)
  and `--font-family-heading` (`Poppins`) apply only where a component opts in explicitly.
- **Motion**: use `--transition-fast` (0.15s), `--transition-normal` (0.3s), or
  `--neu-transition` (0.35s `cubic-bezier(0.16, 1, 0.3, 1)`) for tactile press feedback.

---

## 6. TOKEN SOURCES & CASCADE ORDER

Three stylesheets load globally, from `PortalFrontEnd/src/main.jsx`, **in this order**:

1. `src/styles/variables.css` — canonical token file (`--color-*`, `--neu-*`, `--radius-*`, `--spacing-*`)
2. `src/css/neu.css` — Soft-UI primitives built on the `--neu-*` tokens
3. `src/index.css` — legacy palette, loaded **last**

Because the `:root` redefinitions have equal specificity, **`src/index.css` wins for any token it
redefines.** Do not trust a value in `variables.css` without checking `index.css` first. The
known duplicates:

| Token | `variables.css` | `src/index.css` | Effective |
|---|---|---|---|
| `--glass-bg` | `rgba(15, 23, 42, 0.7)` | `rgba(255, 255, 255, 0.03)` | `index.css` |
| `--glass-border` (light) | `rgba(148, 163, 184, 0.15)` | `rgba(0, 0, 0, 0.05)` | `index.css` |
| `--text-muted` | `#94a3b8` (via `--color-text-muted`) | `#64748b` | `index.css` |
| `--accent-emerald` | `var(--color-success)` | `#10b981` | `index.css` |
| `--accent-gold` | `var(--genesis-gold)` (`#d4a017`) | `#f59e0b` | `index.css` |

The `--neu-*` tokens are defined **only** in `variables.css` and are not overridden — the Soft-UI
layer is clean.

---

## 7. KNOWN DEVIATIONS / DEBT REGISTER

Tracked gaps between this contract and the shipped code. Fix on touch; do not propagate.

| Area | Current | Target | Location |
|---|---|---|---|
| Keypad buttons | **Aligned** (44 × 44px) | 44 × 44px | `.keypad-btn` in `DailyAssessmentManager.css` |
| Quick-fill buttons | **Aligned** (38px touch target) | 38–44px | `.btn-mini-quick` in `DailyAssessmentManager.css` |
| Spacing grid | **Aligned** (strict 8px scale: 4, 8, 16, 24px) | 8px steps | `DailyAssessmentManager.css` |
| Status tokens | **Aligned** (`--card-bg-*`, `--primary-accent`, `--color-danger`) | `--accent-*` / `--color-*` tokens | `DailyAssessmentManager.jsx`, `.css` |
| Light-theme brand primary | `#38bdf8` set inside `[data-theme='light']` under a comment about "Dark Contrast" | confirm intent, then document | `variables.css` |



---

*Values in this document are copied from `src/styles/variables.css`, `src/index.css` and
`src/css/neu.css`. If a token changes there, update this file in the same pull request.*