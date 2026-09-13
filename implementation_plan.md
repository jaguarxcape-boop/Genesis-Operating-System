# Implementation Plan: Sales Module Revamp (Robust, Phased)

## Overview

Rebuild the Genesis OS Sales experience (`PortalFrontEnd/src/pages/Sales/` + `Website_Portal/marketing/`) from a thin, dark-only, client-side Kanban into a robust, application-consistent CRM delivered in four phases: **(1) Backend backbone** (scoping, workflow guardrails, filtering, analytics, tests), **(2) Portal UI hardening** (search/filter/sort/pagination, lead intake, assignment, theme-aware styling, accessibility, real error handling), **(3) In-portal SMS campaigns** (surface the existing `campaign_engine`), and **(4) Admin onboarding** (surface `GenesisSeedingService` tenant provisioning).

**Context.** `InstitutionalLead` (marketing app) is a **platform-level CRM model** — it deliberately does *not* extend `TenantAwareModel` and has no `school` FK. Leads enter via the public `LeadCaptureView` (`POST /marketing/leads/`) fed by `LandingPage.jsx`, plus ambassador referral capture (`ambassadors/views.py::AmbassadorLeadViewSet`). Sales staff authenticate as `User.Role.SALES` and reach `/sales/dashboard` (routing fixed in `Dashboard.jsx`). Today the portal only exposes read + status/details PATCH over a **global** queryset, while three substantial backend capabilities — `MarketingCampaign`/`campaign_engine.py` (SMS), `GenesisSeedingService.provision_new_tenant()` (tenant onboarding), and `LeadNotificationService` — are reachable **only from Django admin**.

**High-level approach.** Reuse what exists. Add a thin, well-tested API layer over `marketing` (scoping, filters, analytics, campaign + provisioning actions), then rebuild the React Sales module on top of the shared API client (`api/auth/client.js`) and notification context (`usePremiumNotification`), using the repo's design tokens (`styles/variables.css`) so it is theme-aware. No new third-party packages are required (native HTML5 drag-and-drop is retained; `django-filter==25.2` is already installed and in `INSTALLED_APPS`).

**Guiding constraints (from `.agents/AGENTS.md`).** Never delete/merge based on filename similarity; search all references first. Preserve the campaign engine's hard rule: *never alter `InstitutionalLead` schema to support campaigns* (audience is resolved at runtime). Keep changes additive and phase-scoped.

---

## Types

### Backend: Lead workflow state machine

New module `Website_Portal/marketing/workflow.py`. A declarative transition map consumed by both the serializer and the model `clean()`.

```python
# marketing/workflow.py
from .models import InstitutionalLead

S = InstitutionalLead.StatusChoices

# Allowed forward transitions per current status.
LEAD_TRANSITIONS: dict[str, set[str]] = {
    S.PENDING:            {S.CONTACTED, S.REJECTED},
    S.CONTACTED:          {S.READY_FOR_APPROVAL, S.REJECTED, S.PENDING},
    S.READY_FOR_APPROVAL: {S.APPROVED, S.REJECTED, S.CONTACTED},
    S.APPROVED:           set(),           # terminal
    S.REJECTED:           {S.PENDING, S.CONTACTED},   # allow revival
}

# Statuses only reachable by ADMIN / superuser (never SALES).
ADMIN_ONLY_STATUSES: frozenset[str] = frozenset({S.APPROVED})

def can_transition(current: str, target: str) -> bool:
    if current == target:
        return True
    return target in LEAD_TRANSITIONS.get(current, set())

def assert_transition(current: str, target: str, *, is_admin: bool) -> None:
    """Raises rest_framework ValidationError on an illegal transition."""
```

### Backend: API DTO shapes (serializer output contracts)

- **`SalesAnalyticsDTO`** (new endpoint `GET /marketing/internal/analytics/`):
  ```json
  {
    "totals": { "all": 120, "open": 74, "won": 21, "lost": 25 },
    "funnel": [
      { "status": "PENDING", "label": "Pending Review", "count": 40 },
      { "status": "CONTACTED", "label": "Contacted", "count": 34 },
      { "status": "READY_FOR_APPROVAL", "label": "Ready for Approval", "count": 16 },
      { "status": "APPROVED", "label": "Approved", "count": 21 },
      { "status": "REJECTED", "label": "Rejected", "count": 9 }
    ],
    "conversion_rate": 17.5,
    "new_last_7_days": 12,
    "needs_attention": { "overdue_followups": 6, "unassigned": 18, "stale_14_days": 9 },
    "by_source": [ { "lead_source": "WEBSITE", "count": 88 } ],
    "by_priority": [ { "priority": "HIGH", "count": 22 } ],
    "activity_last_14_days": [ { "date": "2026-09-01", "count": 7 } ]
  }
  ```
