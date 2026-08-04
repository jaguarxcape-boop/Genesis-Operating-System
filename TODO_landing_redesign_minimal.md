# TODO — Minimalistic & Humanized Landing Page Redesign

## Goal
Redesign the Genesis OS marketing landing page into a warm, human, minimal aesthetic — removing all "AI" neon/glassmorphism colors (cyan, glowing emerald, dark cyber gradients) while preserving all content, functionality (lead form, WhatsApp, modals, responsive nav), and the Ghanaian brand identity.

## Design Direction
- Warm, light, editorial feel (trusted education brand).
- Warm cream/off-white background, deep warm-ink text.
- Kente gold + warm clay/terracotta accents. No neutrals that feel cold.
- Flat, straight-on product mockup (no 3D tilt, no floating neon chips, no CSS portrait face/hair).
- Serif display headings + clean sans body.
- Soft natural shadows, thin warm borders, generous whitespace.

## Steps
1. [x] Analyze existing landing page (LandingPage.jsx + LandingPage.css) and routes.
2. [x] Confirm plan with user ("minimalistic and humanized").
3. [x] Rewrite `PortalFrontEnd/src/pages/Marketing/LandingPage.css` to the warm/minimal design system.
4. [x] Refactor `PortalFrontEnd/src/pages/Marketing/LandingPage.jsx` to remove decorative wrappers (3D tilt, float-ui chips, portrait face/hair spans) while keeping all content & handlers.
5. [x] Verify with Vite dev server (`npm run dev` in PortalFrontEnd) that the landing page renders at `/`.
6. [x] Confirm responsive breakpoints (mobile/tablet mockup collapse, nav).

## Files
- `PortalFrontEnd/src/pages/Marketing/LandingPage.jsx`
- `PortalFrontEnd/src/pages/Marketing/LandingPage.css`
