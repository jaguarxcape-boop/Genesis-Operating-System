---
name: apple-mobile-navigation
description: Apple Human Interface Guidelines (HIG) and fluid mobile navigation patterns translated for web applications. Use when designing, building, or refactoring mobile web navigation, hierarchical push/pop stack transitions, persistent bottom tab bars/docks, collapsible large-title headers, iOS-style swipe-to-dismiss bottom sheets, hardware back-button/gesture handling, and native-feeling mobile app shells in React and CSS.
---

# Apple Mobile Navigation for Web & PWA

How to build mobile web interfaces that feel unmistakably native, responsive, and grounded in Apple's Human Interface Guidelines (HIG) and fluid interface physics.

---

## The Core Philosophy: Spatial Continuity & Direct Manipulation

In native iOS, navigation is never a flash or a disjointed jump. Every screen transition communicates **where the user came from, where they are now, and how to get back**:

1. **Hierarchical Navigation (Stack Push / Pop)**: Navigating deeper moves forward into detail (sliding in from the right). Returning pops back (sliding out to the right).
2. **Flat Navigation (Persistent Tab Bar / Dock)**: Lateral switches between peer workspaces without losing internal scroll or form draft state.
3. **Modal & Sheet Navigation (`UISheetPresentationController`)**: Temporary sub-tasks (filters, pickers, creation flows) slide up from the bottom as sheets with physical drag-to-dismiss handles, leaving parent context visible behind a dimmed, slightly scaled backdrop.
4. **Physical Boundaries & Tactility**: Touch tracking is 1:1 with the finger, overscroll is restrained, and boundaries have spring resistance.

---

## 1. Viewport & Web Shell Hygiene

Before navigation animations can feel native, browser quirks (rubber-band body scroll, tap highlight delays, address bar resizing) must be neutralized at the shell level.

### Essential CSS Shell Setup
```css
/* 1. Prevent outer browser bounce while allowing smooth inner touch scrolling */
html, body {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  overscroll-behavior: none;
  -webkit-font-smoothing: antialiased;
  -webkit-tap-highlight-color: transparent;
}

/* 2. Scroll container for individual views */
.mobile-view-scroll-container {
  width: 100%;
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior-y: contain;
  touch-action: pan-y;
  padding-bottom: calc(88px + env(safe-area-inset-bottom, 16px));
}

/* 3. Kill accidental text selection on navigation chrome */
.mobile-nav-bar,
.mobile-tab-bar,
.bottom-sheet-handle,
.btn-dock-action {
  user-select: none;
  -webkit-user-select: none;
}
```

---

## 2. Hierarchical Stack Navigation (Push & Pop Transitions)

When navigating forward into a detail page or wizard step:
- **Incoming view**: Slides in from `translateX(100%)` to `0` with Apple’s fluid ease.
- **Outgoing view**: Shifts slightly left `translateX(-25%)` and darkens subtly (simulating physical depth).
- **Popping back**: The incoming view returns from `-25%`, and the top view slides back off to the right `translateX(100%)`.

