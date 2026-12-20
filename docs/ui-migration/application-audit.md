# Application Audit — Genesis OS Frontend (`PortalFrontEnd`)

**Audit Date:** 2026-12-20  
**Scope:** Complete reconnaissance of `PortalFrontEnd` (read-only audit; no source files modified, no dependencies installed).

---

## 1. Executive Summary

`PortalFrontEnd` is a large, multi-surface React 19 + Vite 8 application powering the **Genesis OS** multi-tenant SaaS school management platform, its public marketing site, and the standalone **GenesisOs AI Coach (`Learn`)** workspace.

| Metric | Observed Value |
|---|---|
| React / JSX files (`PortalFrontEnd/src/**/*.jsx`) | **331 files** (108,106 lines) |
| JS utility / store / API / route files (`*.js`) | **121 files** |
| Stylesheets (`*.css`) | **256 files** (125,457 lines) |
| Inline `style={{...}}` occurrences | **2,447** across **168 files** |
| CSS `!important` declarations | **1,729** |
| Raw hex color literals in CSS | **7,104** (vs. **9,382** `var(--...)` references) |
| CSS `@keyframes` definitions | **241** |
| Production JS chunks (`npm run build`) | **269 chunks** (6,560.2 KB total; PWA precache 371 entries / 10,061.54 KiB) |
| ESLint baseline (`npm run lint`) | **579 problems** (272 errors, 307 warnings; 91 auto-fixable) |

---

## 2. Technology Stack & Dependencies (`PortalFrontEnd/package.json`)

| Category | Package | Version | Notes |
|---|---|---|---|
| Core UI | `react`, `react-dom` | `^19.2.4` | React 19 |
| Bundler | `vite`, `@vitejs/plugin-react` | `^8.0.4`, `^6.0.1` | Multi-entry (`index.html`, `learn.html`); `vite-plugin-pwa` `^1.3.0` |
| Routing | `react-router-dom` | `^7.14.1` | `createBrowserRouter` + `BrowserRouter` (marketing) |
| State | `zustand` | `^5.0.0` | 8 stores in `src/store/` |
| Motion | `framer-motion` | `^12.38.0` | Used in 41 files; no centralized motion system |
| Icons | `lucide-react` | `^1.8.0` | Used in 263 files |
| Charts | `recharts` | `^3.8.1` | Analytics & dashboards |
| Rich Text | `@tiptap/*` | `^3.35.2` | Lesson planner & rich text editing |
| Alerts | `sweetalert2` | `^11.26.25` | Used in 4 files alongside `PremiumNotificationProvider` |
| Tours | `react-joyride` | `^3.2.0` | Onboarding / guided tours |
| Docs / Export | `docx`, `html2pdf.js`, `jszip`, `xlsx` | `9.8.1`, `0.14.0`, `3.10.2`, `0.18.5` | Reports & lesson exports |
| Math / Markdown | `katex`, `react-markdown`, `rehype-katex`, `remark-gfm`, `remark-math` | — | AI Coach & public lesson plans |
| Monitoring | `@sentry/react` | `^10.57.0` | Error boundary & tracing |
| **Missing / Not Installed** | Tailwind CSS, `clsx`, `tailwind-merge`, `@radix-ui/*` / shadcn/ui | — | Styling is 100% custom CSS files |

---

## 3. Multi-App Entry & Bootstrap Architecture

`PortalFrontEnd/vite.config.js` builds two HTML entry points (`index.html` and `learn.html`) with `base: '/static/'` and `outDir: '../Website_Portal/frontend_dist'`.

`src/App.jsx` branches at runtime into three distinct experiences:
1. **AI Coach (`isLearnApp`)**: Hostname-detected (`learn.*`), renders `LearnWorkspace` via `getLearnRouter(routerBasename)` and `src/pages/Learn/learnRoutes.js`.
2. **Marketing & Public Content (`isMarketingSite`)**: Renders `<BrowserRouter>` with `LandingPage`, `PublicLessonPlanner`, SEO curriculum lesson plans (`/lesson-plans/**`), `PrivacyPolicy`, `LegalDocumentPage`, and `AmbassadorApplication`.
3. **Tenant Portal (default)**: Renders `RouterProvider` with `src/routes/index.jsx` wrapped in `PremiumNotificationProvider`, `ProtectedRoute`, `Layout`, and `SetupGuard`.

