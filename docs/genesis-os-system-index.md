# Genesis OS — Comprehensive System Index & Audit Report
**Version**: 1.0  
**Audit Date**: 2026-07-04  
**Auditor**: AI Systems Auditor (Full-Stack)

---

## PHASE 1 — STRUCTURAL INVENTORY

### 1.1 Backend (Django) — App Registry

| App | Purpose |
|---|---|
| `accounts` | Core tenant (`School`), `User` (custom AbstractUser), `Role`, `AdminProfile`, `SecurityAuditLog`. Authentication via JWT (`simplejwt`). |
| `academics` | Academic calendar: `AcademicYear`, `AcademicTerm`, `Department`, `SchoolForm`, `Subject`, `GradingCriteria`, `Timetable`, `GradeResult`, `GradeAuditLog`, `ClassTeacherRemark`, `PredefinedConductOption`, `ArchiveAccessLog`. Houses `lifecycle.py` (term/year rollover engine) and `engine.py` (ranking/results aggregation). |
| `students` | `StudentProfile`, `StudentEnrollment`, `PromotionDecision`. |
| `staff` | `TeacherProfile`, `SubjectAssignmentToTeacher`, `FormAssignmentToTeacher`. |
| `attendance` | `SchoolCalendarDay`, `ClassAttendanceSession`, `StudentAttendanceRecord`, `AttendanceAuditLog`. |
| `finance` | `FeeCategory`, `FeeStructure`, `StudentLedgerAccount`, `Transaction`, `StaffPayrollProfile`, `SalaryPayment`, `BillingOperation`. Paystack integration (`paystack.py`). |
| `exams` | Mock exam management (models for mock exam setup). |
| `marketing` | Landing page/marketing content (`services.py`). |
| `portal` | **Infrastructure app**: `TenantAwareModel` mixin, `TenantAwareManager`, `TenantMiddleware`, `tenant_context.py` (ContextVar-based), decorators, API views (`api_views.py` — 4099 lines, the monolith), student views, teacher views, class teacher context, attendance logic, grade context, signals. |

### 1.2 Frontend (React/Vite) — Architecture

**Framework**: Vite + React 18  
**State Management**: **Zustand** (not Redux, not Context API)
- `authStore.js` — JWT auth, user profile, onboarding status, school details
- `tenantStore.js` — Tenant hydration from subdomain, school ID resolution
- `themeStore.js` — Light/dark theme toggle
- `academicStore.js` — Active year/term state
- `archiveStore.js` — Archive navigation state

**Routing**: React Router v6 (`createBrowserRouter`)  
**API Client**: Raw `fetch` + Zustand stores (no Axios, no React Query)

### 1.3 Frontend Route Map

| Portal | Routes | Key Pages |
|---|---|---|
| **Common** | `/dashboard`, `/faq` | `Dashboard` (role-dispatched), `FAQPage` |
| **Student** | `/student/dashboard`, `/student/subjects`, `/student/grades`, `/student/results`, `/student/attendance`, `/student/remarks`, `/student/profile`, `/student/finance`, `/student/report-card` | Full read-only student portal |
| **Teacher** | `/teacher/dashboard`, `/teacher/assignments`, `/teacher/grades/:id`, `/teacher/attendance/:id`, `/teacher/remarks/:id`, `/teacher/class-overview/:id`, `/teacher/analytics/:id`, `/teacher/profile`, `/teacher/audit-log`, `/teacher/mock-exams` | Grading, attendance, remarks entry |
| **Teacher (VP)** | `/teacher/vp-dashboard`, `/teacher/vp-admissions`, `/teacher/vp-grading`, `/teacher/vp-assignment-deficits` | Vice-Principal oversight panels |
| **Admin** | `/admin/dashboard`, `/admin/setup-wizard`, `/admin/grading`, `/admin/finance`, `/admin/finance-rollover`, `/admin/end-cycle`, `/admin/people`, `/admin/roles`, `/admin/permissions`, `/admin/academics`, `/admin/assignments`, `/admin/enrollments`, `/admin/profile`, `/admin/disputes`, `/admin/results-clearance`, `/admin/mock-exams`, `/admin/archives/:yearId?` | Full school management |

### 1.4 Multi-Tenancy Strategy

**Strategy**: Shared database, shared schema, tenant FK (`school_id`) on every row.