### CSS Directional Stack Animation
```css
:root {
  --apple-spring-nav: cubic-bezier(0.32, 0.72, 0, 1);
  --apple-nav-duration: 340ms;
}

.screen-stack-container {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

/* Forward: Push */
[data-nav-direction="forward"] .screen-slide-enter {
  animation: appleScreenPushIn var(--apple-nav-duration) var(--apple-spring-nav) forwards;
}
[data-nav-direction="forward"] .screen-slide-exit {
  animation: appleScreenPushOut var(--apple-nav-duration) var(--apple-spring-nav) forwards;
}

/* Backward: Pop */
[data-nav-direction="backward"] .screen-slide-enter {
  animation: appleScreenPopIn var(--apple-nav-duration) var(--apple-spring-nav) forwards;
}
[data-nav-direction="backward"] .screen-slide-exit {
  animation: appleScreenPopOut var(--apple-nav-duration) var(--apple-spring-nav) forwards;
}

@keyframes appleScreenPushIn {
  from { transform: translate3d(100%, 0, 0); }
  to   { transform: translate3d(0, 0, 0); }
}

@keyframes appleScreenPushOut {
  from { transform: translate3d(0, 0, 0); opacity: 1; filter: brightness(1); }
  to   { transform: translate3d(-24%, 0, 0); opacity: 0.85; filter: brightness(0.85); }
}

@keyframes appleScreenPopIn {
  from { transform: translate3d(-24%, 0, 0); opacity: 0.85; filter: brightness(0.85); }
  to   { transform: translate3d(0, 0, 0); opacity: 1; filter: brightness(1); }
}

@keyframes appleScreenPopOut {
  from { transform: translate3d(0, 0, 0); }
  to   { transform: translate3d(100%, 0, 0); }
}
```

---

## 3. Persistent Bottom Navigation Bar & Floating Dock

Apple uses translucent materials (`UIBlurEffect` / glassmorphism) so the user senses content scrolling beneath the navigation chrome.

### Specifications
* **Height**: 52px – 56px content height + `env(safe-area-inset-bottom, 14px)`.
* **Surface**: Translucent acrylic/glass with backdrop blur and top border highlight:
  ```css
  background: rgba(18, 24, 38, 0.78);
  backdrop-filter: blur(24px) saturate(190%);
  -webkit-backdrop-filter: blur(24px) saturate(190%);
  border: 1px solid rgba(255, 255, 255, 0.12);
  ```
* **Active Indicator / Touch Response**:
  * Tap down triggers immediate physical compression (`transform: scale(0.95)` with haptic pulse `navigator.vibrate?.(10)`).
  * Icon badge transitions softly with spring physics.
* **Layout Isolation**: The bottom bar must be rendered **outside** the scrollable container at `position: fixed` or in a flex shell footer, with `z-index: 800+`.

---

## 4. Native iOS Bottom Sheet (`UISheetPresentationController`)

Modals on mobile should never be centered dialog boxes. They should slide up from the bottom as sheets with direct touch tracking.

### Key Anatomy
1. **Pill Drag Handle**: Centered at the top: `width: 36px; height: 5px; border-radius: 9999px; background: rgba(255, 255, 255, 0.28); margin: 8px auto 12px;`.
2. **Backdrop Scrim**: Darkens the parent page (`rgba(0, 0, 0, 0.45)`) and optionally scales the background app down to `scale(0.96)` with `border-radius: 16px`.
3. **1:1 Pointer Tracking**: When the user drags the sheet down, `transform: translate3d(0, ${deltaY}px, 0)` moves directly with the finger.
4. **Velocity Threshold**:
   * If released with downward velocity $> 0.5\text{px/ms}$ or dragged down $> 35\%$ of height $\rightarrow$ animate out and dismiss.
   * Otherwise $\rightarrow$ spring back to $0\text{px}$.

### Production Sheet Gesture Hook (React)
```javascript
import { useRef, useEffect } from 'react';

export function useBottomSheetGesture({ onDismiss, threshold = 120 }) {
  const sheetRef = useRef(null);
  const startYRef = useRef(0);
  const currentYRef = useRef(0);
  const isDraggingRef = useRef(false);

  const handlePointerDown = (e) => {
    // Only drag from handle or header
    if (!e.target.closest('.sheet-drag-zone')) return;
    isDraggingRef.current = true;
    startYRef.current = e.clientY;
    currentYRef.current = 0;
    sheetRef.current.style.transition = 'none';
    sheetRef.current.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!isDraggingRef.current) return;
    const deltaY = Math.max(0, e.clientY - startYRef.current);
    currentYRef.current = deltaY;
    sheetRef.current.style.transform = `translate3d(0, ${deltaY}px, 0)`;
  };

  const handlePointerUp = (e) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    sheetRef.current.releasePointerCapture(e.pointerId);
    sheetRef.current.style.transition = 'transform 320ms cubic-bezier(0.32, 0.72, 0, 1)';

    if (currentYRef.current > threshold) {
      sheetRef.current.style.transform = 'translate3d(0, 100%, 0)';
      setTimeout(onDismiss, 280);
    } else {
      sheetRef.current.style.transform = 'translate3d(0, 0, 0)';
    }
  };

  return { sheetRef, handlePointerDown, handlePointerMove, handlePointerUp };
}
```

