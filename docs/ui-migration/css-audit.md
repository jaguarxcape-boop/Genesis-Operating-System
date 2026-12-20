# CSS & Visual Audit — Genesis OS Frontend

## 1. Quantitative Findings

| Metric | Count | Risk / Impact |
|---|---|---|
| Total CSS files | **256** | High maintenance burden, cascade collisions |
| Total CSS lines | **125,457** | Extreme bundle & cognitive overhead |
| CSS files with `@media` queries | **162 / 256** | Breakpoints defined ad-hoc per file |
| `!important` declarations | **1,729** | Specificity wars across overlapping stylesheets |
| Raw hex literals in CSS | **7,104** | Breaks theme parity & token discipline |
| CSS custom property (`var(--...)`) usages | **9,382** | Split across 4+ incompatible token prefixes |
| `@keyframes` animations | **241** | Redundant pulse/spin/fade keyframes everywhere |
| Inline `style={{...}}` in JSX/JS | **2,447** across **168 files** | Un-themable, non-responsive overrides |

---

## 2. Competing Global Stylesheets (`src/main.jsx`)

`src/main.jsx` imports four global CSS files in sequence:
1. `./styles/variables.css` (434 lines) — defines `--color-primary: #1a5490`, `--font-family-base: 'Inter'`, `--font-family-heading: 'Poppins'`, `--genesis-gold: #d4a017`, `--spacing-unit: 8px`.
2. `./styles/sixty-thirty-ten.css` (179 lines) — defines `--st-60-bg: #071321`, `--st-30-surface: #122238`, `--st-10-accent: #38bdf8`, scoped to `.st-shell`.
3. `./css/neu.css` (824 lines) — Neumorphic soft-UI `.neu-card`, `.neu-button` referencing `--neu-*` tokens.
4. `./index.css` (236 lines) — Imports Google Font `Outfit`, applies `* { margin: 0; padding: 0; box-sizing: border-box; font-family: var(--font-main); }` (overriding `variables.css` fonts!), defines `--bg-main: #020617`, `--primary-accent: #38bdf8`, `.glass-panel`, `.glass-card`.

Additionally, `LearnWorkspace.css` and `ui-ux-design` define `--learn-bg`, `--learn-surface`, `--learn-accent` tokens.

---

## 3. Largest CSS Files (Hotspots)

| File | Lines | `@media` | `@keyframes` | `!important` | Raw Hex |
|---|---|---|---|---|---|
| `pages/Learn/QuestionProjection.css` | 7,727 | 47 | 18 | 36 | 33 |
| `pages/Staff/LessonPlanner/LessonPlanner.css` | 7,245 | 37 | 16 | 92 | 784 |
| `pages/Learn/PublicQuestionGenerator.css` | 5,249 | 22 | 6 | 42 | 95 |
| `pages/Staff/LessonPlanner/CurriculumWizard/styles/indicators.css` | 2,337 | 4 | 3 | 54 | 238 |
| `pages/Learn/LearnWorkspace.css` | 2,335 | 16 | 6 | 12 | 104 |
| `pages/Learn/LearnerPractice.css` | 1,987 | 21 | 4 | 5 | 63 |
| `pages/Staff/LessonPlanner/SmartboardPresenter.css` | 1,950 | 6 | 5 | 0 | 52 |
| `pages/Staff/DailyAssessments/DailyAssessmentManager.css` | 1,610 | 1 | 1 | 2 | 156 |
| `pages/Admin/MockExamManager/parts/modals.css` | 1,244 | 39 | 3 | 0 | 41 |
| `pages/Admin/MockExamManager/parts/report-preview.css` | 1,096 | 3 | 0 | 257 | 193 |

---

## 4. Specific Visual & Styling Defects

1. **Universal Reset Conflict**: `index.css` sets `margin: 0; padding: 0; font-family: var(--font-main)` on `*`, which breaks cascade layers and overrides heading/mono fonts. (When Tailwind v4 `@layer base` is introduced, unlayered `*` resets would override utilities unless removed/layered.)
2. **Excessive Glassmorphism**: `backdrop-filter: blur(20px) saturate(180%)` is applied to routine cards and modals (`GlassCard`, `PremiumModal`), hurting scroll/compositor performance on low-end mobile devices.
3. **Typography Inconsistency**: 3 font families (`Outfit`, `Inter`, `Poppins`) compete across pages; `clamp()` scales in `variables.css` (`--font-size-base: clamp(1rem, 0.9rem + 0.5vw, 1.125rem)`) scale body copy up to `18px` on desktop, inflating dense admin tables.
4. **Inconsistent Surface & Border Tokens**: Dark mode mixes `#020617` (`--color-background`), `#071321` (`--st-60-bg` / `--learn-bg`), `#0f172a` (`--color-surface`), and `#122238` (`--st-30-surface`).
5. **Duplicated Component Styles**: Buttons, badges, modals, and tables are re-implemented in `shared-components.css`, `neu.css`, `sixty-thirty-ten.css`, `PremiumButton.css`, `PremiumModal.css`, and dozens of page-level CSS files.
6. **Heavy `!important` Usage**: `report-preview.css` alone has 257 `!important` rules; `LessonPlanner.css` has 92; `UniversalWorkspaceDashboard.css` has 66.
