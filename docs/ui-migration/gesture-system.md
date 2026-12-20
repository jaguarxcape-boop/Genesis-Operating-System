# Gesture Interaction System — Genesis OS

## 1. Current State

Genesis OS already has two custom gesture hooks:
- `src/hooks/useBottomSheetGesture.js`: Direct 1:1 pointer tracking (`translate3d`) with velocity-aware dismissal (`threshold = 110px` or `velocity > 0.45`) for mobile bottom sheets.
- `src/hooks/useDragScroll.js`: Pointer drag-to-scroll for wide horizontal containers.
- `src/hooks/useModalBackIntercept.js`: Intercepts browser back navigation to close open modals.

**Gaps**:
- Most modals (`PremiumModal`, `PersonDetailDrawer`, `BatchOnboardingModal`) do not use bottom-sheet swipe-to-dismiss on mobile.
- Toast notifications in `PremiumNotificationProvider` cannot be swiped away.
- Kanban boards (`SalesKanban`), timetable grids (`TimetableAdminContainer`), and lesson planner steps lack unified Motion gesture wrappers.
- Mobile sidebar drawer (`Sidebar.jsx`) relies solely on backdrop tap rather than swipe-to-close.

---

## 2. Target Gesture Architecture

Use **Motion for React** (`motion.div` `drag`, `dragConstraints`, `dragElastic`, `onDragEnd`, `whileTap`) combined with `touch-action` CSS rules so normal vertical browser scrolling is never hijacked.

| Interaction | Pattern | Implementation | Keyboard / Pointer Alternative |
|---|---|---|---|
| **Bottom Sheets** (mobile modals, filter drawers) | Swipe-down to dismiss | `drag="y"`, `dragConstraints={{ top: 0 }}`, `dragElastic={{ top: 0.08, bottom: 0.5 }}`, velocity/offset snap-or-dismiss | Close button (`Esc` key + `X` button) |
| **Mobile Sidebar Drawer** | Edge/drawer swipe-left to close | `drag="x"`, `dragConstraints={{ right: 0 }}` | Hamburger toggle + backdrop click + `Esc` |
| **Toast Notifications** | Swipe-right / swipe-up to dismiss | `drag="x"` with `onDragEnd` threshold (`> 80px`) | Close `X` button + auto-dismiss timer |
| **Sales Kanban (`SalesKanban`)** | Drag-and-drop cards between stages | Pointer drag or accessible keyboard move menu | Stage select dropdown inside card/detail |
| **Horizontal Tabs / Filter Chips** | Smooth drag-scroll + snap | `scroll-snap-type: x mandatory` + `touch-pan-x` | Arrow buttons / standard tab keyboard nav |
| **Interactive Cards & Rows** | Subtle tactile press | `whileTap={{ scale: 0.985 }}` | `:active` CSS + focus ring |

---

## 3. Scroll & Accessibility Guardrails

1. Always set `touch-action: pan-y` on horizontally swipeable items and `touch-action: none` **only** on explicit drag handles (`sheet-drag-handle`).
2. Never attach `drag` to full-page containers where vertical scrolling is expected.
3. Every gesture-driven action must have a visible, 44×44px-minimum pointer button and full keyboard support (`Enter`, `Space`, `Escape`, Arrow keys).
