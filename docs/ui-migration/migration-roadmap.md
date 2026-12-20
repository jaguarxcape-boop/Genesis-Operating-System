# Incremental Migration Roadmap — Genesis OS Frontend

> **Execution Rule**: Migrate incrementally in small, independently verifiable stages. Preserve all business logic, API integrations, Zustand stores, and routes. **Never delete existing CSS until its replacement is verified in browser & build.**

---

## Migration Checklist

- [x] **Stage 0: Baseline & Tooling Prep** (Vite 8 `esbuild` conflict removed; live browser screenshots pending Chrome DevTools availability)
- [x] **Stage 1: Design System & Tailwind v4 Foundation**
  - [x] Installed `tailwindcss`, `@tailwindcss/vite`, `clsx`, `tailwind-merge`, `class-variance-authority`, and core `@radix-ui/*` primitives.
  - [x] Created `src/styles/tokens.css`, `src/styles/tailwind.css`, and `src/lib/utils.js`; layered `*` reset in `src/index.css`.
  - [x] Verified `eslint` (0 errors on touched files) and `npm run build` (all integrity checks passed).
- [x] **Stage 2: Motion, Sound & Gesture Foundations**
  - [x] Wrapped `App.jsx` in `<MotionConfig reducedMotion="user">`.
  - [x] Created `src/motion/tokens.js` and `src/motion/presets.js`.
  - [x] Upgraded `src/utils/soundEngine.js` & `src/hooks/useSound.js` with category preferences (`ui`, `feedback`, `notifications`, `learning`), `notify` cue, and autoplay-safe lazy unlock.
  - [x] Created Motion-powered, swipe-to-dismiss `<BottomSheet />` in `src/components/ui/BottomSheet.jsx`.
  - [x] Verified `eslint` (0 errors) and `npm run build` (all integrity checks passed).
- [x] **Stage 3: Core UI Component Ecosystem (`src/components/ui/`)**
  - [x] Built Genesis OS-themed Radix/Tailwind primitives in `src/components/ui/`: `Button`, `Input`, `Textarea`, `Select`, `Card`, `Dialog`, `BottomSheet`, `DropdownMenu`, `Tooltip`, `Table`, `Badge`, `Tabs`, `Switch`, `Skeleton`, `EmptyState`, `PageHeader`, `variants.js`, `index.js`.
  - [x] Upgraded `PremiumNotificationProvider` to accessible Radix `Dialog` confirmations, swipe-to-dismiss toasts, and `soundEngine` cues. (Note: `sweetalert2` removal deferred to Stage 7 when `AdminAttendanceMonitor` is migrated.)
  - [x] Verified `eslint src/components/ui` (0 errors, 0 warnings) and `npm run build`.
- [x] **Stage 4: App Shell & Navigation (`Layout`, `Navbar`, `Sidebar`, `MobileNav`, `SoundControlPopover`, `NotFound`, `UnknownSchool`)**
  - [x] Added global `SoundControlPopover` (mute, volume slider, category switches) and accessible theme/logout controls in `Navbar.jsx`.
  - [x] Unified `MobileNav.jsx` with Motion `layoutId="mobile-nav-indicator"` across all roles, safe-area padding, and `useSound`.
  - [x] Added `AnimatePresence` route transitions (`pageTransition`) and Escape-key drawer closing in `Layout.jsx`; polished `Sidebar.jsx` close button and footer icon.
  - [x] Migrated `NotFound.jsx`, `UnknownSchool.jsx`, `Login.jsx`, and `VerifyGuardianEmail.jsx` to unified tokens + Tailwind + `Card` + `Button` + `Input` + Motion presets. (Note: `Dashboard.jsx` is a pure role-redirector.)
- [x] **Stage 5: Student Portal Migration**
  - [x] Migrated all 9 Student Portal pages: `StudentDashboard.jsx`, `StudentProfile.jsx`, `StudentRemarks.jsx`, `StudentSubjects.jsx`, `StudentResults.jsx`, `StudentAttendance.jsx`, `StudentAnalytics.jsx`, `StudentReportCard.jsx` (shell/controls), and `WardFinanceDashboard.jsx` to Tailwind + `ui/*` primitives + Motion + Radix `Dialog`/`Tabs` + `notify()`.
