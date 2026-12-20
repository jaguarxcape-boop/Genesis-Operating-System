# Motion Design System — Genesis OS

## 1. Current State

- `framer-motion` (`^12.38.0`) is used ad-hoc in **41 files** with inconsistent durations (`0.8s` in `GlassCard`, `stiffness: 380, damping: 30` in `MobileNav`, inline springs in modals).
- **241 CSS `@keyframes`** exist across stylesheets, many duplicating `pulse`, `spin`, `fadeIn`, and `slideUp`.
- **No global `<MotionConfig reducedMotion="user">` wrapper** exists in `App.jsx` or `main.jsx`.

---

## 2. Motion Principles

1. **Purposeful & Crisp**: UI transitions should feel immediate (`140ms–240ms`), never sluggish (`0.8s` card entrances feel heavy in admin workflows).
2. **Interruptible Physics**: Use spring physics for drawers, sheets, tabs, and drags so user gestures can interrupt mid-flight.
3. **GPU-Only Properties**: Animate only `transform` (`x`, `y`, `scale`, `rotate`) and `opacity` (plus `filter: blur(...)` sparingly for modal/overlay focus). Never animate `width`, `height`, `top`, or `left`.
4. **Accessible by Default**: Wrap the root application in `<MotionConfig reducedMotion="user">` and provide reduced-motion fallbacks for CSS transitions.

---

## 3. Centralized Motion Architecture (`src/motion/`)

Create `src/motion/tokens.js` and `src/motion/presets.js`:

### Timing & Easing Tokens
- `EASE_OUT_EXPO`: `[0.16, 1, 0.3, 1]` — entrances, modals, drawers
- `EASE_STANDARD`: `[0.2, 0.75, 0.25, 1]` — micro-interactions, hover states
- `SPRING_SNAPPY`: `{ type: 'spring', stiffness: 420, damping: 32, mass: 0.8 }` — tab indicators, toggles, pills
- `SPRING_SHEET`: `{ type: 'spring', stiffness: 340, damping: 34, mass: 0.9 }` — mobile bottom sheets & drawers
- `SPRING_GENTLE`: `{ type: 'spring', stiffness: 260, damping: 26 }` — cards & popovers

### Reusable Presets (`src/motion/presets.js`)
| Preset | Use Case | Behavior |
|---|---|---|
| `fadeIn` / `fadeOut` | Backdrops, subtle state swaps | `opacity: 0 ↔ 1` (`180ms`) |
| `fadeSlideUp` | Page sections, cards, toasts | `opacity: 0, y: 10 → opacity: 1, y: 0` (`220ms`, `EASE_OUT_EXPO`) |
| `scaleFade` | Dropdowns, tooltips, popovers | `opacity: 0, scale: 0.96 → opacity: 1, scale: 1` (`160ms`) |
| `blurFade` | Command palette, hero focus | `opacity: 0, filter: blur(6px) → opacity: 1, blur(0px)` (`240ms`) |
| `staggerContainer` / `staggerItem` | Lists, KPI grids, nav items | `staggerChildren: 0.04`, `delayChildren: 0.02` |
| `pageTransition` | Route `<Outlet />` transitions | Subtle `opacity + y: 6px` (`200ms` enter, `120ms` exit) |
| `modalPanel` | Dialogs & alert modals | `opacity: 0, scale: 0.96, y: 8 → 1, 1, 0` (`220ms`) |
| `drawerSlide` | Side drawers (`PersonDetailDrawer`) | `x: '100%' → 0` (`SPRING_SHEET`) |
| `bottomSheet` | Mobile action sheets | `y: '100%' → 0` (`SPRING_SHEET`) |
| `expandCollapse` | Accordions, sidebar submenus | `height: 0, opacity: 0 → auto, 1` (`200ms`) |
| `tapScale` / `hoverLift` | Buttons & interactive cards | `whileTap={{ scale: 0.97 }}`, `whileHover={{ y: -2 }}` |
| `sharedTabIndicator` | `layoutId` active pill/underline | `SPRING_SNAPPY` |
| `scrollReveal` | Marketing & long-form sections | `whileInView` with `viewport={{ once: true, amount: 0.2 }}` |
