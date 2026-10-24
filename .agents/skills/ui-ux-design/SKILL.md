---
name: ui-ux-design
description: UI/UX design intelligence and design engineering standards for Genesis OS. Use whenever creating, styling, reviewing, or refactoring UI components, dashboards, landing pages, interactive tools, forms, and navigation to ensure high craft, accessibility, smooth motion, and modern SaaS aesthetics.
---

# UI/UX Pro Max — Design Intelligence & Engineering Standard

Equips the agent with senior design lead intelligence to craft production-grade, aesthetically stunning, and accessible user interfaces. Built on the tenets of **`ui-ux-pro-max`**, **Apple Human Interface Guidelines (HIG)**, and **Linear/Vercel SaaS design systems**, tailored specifically for Genesis OS.

---

## 1. Core Mission & Anti-AI Slop Mandate

Generic, uninspired "AI default" interfaces are **strictly prohibited**. Never output:
- Flat gray-on-gray boxes with raw 1px solid borders.
- Stretched horizontal cards with 70%+ empty whitespace.
- Emojis (🚀, 💡, ⚙️) used as structural navigation or action icons.
- Raw hex codes scattered arbitrarily across CSS.
- Abrupt, instant state changes (0ms transitions) or hover effects that cause layout shifts.
- Elements missing keyboard `:focus-visible` rings or screen-reader accessibility.

---

## 2. The 10 Priority Design Pillars

| Priority | Pillar | Standard | Anti-Patterns to Avoid |
|---|---|---|---|
| **1** | **Accessibility (a11y)** | WCAG 2.2 AA compliance: 4.5:1 text contrast, visible 2–3px focus rings with offset, `aria-label` for icon buttons, `aria-hidden` for decorative glyphs. | Removing outline/focus rings without an alternative, low-contrast placeholder text. |
| **2** | **Touch & Target Geometry** | Minimum 44×44px hit area on interactive controls; minimum 8px padding/gap between adjacent targets. | Tiny icon buttons without expanded hit padding, cramped links on mobile. |
| **3** | **Surface & Layered Depth** | 3-tier elevation system (`base` → `surface` → `surface-raised`). Multi-stop soft ambient drop shadows (`0 8px 24px -6px rgba(...)`) and subtle translucent borders (`rgba(255,255,255,0.08)`). | Harsh black box-shadows, completely flat unbordered surfaces in dark mode. |
| **4** | **Color & Token Discipline** | Always use semantic CSS custom properties (`var(--color-...)` or `var(--learn-...)`). Harmonious HSL/RGB tints. Pair vibrant primary accents with soft translucent badge backgrounds (`rgba(accent, 0.12)`). | Hardcoded hex codes (`#123456`) in inline styles or ad-hoc CSS files. |
| **5** | **Typography & Readability** | Fluid typography with `clamp()`. Line heights: `1.2–1.3` for headings, `1.5–1.6` for body copy. Eyebrows: `0.65–0.72rem`, `font-weight: 800`, letter-spacing `0.08–0.12em`, uppercase. | Massive font leaps, lines over 75 characters long on desktop, fonts under 12px. |
| **6** | **Layout & Density** | Responsive-first spatial rhythm based on 4px/8px increments. Side-by-side grids or split preview panes on desktop; stack gracefully on mobile viewports. | Monolithic vertical stacks leaving wide horizontal voids, content clipping, horizontal body scroll. |
| **7** | **Purposeful Motion** | Micro-interactions: `140ms` for micro-taps, `210–300ms` with custom cubic-bezier curves (`cubic-bezier(0.2, 0.75, 0.25, 1)`). Hover lifts (`translateY(-2px)` to `-3px`), active tap scaling (`scale(0.97)`), and pulsing live status dots. | One generic duration for everything, layout thrashing (animating `width`/`height`), ignoring `prefers-reduced-motion`. |
| **8** | **Forms & Controls** | Permanent visible labels, contextual helper text, inline field validation near the error, clear disabled state semantics. | Placeholder-only inputs that vanish when typing, error summaries only at the top of long forms. |
| **9** | **Icons & Visual Language** | Consistent vector icon library (`lucide-react`). Unified stroke width (1.5px or 2px), aligned to text baseline. Color-coordinated icon containers with rounded squircle pads. | Mixing outline and filled styles randomly, inconsistent icon sizing (14px next to 26px). |
| **10** | **Empty & Informational States** | High-utility empty states featuring an illustrative badge, clear explanation, and a direct primary action button. Split notification ribbons with colored left accent borders. | Plain empty whitespace saying "No data found." with no next steps. |

