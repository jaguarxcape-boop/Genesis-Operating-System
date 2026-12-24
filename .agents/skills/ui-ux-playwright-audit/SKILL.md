---
name: ui-ux-playwright-audit
description: Rigorous browser-driven UI/UX audit protocol using Playwright MCP. Combines Web Interface Guidelines, Nielsen's usability heuristics, live DOM geometry probes, multi-viewport responsiveness sweeps, and unhappy-path friction testing to catch where real users get stuck before release. Use whenever asked to audit, test, or review live frontend pages, flows, responsiveness, or usability with Playwright.
---

# UI/UX Playwright Audit — Zero-Loophole Live Browser Protocol

This skill turns Playwright MCP from a superficial "happy-path screenshotter" into a systematic **user-friction detector**. Every audit MUST combine **live interaction**, **DOM geometry measurement**, **unhappy-path testing**, and **cognitive walkthrough** across viewports.

Pair this skill with:
- `ui-ux-design` (visual craft, tokens, typography, motion, states)
- `make-responsive` (breakpoint rules, touch geometry, iOS auto-zoom)
- `a11y-debugging` (WCAG contrast, ARIA, keyboard focus)

---

## 1. Non-Negotiable Rules

1. **No Happy-Path-Only Audits:** You MUST test invalid inputs, empty states, back/refresh, keyboard-only navigation, and small viewports.
2. **No Screenshot-Only Guessing:** Screenshots miss invisible `z-index` traps, `<16px` input zoom triggers, `1–4px` overflow, and unlabelled icon buttons. Always run the **DOM Geometry Probe** via `browser_evaluate`.
3. **Evidence-Only Findings:** Never write vague feedback like *"spacing feels tight"* or *"looks good"*. Every finding MUST cite:
   - **Severity** (`Blocker` | `High` | `Medium` | `Polish`)
   - **Viewport & Route/Step**
   - **Measured Evidence** (selector, pixel measurement, console/network error, or screenshot)
   - **How a User Gets Stuck** (exact friction / dead-end)
   - **Concrete Fix** (exact CSS/component behavior change)

---

## 2. Step-by-Step Audit Workflow

### Phase 1: Viewport Matrix
Audit every key screen and interactive step across these **4 viewports** using `browser_resize`:
1. **Mobile:** `375 × 812` (iPhone SE/mini class — catches overflow, tiny touch targets, sticky-bar collisions)
2. **Tablet:** `768 × 1024` (catches awkward mid-breakpoint grids and sidebar/drawer transitions)
3. **Short Laptop:** `1280 × 720` (catches above-the-fold CTA clipping and sticky footer overlap)
4. **Desktop:** `1440 × 900` (catches excessive line lengths `>75ch`, stretched cards, and empty voids)

### Phase 2: Live DOM & Geometry Probe (`browser_evaluate`)
Run this probe on **every major screen/step** (at minimum on Mobile `375×812` and Desktop `1440×900`):

```js
(() => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const isVisible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return s.display !== 'none' && s.visibility !== 'hidden' && parseFloat(s.opacity) > 0 && r.width > 0 && r.height > 0;
  };

  // 1. Horizontal overflow
  const horizontalOverflowPx = Math.round(document.documentElement.scrollWidth - vw);

  // 2. Touch targets < 44x44px
  const smallTargets = [];
  document.querySelectorAll('a, button, input, select, textarea, [role="button"], [tabindex]').forEach((el) => {
    if (!isVisible(el)) return;
    const r = el.getBoundingClientRect();
    if (r.width < 44 || r.height < 44) {
      smallTargets.push({
        tag: el.tagName.toLowerCase(),
        text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40),
        w: Math.round(r.width),
        h: Math.round(r.height),
      });
    }
  });

  // 3. Inputs < 16px (triggers iOS Safari auto-zoom)
  const iosZoomInputs = [];
  document.querySelectorAll('input, select, textarea').forEach((el) => {
    if (!isVisible(el)) return;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < 16) {
      iosZoomInputs.push({
        tag: el.tagName.toLowerCase(),
        type: el.type || '',
        placeholder: (el.placeholder || '').slice(0, 30),
        fontSizePx: fs,
      });
    }
  });

  // 4. Click-blocking / z-index overlap on visible buttons
  const coveredButtons = [];
  document.querySelectorAll('button, [role="button"], a[href]').forEach((el) => {
    if (!isVisible(el)) return;
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > vh || r.left < 0 || r.right > vw) return;
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const topEl = document.elementFromPoint(cx, cy);
    if (topEl && topEl !== el && !el.contains(topEl)) {
      coveredButtons.push({
        target: (el.innerText || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 40),
        coveredBy: topEl.tagName.toLowerCase() + (topEl.className ? '.' + String(topEl.className).split(' ').slice(0, 2).join('.') : ''),
      });
    }
  });

  // 5. Unlabelled interactive icon buttons
  const unlabelledControls = [];
  document.querySelectorAll('button, [role="button"], a').forEach((el) => {
    if (!isVisible(el)) return;
    const label = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || '').trim();
    if (!label) {
      unlabelledControls.push({ tag: el.tagName.toLowerCase(), className: String(el.className || '').slice(0, 50) });
    }
  });

  // 6. Broken images
  const brokenImages = Array.from(document.querySelectorAll('img'))
    .filter((img) => img.complete && img.naturalWidth === 0)
    .map((img) => img.src);

  return {
    viewport: `${vw}x${vh}`,
    horizontalOverflowPx,
    smallTargetsCount: smallTargets.length,
    smallTargets: smallTargets.slice(0, 10),
    iosZoomInputs,
    coveredButtons,
    unlabelledControlsCount: unlabelledControls.length,
    unlabelledControls: unlabelledControls.slice(0, 10),
    brokenImages,
  };
})()
```