**Implementation**:
1. **`TenantAwareModel`** (`portal/mixins.py`): Abstract base with `school` FK to `accounts.School`, soft-delete fields (`is_deleted`, `deleted_at`), and `TenantAwareManager` as default manager.
2. **`TenantAwareManager`** (`portal/mixins.py`): Overrides `get_queryset()` to:
   - Filter by `is_deleted=False`
   - If `is_genesis_root()`: return unfiltered
   - If `school_id` exists in `ContextVar`: filter `school_id=<id>`
   - **Fail-closed**: returns `queryset.none()` if no context
3. **`TenantMiddleware`** (`portal/middleware.py`): Sets school context from:
   - `X-School-ID` header (frontend sends this), or
   - Subdomain extraction from `Host` header
   - Cross-tenant detection: if user's `school_id` != request school_id → forced logout + `PermissionDenied`
4. **`tenant_context.py`**: Uses Python `contextvars.ContextVar` (thread-safe, async-safe).
5. **`TenantAwareModel.save()`**: Force-injects `school_id` from context before save. Calls `full_clean()` to enforce cross-tenant FK validation.

**Isolation Assessment**:
- ✅ Query-level isolation is strong (fail-closed manager)
- ✅ Save-level isolation is enforced (context injection + `full_clean()`)
- ✅ Cross-tenant FK validation in `clean()` methods on most models
- ⚠️ `unfiltered_objects` is available on all models — any code using it bypasses isolation. Used in `AcademicYear.clean()`, `AcademicTerm.clean()`, admin queryset, and some lifecycle code. Each usage appears intentional but increases attack surface.
- ⚠️ The `X-School-ID` header is trusted if present — a malicious client could inject a different school ID. However, the middleware overrides with `user.school_id` for authenticated users, so this is mitigated for logged-in users.

### 1.5 Authentication/Authorization Architecture

**Authentication**: JWT via `djangorestframework-simplejwt`
- `TenantTokenObtainPairView` — custom pair view (login)
- `TenantTokenRefreshView` — token refresh
- `USERNAME_FIELD = 'username_handle'` — format: `username@subdomain`
- Tokens stored in `sessionStorage` (not `localStorage` — lost on tab close)

**Roles**:
- **Hard-coded roles** on `User.role` CharField: `ADMIN`, `TEACHER`, `ACCOUNTANT`, `STUDENT`, `PARENT`
- **Custom roles** via `User.roles` M2M to `accounts.Role` (with Django Permissions M2M) — partially implemented, not yet wired into permission checks
- **VP (Vice-Principal)**: Not a separate role — it's `TEACHER` with `designation=VICE_PRINCIPAL` and granular `vp_permissions` JSON on `TeacherProfile`

**Authorization Enforcement**:
- Backend: Permission classes (`IsAdminOrViceOfficialPermission`, `IsTeacherUser`, `InternalAdminPermission`), decorators (`teacher_required`, `student_required`, `active_year_required`, `active_term_required`, `term_not_locked`)
- Frontend: `ProtectedRoute` component with `requiredRole` prop, `SetupGuard` for admin onboarding
- VP permissions checked via `teacher_profile.get_vp_permission(key)` — **server-side enforced**

---

## PHASE 2 — COMPONENT-LEVEL DEEP DIVE

### 2.1 Academic Calendar (`academics` app)

**Models & Relationships**:
```
School ←── AcademicYear (1:N, tenant-scoped)
              ├── AcademicTerm (1:N via year FK)
              │     ├── GradeResult (term FK)
              │     ├── ClassTeacherRemark (term FK)
              │     ├── SchoolCalendarDay (term FK)
              │     └── GradingCriteria (optional FK)
              └── StudentEnrollment (year FK)

Department ←── SchoolForm (1:N)
                  ├── Subject (M2M via forms)
                  ├── next_form → SchoolForm (self-FK, promotion chain)
                  └── StudentEnrollment (form FK)
```

**Business Logic Location**:
- Grade calculation: **Model** (`GradeResult.recalculate_totals()`) — correctly centralized
- Grade letter logic: **Model** (`GradeResult.get_grade_letter_logic()`) — hardcoded GES scale
- Ranking: **Service layer** (`academics/engine.py` → `RankingManager`, `ResultAggregator`)
- Term/Year rollover: **Service layer** (`academics/lifecycle.py` → `TermRolloverManager`, `YearRolloverManager`)
- Validation: **Model** `clean()` methods — comprehensive FK isolation checks
- ⚠️ **Inconsistency**: Grade entry validation split between `GradeResult.clean()` (max score checks) and view-level code in `api_views.py:TeacherGradeSubmitView`

