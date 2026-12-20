# Route Inventory — Genesis OS Frontend

All routes are defined across three routing surfaces:
1. **Marketing & Public Routes** (`src/App.jsx` when `isMarketingSite` is true)
2. **AI Coach / Learn Workspace** (`src/pages/Learn/learnRoutes.js` when `isLearnApp` is true)
3. **Tenant Portal Router** (`src/routes/index.jsx` + `src/routes/paths.js` + `src/routes/routeManifest.js`)

---

## 1. Public, Auth & Marketing Routes

| Route | Component | Access | Notes |
|---|---|---|---|
| `/` | `LandingPage` (Marketing) / Redirect to `/dashboard` (Portal) | Public | Hostname-branched in `App.jsx` |
| `/login` | `Login` | Public | Custom `user@subdomain` handle |
| `/verify-guardian-email` | `VerifyGuardianEmail` | Public | Guardian email verification |
| `/plan`, `/lesson-planner` | `PublicLessonPlanner` | Public | Free NaCCA lesson planner |
| `/lesson-plans` | `LessonPlansLanding` | Public | SEO curriculum index |
| `/lesson-plans/:level/:subject` | `CurriculumLessonPlans` | Public | Subject curriculum list |
| `/lesson-plans/:level/:subject/:indicatorCode` | `IndicatorLessonPlan` | Public | Indicator detail page |
| `/lesson-plans/editorial-policy` | `EditorialPolicy` | Public | Editorial policy |
| `/privacy` | `PrivacyPolicy` | Public | Privacy policy |
| `/legal/*` | `LegalDocumentPage` | Public | Legal markdown viewer |
| `/ambassador/apply` | `AmbassadorApplication` | Public | Ambassador onboarding form |
| `/admin/diagnostics/voice-tts-stream` | `TtsStreamingDiagnostic` | Flag-gated | `VITE_ENABLE_TTS_STREAMING_DIAGNOSTIC` |

---

## 2. AI Coach (`learn.*` Subdomain) Routes

| Route | ID | Component |
|---|---|---|
| `/` | `home` | `LearnWorkspace` (Learner / Teacher path selector) |
| `/homepage` | `homepage` | Redirects to `/` |
| `/create` (legacy `/plan`) | `create` | `LearnWorkspace` (Material creation) |
| `/assessment` | `assessment` | `LearnWorkspace` (Assessment tools) |
| `/learning` | `learning` | `LearnWorkspace` (Learning tools) |
| `/guide` | `guide` | `LearnWorkspace` (How it works) |
| `/materials` | `materials` | `LearnWorkspace` (Saved materials) |
| `/team` | `team` | `LearnWorkspace` (Meet the team) |
| `/privacy` | `privacy` | `LearnWorkspace` (Privacy policy) |
| `/blog`, `/blog/:slug` | `blog`, `blog_post` | `BlogList` / `BlogDetail` |
| `/practice` | `practice` | `LearnerPractice` |
| `/ai-coach` | `ai-coach` | `PublicQuestionGenerator` / WAEC generator |

---

## 3. Common Authenticated Routes (Inside `Layout`)

| Route | Component | Guard |
|---|---|---|
| `/dashboard` | `Dashboard` | `ProtectedRoute` (role redirector) |
| `/support/faq` | `FAQPage` | `ProtectedRoute` |
| `/sixty-thirty-ten` | `SixtyThirtyTenDemo` | `ProtectedRoute` (design demo) |

---

## 4. Student Portal Routes (`requiredRole="STUDENT"`)

| Route | Component |
|---|---|
| `/student/dashboard` | `StudentDashboard` |
| `/student/subjects` | `StudentSubjects` |
| `/student/results` | `StudentResults` |
| `/student/attendance` | `StudentAttendance` |
| `/student/remarks` | `StudentRemarks` |
| `/student/profile` | `StudentProfile` |
| `/student/analytics` | `StudentAnalytics` |
| `/student/report-card/active` | `StudentReportCard` |
| `/student/report-card/:termId` | `StudentReportCard` |
| `/student/finance` | `WardFinanceDashboard` |

---

## 5. Staff & Teacher Routes (`requiredRole="STAFF"`)

| Route | Component |
|---|---|
| `/staff/dashboard` | `StaffDashboard` |
| `/staff/assignments` | `StaffAssignments` |
| `/staff/grades/:assignmentId` | `StaffGradeEntry` |
| `/staff/grades/form/:formId` | `StaffGradeEntry` |
| `/staff/attendance/:formId` | `AttendanceRegister` |
| `/staff/remarks/:formId?` | `StaffRemarks` |
| `/staff/class-overview/:faId` | `StaffClassOverview` |
| `/staff/analytics/:assignmentId` | `StaffAssignmentAnalytics` |
| `/staff/profile` | `StaffProfile` |
| `/staff/audit-log` | `StaffAuditLog` |
| `/staff/oversight-dashboard` | `AcademicOversightDashboard` |
| `/staff/admissions-hub` | `AdmissionsManagement` |
| `/staff/grading-monitor` | `AcademicGradingOverview` |
| `/staff/assignment-deficits` | `AssignmentDeficitMonitor` |
| `/staff/mock-exams` | `StaffMockExamManager` |
| `/staff/lesson-planner` | `LessonPlanner` |
| `/staff/ai-coach` | `AICoach` |
| `/staff/my-employment/payslips` | `MyPayslips` |