- **`MarketingCampaignDTO`** (Phase 3): `id, title, sender_id, status, target_summary, message_template, total_matched, total_sent, total_failed, progress_percent, created_at`. Preview response mirrors `SMSTokenizerAndCalculator.preview()` (`recipient_count, samples[], max_length, max_units, max_segments, total_units, encoding, is_unicode`).
- **`CampaignRecipientLogDTO`**: `id, lead_name, phone_number, rendered_message, status, task_id, error_message, sent_at`.
- **`ProvisionResultDTO`** (Phase 4): `{ school_id, subdomain, admin_handle, is_new, temp_password_issued: bool }` (never echo the raw password back).
- **`AssignLeadDTO`**: request `{ "assigned_to": <user_id|null> }`; response `{ "uuid", "assigned_to", "assigned_to_name" }`.

### Frontend: store state shape (`salesStore.js`)

```js
{
  // data
  leads: [], analytics: null, users: [],  // users = assignable SALES reps (admin only)
  // query (serialized to /sales-leads/?...)
  query: { search: '', status: [], priority: [], lead_source: [],
           institution_level: [], assigned_to: '', ordering: '-created_at',
           page: 1, page_size: 25, needs_follow_up: false },
  pagination: { count: 0, page: 1, pageSize: 25, totalPages: 1 },
  // ui
  viewMode: 'kanban',           // 'kanban' | 'table'
  selectedLeadId: null, selectedIds: [],   // selectedIds for bulk actions
  isLoading, isMutating, error, fieldErrors,
}
```

### Frontend: status presentation constants

New `PortalFrontEnd/src/pages/Sales/salesConstants.js` exporting `LEAD_STATUSES`, `LEAD_PRIORITIES`, `LEAD_SOURCES`, `INSTITUTION_LEVELS`, `ACTIVITY_TYPES`, and `STATUS_STYLES` (token-based, not hardcoded hex) so Kanban/Table/Detail share one source of truth.

---

## Files

### New files — Backend

| File | Purpose |
|---|---|
| `Website_Portal/marketing/workflow.py` | Declarative lead status transition map + `can_transition`/`assert_transition`; `ADMIN_ONLY_STATUSES`. |
| `Website_Portal/marketing/filters.py` | `InstitutionalLeadFilter` (django-filter) for search/status/priority/source/level/assignee/follow-up. |
| `Website_Portal/marketing/api_serializers.py` | Portal-facing serializers: `SalesLeadSerializer` (extended), `LeadAssignSerializer`, `AnalyticsSerializer`, `CampaignSerializer`, `CampaignRecipientLogSerializer`, `ProvisionTenantSerializer`. |
| `Website_Portal/marketing/api_views.py` | `SalesLeadViewSet`, `LeadActivityViewSet`, `SalesAnalyticsView`, `MarketingCampaignViewSet`, `CampaignRecipientView`, `ProvisionTenantView`, `SalesProfileUpdateView`. |
| `Website_Portal/marketing/api_urls.py` | Router + explicit paths for the `/marketing/internal/` surface. |
| `Website_Portal/marketing/permissions.py` | `IsSalesOrAdmin`, `IsAdminOrSuperuser` (extracted to avoid circular imports). |
| `Website_Portal/marketing/test_sales_api.py` | Phase 1 API tests (scoping, transitions, permissions, filters, analytics, profile validation). |
| `Website_Portal/marketing/test_campaign_api.py` | Phase 3 campaign tests (preview math, launch idempotency, recipient logs). |
| `Website_Portal/marketing/test_provisioning.py` | Phase 4 provisioning tests (approve→provision, idempotency, SALES forbidden). |
| `Website_Portal/marketing/migrations/0003_*.py` | Query indexes on `InstitutionalLead` (`status`, `assigned_to`, `next_follow_up_date`) — additive only. |

### New files — Frontend

