# Component Inventory — Genesis OS Frontend

## 1. Distribution Overview

| Domain / Directory | JSX Files | CSS Files | Notable Monoliths (>500 lines) |
|---|---|---|---|
| `src/components/Layout` | 6 | 6 | `Sidebar.jsx` (650) |
| `src/components/Common` | 10 | 7 | — |
| `src/components/SixtyThirtyTen` | 6 | 0 | Experimental 60-30-10 primitives |
| `src/components/Dashboard/Widgets` | 6 | 0 | `TimetableWidget.jsx` (400) |
| `src/components/Admin` | 21 | 19 | `PersonDetailDrawer.jsx` (1,873), `SetupWizard.jsx` (1,142), `RegistrationModal.jsx` (1,017), `BatchOnboardingModal.jsx` (964) |
| `src/components/SmartCapture` | 1 | 1 | `SmartCaptureModal.jsx` (352) |
| `src/pages/Admin` | 96 | 89 | `AcademicCrudHub.jsx` (708), Finance/Accounting/MockExam suites |
| `src/pages/Staff` | 54 | 49 | `CurriculumSelector.jsx` (2,911), `DailyAssessmentManager.jsx` (1,723), `AttendanceRegister.jsx` (979) |
| `src/pages/Learn` | 42 | 12 | `LearnerPractice.jsx` (1,921), `LearnWorkspace.jsx` (1,516), `InteractiveVoiceTutor.jsx` (1,428), `CurriculumSearchEngine.jsx` (832) |
| `src/pages/Marketing` | 18 | 18 | `PricingSection.jsx` (303) |
| `src/pages/Sales` | 15 | 5 | `LeadDetailPane.jsx` (622), `CampaignDetail.jsx` (568) |
| `src/pages/AICoach` | 10 | 3 | `QuestionLibrary.jsx` (639), `ApprovalDashboard.jsx` (531) |
| `src/pages/Student` | 10 | 18 | `WardFinanceDashboard.jsx` (666), `StudentAnalytics.jsx` (599), `StudentDashboard.jsx` (524) |
| `src/pages/Finance` | 7 | 1 | Cashier operations |
| `src/pages/Public` | 6 | 2 | Public lesson planner & SEO pages |
| `src/pages/Ambassador` | 5 | 4 | `AmbassadorApplication.jsx` (417) |
| `src/pages/Common` | 4 | 5 | `FAQPage.jsx` (534) |
| `src/pages/Auth` | 2 | 1 | `Login.jsx` (467) |
| `src/pages/Mobile` | 1 | 2 | `MobileIncompleteGradesMonitor.jsx` (250) |

---

## 2. Shared Layout & Navigation Components

| Component | Path | Purpose & Current State |
|---|---|---|
| `Layout` | `src/components/Layout/Layout.jsx` | App shell with `Sidebar`, `Navbar`, `MobileNav`, `StatusShield`. Logs security handshake on render. |
| `Navbar` | `src/components/Layout/Navbar.jsx` | Top bar with custom 3-span hamburger, `Breadcrumbs`, theme toggle (missing `aria-label`), user/plan badges, logout. |
| `Sidebar` | `src/components/Layout/Sidebar.jsx` (650 lines) | Role-switched nav (`StudentNav`, `StaffNav`, `AdminNav`, `SalesNav`, `AmbassadorNav`), collapsible sections, `ADMIN_ROUTE_MANIFEST`. |
| `MobileNav` | `src/components/Layout/MobileNav.jsx` | Fixed bottom bar. Uses Framer Motion `layoutId="student-tab-indicator"` for Student/Ambassador; plain `NavLink`s for Staff/Admin. |
| `Breadcrumbs` | `src/components/Layout/Breadcrumbs.jsx` | Route breadcrumb trail; wrapped in a clickable `div` on mobile in `Navbar.jsx`. |
| `ProtectedRoute` | `src/components/Layout/ProtectedRoute.jsx` | Role & permission route guard. |
| `SetupGuard` | `src/components/Layout/SetupGuard.jsx` | Redirects unconfigured schools to setup wizard. |

---

## 3. Shared UI Primitives (`src/components/Common/` & `SixtyThirtyTen/`)

| Component | Status / Gaps |
|---|---|
| `PremiumButton` (`src/components/Common/PremiumButton.jsx`) | Wraps `motion.button` (`whileTap: 0.96`, `whileHover: 1.02`). No `useSound`, no `useReducedMotion`, custom CSS variants (`primary`, `ghost`, etc.). |
| `PremiumModal` (`src/components/Common/PremiumModal.jsx`) | Portal + `AnimatePresence` + `GlassCard`. **Missing:** `role="dialog"`, `aria-modal="true"`, Escape-key close, focus trap, close button `aria-label`. |
| `GlassCard` (`src/components/Common/GlassCard.jsx`) | `motion.div` with 0.8s entrance (`y: 30`) and `y: -8` hover lift. Too slow/heavy for dense tables/forms. |
| `Pagination` (`src/components/Common/Pagination.jsx`) | Custom pagination bar. |
| `OtpInput` (`src/components/Common/OtpInput.jsx`) | Custom OTP input boxes. |
| `InfoTooltip` (`src/components/Common/InfoTooltip.jsx`) | Custom tooltip (not Radix/floating-ui). |
| `GenesisLoader`, `AILoadingProgress`, `AIRotatingPulseLoader` | Multiple bespoke loading spinners/bars; no unified `Skeleton` system. |
| `AccessRestrictedCard`, `StatusShield` | Permission & leave status gates. |
| `SixtyThirtyTen/*` (`AccentButton`, `Card`, `DashboardShell`, `Highlight`, `MetricCard`, `StatBadge`) | Parallel experimental design system used only in `SixtyThirtyTenDemo.jsx`. |
| `PremiumNotificationProvider` (`src/context/PremiumNotificationProvider.jsx`) | Custom toast stack + `confirm()` modal. Coexists with `sweetalert2` in 4 files. |

---

## 4. Custom Hooks (`src/hooks/`)

- `useAuth.js`: Auth store wrapper.
- `useSound.js`: React hook wrapping `soundEngine.js` (used in 17 files).
- `useBottomSheetGesture.js`: Pointer-tracked swipe-to-dismiss bottom sheet with velocity detection.
- `useDragScroll.js`: Horizontal drag-to-scroll helper.
- `useMediaQuery.js`: Media query hook.
- `useModalBackIntercept.js`: Hardware/browser back button modal dismissal.
- `useFinanceSettings.js`, `useTitle.js`.