Also inspect:
- `browser_console_messages` for uncaught errors, React warnings, or hydration mismatches.
- `browser_network_requests` for failed (`4xx`/`5xx`) or hanging requests.

---

### Phase 3: Unhappy-Path & "Where Users Get Stuck" Stress Tests

Actively try to break the flow like a confused first-time user:

1. **Empty / Invalid Input:** Submit forms blank, with spaces only, or with invalid values.
   - *Check:* Is there an inline error right next to the field? Does focus move to it? Can the user understand how to fix it without scrolling?
2. **Search / Filter Dead-Ends:** Type a query that returns 0 results.
   - *Check:* Is there a clear fallback action ("Continue anyway", "Clear filter", or next step), or is the user stranded?
3. **Disabled / Locked States:** Hover/click disabled buttons.
   - *Check:* Is it obvious *why* the button is disabled and what unlocks it?
4. **Mid-Flow Back & Reload:** Press browser Back or reload halfway through a multi-step flow.
   - *Check:* Does state recover gracefully or dump the user onto a broken/blank screen?
5. **Long Text & Edge Content:** Check how cards, headers, and pills behave with long titles, multi-line descriptions, or math/code snippets.
   - *Check:* Any text truncation hiding critical info, overlapping badges, or clipped containers?
6. **Keyboard-Only Navigation:** Navigate using `Tab`, `Shift+Tab`, `Enter`, `Space`, and `Escape`.
   - *Check:* Visible `:focus-visible` ring on every control? Can modals/drawers be closed with `Escape`? Are there any focus traps?

---

### Phase 4: 2-Second Cognitive & Heuristic Walkthrough

At every screen, evaluate against **Nielsen's Usability Heuristics**:
- **2-Second Primary Action Test:** Can a first-time user (or target age group, e.g., a 9-year-old learner) immediately spot what to click next without reading paragraphs?
- **Visibility of System Status:** During async actions (AI generation, saving, loading), is there immediate feedback (skeleton, progress bar, spinner, disabled-with-label) so users don't double-click?
- **Visual Hierarchy & Competing Noise:** Are secondary badges/buttons competing visually with the primary CTA? Is excessive scrolling hiding the action button?
- **Error Prevention & Recovery:** Are destructive actions guarded? Can users undo or edit choices easily?
- **Micro-interaction & Layout Stability:** Do hover/active states cause layout shift (CLS)? Are transitions smooth and responsive?

---

## 3. Output Format

Present the audit in this exact structure:

1. **Executive Summary:** Overall readiness score/verdict + top 3 blockers where users would get stuck.
2. **Viewport & Probe Matrix:** Table of tested routes/steps × viewports showing overflow px, small touch targets, iOS zoom inputs, covered buttons, console/network errors.
3. **Prioritized Findings** (ordered `Blocker` → `High` → `Medium` → `Polish`):
   - **[Severity] Short Title**
   - **Where:** Route/Step + Viewport(s) + Selector
   - **Evidence:** Measured DOM output / console error / screenshot observation
   - **User Impact:** Exact point where a user gets confused or stuck
   - **Recommended Fix:** Specific UI/CSS/interaction change
4. **Verified Working:** Briefly list flows/states that passed all checks.
