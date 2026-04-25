# St. Francis Portal Architecture Guide

This guide is for understanding the codebase after AI-assisted development.
It focuses on where behavior lives, how requests flow, and which files matter most.

## 1. Mental Model

The application is a Django project with one main app: `portal`.

High level responsibilities:

- `Website_Portal/Website_Portal/`
  Project settings, root URLs, WSGI/ASGI bootstrapping.
- `Website_Portal/portal/models.py`
  Core data model and validation rules.
- `Website_Portal/portal/admin.py`
  Custom admin site, setup wizard, academic operations, promotions entry points.
- `Website_Portal/portal/views*.py`
  User-facing portal views and custom admin explorer pages.
- `Website_Portal/portal/signals.py`
  Automatic profile/enrollment synchronization and grade-row generation.
- `Website_Portal/portal/middleware.py`
  Admin setup enforcement and academic rollover trigger.
- `Website_Portal/portal/academic_cycle.py`
  Third-term/year rollover logic.
- `Website_Portal/portal/promotion.py`
  Promotion/repetition/completion workflow.

## 2. Top-Level Request Flow

Root URLs are defined in [Website_Portal/urls.py](/abs/path/does/not/matter).

Real file:
- [urls.py](/C:/Users/user/Documents/GitHub/St_Francis_Website_And_Portal/Website_Portal/Website_Portal/urls.py)

Main routes:
- `/admin/` -> custom admin site from `portal.admin.admin_site`
- `/portal/` -> shared teacher/student portal routes

Portal routes are defined in:
- [portal/urls.py](/C:/Users/user/Documents/GitHub/St_Francis_Website_And_Portal/Website_Portal/portal/urls.py)

Key flow:
1. User logs in through `PortalLoginView`
2. `dashboard_router()` checks role
3. Admins go to Django admin
4. Teachers go to namespaced teacher URLs
5. Students go to namespaced student URLs

## 3. Core Models

Main data lives in:
- [portal/models.py](/C:/Users/user/Documents/GitHub/St_Francis_Website_And_Portal/Website_Portal/portal/models.py)

Most important models:

### `User`
- Custom auth model
- Uses Django `AbstractUser`
- Adds `role` and `is_approved`

### `AcademicYear`
- Tracks school year state
- Important fields: `year`, `starts_at`, `ended_at`, `year_status`, `is_active`
- Save logic normalizes labels like `2026` -> `2026/2027`

### `AcademicTerm`
- Belongs to `AcademicYear`
- Three-term structure
- Important fields: `term`, `starts_on`, `ends_on`, `ended_at`, `is_active`, `is_locked`

### `SchoolForm`
- Represents class/form
- Important field: `next_form`
- Promotion uses this to suggest default advancement

### `StudentProfile`
- Current student identity/profile state
- Contains current `form` and `department`
- Think of this as the current-facing profile surface

### `StudentEnrollment`
- Historical year-by-year enrollment ledger
- This is the real academic history table
- Promotion closes one enrollment and creates another

### `GradeResult`
- One student, one subject, one term
- Calculated totals and status lifecycle live here

### `PromotionDecision`
- Stores draft/applied year-end decisions
- Used for promote, repeat, complete, withdraw, transfer out

## 4. The Most Important Architecture Rule

`StudentProfile` is the current-facing snapshot.
`StudentEnrollment` is the source of historical academic truth.

That means:
- current placement is mirrored onto `StudentProfile`
- year-by-year academic history belongs in `StudentEnrollment`
- promotion should operate on enrollments first, then let profile sync follow

If you only remember one rule, remember that one.

## 5. Signals and Hidden Automation

Signals are in:
- [signals.py](/C:/Users/user/Documents/GitHub/St_Francis_Website_And_Portal/Website_Portal/portal/signals.py)

Important side effects:

- Creating a `User` auto-creates `StudentProfile` or `TeacherProfile`
- Saving `StudentProfile` can create/update `StudentEnrollment`
- Saving current `StudentEnrollment` can mirror back to `StudentProfile`
- Teacher assignments can auto-create grade rows
- Elective subject changes can auto-create grade rows

This is one of the main places where the app can surprise you.

Before changing:
- enrollment logic
- student profile writes
- promotion workflow

always check `signals.py`.

## 6. Admin Architecture

Admin behavior is heavily customized in:
- [admin.py](/C:/Users/user/Documents/GitHub/St_Francis_Website_And_Portal/Website_Portal/portal/admin.py)

Key concepts:

### `PortalAdminSite`
- Replaces default admin site
- Adds custom routes like:
  - setup wizard
  - grades explorer
  - academic-year pages
  - promotions dashboard

### Setup Wizard
- Used to bootstrap academic year, term, department, form, and subject setup
- Guarded by middleware

### Admin Explorer Pages
- Implemented mostly in:
  - [views_admin.py](/C:/Users/user/Documents/GitHub/St_Francis_Website_And_Portal/Website_Portal/portal/views_admin.py)

Examples:
- grades dashboard
- academic year list/detail
- promotions dashboard

## 7. Middleware and Lifecycle Enforcement