### 2.2 Student Enrollment & Promotion (`students` app)

**Key Models**:
- `StudentProfile`: Core identity, linked 1:1 to `User`. Auto-generates admission number.
- `StudentEnrollment`: Year-scoped assignment of a student to a form. `is_current` flag (singleton constraint per student). FK to `AcademicYear`, `SchoolForm`, `Department`.
- `PromotionDecision`: Records the outcome (PROMOTE/REPEAT/COMPLETE/WITHDRAW/TRANSFER_OUT) for a student at year-end. Links `from_enrollment` → `to_academic_year` + `to_form`.

**Critical Constraint**:
- `unique_student_academic_year_ent_students`: One enrollment per student per year
- `unique_current_ent_per_student_students`: Only one `is_current=True` per student
- `unique_promo_dec_per_ent_year_students`: One promotion decision per enrollment per target year

### 2.3 Staff Assignments (`staff` app)

**Key Models**:
- `SubjectAssignmentToTeacher`: Links teacher → subject → form → term. Unique constraint: one teacher per (subject, form, term).
- `FormAssignmentToTeacher`: Links teacher → form → term as class tutor. Unique constraint: one active tutor per (form, term).

**Assignment Continuity**: Assignments are **term-scoped**. No automatic rollover mechanism exists. Each new term requires manual re-assignment or admin recreation.

### 2.4 Dependency Map

```mermaid
graph TD
    A[accounts.School] --> B[academics.AcademicYear]
    B --> C[academics.AcademicTerm]
    B --> D[students.StudentEnrollment]
    C --> E[academics.GradeResult]
    C --> F[attendance.SchoolCalendarDay]
    C --> G[staff.SubjectAssignmentToTeacher]
    C --> H[staff.FormAssignmentToTeacher]
    C --> I[academics.ClassTeacherRemark]
    D --> E
    D --> J[students.PromotionDecision]
    G --> E
    H --> K[attendance.ClassAttendanceSession]
    K --> L[attendance.StudentAttendanceRecord]
    E --> M[academics.GradeAuditLog]
    A --> N[finance.FeeStructure]
    A --> O[finance.StudentLedgerAccount]
```

---

## PHASE 3 — PORTAL-BY-PORTAL BEHAVIORAL MAP

### 3.1 Admin Portal

**Capability Inventory**:
- People Management (`PeopleManager.jsx`): CRUD for students, teachers, admins. Hits `api/admin/students/`, `api/admin/staff/`, `api/admin/accounts/` endpoints.
- Academic Setup (`AcademicsManager.jsx`): Year/term/department/form/subject CRUD via `AcademicYearViewSet`, `AcademicTermViewSet`, etc.
- Assignment Manager (`AssignmentManager.jsx`): Subject→teacher and form→teacher assignments.
- Enrollment Manager (`AdminEnrollments.jsx`): Student enrollment management.
- Finance (`AdminFinance.jsx`): Fee structures, billing operations, student ledger management, payments.
- Grading Settings (`AdminGradingSettings.jsx`): Grading criteria configuration.
- End Cycle Dashboard (`EndCycleDashboard.jsx`): The academic lifecycle wizard — seal term, archive year, manage promotions. 3-step process: Integrity Review → Seal Term → Post-Seal Actions.
- Results Clearance (`ResultsClearance.jsx`): Release/withhold results per term, manage financial clearance.
- Dispute Settlement (`DisputeSettlement.jsx`): Grade dispute handling.
- Archives (`AdminArchives.jsx`): Historical data viewer by archived year.
- Roles & Permissions (`AdminRoles.jsx`, `AdminPermissions.jsx`): Custom role management.

**Results Release Workflow**:
1. Admin enables `results_released` on `AcademicTerm` → students can see grades via `StudentGradesView`
2. Admin enables `report_cards_released` → students can download report card PDFs via `StudentReportCardView`
3. Safeguard: `report_cards_released` auto-disabled if `results_released` is false (in `AcademicTerm.save()`)
4. Safeguard: Release blocked if no COMPLETE `GradeResult` rows exist for the term

### 3.2 Teacher Portal

**Scoping Enforcement**:
- `TeacherAssignmentsView`: Queries `SubjectAssignmentToTeacher.filter(teacher=teacher)` — **correctly scoped at query level**
- `TeacherGradeSubmitView`: Validates `assignment.teacher_id == teacher.id` before allowing writes — **correctly scoped**
- `TeacherRemarksSubmitView`: Validates form tutor assignment before allowing remark entry — **correctly scoped**
- `TeacherAttendanceRegisterView`: Uses `FormAssignmentToTeacher.filter(teacher=teacher)` — **correctly scoped**

