# Technology Decisions — Genesis OS Frontend Modernization

## 1. Compatibility & Baseline Verification

- **React**: `^19.2.4` + **React DOM**: `^19.2.4`
- **Vite**: `^8.0.4` (`@vitejs/plugin-react` `^6.0.1`)
- **Node.js**: Requires Node 22+ (`v22.24.0` available via `nvm`).

---

## 2. Package Evaluation Matrix

| Technology | Decision | Rationale |
|---|---|---|
| **Tailwind CSS v4** (`tailwindcss`, `@tailwindcss/vite`) | **Adopt** | Eliminates 256 hand-written CSS files (125k lines) and 1,729 `!important` rules. Vite 8 plugin integrates cleanly via `@import "tailwindcss"` and `@theme` tokens. Legacy CSS can coexist safely during incremental migration. |
| **shadcn/ui** (Radix Primitives + `class-variance-authority` + `clsx` + `tailwind-merge`) | **Adopt (Curated Primitives)** | Provides WCAG-compliant Dialog, DropdownMenu, Select, Tabs, Tooltip, Sheet, Table, Badge, Button, Input, Textarea, Skeleton, Sonner/Toast. Styled with Genesis OS tokens—not generic default templates. React 19 compatible with latest `@radix-ui/*`. |
| **Motion for React** (`framer-motion` `^12.38.0`) | **Keep & Centralize** | Already installed (`^12.38.0`) and used in 41 files. Note: `framer-motion` v12 exports `motion/react` or `framer-motion`. Wrap app in `<MotionConfig reducedMotion="user">` and centralize presets in `src/motion/presets.js`. |
| **Lucide React** (`lucide-react` `^1.8.0`) | **Keep & Standardize** | Already installed and used in 263 files. Enforce consistent `strokeWidth={1.75}` and size tokens (`16`, `18`, `20`, `22`). |
| **Sound Engine** (`src/utils/soundEngine.js`) | **Keep & Enhance (No Howler.js)** | Existing Web Audio API synthesizer is zero-dependency, offline-ready (critical for Ghanaian schools), has a DynamicsCompressor, mute/volume persistence, and 12 sound types. Adding `howler` is unnecessary unless multi-track streamed audio is needed (Learn already has `<audio>` for background music). |
| **GSAP** | **Do Not Install (Yet)** | Motion for React covers 99% of UI, layout, scroll, and gesture animations. Only reconsider GSAP if a complex marketing ScrollTrigger timeline cannot be achieved cleanly with Motion. |
| **SweetAlert2** (`sweetalert2` `^11.26.25`) | **Deprecate & Remove After Migration** | Currently used in only 4 files alongside `PremiumNotificationProvider`. Replacing those 4 usages with the unified shadcn `AlertDialog` / `confirm()` removes a redundant modal system and bundle weight. |
| **Legacy `SixtyThirtyTen` & `neu.css`** | **Retire Incrementally** | Merge the 60-30-10 color philosophy into the unified `design-system.md` tokens, then remove `sixty-thirty-ten.css` and `neu.css` once consumers are migrated. |

---

## 3. Vite 8 Build & Tooling Cleanup (Planned for Phase 1)

1. Replace deprecated `esbuild: { drop: ['console', 'debugger'] }` in `vite.config.js` with Vite 8's native `oxc` configuration or remove the conflict.
2. Add `manualChunks` / `codeSplitting` in `vite.config.js` for heavy vendor libraries (`@tiptap`, `recharts`, `xlsx`, `docx`, `html2pdf.js`, `katex`) to eliminate `>500 kB` chunk warnings and speed up PWA precaching.
3. Configure ESLint + Prettier / React Refresh rules cleanly so `npm run lint` passes with 0 errors.