- [x] **Stage 6: Staff & Teacher Workspace Migration**
  - [x] Migrated `UniversalWorkspaceDashboard.jsx` (shell/states), `StaffAssignments.jsx`, `StaffAuditLog.jsx`, `StaffClassOverview.jsx`, `StaffAssignmentAnalytics.jsx`, `AcademicOversightDashboard.jsx`, `AcademicGradingOverview.jsx`, `AssignmentDeficitMonitor.jsx`, `StaffProfile.jsx`, `AdmissionsManagement.jsx`, `StaffRemarks.jsx`, `StaffMockExamManager.jsx`, `AttendanceRegister.jsx`, `MyPayslips.jsx`, `StaffGradeEntry.jsx`, and `DailyAssessmentManager.jsx` to Tailwind + `ui/*` primitives + Motion + Radix `Dialog`/`Tabs` + `useSound`.
  - [x] `LessonPlanner.jsx` & `CurriculumSelector.jsx` intentionally preserve their specialized print/PDF stylesheet (`LessonPlanner.css`) shared with public lesson plans.
- [ ] **Stage 7: Admin, Finance & CRM Migration**
  - [x] Removed **all** remaining `sweetalert2` usages across `StaffGradeEntry.jsx`, `AdminDashboard.jsx`, `AdminAttendanceMonitor.jsx`, and `AmbassadorApplication.jsx` (replaced with `usePremiumNotification` `notify()`/`confirm()` + `useSound`).
  - [x] Migrated all Ambassador Portal pages (`AmbassadorDashboard.jsx`, `AmbassadorLeads.jsx`, `AmbassadorWallet.jsx`, `AmbassadorProfile.jsx`) to Tailwind + `ui/*` primitives + Motion.
  - [x] Migrated `SalesProfile.jsx`, `SalesStatusStates.jsx`, and `AdminSecurityLogs.jsx` to Tailwind + `ui/*` primitives + Motion.
  - [ ] Remaining large Admin/Finance/Sales views: `PeopleManager` (`PersonDetailDrawer`), `AcademicsManager`, `TimetableAdminContainer`, `SetupWizard`, `FinanceHub`, `SalesDashboard`, `CampaignList`/`CampaignDetail`.
- [ ] **Stage 8: Marketing, Public & AI Coach (`Learn`) Alignment**
  - [x] Modernized `PublicLessonPlanner.jsx` (sticky translucent header, `SoundControlPopover`, `Button`, `fadeSlideUp` motion, Lucide footer icon).
  - [x] Enhanced `LearnWorkspace.jsx` with `<AnimatePresence mode="wait">` `pageTransition` route transitions and `SoundControlPopover`.
  - [x] Enhanced `LearnerPractice.jsx` with `useSound` cues (`playSelect`, `playAnswerFeedback`, `playClick`, `playSuccess`) and Motion transitions (`fadeSlideUp`, `scaleFade`).
  - [x] Migrated all `QuestionGenerator/` components (`PublicQuestionGenerator.jsx`, `QuestionProgressNav.jsx`, `QuestionGeneratorLanding.jsx`, `QuickStartBanner.jsx`, `GenerationDialog.jsx`, `QuestionActionBar.jsx`, `PreGenerationReviewStep.jsx`, `QuestionOptionsStep.jsx`, `QuestionReviewStep.jsx`, `QuestionHistory.jsx`, `SingleIndicatorDrilldown.jsx`, `MockCurriculumPicker.jsx`) to Tailwind + `ui/*` primitives + Motion.
  - [x] Migrated all `Public/LessonPlans/` pages (`LessonPlansLanding.jsx`, `CurriculumLessonPlans.jsx`, `IndicatorLessonPlan.jsx`, `EditorialPolicy.jsx`, `CurriculumTrustNotice.jsx`) to Tailwind + `ui/*` primitives + Motion (zero remaining `LessonPlansLanding.css` imports).
  - [ ] Align `QuestionProjection` and `CurriculumSearchEngine` (optional follow-up).
- [ ] **Stage 9: Legacy CSS & Dead Code Retirement**
  - Remove `sixty-thirty-ten.css`, `SixtyThirtyTenDemo`, `neu.css`, and migrated page `.css` files after verifying zero remaining imports.
  - Final production bundle, accessibility, and responsive audit.

---

## Per-Component Migration Template (Required Before Each Component Edit)

1. **Existing Implementation**: File path, line count, props/state/API hooks.
2. **Existing CSS Dependencies**: Imported `.css` files and global classes used.
3. **Proposed Component Architecture**: `ui/*` primitives + sub-component decomposition.
4. **Proposed Styling**: Tailwind classes + `tokens.css` variables.
5. **Motion / Gesture / Sound**: Exact preset from `src/motion/presets.js`, gesture behavior, `useSound` cue.
6. **Responsive & Testing**: Mobile/tablet/desktop layout behavior + verification checklist.