**Grading Workflow**:
1. Teacher opens assignment → `TeacherGradeSubmitView` loads students via enrollment + `_get_or_create_grade_for_assignment()`
2. Teacher enters scores per component (test_1, test_2, group_work, project_work, exam_score)
3. On each save: `GradeResult.recalculate_totals()` computes weighted CA/exam/total, sets `entry_status`, derives `grade_letter`
4. `GradeAuditLog` created for each field change with IP + user agent
5. Grades become visible to VP via `VPGradingMonitorView` which aggregates per-assignment completion status
6. Once admin releases results → visible to students via `StudentGradesView`

### 3.3 Student Portal

**Capabilities**: All read-only
- Dashboard: Grades (if released), attendance %, form info, ledger balance
- Subjects: List of assigned subjects for current form/term
- Grades: Per-subject scores (only if `term.results_released`)
- Results: Historical grades across all released terms
- Attendance: Daily attendance records
- Remarks: Class teacher remarks
- Finance: Ledger balance, transaction history
- Report Card: PDF download (only if `term.report_cards_released`)

**Privacy/Clearance**:
- Results withheld via `get_student_clearance()`: checks `manual_results_block` flag AND `results_withholding_threshold` (financial debt threshold)
- Students cannot see other students' data — queries always filter `student=request.user.student_profile`

### 3.4 Security Flags

**⚠️ `StudentGradesView` in `portal/api/api_views.py:259`**: Uses `active_year` variable **that is never defined** — this is a crash bug (NameError). The duplicate `StudentGradesView` in `students/api/views.py:170` (which is the one actually wired in `api_urls.py`) does NOT have this bug. The `portal/api/api_views.py` version is dead code but indicates copy-paste risk.

**⚠️ No CSRF enforcement for JWT-only API**: Standard for SPA + JWT architecture, but the `CSRFSedeerView` endpoint exists, suggesting mixed Django session + JWT usage may have existed historically.

---

## PHASE 4 — THE ACADEMIC LIFECYCLE

### 4A. Intra-Year Term Transition (e.g., Term 1 → Term 2)

**Trigger**: Manual admin action via `EndCycleDashboard.jsx` → calls `closeTerm()` API → hits `TermRolloverManager.close_term()` in `academics/lifecycle.py:13`.

**Step-by-step**:
1. **Pre-flight checks** (all must pass):
   - Term not already locked
   - `results_released` AND `report_cards_released` must both be True
   - All `GradeResult` entries for the term must be `COMPLETE`
   - All active students must have `ClassTeacherRemark` with status `COMPLETE`
   - All active students must have attendance records for every `OPEN` calendar day
   - If THIRD_TERM: all students must have `PromotionDecision` records; no orphaned promotions (PROMOTE without `to_form`)

2. **Atomic transaction**:
   - `term.is_active = False`, `term.is_locked = True`, `term.ended_at = transition_date`
   - All `GradeResult` entries for term updated to `COMPLETE` (belt-and-suspenders lock)
   - If THIRD_TERM: triggers `YearRolloverManager.archive_year()` atomically

3. **Post-seal**: Admin manually creates next term and activates it. No automatic term creation.

**What happens to in-progress data**: All grades must be COMPLETE before sealing. Incomplete grades **block** the transition. No grades are carried over — each term has independent `GradeResult` rows.

**Stale data risk**: After term transition, no automatic cache invalidation on the frontend. The `EndCycleDashboard` calls `fetchData()` after seal, but other pages (Dashboard, Teacher views) rely on their own `useEffect` hooks with `schoolId` / `isAuthenticated` dependencies — these won't auto-refresh. **Risk**: A teacher with a cached dashboard could see stale active_term data until they refresh.

### 4B. Year-End Transition: Term 3 → Term 1 (Next Year)

This is the highest-complexity code path in the system. Here is the complete flow:

#### 4B.1 Academic Year Auto-Creation

**Code path**: `academics/lifecycle_endpoints.py:EnsureNextAcademicYearForThirdTermView` (also duplicated in `portal/api/ensure_next_year_for_third_term_views.py`)

**Trigger**: Admin clicks "Ensure Next Academic Year" button in `EndCycleDashboard.jsx`