---

## 5. Collapsible Large-Title Navigation Bar (`UINavigationBar`)

In iOS, top-level screens start with a large, prominent title that condenses as the user scrolls down, preserving vertical screen space:

* **Unscrolled State**: Large Title (32px / bold) below top status bar.
* **Scrolled State**: Bar background becomes translucent acrylic (`backdrop-filter: blur(20px)`), and title condenses to 17px centered semibold with a 1px bottom separator line.

```css
.ios-nav-header {
  position: sticky;
  top: 0;
  z-index: 500;
  width: 100%;
  padding-top: max(8px, env(safe-area-inset-top, 8px));
  transition: background-color 200ms ease, border-color 200ms ease;
}

.ios-nav-header.is-scrolled {
  background: var(--apple-glass-bg);
  backdrop-filter: var(--apple-blur);
  -webkit-backdrop-filter: var(--apple-blur);
  border-bottom: 1px solid var(--apple-glass-border);
}

.ios-nav-header-compact-title {
  opacity: 0;
  transform: translateY(4px);
  font-size: 1rem;
  font-weight: 600;
  text-align: center;
  transition: opacity 180ms ease, transform 180ms ease;
}

.ios-nav-header.is-scrolled .ios-nav-header-compact-title {
  opacity: 1;
  transform: translateY(0);
}
```

---

## 6. Hardware Back Button & Edge-Swipe Interception

One of the largest frustrations in web apps is when tapping the device's back button or swiping the screen edge exits the entire site instead of popping the current sheet or wizard step.

### Safety Interception Pattern
```javascript
import { useEffect } from 'react';

export function useModalBackIntercept(isOpen, onClose) {
  useEffect(() => {
    if (!isOpen) return;

    // Push a dummy hash so browser history catches the back action
    const currentHash = window.location.hash;
    window.history.pushState({ modalOpen: true }, '', '#sheet');

    const handlePopState = (e) => {
      // User tapped hardware back or edge-swiped
      onClose();
    };

    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (window.location.hash === '#sheet') {
        window.history.back();
      }
    };
  }, [isOpen, onClose]);
}
```

---

## 7. Responsive Navigation Checklist

Whenever building or refactoring mobile navigation in Genesis OS:

- [ ] **Touch Targets**: Every actionable item has $\ge 44\times 44\text{px}$ touch geometry.
- [ ] **Safe Areas**: All fixed bottom bars and floating docks include `env(safe-area-inset-bottom, 14px)`.
- [ ] **No Body Scroll**: Body has `overscroll-behavior: none`; scrolling happens only within dedicated view containers.
- [ ] **Stack Directionality**: Forward steps slide from right (`X: 100% -> 0%`); Back steps slide from left (`X: -24% -> 0%`).
- [ ] **Modals as Bottom Sheets**: Secondary filters and pickers open as draggable bottom sheets instead of centered desktop dialogs.
- [ ] **Input Zoom Prevention**: All `<input>`, `<select>`, and `<textarea>` elements have font-size $\ge 16\text{px}$ on mobile to prevent iOS Safari auto-zoom.
- [ ] **Haptic Feedback**: Meaningful transitions and selection toggles call `navigator.vibrate?.(10)` where supported.
- [ ] **Reduced Motion**: All slide and spring transforms respect `@media (prefers-reduced-motion: reduce)`.

