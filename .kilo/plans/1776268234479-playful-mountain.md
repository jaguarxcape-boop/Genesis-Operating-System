# Architecture Overview Plan

## Project Summary

This is a **Django-based school management portal** with a **React frontend** (PortalFrontEnd).

---

## High-Level Architecture

### Components

1. **Website_Portal/** - Django backend
   - Main Django project with one app: `portal`
   - Contains all backend logic, models, admin, views

2. **PortalFrontEnd/** - React frontend
   - Vite-based React application
   - Communicates with Django backend via API

3. **QuickPrompts/** - Development utilities and scripts

---

## Key Backend Components (Website_Portal/portal/)

| File | Purpose |
|------|---------|
| `models.py` | Core data models (User, AcademicYear, AcademicTerm, SchoolForm, StudentProfile, StudentEnrollment, GradeResult, PromotionDecision) |
| `admin.py` | Custom admin site with setup wizard, grades explorer, promotions dashboard |
| `views.py` | Shared portal views and role routing |
| `views_teacher.py` | Teacher-specific classroom workflow |
| `views_student.py` | Student dashboard, results, profile |
| `views_admin.py` | Admin explorer pages |
| `signals.py` | Auto profile/enrollment synchronization, grade-row generation |
| `middleware.py` | Admin setup enforcement, academic rollover trigger |
| `academic_cycle.py` | Third-term/year rollover logic |
| `promotion.py` | Promotion/repetition/completion workflow |
| `urls.py` | Portal URL routing |

---

## Key Architecture Rule

- **`StudentProfile`** = current-facing snapshot (current placement)
- **`StudentEnrollment`** = source of historical academic truth (year-by-year history)

Promotion operates on enrollments first, then profile syncs to follow.

---

## Request Flow

1. User logs in via `PortalLoginView`
2. `dashboard_router()` checks user role
3. Role-based routing:
   - Admins → Django admin (`/admin/`)
   - Teachers → Teacher portal (`/portal/teacher/`)
   - Students → Student portal (`/portal/student/`)

---

## Important Models

- **User** - Custom auth with `role` and `is_approved`
- **AcademicYear** - Tracks school year state
- **AcademicTerm** - Three-term structure per year
- **SchoolForm** - Represents class/form
- **StudentProfile** - Current student identity/snapshot
- **StudentEnrollment** - Historical year-by-year enrollment ledger
- **GradeResult** - One student, one subject, one term
- **PromotionDecision** - Year-end decisions (promote, repeat, complete, withdraw, transfer)

---

## Files to Read First

For understanding the codebase, read in this order:
1. `portal/models.py`
2. `portal/signals.py`
3. `portal/views.py`
4. `portal/admin.py`
5. `portal/academic_cycle.py`
6. `portal/promotion.py`
7. `views_teacher.py`, `views_student.py`, `views_admin.py`

---

## Key Files by Topic

| Issue | Check Files |
|-------|-------------|
| Login/role routing | `views.py`, `forms.py`, `urls.py` |
| Year/term weirdness | `models.py`, `academic_cycle.py`, `middleware.py`, `admin.py` |
| Student enrollment mismatch | `signals.py`, `models.py`, `promotion.py` |
| Missing grade rows | `grade_context.py`, `signals.py` |
| Admin page not visible | `admin.py`, templates |

---

## Frontend Structure

- **PortalFrontEnd/src/** - React components
- **PortalFrontEnd/package.json** - Dependencies
- Built with Vite

---

## Development Order

When working on new features:
1. Model/data change
2. Service/business logic
3. Admin or view layer
4. Template/UI
5. Tests
