# Neumorphic App-Style Redesign - TODO

## Phase 1: Neumorphic Design System Foundation
- [x] Add neumorphic design tokens to `PortalFrontEnd/src/styles/variables.css`

## Phase 2: Neumorphic Component Primitives
- [x] Create `PortalFrontEnd/src/css/neu.css` with `.neu-card`, `.neu-button`, `.neu-icon-btn`, etc.

## Phase 3: App-Shell Refinements
- [x] Update `PortalFrontEnd/src/components/Layout/Sidebar.css` - neumorphic sidebar & nav
- [x] Update `PortalFrontEnd/src/components/Layout/Layout.css` - app-shell density
- [x] Update `PortalFrontEnd/src/components/Layout/MobileNav.css` - neumorphic bottom tabs

## Phase 4: Student Dashboard App-ification
- [x] Update `PortalFrontEnd/src/pages/Student/StudentDashboard.css` - app-style dashboard

## Phase 5: Student Sub-Pages Consistency
- [x] `PortalFrontEnd/src/pages/Student/StudentProfile.css` - neumorphic profile cards & data rows
- [x] `PortalFrontEnd/src/pages/Student/Finance/WardFinanceDashboard.css` - neumorphic KPIs, tabs, tables
- [x] `PortalFrontEnd/src/pages/Student/StudentReportCard.css` - neumorphic screen chrome (action bar, buttons, term switcher)
- [x] `PortalFrontEnd/src/components/Finance/StudentFinancialCard.css` - neumorphic financial card, balances, status chips
- [x] `StandardClassicReportCard.css` - intentionally skipped (classic printable A4 template, not app UI)

## Phase 6: Global Imports & Verification
- [x] Import `neu.css` in `PortalFrontEnd/src/main.jsx`
- [x] Run dev server and verify styling
