---
name: make-responsive
description: Adapts existing desktop-oriented UI components and layouts to be completely responsive across mobile (<=480px), tablet (481-768px), laptop (769-1024px), and desktop (>1024px) viewports. Enforces iOS auto-zoom prevention (>=16px inputs), minimum 44x44px touch geometry, zero horizontal body scroll, fluid typography, and mobile-native navigation/drawers. Use whenever making an app, page, modal, table, or form responsive.
---

# Make Responsive — Universal UI Adaptation Standard

Based on `ui.sh/skills/make-responsive` and modern responsive design engineering.

## 1. Core Mandates

1. **Zero Horizontal Overflow**: The viewport must NEVER scroll horizontally. Containers must use `width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box;`.
2. **iOS Safari Auto-Zoom Prevention**: Any `<input>`, `<select>`, `<textarea>` on screens $\le 768$px MUST have `font-size: 16px` (or `font-size: max(16px, 1rem)`). Anything smaller causes iOS Safari to aggressively zoom in, breaking layout context.
3. **Touch Target Geometry**: All buttons, links, toggles, chips, and interactive controls must offer at least $44 \times 44$px tappable area on touch devices (`min-height: 44px; min-width: 44px;` or touch padding expansion).
4. **Fluid Typography & Optical Scaling**: Use `clamp()` for fluid headings and keep mobile body text comfortable ($15\text{px} - 16\text{px}$), never unreadable micro-copy.
5. **Table Ergonomics**: Large data matrices and complex document tables must be wrapped in dedicated scroll containers (`overflow-x: auto; -webkit-overflow-scrolling: touch;`) with clear mobile hints.
6. **Mobile Navigation & Docking**: Replace wide horizontal desktop bars with floating capsule docks, collapsible bottom sheets, or segmented drawer tabs.

---

## 2. Breakpoint Grid System

| Breakpoint | Target Device | Layout Strategy |
|---|---|---|
| `< 480px` | Small to standard phones | 1-column vertical stack, full-width touch targets, bottom sheets |
| `480px - 768px` | Large phones & phablets | 2-column compact grids, fluid cards, sticky bottom controls |
| `769px - 1024px` | Tablets & small laptops | 2 to 3-column grids, split navigation, inline disclosures |
| `> 1024px` | Desktop & large displays | Multi-column canvas, floating docks, sticky sidebars |

---

## 3. Concrete Implementation Patterns

### A. Prevent Input Auto-Zoom
```css
@media (max-width: 768px) {
  input:not([type="checkbox"]):not([type="radio"]),
  select,
  textarea {
    font-size: 16px !important;
  }
}
```

### B. Safe Area Padding for Floating Docks
```css
.floating-dock {
  position: fixed;
  bottom: max(12px, env(safe-area-inset-bottom, 12px));
  left: 0;
  right: 0;
  width: calc(100% - 24px);
  margin: 0 auto;
}
```

### C. Touch-Optimized Scroll Containers
```css
.table-scroll-wrap {
  width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
}
```

### D. Bottom Sheet Slide-Up
```css
@media (max-width: 640px) {
  .modal-sheet {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    border-radius: 24px 24px 0 0;
    max-height: 85dvh;
    animation: sheetSlideUp 340ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }
}
```