| File | Purpose |
|---|---|
| `PortalFrontEnd/src/pages/Sales/salesConstants.js` | Shared status/priority/source/level/activity constants + token-based style maps. |
| `PortalFrontEnd/src/pages/Sales/SalesFilters.jsx` | Search, faceted filter chips, sort, follow-up toggle, assignee filter, clear-all. |
| `PortalFrontEnd/src/pages/Sales/SalesPagination.jsx` | Page-size + page controls driven by `pagination` state. |
| `PortalFrontEnd/src/pages/Sales/LeadCreateModal.jsx` | In-portal lead intake form. |
| `PortalFrontEnd/src/pages/Sales/BulkActionsBar.jsx` | Bulk status (workflow-legal only), bulk assign, bulk add-to-campaign (Phase 3). |
| `PortalFrontEnd/src/pages/Sales/Campaigns/` | Phase 3: `CampaignList.jsx`, `CampaignComposer.jsx`, `CampaignPreviewPanel.jsx`, `CampaignDetail.jsx`, `Campaigns.css`. |
| `PortalFrontEnd/src/pages/Sales/parts/light-theme.css` | `[data-theme='light']` overrides for the Sales module. |
| `PortalFrontEnd/src/api/marketing.js` | API façade for campaigns/provisioning (leads stay in `api/sales.js`). |

### Existing files to modify — Backend

| File | Change |
|---|---|
| `Website_Portal/marketing/views.py` | Move `IsSalesOrAdmin`/`SalesLeadViewSet`/`LeadActivityViewSet`/`SalesProfileUpdateView` bodies out (to `permissions.py` + `api_views.py`). Keep `LeadCaptureView` (public intake). |
| `Website_Portal/marketing/urls.py` | Point `internal/` at `api_urls.py`; keep the `leads/` and `internal/profile/` route names stable. |
| `Website_Portal/marketing/serializers.py` | `SalesLeadSerializer`: add `assigned_to_name`, `referred_by_name`, `days_open`, `is_overdue`; `validate_status` delegates to `workflow.assert_transition`; `assigned_to` admin-only writable. `InstitutionalLeadSerializer`/`LeadActivitySerializer` unchanged. |
| `Website_Portal/marketing/models.py` | Add `Meta.indexes` on `InstitutionalLead`; add transition validation using the existing `original_status` property (currently defined but unused — verify before relying on it). **No campaign-driven schema changes.** |

### Existing files to modify — Frontend

| File | Change |
|---|---|
| `PortalFrontEnd/src/api/sales.js` | Add `getSalesAnalytics`, `assignLead`, `getAssignableUsers`; array-aware query serialization. |
| `PortalFrontEnd/src/store/salesStore.js` | Add query/pagination/analytics/selection state; move `viewMode` out of component-local state; `fetchAnalytics`, `bulkUpdateStatus`, `createLead`; surface `fieldErrors` from optimistic updates. |
| `PortalFrontEnd/src/pages/Sales/SalesDashboard.jsx` | Consume server `analytics`; render `SalesFilters`, `BulkActionsBar`, `LeadCreateModal`; add `useTitle('Sales Pipeline')`. |
| `PortalFrontEnd/src/pages/Sales/SalesKanban.jsx` | `handleDrop` consults workflow-legal transitions from `salesConstants`; column aggregates; keyboard-accessible move alternative. |
| `PortalFrontEnd/src/pages/Sales/SalesTable.jsx` | Sortable headers, row-selection checkboxes, pagination, `assigned_to_name` column; remove hardcoded `#fff`/`#cbd5e1`/`rgba(30,41,59,1)`. |
| `PortalFrontEnd/src/pages/Sales/LeadDetailPane.jsx` | Replace `alert()` with `notify`; focus trap + `Escape` + `role="dialog"`; render server `fieldErrors`; assignment control; provisioning action (Phase 4); delete the stale explanatory comment block in `submitActivity`. |
| `PortalFrontEnd/src/pages/Sales/SalesProfile.jsx` + `SalesProfile.css` | Keep structure; tokenize colors; confirm endpoint target after the backend move. |
| `PortalFrontEnd/src/routes/index.jsx` | Add Phase 3/4 routes inside the existing `requiredRole="SALES"` block. |
| `PortalFrontEnd/src/routes/paths.js` | Add `PATHS.SALES.CAMPAIGNS` and `CAMPAIGN(id)`. |
| `PortalFrontEnd/src/components/Layout/Sidebar.jsx` | Add "Campaigns" to `SalesNav`. |
| `PortalFrontEnd/src/pages/Sales/Sales.css` | Tokenize hardcoded darks; append `@import './parts/light-theme.css';` (repo facade+parts convention). |
| `PortalFrontEnd/src/pages/Sales/SalesStatusStates.css` | Tokenize shimmer/empty/error colors for light-theme adaptation. |

### Files to delete / move