---

## 3. Genesis OS Design Token Palette

### Dark Mode (Primary SaaS Experience)
```css
--learn-bg:              #071321;   /* Deep canvas background */
--learn-surface:         #122238;   /* Default card & section surface */
--learn-surface-raised:  #182b41;   /* Elevated hover & active cards */
--learn-border:          rgba(148, 163, 184, 0.2);
--learn-text:            #f1f5f9;   /* High-contrast crisp white */
--learn-muted:           #9aadc2;   /* Secondary slate text */
--learn-accent:          #38bdf8;   /* Cyan primary brand glow */
--learn-accent-soft:     rgba(56, 189, 248, 0.12);
```

### Light Mode Parity
```css
--learn-bg:              #f1f5f9;   /* Soft slate canvas */
--learn-surface:         #ffffff;   /* Pure white card surface */
--learn-surface-raised:  #f8fafc;   /* Subtle tinted elevated layer */
--learn-border:          #d7e0ea;   /* Clean separator */
--learn-text:            #17263a;   /* Deep slate typography */
--learn-muted:           #61748a;   /* Balanced secondary copy */
--learn-accent:          #0879ac;   /* Rich deep cyan */
--learn-accent-soft:     rgba(8, 121, 172, 0.1);
```

---

## 4. Reusable Component Formulas

### Formula A: Connected Roadmap & Timeline Stepper
- Continuous vertical progress rail connecting glowing circular/squircle nodes.
- When active: Glowing accent gradient background (`linear-gradient(135deg, var(--learn-accent), #0284c7)`), soft drop glow (`box-shadow: 0 0 16px rgba(56, 189, 248, 0.45)`), and forward indicator chevron.
- Content includes: Step number badge, title, detailed description, and feature chips.

### Formula B: Interactive Split Showcase / Simulation
- Two-column desktop grid (`1fr : 1.15fr`).
- Left column drives active selection via user clicks or tabs.
- Right column acts as a sticky preview window with a simulated browser topbar, live pulsing status dot (`#10b981`), realistic interactive preview controls, and step navigation.

### Formula C: Informational Notice & Tip Banners
- 3px solid left accent border (Emerald `#34d399` for pedagogical advice; Cyan `#38bdf8` for privacy/security).
- Soft tinted linear gradient background blending into the card surface.
- Squircles with themed icons for instant visual category recognition.

---

## 5. Pre-Delivery Quality Checklist

Before finalizing any UI screen or component, review:
1. [ ] **Color Contrast**: Does all text meet WCAG 4.5:1 against its background in both Dark and Light themes?
2. [ ] **Touch Targets**: Are all buttons, tabs, and links at least 44×44px with adequate padding?
3. [ ] **Focus Rings**: Does every interactive element have a distinct, accessible `:focus-visible` state?
4. [ ] **No Raw Hex**: Are all colors and borders referencing semantic design tokens?
5. [ ] **Micro-Interactions**: Do cards and buttons have smooth hover lifts and active press states?
6. [ ] **Sound Integration**: Are meaningful user interactions wired with `useSound` (`playClick`, `playNavigate`) where appropriate?
7. [ ] **Mobile Responsiveness**: Does the layout gracefully reflow without horizontal scrolling down to 320px width?
8. [ ] **Icon Discipline**: Are icons imported consistently from `lucide-react` with matching stroke width?
9. [ ] **Reduced Motion**: Are animations safely guarded or bypassed under `@media (prefers-reduced-motion: reduce)`?
10. [ ] **Build Verification**: Does `npm run build` compile cleanly without bundle or syntax warnings?