---

## 4. State Management (`src/store/` & `src/context/`)

| Store / Context | File | Responsibility |
|---|---|---|
| `useAuthStore` | `src/store/authStore.js` (424 lines) | JWT session, user profile, permissions, `temporalDetails` |
| `useTenantStore` | `src/store/tenantStore.js` (231 lines) | Subdomain / school resolution, `isMarketingSite`, `isLearnApp`, `tenantNotFound` |
| `useThemeStore` | `src/store/themeStore.js` (17 lines) | Persisted `theme` (`'dark'` default / `'light'`), synced to `document.documentElement[data-theme]` |
| `useAcademicStore` | `src/store/academicStore.js` (98 lines) | Academic year/term/class state |
| `useArchiveStore` | `src/store/archiveStore.js` (147 lines) | Historical archive queries |
| `useCashierStore` | `src/store/cashierStore.js` (180 lines) | Cashier session operations |
| `useAdjustmentStore` | `src/store/adjustmentStore.js` (139 lines) | Fee adjustment workflows |
| `useSalesStore` | `src/store/salesStore.js` (249 lines) | Platform sales CRM state |
| `PremiumNotificationProvider` | `src/context/PremiumNotificationProvider.jsx` (149 lines) | Global toast queue + promise-based `confirm()` modal |

---

## 5. Build, Tooling & Runtime Observations

1. **Node.js Version Sensitivity**: System default `/usr/local/bin/node` is `v14.17.6`, which fails on `eslint` (`Cannot find module 'node:module'`) and `verify-build.js` (`??=`). Builds and linting require Node 22+ (`~/.nvm/versions/node/v22.24.0/bin`).
2. **Vite 8 Config Deprecation Warning**: `vite.config.js` sets `esbuild: { drop: ['console', 'debugger'] }`, triggering a Vite 8 warning that `oxc` options override `esbuild`.
3. **Bundle Size & Build Time**:
   - Total build time ~115s, with `vite-plugin-pwa:build closeBundle` taking 85% (68.3s) precaching 371 assets (10.06 MB).
   - Several chunks exceed 500 KB after minification.
4. **ESLint Debt**: 272 errors (including `react-refresh/only-export-components`, `no-empty`, `unused-imports/no-unused-imports`) and 307 warnings.
5. **Debug Logging**: `Layout.jsx` logs `[Security Handshake]` on every render (stripped in prod by drop console, noisy in dev).

---

## 6. Key Architectural Strengths & Pain Points

### Strengths
- Clear route manifest & permission model (`src/routes/paths.js`, `src/routes/routeManifest.js`).
- Existing Web Audio API synthesizer (`src/utils/soundEngine.js` + `src/hooks/useSound.js`) with mute, volume, and compressor protection.
- Existing `framer-motion` (`^12.38.0`) and `lucide-react` (`^1.8.0`) already installed.
- Mobile-first hooks already emerging (`useBottomSheetGesture.js`, `useDragScroll.js`, `useModalBackIntercept.js`).

### Pain Points
- **4 competing global CSS systems** loaded simultaneously in `src/main.jsx` (`variables.css`, `sixty-thirty-ten.css`, `neu.css`, `index.css`).
- **256 fragmented CSS files** (125k+ lines) with heavy `!important` (1,729) and raw hex (7,104) usage.
- **Monolithic page components**: e.g. `CurriculumSelector.jsx` (2,911 lines), `LearnerPractice.jsx` (1,921 lines), `PersonDetailDrawer.jsx` (1,873 lines), `DailyAssessmentManager.jsx` (1,723 lines), `LearnWorkspace.jsx` (1,516 lines).
- **Inconsistent UI primitives**: `PremiumButton`, `PremiumModal`, `GlassCard`, `neu-button`/`neu-card`, `st-card`, `sweetalert2`, and raw `<button>`/`<input>` elements coexist without a unified component library.
- **Accessibility gaps**: Modals lack `role="dialog"`, `aria-modal`, focus trapping, and Escape handling; icon buttons frequently omit `aria-label`; `MotionConfig reducedMotion="user"` is not wired globally.