- **Move, do not delete:** `SalesLeadViewSet`, `LeadActivityViewSet`, `SalesProfileUpdateView`, `IsSalesOrAdmin` bodies relocate from `marketing/views.py`. Per `.agents/AGENTS.md`, run a reference search first and re-export from `views.py` for one release if anything still imports them.
- **No files deleted** in this program.

---

## Functions

### New backend functions

| Signature | File | Purpose |
|---|---|---|
| `can_transition(current: str, target: str) -> bool` | `marketing/workflow.py` | Pure predicate for UI-legal moves and serializer validation. |
| `assert_transition(current, target, *, is_admin: bool) -> None` | `marketing/workflow.py` | Raises DRF `ValidationError` on illegal/admin-only transitions. |
| `scope_leads_for(user) -> QuerySet` | `marketing/api_views.py` | SALES → `Q(assigned_to=user) \| Q(assigned_to__isnull=True)`; ADMIN/superuser → all. Single source of truth for list/retrieve/analytics. |
| `_serialize_query(params) -> str` | `PortalFrontEnd/src/api/sales.js` | Array-aware `URLSearchParams` builder (`status=A&status=B`). |
| `build_analytics(queryset, user) -> dict` | `marketing/api_views.py` | Aggregate funnel/totals/attention/by_source/activity; mirrors `SalesAnalyticsDTO`. |
| `preview_campaign(campaign) -> dict` | `marketing/api_views.py` | Wraps `CampaignAudienceResolver.resolve()` + `SMSTokenizerAndCalculator.preview()`. |
| `claim_campaign_for_dispatch(campaign) -> bool` | `marketing/api_views.py` | Atomic `DRAFT/QUEUED → PROCESSING` claim (`select_for_update`) to prevent double dispatch. |
| `provision_tenant_for_lead(lead, *, actor) -> dict` | `marketing/api_views.py` (calls `services.GenesisSeedingService.provision_new_tenant`) | ADMIN-only onboarding; returns `ProvisionResultDTO`. |
| `notify_lead_assigned(lead, actor) -> None` | `marketing/notification_service.py` | Email/in-app notification to the assignee. |
| `log_status_change(lead, actor) -> LeadActivity` | `marketing/signals.py` (new `post_save` receiver) | Writes an audit `LeadActivity` on status/assignee change. |

### Modified backend functions

| Name | File | Required change |
|---|---|---|
| `SalesLeadSerializer.validate_status` | `marketing/serializers.py` | Replace the inline `APPROVED`-only check with `workflow.assert_transition(self.instance.status, value, is_admin=<role check>)`. |
| `SalesProfileUpdateView.patch` | `marketing/api_views.py` | Add email/username uniqueness validation, `username_handle` resync, and reuse `PasswordChangeSerializer` semantics. |
| `GenesisSeedingService.provision_new_tenant` | `marketing/services.py` | Make idempotent: return the existing tenant instead of raising when `subdomain` already exists; only reset the admin password when explicitly requested (`reset_password=True`); guard the redundant `get_or_create` after the uniqueness check. **Verify current re-run behavior with a test before changing.** |
| `InstitutionalLead.clean` (new) | `marketing/models.py` | Enforce transition legality for non-API writes (admin), respecting `is_superuser`. |

### Modified frontend functions

| Name | File | Required change |
|---|---|---|
| `fetchLeads` | `salesStore.js` | Build query from `query` state; write `pagination` from `data.count`; clear `selectedIds` on page/filter change. |
| `updateLeadStatus` | `salesStore.js` | Set `isMutating`; on failure revert **and** push a `notify`-able `error`; respect 400 workflow rejections with the server message. |
| `updateLeadDetails` | `salesStore.js` | Surface `fieldErrors` from `error.data` (the API client already attaches `.data`). |
| `submitActivity` | `LeadDetailPane.jsx` | Remove dead comment block; replace `alert()` with `notify`; guard double-submit (`isSubmittingActivity`). |
| `handleDrop` | `SalesKanban.jsx` | Only call `updateLeadStatus` when `canTransition(lead.status, targetStatus)` is true; otherwise `notify` a reason. |

### Removed functions

- None removed outright. `SalesProfileUpdateView`, `SalesLeadViewSet`, `LeadActivityViewSet` are **moved**, not removed (see Files).

---

## Classes

### New backend classes