**Logic**:
1. Verify current active term is THIRD_TERM
2. Look for existing `AcademicYear` with `starts_at > current_year.starts_at`
3. If none found: create with `year = "{base_year}/{base_year+1}"`, `starts_at = Sept 1`, `ended_at = June 30`, `is_active=False`, `year_status=INACTIVE`
4. Return success + whether created or already existed

**Idempotency**: ⚠️ Partially idempotent. If called twice:
- Second call finds the first-created year and returns `created=False` — safe
- But: if the `year` label from Step 3 calculation produces the **same label** as `current_year.year` (e.g., due to the `base = current_year.starts_at.year` logic deriving the same base year), the `AcademicYear` unique constraint (`school + year`) will cause a DB error. **INFERRED — verify with specific date configurations.**

**Bug in `lifecycle_endpoints.py:84`**: Uses `base_year` to set `starts_at = Sept 1 of base_year` — but `base_year` comes from `current_year.starts_at.year`, which is the **start** year of the current academic year (e.g., 2025 for 2025/2026). This means the next year's `starts_at` would be `2025-09-01` — **the same as the current year's start date**, which would fail the overlap validation in `AcademicYear.clean()`.

**Root cause**: The auto-creation uses `base_year` (the start year of the current AY) instead of `base_year + 1` for the next year's start.

#### 4B.2 Promotion Logic

**Code paths**:
- `YearRolloverManager.generate_recommendations()` — `lifecycle.py:481`: Creates `PromotionDecision` stubs
- `YearRolloverManager.apply_promotions()` — `lifecycle.py:545`: Executes the promotions

**`generate_recommendations()` flow**:
1. Gets all `is_current=True, status=ACTIVE` enrollments for the year
2. Finds next year (by `year > current_year.year` ordering)
3. For each enrollment:
   - Skip if `PromotionDecision` already exists for (student, from_enrollment, to_academic_year)
   - Use `enrollment.form.next_form` to determine destination
   - If `next_form` exists → PROMOTE; if null → COMPLETE (graduated)
   - Creates `PromotionDecision` record

**`apply_promotions()` flow**:
1. Gets all `PromotionDecision` where `to_academic_year=year, is_applied=False`
2. For each:
   - Idempotency check: skip if student already has enrollment in target year
   - Deactivate old enrollment: `is_current=False, status=decision, ended_at=now`
   - Create new enrollment for PROMOTE/REPEAT
   - Mark decision as `is_applied=True`

**⚠️ Known PromotionDecision Update-vs-Create Issue**:

The `PromotionDecision` model has a unique constraint: `(school, from_enrollment, to_academic_year)`. When an admin manually updates a student's promotion decision (e.g., changes from PROMOTE to REPEAT):

1. If the frontend sends a PUT/PATCH to update an existing record → works correctly
2. If the frontend sends a POST to create a new record with the same (school, from_enrollment, to_academic_year) → `IntegrityError`
3. The views handling promotion decisions (in `academics/views.py`) don't have explicit upsert logic — they rely on standard DRF ViewSet behavior

**Data corruption scenario**: If `generate_recommendations()` is called, then an admin manually creates/updates a decision, then `generate_recommendations()` is called again — it correctly checks `exists()` before creating, so duplicates are prevented. The risk is in the **admin UI not using upsert** when the admin changes their mind about a decision that was already auto-generated.

**Non-atomicity risk**: `apply_promotions()` deactivates old enrollment and creates new enrollment in separate ORM calls within a transaction. If the new enrollment fails (e.g., due to a constraint violation), the old enrollment is already deactivated → student has no active enrollment. This IS within `transaction.atomic()`, so it would roll back, but only if the error bubbles up properly.

#### 4B.3 Data Carry-Over vs Reset

| Data Type | Carry-Over | Reset |
|---|---|---|
| `StudentProfile` | ✅ Persists forever | — |
| `StudentEnrollment` | Previous year's enrollment → `is_current=False` | New enrollment created in new year |
| `GradeResult` | ✅ Historical grades preserved (term FK) | New term gets fresh grade rows |
| `Attendance` | ✅ Historical attendance preserved | New term gets fresh calendar days |
| `ClassTeacherRemark` | ✅ Historical remarks preserved | New term gets fresh remarks |
| `PromotionDecision` | ✅ Preserved as historical record | — |
| `SubjectAssignmentToTeacher` | ❌ Not carried over | Must be recreated manually for new term |
| `FormAssignmentToTeacher` | ❌ Not carried over | Must be recreated manually for new term |
| `FeeStructure` | ❌ Year-scoped | Must be recreated for new year |

