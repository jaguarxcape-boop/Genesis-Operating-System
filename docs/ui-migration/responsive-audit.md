# Responsive Experience Audit — Genesis OS

> **Note on Visual Baseline**: Live browser inspection via Chrome DevTools could not be executed in this session because the `chrome_devtools` MCP server is unavailable. This audit is based on static analysis of all 256 CSS files, `Layout.jsx`, `Navbar.jsx`, `Sidebar.jsx`, `MobileNav.jsx`, and `make-responsive` / `ui-ux-design` standards. Live viewport screenshots (1440×900, 768×1024, 375×812) should be captured during Stage 0 of implementation.

---

## 1. Breakpoint & Viewport Analysis

Out of 256 CSS files, **162 files** define ad-hoc `@media` queries with inconsistent breakpoints (`480px`, `600px`, `640px`, `768px`, `900px`, `1024px`, `1200px`).

| Target Viewport | Current Behavior & Issues | Target Standard |
|---|---|---|
| **Small Mobile (`≤ 480px`)** | Dense tables (Finance ledgers, Grade entry, Audit logs) overflow horizontally; modals render as cramped centered boxes; some inputs `< 16px` trigger iOS Safari auto-zoom. | Single-column stacks, card-list table fallbacks on mobile, bottom-sheet modals, `>= 16px` input font size, `44×44px` touch targets. |
| **Standard Mobile (`481px – 767px`)** | `MobileNav.jsx` renders a bottom bar for Student/Ambassador with `layoutId` indicator, but Admin/Staff `MobileNav` lacks active pill animation and `Navbar.jsx` hides user info without a compact account menu. | Unified responsive `MobileNav` + compact `Navbar` account/sound/theme sheet; zero horizontal body scroll (`overflow-x: clip`). |
| **Tablet (`768px – 1023px`)** | `Layout.jsx` closes sidebar on `window.innerWidth <= 1024` route changes, but multi-pane views (`SalesDashboard`, `LessonPlanner`) have fixed widths that squeeze content. | Slide-over drawer sidebar, adaptive 2-column grids, collapsible detail panes. |
| **Laptop (`1024px – 1279px`)** | Persistent `Sidebar` (`260px`) leaves ~`764px–1019px` for main content; wide tables need horizontal scroll wrappers. | Sticky table headers inside `overflow-x: auto` containers, collapsible sidebar rail mode (`72px` icon-only). |
| **Desktop (`1280px – 1535px`)** | Works well for most dashboards, though `variables.css` `clamp()` scales body text up to `18px`, reducing visible rows in financial/grade tables. | `14px–15px` crisp UI body text; 3–4 column KPI grids. |
| **Ultrawide (`≥ 1536px`)** | Some pages stretch edge-to-edge without `max-width`, creating long 100+ character text lines. | `max-w-[1440px] mx-auto` content container on standard pages; full-bleed allowed only for wide data matrices (Timetable, Ledger). |

---

## 2. Priority Responsive Fixes

1. **App Shell (`Layout`, `Sidebar`, `Navbar`, `MobileNav`)**: Standardize breakpoints (`sm: 640px`, `md: 768px`, `lg: 1024px`, `xl: 1280px`, `2xl: 1536px`), add `safe-area-inset-bottom` padding for iOS bottom nav, and ensure `44×44px` touch targets on all header/nav buttons.
2. **Data Tables**: Create a reusable `<DataTable />` component with sticky headers, horizontal scroll shadows on tablet/laptop, and optional mobile card-row rendering.
3. **Modals & Drawers**: Automatically morph `<Dialog />` into a swipeable `<BottomSheet />` on viewports `< 640px`.
4. **Forms**: Enforce `16px` (`text-base`) inputs on mobile (`< 768px`) to eliminate iOS auto-zoom, with `14px` on desktop (`md:text-sm`).