| Class | File | Key methods / inheritance |
|---|---|---|
| `IsSalesOrAdmin(IsAuthenticated)` | `marketing/permissions.py` | `has_permission()` — role in `{SALES, ADMIN}` or `is_superuser` (moved from `views.py`). |
| `IsAdminOrSuperuser(IsAuthenticated)` | `marketing/permissions.py` | `has_permission()` — `role == ADMIN or is_superuser`; guards provisioning and campaign launch. |
| `InstitutionalLeadFilter(django_filters.FilterSet)` | `marketing/filters.py` | `search` (`Q(school_name\|admin_email\|phone_number\|location)`), `status` (multi), `priority` (multi), `lead_source` (multi), `institution_level` (multi), `assigned_to` (`me` / id / `unassigned`), `needs_follow_up` (bool), `overdue` (bool), `created_after/before`. |
| `SalesLeadViewSet(ModelViewSet)` | `marketing/api_views.py` | `get_queryset()` uses `scope_leads_for`; `filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]`; `ordering_fields = ['created_at','updated_at','priority','next_follow_up_date','status','school_name']`; `@action(detail=True, methods=['post']) assign`; `@action(detail=True, methods=['post'], permission_classes=[IsAdminOrSuperuser]) provision`; `@action(detail=False, methods=['get']) assignees`. |
| `SalesAnalyticsView(APIView)` | `marketing/api_views.py` | `get()` → `build_analytics(scope_leads_for(request.user), request.user)`. |
| `MarketingCampaignViewSet(ModelViewSet)` | `marketing/api_views.py` | `permission_classes=[IsSalesOrAdmin]`; create/update restricted to `DRAFT`; `@action preview`, `@action launch` (→ `claim_campaign_for_dispatch` + `CampaignDispatchWorker.launch(background=True)`), `@action test_send`, `@action recipients` (paginated `CampaignRecipientLog`). |
| `ProvisionTenantView(APIView)` | `marketing/api_views.py` | `permission_classes=[IsAdminOrSuperuser]`; `post()` validates lead is `READY_FOR_APPROVAL`, calls `provision_tenant_for_lead`, transitions to `APPROVED`. |

### New frontend classes/components (React function components)

| Component | File | Responsibility |
|---|---|---|
| `SalesFilters` | `SalesFilters.jsx` | Controlled inputs → `salesStore.setQuery` (debounced search); emits analytics-affecting filter changes. |
| `BulkActionsBar` | `BulkActionsBar.jsx` | Renders only when `selectedIds.length`; legality-aware status options per `salesConstants`. |
| `LeadCreateModal` | `LeadCreateModal.jsx` | Uses `usePremiumNotification().confirm` on close-with-dirty-state; client-side validation mirrors serializer. |
| `SalesPagination` | `SalesPagination.jsx` | Page/page-size; disables while `isLoading`. |
| `CampaignComposer` | `Campaigns/CampaignComposer.jsx` | Segment builder (statuses/sources/levels/demo-only/hand-picked) + merge-tag insertion + live `preview` call (debounced). |
| `CampaignDetail` | `Campaigns/CampaignDetail.jsx` | Progress polling for `PROCESSING`; recipient log table; retry affordance (admin). |

### Modified classes

| Class | File | Change |
|---|---|---|
| `SalesLeadSerializer` | `marketing/serializers.py` | Add computed fields (`days_open`, `is_overdue`, `assigned_to_name`, `referred_by_name`); workflow-aware `validate_status`; `assigned_to` read-only for SALES. |
| `SalesLeadViewSet` | `views.py` → `api_views.py` | Gains scoping, filters, ordering, and actions (see Files/Functions). |
| `MarketingCampaign` (model) | `marketing/models.py` | **No new fields.** Add only a helper `claim_for_dispatch()` used by the view; preserves the "never alter schema for campaigns" rule. |
| `GenesisSeedingService` | `marketing/services.py` | `provision_new_tenant` gains idempotency + `reset_password` flag (see Functions). |

### Removed classes

- None. All existing classes are preserved or relocated.

---

## Dependencies