**No bulk-copy/rollover mechanism** exists for teacher assignments or fee structures. This is fully manual each year/term.

#### 4B.4 Class/Roster Continuity

Classes (`SchoolForm`) are **permanent entities** — they persist across years. The `next_form` self-FK defines the promotion chain (e.g., `Basic 7 → Basic 8 → Basic 9 → JHS 1`).

A class like "JHS 2 Blue" in Year N is the **same `SchoolForm` record** in Year N+1. Student enrollment changes, but the class entity doesn't. There is no year-specific class concept.

#### 4B.5 Dashboard/Reporting Scoping Across Year Boundary

- `DashboardView._get_student_dashboard()`: Correctly queries `is_active=True` for year/term, so after archive it returns `YEAR_INACTIVE` status.
- `DashboardView._get_admin_dashboard()`: Same active-year scoping.
- `ResultAggregator.get_report_card_data()`: Uses explicit `term_id` parameter — correctly scoped.
- `StudentResultsView`: Queries all grades with `term__results_released=True` grouped by year — correctly partitioned.
- ⚠️ `DashboardView._get_student_dashboard()` uses `StudentEnrollment.filter(is_current=True)` which shows the LATEST enrollment regardless of year. After promotion + new year activation, this correctly points to the new enrollment. But **between archive and promotion application**, `is_current` may point to the old (now deactivated) enrollment, showing stale data.

### 4C. Known Bug Catalogue

#### Bug 1: `StudentGradesView` — `NameError: active_year` (CONFIRMED)
- **File**: `portal/api/api_views.py:259-274`
- **Root cause**: `active_year` variable used on lines 269 and 272 but never defined in the `get()` method scope
- **Status**: **Dead code** — the `StudentGradesView` wired in `api_urls.py` comes from `students/api/views.py:170`, which has the correct implementation
- **Impact**: If this class were ever imported/wired, it would crash with `NameError` on every request
- **Fix**: Either delete the dead code or add `active_year = AcademicYear.objects.filter(school=school, is_active=True).first()` before line 268

#### Bug 2: Academic Year Auto-Creation Date Overlap (CONFIRMED)
- **File**: `academics/lifecycle_endpoints.py:84`
- **Root cause**: `base_year = current_year.starts_at.year` → `created_starts_at = datetime(base_year, 9, 1)` → This creates a year starting on the SAME date as the current year
- **Impact**: `AcademicYear.clean()` overlap validation will reject the creation. The `force_archive()` path in `lifecycle.py:456` has a different logic (`s_date = year.ended_at or now`) which avoids this bug.
- **Fix**: Use `base_year + 1` for the next year: `created_starts_at = timezone.datetime(base_year + 1, 9, 1).date()`

#### Bug 3: `TeacherAssignmentDetailView` — Decimal/Float Arithmetic
- **File**: `portal/api/api_views.py:1951-1953`
- **Root cause**: `ca_total += g.ca_subtotal` where `ca_subtotal` is a `Decimal` property but `ca_total` starts as `0` (int). Similarly `exam_total += g.exam_score or 0` mixes `Decimal` with int `0`.
- **Impact**: Works due to Python's Decimal coercion, but inconsistent typing. `g.exam_score` could be `None`, and `None or 0` returns `0` (int), breaking the Decimal chain.
- **Fix**: Initialize as `Decimal('0')` and use `Decimal('0')` as fallback

#### Bug 4: `Timetable` — Duplicate `clean()` Method (CONFIRMED)
- **File**: `academics/models.py:507-555`
- **Root cause**: Two `clean()` methods defined on `Timetable`. The second one (line 544) **overrides** the first (line 507), meaning the conflict-detection logic (teacher double-booking, class overlap) is **never executed**.
- **Impact**: Teachers can be double-booked, classes can have overlapping subjects — data integrity issue
- **Fix**: Merge both `clean()` methods into one

#### Bug 5: Early Grade Department Subject Seeding
- **File**: `academics/seed_data.py` (referenced in `bugs_to_fix.md`)
- **Root cause**: Subject seeding only creates subjects for JHS department, not Early Grade
- **Impact**: New schools onboarding with Early Grade levels have no subjects auto-seeded
- **Status**: Documented in `bugs_to_fix.md`, not yet fixed