---

## 6. Sales & Ambassador Routes

### Sales (`requiredRole={["SALES", "ADMIN"]}`)
- `/sales/dashboard` → `SalesDashboard`
- `/sales/profile` → `SalesProfile`
- `/sales/campaigns` → `SalesCampaignList`
- `/sales/campaigns/:id` → `SalesCampaignDetail`

### Ambassador (`requiredRole="AMBASSADOR"`)
- `/ambassador` → Redirect to `/ambassador/dashboard`
- `/ambassador/dashboard` → `AmbassadorDashboard`
- `/ambassador/leads` → `AmbassadorLeads`
- `/ambassador/wallet` → `AmbassadorWallet`
- `/ambassador/profile` → `AmbassadorProfile`

---

## 7. Admin & Delegated Management Routes (`ADMIN_CAPABILITIES` + `SetupGuard`)

### Core Administration
- `/admin/setup` → `SetupWizardPage` (bypasses `Layout`/`SetupGuard`)
- `/admin/dashboard` → `AdminDashboard`
- `/admin/people/*` → `PeopleManager`
- `/admin/roles`, `/admin/permissions` → `AdminRoles`, `AdminPermissions`
- `/admin/departments`, `/admin/academics/*` → `DepartmentManager`, `AcademicsManager`
- `/admin/academic-records`, `/admin/grading-settings` → `AcademicCrudHub`, `AdminGradingSettings`
- `/admin/report-card-templates` → `ReportCardTemplateGallery`
- `/admin/assignments`, `/admin/timetables` → `AssignmentManager`, `TimetableAdminContainer`
- `/admin/enrollments`, `/admin/disciplinary`, `/admin/mock-exams` → `AdminEnrollments`, `DisciplinaryManager`, `MockExamManager`
- `/admin/clearance`, `/admin/end-cycle` → `ResultsClearance`, `EndCycleDashboard`
- `/admin/attendance-review`, `/admin/attendance-messages` → `AdminAttendanceMonitor`, `AdminAttendanceConfig`
- `/admin/communications`, `/admin/security-logs` → `CommunicationsHub`, `AdminSecurityLogs`
- `/admin/profile`, `/admin/institutional-profile` → `AdminProfile`, `InstitutionalProfile`
- `/admin/archives`, `/admin/archives/:yearId` → `AdminArchives`
- `/admin/billing` → `SubscriptionDashboard`

### Finance, Accounting, Cash & Online Payments
- `/admin/finance/hub` → `FinanceHub`
- `/admin/finance/settings` → `FinanceSettings`
- `/admin/finance/student-finance`, `/admin/finance/student-ledger/:admissionNumber` → `StudentFinanceList`, `StudentLedger`
- `/admin/finance/fee-categories`, `/admin/finance/fee-structures`, `/admin/finance/charges` → `FeeCategoryManager`, `FeeStructureManager`, `StudentCharges`
- `/admin/finance/payments`, `/admin/finance/disputes` → `PaymentPortal`, `DisputeSettlement`
- `/admin/finance/cashier`, `/admin/finance/cashier/history` → `CashierOperations`, `SessionHistory`
- `/admin/finance/adjustments`, `/admin/finance/adjustments/create`, `/admin/finance/adjustments/queue` → `AdjustmentList`, `CreateAdjustment`, `ApprovalQueue`
- `/admin/finance/chart-of-accounts`, `/admin/finance/journals`, `/admin/finance/accounting-periods`, `/admin/finance/general-ledger` → `ChartOfAccounts`, `JournalManager`, `AccountingPeriods`, `GeneralLedger`
- `/admin/finance/posting-rules`, `/admin/finance/financial-events`, `/admin/finance/fiscal-calendar` → `PostingRuleList`, `FinancialEventsList`, `FiscalCalendarList`
- `/admin/finance/reports`, `/admin/finance/reports/{trial-balance,income-statement,balance-sheet,cash-flow,account-schedules}` → `FinanceReports`, `TrialBalance`, `IncomeStatement`, `BalanceSheet`, `CashFlowStatement`, `AccountSchedules`
- `/admin/finance/cash/{accounts,statements,reconciliation,position}` → `BankAccounts`, `BankStatements`, `ReconciliationDashboard`, `CashPosition`
- `/admin/finance/online/{gateways,transactions,webhooks,settlements}` → `GatewayConfiguration`, `OnlineTransactions`, `WebhookLogs`, `SettlementReports`
- `/admin/inventory/stock` → `StockDashboard`