- **No new Python packages.** `django-filter==25.2` is already pinned (`requirements.txt`) and registered in `INSTALLED_APPS` (`settings.py:144`).
- **No new npm packages.** Drag-and-drop stays on native HTML5 DnD; sorting/filtering/pagination are hand-rolled Zustand + `URLSearchParams` (consistent with the repo's "no Axios/React Query" convention in `.agents/AGENTS.md`).
- **Reused infrastructure:** `api/auth/client.js` (`apiGet/apiPost/apiPatch/apiDelete`, token refresh, error `.data`), `PremiumNotificationProvider` (`notify`, `confirm`), `useTitle`, `styles/variables.css` tokens, DRF `PageNumberPagination` (global `PAGE_SIZE=50`; the Sales list will set `page_size` per request), `portal.exceptions.global_exception_handler`.
- **Integration requirement:** `marketing/api_urls.py` must resolve under the existing `/marketing/internal/` prefix that `PortalFrontEnd/src/api/sales.js` already targets (`API_BASE = '/marketing/internal'`). Verify in `Website_Portal/Website_Portal/urls.py` before changing.
- **RBAC integration (decision needed at implementation time):** sensitive actions (`provision`, `launch`) are role-gated (`IsAdminOrSuperuser`). If you want them to honour the custom `accounts.Role` permission system, also gate via `portal.api.permissions.HasRequiredPermission` with new codenames (`marketing.provision_tenants`, `marketing.launch_campaigns`). This plan defaults to role-gating for consistency with the existing `IsSalesOrAdmin`; flag if you prefer permission-gating.

---

## Testing

### Backend (Django `TestCase` + `APIClient`, per `accounts/tests.py` conventions)

Run from `Website_Portal/`:
```bash
../env/Scripts/python.exe manage.py test marketing --verbosity=2
```

Required coverage (new files):
- **`marketing/test_sales_api.py`**
  - Scoping: a SALES user retrieves only leads `assigned_to` them or unassigned; ADMIN retrieves all.
  - Transitions: `PENDING → READY_FOR_APPROVAL` rejected (400); `CONTACTED → READY_FOR_APPROVAL` accepted; SALES setting `APPROVED` rejected; ADMIN setting `APPROVED` accepted.
  - Assignment: SALES cannot change `assigned_to`; ADMIN can; `assignees` returns only `role=SALES` users.
  - Filters/ordering: `status` multi-select, `search`, `needs_follow_up`, `ordering=-priority`.
  - Analytics: counts match a seeded fixture; `conversion_rate` = approved ÷ all × 100.
  - Public intake regression: `POST /marketing/leads/` still returns 201 (keeps the landing page working).
  - Profile: password policy rejection, duplicate-email rejection, successful rename resyncs `username_handle`.
- **`marketing/test_campaign_api.py`**
  - `preview` recipient count matches `CampaignAudienceResolver`.
  - Double `launch` on the same campaign dispatches once (idempotency guard).
  - SALES cannot `launch` if the phase decides launch is admin-only.
- **`marketing/test_provisioning.py`**
  - SALES `POST .../provision/` → 403.
  - ADMIN provisioning a `READY_FOR_APPROVAL` lead creates a School + admin user, sets status `APPROVED`, and is **idempotent** on re-run (no duplicate School, no error).
  - Subdomain collision is handled deterministically.
- **Regression:** existing `marketing/tests.py` (campaign engine) must remain green.

### Frontend

- `npm run lint` and `npm run build` in `PortalFrontEnd/` (build also runs `scripts/verify-build.js`).
- Manual QA matrix (both `[data-theme='dark']` and `light`):
  1. `/dashboard` for a SALES user lands on `/sales/dashboard` (the previously fixed dispatcher).
  2. Search/filter/sort/pagination round-trips and reflects in the URL-independent store.
  3. Kanban drag between legal columns persists; illegal drops are blocked with a toast.
  4. Lead creation validates and appears in the list; phone/email errors surface inline.
  5. Detail pane: `Escape` closes, focus is trapped, activity logs append without `alert()`.
  6. Assignment (admin) updates the list and the assignee filter.
  7. Phase 3: campaign preview math matches backend; launch shows progress; recipient log renders.
  8. Phase 4: admin "Approve & Provision" shows subdomain/admin handle; SALES never sees the control.
- **No JS unit-test runner exists** in `PortalFrontEnd/package.json`; do not add one in this program (keep scope). If desired later, that is a separate initiative.

### Validation strategy

- Add tests **before** changing `GenesisSeedingService` (its current idempotency behaviour is unverified) and before refactoring the viewset, so green-to-green is provable.
- Each phase ends with: `manage.py test marketing` green + `npm run build` green + the manual QA subset for that phase.

---

## Implementation Order

### Phase 0 — Safety net (do first)
1. Reference-search `SalesLeadViewSet`, `LeadActivityViewSet`, `SalesProfileUpdateView`, `IsSalesOrAdmin` before moving anything (`.agents/AGENTS.md` requires this).
2. Write `marketing/test_sales_api.py` / `test_provisioning.py` against **current** behaviour to capture the baseline (especially `GenesisSeedingService` re-run behaviour).
3. Confirm final URL prefix is `/marketing/internal/` by inspecting `Website_Portal/Website_Portal/urls.py` and the existing `PortalFrontEnd/src/api/sales.js`.

### Phase 1 — Backend backbone
4. `marketing/workflow.py` (transitions + `ADMIN_ONLY_STATUSES`).
5. `marketing/permissions.py` (extract `IsSalesOrAdmin`, add `IsAdminOrSuperuser`).
6. `marketing/filters.py` (`InstitutionalLeadFilter`).
7. `marketing/api_serializers.py` + extend `SalesLeadSerializer` (computed fields, workflow validation).
8. `marketing/api_views.py` (scoping, filters, ordering, `assignees`, `assign`, `analytics`) and `marketing/api_urls.py`.
9. Update `marketing/urls.py`; leave `views.py` re-exports if referenced; run backend tests green.

### Phase 2 — Portal UI hardening
10. `api/sales.js` additions + `salesStore.js` query/pagination/analytics/selection state.
11. `salesConstants.js` (single source of truth for statuses/priorities/sources/levels).
12. `SalesFilters.jsx`, `SalesPagination.jsx`, `BulkActionsBar.jsx`, `LeadCreateModal.jsx`.
13. Rework `SalesDashboard.jsx`, `SalesKanban.jsx`, `SalesTable.jsx`, `LeadDetailPane.jsx`.
14. Replace `alert()` with `notify`/`confirm`; add dialog semantics/focus trap; tokenize `Sales.css`, `SalesStatusStates.css`, `SalesProfile.css` and add `parts/light-theme.css`.
15. `npm run lint` + `npm run build`; run the manual QA matrix rows 1–6.

### Phase 3 — In-portal SMS campaigns
16. `MarketingCampaignViewSet` + campaign serializers + `preview`/`launch`/`test_send`/`recipients` actions; add `claim_campaign_for_dispatch` for idempotency (validate the worker's concurrency behaviour first).
17. `test_campaign_api.py`; keep `marketing/tests.py` green.
18. Frontend `Campaigns/` components, `api/marketing.js`, routes/paths, Sidebar entry; QA row 7.

### Phase 4 — Admin onboarding
19. `GenesisSeedingService` idempotency hardening + `reset_password` flag (tests first).
20. `ProvisionTenantView` (admin-only) wired to the `provision` action; `ProvisionTenantSerializer`.
21. `LeadDetailPane` admin "Approve & Provision" panel + confirmation modal + credential handling (never render the password; rely on `LeadNotificationService` email).
22. `test_provisioning.py` green; QA row 8.

### Phase 5 — Cross-cutting polish & close-out
23. `marketing/signals.py` post-save audit: status/assignee changes append a `LeadActivity`; `notify_lead_assigned` emails the assignee.
24. Notification of overdue/needs-attention via the existing `notification_service.py` hooks (config-gated by the existing `NOTIFY_ADMIN_*` / `SEND_APPLICANT_*` settings pattern).
25. Rebuild the SPA (`npm run build`) and publish (`python manage.py collectstatic --no-input`) — the same pipeline as `Website_Portal/build.sh`.
26. Update docs: add a short "Sales module" section to `.agents/AGENTS.md` backend app map / frontend structure, and note the new endpoints.

### Sequencing notes / risks to resolve during implementation
- **Concurrency (Phase 3):** verify whether `CampaignDispatchWorker.launch(background=True)` is safe against duplicate dispatch; the idempotency claim is mandatory before exposing launch in the UI.
- **Provisioning (Phase 4):** current `provision_new_tenant` **raises** on an existing subdomain and resets the admin password on re-run — both must be corrected (with tests) before exposing it.
- **Scoping policy (Phase 1):** the default "unassigned + mine" is a product decision. If sales reps should see *only* their own leads, change `scope_leads_for` accordingly; if managers need team views, introduce a `SALES_MANAGER` capability rather than overloading `SALES`.
- **Campaign schema rule:** do not add audience fields to `InstitutionalLead`; keep runtime resolution via `CampaignAudienceResolver`.
- **Dependency discipline:** no new packages; reuse `django-filter`, native DnD, and the existing API client/notification/theme systems.

---

## Delivery Status (implemented)

### Phase 5 — cross-cutting polish (implemented, awaiting verification)
- `marketing/signals.py` (previously empty): `capture_lead_previous_state` (pre_save)
  + `audit_lead_lifecycle` (post_save). Diffs the **persisted** row (not a stale
  in-memory snapshot), honours `update_fields`, and uses `dispatch_uid` so
  re-importing cannot double-register receivers.
- `marketing/apps.py`: `MarketingConfig.ready()` imports the signals module
  (auto-discovered from the bare `"marketing"` entry in `INSTALLED_APPS`).
- `marketing/notification_service.py`: `LeadNotificationService.notify_lead_assigned()`
  — best-effort, gated by `NOTIFY_ASSIGNEE_ON_LEAD_ASSIGNED`.
- `Website_Portal/settings.py`: added `NOTIFY_ASSIGNEE_ON_LEAD_ASSIGNED` (default True).
- `marketing/api_views.py`: `perform_update` passes `_audit_actor`; `assign` and
  `provision` set `lead._audit_actor` so audit entries are attributed.
- `marketing/test_lead_audit_signals.py`: 6 tests (status audit, no-op update,
  assignment audit + email, notification opt-out, approval audit, provisioning audit).
- `.agents/AGENTS.md`: added a "Sales CRM (`marketing`)" section (step 26).

**To verify (backend-only — no frontend rebuild required):**
```bash
cd Website_Portal
../env/Scripts/python.exe manage.py check
../env/Scripts/python.exe manage.py test marketing.test_lead_audit_signals
../env/Scripts/python.exe manage.py test marketing
```
Expected: 6/6 new tests pass; full `marketing` = 71 tests with only the 2
pre-existing failures noted below.

**Phases 0–4 delivered and verified. Phase 5 implemented but NOT yet verified (shell unavailable — see below).**

### Backend (Website_Portal/marketing)
- **New:** `workflow.py`, `permissions.py`, `filters.py`, `api_serializers.py`, `api_views.py`, `api_urls.py`, `test_sales_api.py`, `test_campaign_api.py`, `test_provisioning.py`, `migrations/0003_*` (3 indexes).
- **Modified:** `serializers.py` (scoping + computed fields + workflow validation), `models.py` (indexes only), `views.py` (public intake + compat re-exports), `urls.py`, `services.py` (idempotent provisioning).
- **Endpoints:** `sales-leads/` (+`assignees`, `assign`, `provision`), `lead-activities/`, `analytics/`, `profile/`, `campaigns/` (+`preview`, `launch`, `recipients`).

### Frontend (PortalFrontEnd/src)
- **New:** `pages/Sales/{salesConstants.js,SalesFilters.jsx,SalesPagination.jsx,BulkActionsBar.jsx,LeadCreateModal.jsx,LeadCard.jsx,SalesEnhancements.css}`, `pages/Sales/Campaigns/{CampaignList.jsx,CampaignComposer.jsx,CampaignDetail.jsx,Campaigns.css}`, `api/marketing.js`.
- **Rewritten:** `store/salesStore.js`, `api/sales.js`, `SalesDashboard.jsx`, `SalesKanban.jsx`, `SalesTable.jsx`, `LeadDetailPane.jsx`.
- **Modified:** `routes/index.jsx`, `routes/paths.js`, `Layout/Sidebar.jsx`, `Sales.css`, `SalesStatusStates.css`.

### Two real bugs fixed
1. `assigned_to` resolved through the tenant-aware `User.objects` manager → platform-level (school-less) Sales accounts were invisible, so assignment/self-claim returned 400. Now uses `User.unfiltered_objects` filtered to assignable roles.
2. `LeadActivityViewSet` was unscoped — any rep could read any lead's activity timeline. Now scoped via `scope_leads_for`.

### Documented deviations from the plan
- **No `parts/light-theme.css`**: light-theme support was achieved by tokenising the existing `Sales.css`/`SalesStatusStates.css` and using theme tokens in the new stylesheet, avoiding interaction with the repo's CSS-split tooling.
- **No model-level `clean()` transition enforcement**: enforcing transitions on every model save would break Django-admin ops and out-of-band provisioning. Legality + role rules are enforced at the API boundary (`workflow.assert_transition`), which is the portal path.

### Verification
- `manage.py check` — clean.
- `manage.py test marketing.test_sales_api marketing.test_campaign_api marketing.test_provisioning` — **38/38 pass**.
- `manage.py test marketing` — 65 tests; only **2 pre-existing failures** remain, both in prior uncommitted work (`marketing/tests.py` references `InstitutionLevelChoices.SHS`, which the uncommitted `campaign_engine` work removed; both absent from `HEAD`).
- `npx eslint` on all Sales/authored modules — **0 errors** (repo-wide `Sidebar.jsx`/`routes/index.jsx` lint debt is pre-existing and untouched).
- `npm run build` — ✅ (integrity checks pass); `manage.py collectstatic` — ✅ published.
