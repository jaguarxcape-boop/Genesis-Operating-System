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

### Sales CRM (`marketing`)

Platform-level CRM for the Genesis OS sales team. `InstitutionalLead` deliberately
does **not** extend `TenantAwareModel` (it has no `school` FK) — leads are the
prospects, not tenant data.

| Piece | Location |
|---|---|
| Lead / activity models | `marketing/models.py` — `InstitutionalLead`, `LeadActivity` |
| SMS campaign models | `marketing/models.py` — `MarketingCampaign`, `CampaignRecipientLog` |
| Lifecycle state machine | `marketing/workflow.py` — `LEAD_TRANSITIONS`, `assert_transition` |
| Portal API | `marketing/api_views.py`, `marketing/api_urls.py` |
| Queryset scoping | `marketing/api_views.py` — `scope_leads_for()` |
| Funnel analytics | `marketing/api_views.py` — `build_analytics()` |
| Filtering | `marketing/filters.py` — `InstitutionalLeadFilter` |
| SMS engine | `marketing/campaign_engine.py` — resolver / tokenizer / dispatch worker |
| Tenant onboarding | `marketing/services.py` — `GenesisSeedingService.provision_new_tenant()` (idempotent) |
| Lifecycle audit + assignment email | `marketing/signals.py` (wired via `MarketingConfig.ready()`) |
| Frontend | `PortalFrontEnd/src/pages/Sales/**`, store `src/store/salesStore.js` |

**Endpoints** (all under `/api/marketing/internal/`, guarded by `IsSalesOrAdmin`;
`assign`, `provision` and campaign `launch` additionally require `IsAdminOrSuperuser`):
`sales-leads/` (+ `assignees`, `assign`, `provision`), `lead-activities/`,
`analytics/`, `profile/`, `campaigns/` (+ `preview`, `launch`, `recipients`).

**Rules to preserve:**
- Never add campaign-audience columns to `InstitutionalLead`; the engine resolves
  audiences at dispatch time.
- `marketing/workflow.py` and `PortalFrontEnd/src/pages/Sales/salesConstants.js`
  mirror each other — change both together.
- Sales accounts are platform-level (usually `school=None`), so use
  `User.unfiltered_objects` when resolving assignable reps; the tenant-aware
  `User.objects` manager hides them.

### Lead notifications (`marketing`)

`marketing/signals.py::notify_lead_created` fires on **create** and calls
`LeadNotificationService.dispatch_all(lead, actor=...)`, which (1) e-mails every
active Sales rep + platform superuser — the "team broadcast" — (2) writes the
inbound audit `LeadActivity`, and (3) optionally e-mails the global admin /
applicant and sends SMS (flag-gated).

The signal is attached to the model rather than the views, so *every* entry point
is covered: the public landing page (`LeadCaptureView`), ambassador referrals
(`AmbassadorLeadViewSet`), the in-portal form (`SalesLeadViewSet`) and Django
admin. `marketing/views.py` resolves the referral code **before** the INSERT so
the alert states the correct source.

| Setting | Default | Notes |
|---|---|---|
| `NOTIFY_TEAM_ON_NEW_LEAD_EMAIL` | `True` | Master switch for the team broadcast. |
| `LEAD_ALERT_ROLES` | `SALES` | CSV of roles. Tenant `ADMIN`s are deliberately excluded. |
| `LEAD_ALERT_INCLUDE_SUPERUSERS` | `True` | Superusers are matched separately because `User.save()` forces their `role` to `ADMIN`, so a role-only filter would drop them. |
| `LEAD_ALERT_EMAIL_TRANSPORT` | `brevo` | `brevo` = direct Brevo API; `django` = `EMAIL_BACKEND`/Anymail. **Tests must use `django`**, otherwise sends bypass `mail.outbox` and hit the live API. |
| `LEAD_NOTIFICATIONS_ASYNC` | `True` | Dispatches on a daemon thread; set `False` for deterministic tests. |
| `LEAD_ALERT_SMS_ENABLED` | `False` | Master switch for **all** lead SMS. Keep `False`: `VynfySMSDispatcher` performs a real HTTP POST whenever `VYNFY_API_KEY` is configured. |
| `SEND_APPLICANT_LEAD_CONFIRMATION`, `SEND_APPLICANT_LEAD_SMS` | `False` | Opt-in applicant messaging. |

Tests live in `marketing/test_lead_notifications.py` (uses `SalesApiTestBase` and
`mail.outbox`).

### Challenge AI & Maths Checker (`ai_coach_questions`)

- **Endpoints** (mounted under `/api/ai-coach/question-generator/`):
  `public/challenge/` (POST, throttled by `public_question_challenge`, default `10/hour`)
  and `public/challenge/<id>/response/` (POST, records `learner_accepted` and logs
  `PublicQuestionFeedback` on continued disagreement).
- **Maths checker** (`ai_coach_questions/math_checker.py`): safe `ast` + `Fraction`
  evaluator (no `eval()`); runs at generation time for Maths (`math_verified`,
  `math_corrected`, `math_dropped` on `PublicQuestionGeneration`) and before web search
  at challenge time (`evidence_type='worked_solution'`).
- **Gemini-only grounding** (`AIService.generate_grounded_json`): uses
  `tools: [{"google_search": {}}]` with no `responseMimeType` and never falls back to
  ungrounded providers. Sources come strictly from `groundingMetadata.groundingChunks`;
  no sources forces `verdict='inconclusive'`.
- **Feature flag**: `ANSWER_CHALLENGE_ENABLED` (default `True`), exposed via
  `window.__GENESIS_CONFIG__.answerChallengeEnabled`.
- **Audit privacy**: `PublicAnswerChallenge` stores `question_hash` only, never question text.
- **Frontend**: `PortalFrontEnd/src/pages/Learn/AnswerChallenge/` (`AIGeneratedNotice.jsx`,
  `AnswerChallengePanel.jsx`, `challengeApi.js`, `AnswerChallenge.css`), wired into
  `LearnerPractice.jsx`, `LearnerPracticeReview.jsx`, `QuestionProjection.jsx`,
  `ProjectionCard.jsx`, and `QuestionReviewStep.jsx`.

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
