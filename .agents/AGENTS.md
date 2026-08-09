# Genesis OS — Project Context

## What This Is

Genesis OS is a **multi-tenant SaaS school management platform** for Ghanaian JHS/SHS and basic schools (GES/NaCCA-aligned). It handles academic calendars, grading, promotion, attendance, enrollment, finance, and reporting.

## Technology Stack

- **Backend**: Django 6.0 + Django REST Framework + SimpleJWT
- **Frontend**: React 18 (Vite) + Zustand + React Router v6
- **Database**: PostgreSQL (shared-database, shared-schema multi-tenancy)
- **Auth**: JWT tokens stored in sessionStorage; custom `username_handle` format (`user@subdomain`)

## Architecture Summary

### Multi-Tenancy
- All models extend `TenantAwareModel` (FK to `accounts.School`)
- `TenantAwareManager` filters by `school_id` from `contextvars.ContextVar` set by `TenantMiddleware`
- **Fail-closed**: No school context → empty queryset
- `unfiltered_objects` manager available for system-level operations (bypasses tenant filter)

### Backend App Map
| App | Purpose |
|---|---|
| `accounts` | School, User (custom auth), SecurityAuditLog |
| `academics` | Year, Term, Department, Form, Subject, GradingCriteria, GradeResult, lifecycle engine |
| `students` | StudentProfile, StudentEnrollment, PromotionDecision |
| `staff` | TeacherProfile, SubjectAssignment, FormAssignment |
| `attendance` | CalendarDay, AttendanceSession, AttendanceRecord |
| `finance` | FeeCategory, FeeStructure, StudentLedger, Transaction, Payroll |
| `portal` | Infrastructure: mixins, middleware, decorators, **monolith api_views.py (4099 lines)** |
| `exams` | Mock exam management |

### Frontend Structure
- State: Zustand stores (`authStore`, `tenantStore`, `academicStore`, `themeStore`, `archiveStore`)
- API calls: Raw `fetch` (no Axios/React Query)
- Routes: `createBrowserRouter` with role-based `ProtectedRoute` guards
- Pages: `Admin/`, `Teacher/`, `Student/`, `Common/`, `Auth/`

## Critical Business Logic Locations

| Logic | File | Function/Class |
|---|---|---|
| Term rollover | `academics/lifecycle.py` | `TermRolloverManager.close_term()` |
| Year archival | `academics/lifecycle.py` | `YearRolloverManager.archive_year()` |
| Promotion logic | `academics/lifecycle.py` | `YearRolloverManager.generate_recommendations()`, `apply_promotions()` |
| Grade calculation | `academics/models.py` | `GradeResult.recalculate_totals()` |
| Grade letter derivation | `academics/models.py` | `GradeResult.get_grade_letter_logic()` |
| Report card assembly | `academics/engine.py` | `ResultAggregator.get_report_card_data()` |
| Ranking | `academics/engine.py` | `RankingManager.get_form_positions()`, `get_overall_form_ranking()` |
| Dashboard dispatch | `portal/api/api_views.py:1013` | `DashboardView.get()` |
| Results clearance | `portal/utils/clearance.py` | `get_student_clearance()` |
| Tenant isolation | `portal/mixins.py` | `TenantAwareManager.get_queryset()` |

## Known Bugs (Verified)

1. **`Timetable` model duplicate `clean()`** — `academics/models.py:507,544`. Second `clean()` overrides first; conflict detection (teacher double-booking) is dead code.
2. **Academic year auto-creation date overlap** — `academics/lifecycle_endpoints.py:84`. Uses `base_year` instead of `base_year + 1` for next year dates.
3. **`AcademicTerm.clean()` closure integrity check commented out** — `academics/models.py:354-360`. Locked/ended terms can be reactivated.
4. **Dead `StudentGradesView`** in `portal/api/api_views.py:259` references undefined `active_year`. The wired version is in `students/api/views.py:170` (correct).

## Conventions

- **Soft delete**: All tenant models use `is_deleted` + `deleted_at` via `TenantAwareModel.delete()`
- **Validation**: Models enforce cross-tenant FK checks in `clean()`, called automatically by `TenantAwareModel.save()` which runs `full_clean()`
- **Employee IDs**: Auto-generated format: `{SCHOOL_ABBREV}/T/{YEAR}/{SEQUENCE:04d}`
- **Admission Numbers**: Auto-generated format: `{SCHOOL_ABBREV}/S/{YEAR}/{SEQUENCE:04d}`
- **Academic Year Label**: Format `YYYY/YYYY` (e.g., `2025/2026`)
- **Roles**: `ADMIN`, `TEACHER`, `ACCOUNTANT`, `STUDENT`, `PARENT` on `User.role`

## Testing

- Run backend tests: `python manage.py test` from `Website_Portal/`
- Run frontend dev: `npm run dev` from `PortalFrontEnd/`
- ⚠️ No comprehensive test suite exists for lifecycle transitions

## CODEBASE SAFETY RULE

Never solve duplication by deleting files based only on filename similarity.

Before deleting, moving, renaming, or merging any component:

1. Search all references.
2. Inspect imports.
3. Inspect routes.
4. Inspect lazy/dynamic imports.
5. Inspect CSS dependencies.
6. Compare functionality.
7. Identify unique behavior.
8. Determine the canonical implementation.
9. Migrate consumers.
10. Validate build and runtime behavior.
11. Only then remove the obsolete implementation.

When uncertain, STOP and report the uncertainty.

Never guess.
Never silently delete.
Never perform unrelated refactoring.
Never combine multiple architectural migrations into one operation.