#### Bug 6: `AcademicTerm.clean()` — Closure Integrity Check Disabled
- **File**: `academics/models.py:354-360`
- **Root cause**: Code block checking if a locked/ended term can be reactivated is **commented out** with note "THIS CODE BLOCK HAS BEEN UNDONE FOR TESTING PURPOSES"
- **Impact**: A locked/ended term CAN be set back to active, violating the lifecycle state machine
- **Fix**: Re-enable the validation block

---

## PHASE 5 — SYSTEM-WIDE RISK & IMPROVEMENT REPORT

### Critical Severity

| # | Finding | Location | Impact | Recommended Fix |
|---|---|---|---|---|
| C1 | Academic year auto-creation produces overlapping dates | `lifecycle_endpoints.py:84` | Year creation fails during third-term transition, blocking the entire end-cycle workflow | Use `base_year + 1` for next year's start date |
| C2 | `Timetable` model has duplicate `clean()` — conflict detection is dead code | `academics/models.py:507,544` | Teachers double-booked, class scheduling conflicts undetected | Merge both `clean()` methods |
| C3 | Closure integrity check commented out on `AcademicTerm` | `academics/models.py:354-360` | Locked/archived terms can be reactivated, corrupting lifecycle state | Re-enable the validation code |
| C4 | No transaction isolation on `apply_promotions()` enrollment update | `lifecycle.py:572-578` | If new enrollment creation fails after old is deactivated, student loses all enrollment (mitigated by `transaction.atomic()` but edge cases exist with `full_clean()` raising inside atomic block) | Add explicit error handling around the enrollment create, ensure rollback on validation failure |

### High Severity

| # | Finding | Location | Impact |
|---|---|---|---|
| H1 | Dead `StudentGradesView` in `portal/api/api_views.py` with `NameError` | `api_views.py:259` | If ever wired, crashes all student grade requests. Copy-paste risk. |
| H2 | Teacher assignments must be manually recreated every term — no bulk rollover | `staff/models.py` | Massive admin burden at scale; 50 schools × 30 teachers × 10 subjects = manual work |
| H3 | No automatic refresh of frontend state after lifecycle transitions | `EndCycleDashboard.jsx`, various stores | Stale data visible to teachers/students until manual page refresh |
| H4 | `DashboardView` is a single 1300+ line function dispatching all three portals | `api_views.py:1013` | Any change risks breaking all three dashboards; testing is difficult |
| H5 | VP grading permissions checked only by JSON field, not Django permissions framework | `staff/models.py:vp_permissions` | No audit trail, no integration with Django admin permissions UI |

### Medium Severity

| # | Finding | Location | Impact |
|---|---|---|---|
| M1 | 4099-line monolith `api_views.py` — all API logic in one file | `portal/api/api_views.py` | Extremely difficult to maintain, review, or test |
| M2 | Duplicate `StudentGradesView` across two files | `portal/api/api_views.py` + `students/api/views.py` | Confusion about which is canonical; diverging behavior over time |
| M3 | Business logic scattered between models, views, and service layer | Multiple files | No consistent service layer; grade logic in models, enrollment logic in views, lifecycle in separate module |
| M4 | No Celery/background task usage — all operations synchronous | Entire backend | Billing operations, attendance generation, promotion application all block the HTTP request |
| M5 | Custom roles M2M on User exists but is not used in any permission check | `accounts/models.py:186` | Dead feature — custom roles have no effect on authorization |
| M6 | `unfiltered_objects` exposed on all tenant-aware models | `portal/mixins.py:96` | Any accidental use bypasses tenant isolation |

### Low Severity

| # | Finding | Location | Impact |
|---|---|---|---|
| L1 | No automated tests for lifecycle transitions | `academics/tests.py` (only 2941 bytes) | Critical business logic untested |
| L2 | Grade letter scale is hardcoded in Python | `academics/models.py:798-807` | No per-school customization possible (noted in `bugs_to_fix.md`) |
| L3 | Frontend uses raw `fetch` instead of an API client with interceptors | `store/authStore.js` | Token refresh logic duplicated across stores; no centralized error handling |
| L4 | No pagination on heavy list endpoints (e.g., grade listing, enrollment listing) | Various views | Performance degradation at scale |
| L5 | `is_approved` check bypassed in DEBUG mode | `portal/decorators.py:55-58` | Risk of accidentally deploying with DEBUG=True |

### What Would Break First at Scale

1. **Teacher assignment recreation**: With 50 schools × 3 terms × 30+ teachers × 10+ subjects, the manual assignment workflow becomes untenable. Need bulk rollover/copy from previous term.