Middleware lives in:
- [middleware.py](/C:/Users/user/Documents/GitHub/St_Francis_Website_And_Portal/Website_Portal/portal/middleware.py)

What it does:
- Forces setup completion for admin pages
- Runs academic rollover checks on admin requests
- Queues rollover warning messages

This means some admin state changes happen automatically just by visiting admin pages.

## 8. Academic Rollover

Rollover logic lives in:
- [academic_cycle.py](/C:/Users/user/Documents/GitHub/St_Francis_Website_And_Portal/Website_Portal/portal/academic_cycle.py)

Main function:
- `apply_academic_rollover()`

Behavior:
- Detects ended `THIRD_TERM`
- Locks/deactivates terms
- archives/closes the year
- pushes the admin back into “create new year first” workflow

If something weird happens around year-end, check this file first.

## 9. Promotion Workflow

Promotion logic lives in:
- [promotion.py](/C:/Users/user/Documents/GitHub/St_Francis_Website_And_Portal/Website_Portal/portal/promotion.py)

Main functions:
- `build_promotion_candidates()`
- `save_promotion_decisions()`
- `apply_promotion_decisions()`

How it works:
1. Source year must be closed
2. Destination year must be active
3. Admin works one form at a time
4. Draft decisions are saved in `PromotionDecision`
5. Apply step:
   - closes old enrollment
   - sets final old-year status
   - creates new enrollment for continuing students
   - updates profile via sync

Continuing students:
- `PROMOTE`
- `REPEAT`

Terminal outcomes:
- `COMPLETE`
- `WITHDRAW`
- `TRANSFER_OUT`

## 10. Teacher and Student Portals

Shared routing starts in:
- [views.py](/C:/Users/user/Documents/GitHub/St_Francis_Website_And_Portal/Website_Portal/portal/views.py)

Role-specific modules:
- [views_teacher.py](/C:/Users/user/Documents/GitHub/St_Francis_Website_And_Portal/Website_Portal/portal/views_teacher.py)
- [views_student.py](/C:/Users/user/Documents/GitHub/St_Francis_Website_And_Portal/Website_Portal/portal/views_student.py)

Other supporting logic:
- [class_teacher_context.py](/C:/Users/user/Documents/GitHub/St_Francis_Website_And_Portal/Website_Portal/portal/class_teacher_context.py)
- [grade_context.py](/C:/Users/user/Documents/GitHub/St_Francis_Website_And_Portal/Website_Portal/portal/grade_context.py)
- [attendance.py](/C:/Users/user/Documents/GitHub/St_Francis_Website_And_Portal/Website_Portal/portal/attendance.py)

Rule of thumb:
- if it is teacher classroom workflow, check `views_teacher.py`
- if it is student dashboard/results/profile, check `views_student.py`
- if it is derived roster/grade data, check `grade_context.py`

## 11. Where to Look When Something Breaks

### Login/role routing problems
- `portal/views.py`
- `portal/forms.py`
- `portal/urls.py`

### Year/term weirdness
- `portal/models.py`
- `portal/academic_cycle.py`
- `portal/middleware.py`
- `portal/admin.py`

### Student class/enrollment mismatch
- `portal/signals.py`
- `portal/models.py`
- `portal/promotion.py`

### Missing grade rows
- `portal/grade_context.py`
- `portal/signals.py`
- teacher assignment admin logic

### Admin page exists but not visible
- `portal/admin.py`
- `portal/templates/admin/base_site.html`
- `portal/templates/admin/includes/`

## 12. Safe Development Order

When working on new features, most changes should be approached in this order:

1. model/data change
2. service/business logic
3. admin or view layer
4. template/UI
5. tests

That order keeps the app understandable and reduces hidden coupling bugs.

## 13. Files To Learn First

If you want to learn this app without overwhelm, read in this order:

1. [portal/models.py](/C:/Users/user/Documents/GitHub/St_Francis_Website_And_Portal/Website_Portal/portal/models.py)
2. [portal/signals.py](/C:/Users/user/Documents/GitHub/St_Francis_Website_And_Portal/Website_Portal/portal/signals.py)
3. [portal/views.py](/C:/Users/user/Documents/GitHub/St_Francis_Website_And_Portal/Website_Portal/portal/views.py)
4. [portal/admin.py](/C:/Users/user/Documents/GitHub/St_Francis_Website_And_Portal/Website_Portal/portal/admin.py)
5. [portal/academic_cycle.py](/C:/Users/user/Documents/GitHub/St_Francis_Website_And_Portal/Website_Portal/portal/academic_cycle.py)
6. [portal/promotion.py](/C:/Users/user/Documents/GitHub/St_Francis_Website_And_Portal/Website_Portal/portal/promotion.py)
7. `views_teacher.py`, `views_student.py`, `views_admin.py`

## 14. Practical Advice

When editing this project:

- do not assume changing `StudentProfile` is isolated
- do not assume changing `AcademicYear` only affects years
- do not assume a UI route is visible just because it exists
- always check for signals, admin custom views, and templates together

The codebase is maintainable, but it is not flat.
It is a stateful school workflow app, so most important behavior spans:
- model validation
- signals
- admin workflow
- service functions

That is normal for this kind of system.

