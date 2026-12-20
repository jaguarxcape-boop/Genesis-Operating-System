# Testing & Quality Assurance Strategy — Genesis OS Frontend

## 1. Baseline Checks (Verified Today)

- **Production Build**: `PATH="$HOME/.nvm/versions/node/v22.24.0/bin:$PATH" npm --prefix PortalFrontEnd run build`
  - Baseline: Passes (exit 0), 269 JS chunks (6,560.2 KB), `verify-build.js` integrity checks pass.
- **ESLint**: `PATH="$HOME/.nvm/versions/node/v22.24.0/bin:$PATH" npm --prefix PortalFrontEnd run lint`
  - Baseline: 579 problems (272 errors, 307 warnings). Target: 0 new errors on any migrated file, gradually reducing existing debt to 0.
- **Unit Tests**: `scrollUtils.test.js` exists; Vitest / React Testing Library should be evaluated in Stage 3 for `ui/*` primitives and `soundEngine`.

---

## 2. Per-Stage QA Gate (Mandatory Before Advancing)

After every migration stage, execute and record:
1. **Build & Integrity**: `npm run build` passes with `verify-build.js` green and no unexpected chunk bloat.
2. **Linting**: `eslint` passes with 0 errors on all modified/created files.
3. **Runtime & Console**: Start `npm run dev`, visit every modified route, verify 0 React warnings, 0 uncaught errors, and 0 failed asset requests.
4. **Responsive Sweep**: Inspect at **375×812** (mobile), **768×1024** (tablet), **1440×900** (desktop), and **1920×1080** (ultrawide):
   - `document.documentElement.scrollWidth <= window.innerWidth` (no horizontal body scroll).
   - Minimum `44×44px` touch targets on mobile.
   - Inputs `>= 16px` on mobile.
5. **Theme Parity**: Toggle `dark` ↔ `light` mode and verify contrast, borders, and readability on every modified screen.
6. **Keyboard & Screen Reader Accessibility**:
   - Tab through all interactive elements; verify visible `:focus-visible` rings.
   - Verify `Esc` closes modals/drawers/popovers and focus returns to trigger.
   - Verify `role="dialog"`, `aria-modal="true"`, and `aria-label` on icon-only buttons.
7. **Motion & Reduced Motion**:
   - Test with OS / DevTools `prefers-reduced-motion: reduce` enabled; verify animations respect `<MotionConfig reducedMotion="user">`.
8. **Sound Preferences**:
   - Test mute/unmute, volume slider, category toggles, and `localStorage` persistence across reload; verify no Web Audio autoplay console errors.