2. **Synchronous billing operations**: `BillingOperation` runs inline. With 50 schools × 500 students each, invoicing would timeout. Needs Celery/background workers.

3. **4099-line `api_views.py`**: Any concurrent developer changes will create merge conflicts. This file needs splitting into domain modules.

4. **Concurrent year transitions**: If multiple tenants try to archive/promote simultaneously, the `lifecycle.py` code uses `transaction.atomic()` but queries `AcademicYear.objects.filter(year__gt=year.year)` which uses string comparison for year labels — this is not numerically correct for all formats.

5. **Dashboard N+1 queries**: `DashboardView._get_student_dashboard()` makes 8+ sequential DB queries. At 50 concurrent users per school × 50 schools, this becomes a bottleneck.

---

## PHASE 6 — PERSISTENCE ARTIFACTS

### Files Written
1. `docs/genesis-os-system-index.md` — This file (the full audit)
2. `AGENTS.md` — Condensed system summary for session context

### Knowledge Items (Explicit Facts for KI Extraction)

**KI-1: Multi-Tenancy Strategy**  
Genesis OS uses shared-database, shared-schema multi-tenancy with a `school_id` FK on every model via `TenantAwareModel`. Isolation is enforced at the manager level (`TenantAwareManager` using Python `contextvars.ContextVar`), the middleware level (`TenantMiddleware` with subdomain + header detection), and the model save level (context injection + `full_clean()`). Fail-closed: if no school context exists, queries return empty. All models have an `unfiltered_objects` manager that bypasses isolation for system-level operations.

**KI-2: Academic Year/Term State Machine**  
States: `INACTIVE → ACTIVE → ARCHIVED` (AcademicYear), `inactive → active → locked` (AcademicTerm). Valid transitions: Only one active year and one active term per school at any time. Term locking is a prerequisite for year archiving. Third-term sealing atomically triggers year archival. The lifecycle engine lives in `academics/lifecycle.py` with `TermRolloverManager` and `YearRolloverManager`. The Term 3 → Term 1 (new year) boundary requires: (1) ensuring next AcademicYear exists, (2) generating PromotionDecision stubs, (3) sealing third term + archiving year atomically, (4) activating new year + creating first term, (5) applying promotions to create new enrollments.

**KI-3: PromotionDecision Bug**  
No confirmed update-vs-create data corruption bug exists at the model level — the unique constraint `(school, from_enrollment, to_academic_year)` prevents duplicates. However, the `generate_recommendations()` function correctly uses `exists()` to skip duplicates, and manual admin editing works via standard DRF update. The actual risk is in the academic year auto-creation logic (`lifecycle_endpoints.py:84`) which produces overlapping dates, blocking the entire transition workflow.

**KI-4: Academic Year Auto-Creation Bug**  
Root cause: `lifecycle_endpoints.py:84` uses `base_year = current_year.starts_at.year` then sets `created_starts_at = datetime(base_year, 9, 1)`, producing a start date that overlaps with the current year. Fix: use `base_year + 1`.

**KI-5: StudentGradesView Bug**  
The `StudentGradesView` in `portal/api/api_views.py:259` references an undefined `active_year` variable (NameError). This is dead code — the actual wired view comes from `students/api/views.py:170` which works correctly. The dead code should be removed to prevent confusion.

**KI-6: DashboardView Architecture**  
`DashboardView` in `portal/api/api_views.py:1013` is a monolithic API view dispatching student/teacher/admin dashboards from a single endpoint `GET /api/dashboard/`. It checks `session_status` (ACTIVE/YEAR_INACTIVE/TERM_INACTIVE) and returns role-specific data. Admin gets through even when year is inactive; teacher/student are blocked. The student dashboard aggregates grades (only if results released), attendance, enrollment, and finance data in ~8 sequential queries.

**KI-7: Timetable Duplicate clean() Bug**  
`academics/models.py` has two `clean()` methods on the `Timetable` model (lines 507 and 544). The second overrides the first, meaning teacher double-booking and class scheduling conflict detection is completely dead code.

**KI-8: Critical Findings Summary**  
C1: Academic year auto-creation date overlap bug. C2: Timetable duplicate clean() kills conflict detection. C3: Term closure integrity check commented out. C4: Promotion application non-atomicity risk. H1: Dead StudentGradesView with NameError. H2: No teacher assignment rollover. H3: No frontend auto-refresh after lifecycle transitions.
