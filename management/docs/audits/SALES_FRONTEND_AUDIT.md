# Sales Frontend Audit — PortalFrontEnd

**Scope:** `PortalFrontEnd/src/pages/Sales/**`, `PortalFrontEnd/src/store/salesStore.js`,
`PortalFrontEnd/src/api/sales.js`, `PortalFrontEnd/src/api/marketing.js`, plus the
Sales routes/sidebar entries. Cross-checked against the backend contract in
`Website_Portal/marketing/` (`api_views.py`, `api_serializers.py`, `serializers.py`,
`filters.py`, `workflow.py`, `models.py`, `campaign_engine.py`).

**Method:** static inspection of every Sales source + its stylesheets and the
serializers/viewsets it consumes. No runtime server was available, so severity of
runtime-only items is inferred from code paths and marked as such.

**Audited revision:** `aa29d2b3` (`staging`).

---

## 1. Executive summary

The Sales module is functionally real: lead CRUD-minus-delete, workflow-guarded status
transitions, filtering/sorting/pagination, an activity timeline, SMS campaigns and admin
tenant provisioning are all wired end-to-end. The weaknesses are concentrated in
**styling architecture, responsive layout, and state consistency**, not in raw feature count.

The three findings that will bite users first:

1. **The Add-lead modal and campaign composer can render with no form grid** because the
   base `.sales-form-grid` rule only exists in `SalesProfile.css`, which is emitted as a
   **separate lazy CSS chunk** (`SalesProfile-*.css`). Unless the user has visited
   `/sales/profile` first, `.sales-form-grid` is an unstyled block container.
2. **The lead table cannot be horizontally scrolled** on narrow screens — columns are
   clipped and unreachable (`overflow: hidden` on the container, no `overflow-x` on the
   scroller).
3. **A partially-failing bulk status update visually reverts rows that already saved**,
   because each failure restores a whole-array snapshot and no refetch reconciles.

Severity counts: **5 High**, **15 Medium**, **10 Low**.

---

## 2. Severity index

> **Remediation status:** all five **High** findings (`C1`–`C5`) are fixed. `M9`/`M10`
> (tokenisation), `M11`/`M12` (kanban responsive/scroll model) and `L1`/`L2` (dead CSS) are
> fixed too. `M3` is now fixed end-to-end — both writes — see `SALES_REMEDIATION_PLAN.md` §11. See
> `SALES_FRONTEND_REMEDIATION_PLAN.md` §19 for the implementation log.

| ID | Sev | Area | Summary |
|----|-----|------|---------|
| C1 | High | Styling | ~~`.sales-form-grid` base rule only in lazy `SalesProfile.css` → modal/composer grid unstyled~~ **FIXED** |
| C2 | High | Responsive | ~~Lead table has no horizontal scroll; columns clipped on mobile/tablet~~ **FIXED** |
| C3 | High | Correctness | ~~Partial bulk-status failure restores stale snapshot; no reconciliation~~ **FIXED** |
| C4 | High | Correctness | ~~`overdue` filter is invisible & un-toggleable (missing from `DEFAULT_QUERY`/`activeCount`)~~ **FIXED** |
| C5 | High | Accuracy | ~~"Your pipeline is empty" shown when filters match nothing (misleading copy)~~ **FIXED** |
| M1 | Med | Dead code | Local `claimLead` duplicates an unused store action |
| M2 | Med | CRUD gap | No lead delete/archive, no bulk assign, no merge/dedupe |
| M3 | Med | Correctness | ~~Activity `next_follow_up_at` is a DateTime; bare `YYYY-MM-DD` **returns 400 and loses the whole note**~~ **FIXED** — and the lead's `next_follow_up_date` was silently failing the same way |
| M4 | Med | CRUD gap | Campaigns: no pagination/filter/sort/delete; recipients unpaginated |
| M5 | Med | Inconsistency | `STATUS_TONE` re-declared in `CampaignList.jsx` instead of shared constants |
| M6 | Med | Inconsistency | Priority shown raw (`HIGH`) vs labelled chips (`High`) |
| M7 | Med | CRUD gap | `lead_source` / `institution_level` not editable after creation |
| M8 | Med | Correctness | Pickers omit ADMINs that the API accepts → existing assignee shows blank |
| M9 | Med | Styling | ~~`SalesProfile.css` fully hardcoded dark; light theme breaks~~ **FIXED** |
| M10 | Med | Styling | ~~`Sales.css` hardcoded colours break light theme~~ **FIXED** |
| M11 | Med | Responsive | ~~Kanban wraps instead of scrolling; skeleton overflows 1025–1200px~~ **FIXED** |
| M12 | Med | Responsive | ~~Kanban columns have no max-height/scroll → unbounded page height~~ **FIXED** |
| M13 | Med | A11y | No focus trap in dialogs; clickable overlay not keyboard-reachable; ~~misleading row cursor~~ **FIXED** |
| M14 | Med | Inconsistency | Three different "full name" formats for the same person |
| M15 | Med | Inconsistency | `columnLabel()` duplicates `statusLabel()` |
| L1 | Low | Dead CSS | ~~`.sales-form-group.full-width` never applied~~ **FIXED** |
| L2 | Low | Dead CSS | ~~`.neumorphic-*` block unused~~ **FIXED** |
| L3 | Low | UX | `SalesErrorState` can print a raw object |
| L4 | Low | UX | No busy state while saving detail edits |
| L5 | Low | Accuracy | Kanban "Approved" hint depends on current page only |
| L6 | Low | UX | Escape handler re-binds on every keystroke |
| L7 | Low | UX | Provisioning makes the lead vanish from the board without explanation |
| L8 | Low | Accuracy | `referred_by_name` / `last_contacted_date` serialized but never surfaced |
| L9 | Low | UX | No scroll-lock behind the modal |
| L10 | Low | Perf | Analytics refetched N+1 times per bulk action |

---

## 3. High-severity findings

### C1 — Add-lead modal / campaign composer lose their form grid (styling architecture)

**Where**
- `SalesProfile.css:50-54` — the only base definition:
  ```css
  .sales-form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; }
  ```
- Consumers: `LeadCreateModal.jsx:147`, `CampaignComposer.jsx:52`, `SalesProfile.jsx:88`.
- `SalesEnhancements.css:476-479` only supplies a **media-query override** for the same
  selector — there is no base rule there.

**Why it matters.** `SalesProfile.jsx` is a `lazy()` route (`routes/index.jsx:39`) that
imports `./SalesProfile.css`. Vite emits it as a standalone asset — confirmed in the built
output as `Website_Portal/staticfiles/assets/SalesProfile-725AJO6K.css`, separate from
`SalesDashboard-CLpvgF07.css`. Lazy-route CSS is only injected when that route's chunk
loads. So on a cold visit to `/sales/dashboard`, `.sales-form-grid` has **no base rule**,
and the Add-lead modal renders as a single unbounded stack with no column layout or gap.
Same for the campaign composer on `/sales/campaigns`. Visiting `/sales/profile` once
"fixes" it for the rest of the session, which makes the bug intermittent and easy to miss
in QA.

**Fix.** Move the base `.sales-form-grid` (and the responsive override) into
`SalesEnhancements.css` next to `.sales-form-group`, and delete the duplicate from
`SalesProfile.css`. Then confirm `SalesProfile.jsx` still lays out correctly.

---

### C2 — Lead table has no horizontal scroll (responsive)

**Where**
- `Sales.css:266-273` — `.sales-table-container { overflow: hidden; }`
- `Sales.css:275-279` — `.sales-table-wrapper { overflow-y: auto; }` (no `overflow-x`)
- `Sales.css:297-300` — `.sales-table td { white-space: nowrap; }`

**Why it matters.** Eight columns with `nowrap` exceed a phone/tablet viewport. The wrapper
cannot scroll horizontally and the ancestor clips, so the trailing columns (Assignee,
Follow-up) are simply unreachable — not merely cramped. There is no mobile card fallback
either; the List view is unusable below ~1000px.

**Fix.** Add `overflow-x: auto` to `.sales-table-wrapper` (and remove `overflow: hidden`
from the container, or scope it to `overflow: clip`), plus a min-width on `.sales-table`.
Better: render a stacked card list under a breakpoint, mirroring `LeadCard`.

---

### C3 — Partial bulk status update corrupts the visible list

**Where**
- `salesStore.js:168-187` (`bulkUpdateStatus`) — sequential `await updateLeadStatus(...)`.
- `salesStore.js:143-166` (`updateLeadStatus`) — captures `snapshot = get().leads` (the
  **whole array**) and, on failure, does `set({ leads: snapshot })`.

**Why it matters.** If 4 of 5 leads update and the 5th fails, the failure handler restores
the snapshot taken at the start of *that* call. Because the previous successes already
mutated `leads`, the restore reintroduces the old status for rows 1–4 in the UI even though
the server saved them. `bulkUpdateStatus` then clears the selection and calls
`fetchAnalytics()` but **never `fetchLeads()`**, so the stale statuses persist until the
next query change. The toast ("Updated 4, failed 1") contradicts the board.

**Fix.** Make the revert per-lead (`lead.uuid === leadId` only), and always
`await fetchLeads()` at the end of `bulkUpdateStatus`. Consider a real bulk endpoint
instead of N PATCHes.

---

### C4 — The `overdue` filter is a phantom state

**Where**
- `SalesDashboard.jsx:110-117` — the attention chip runs `setQuery({ overdue: true })`.
- `salesStore.js:20-31` — `DEFAULT_QUERY` has **no `overdue` key**.
- `SalesFilters.jsx:62-70` — `activeCount` does not count `overdue`, and there is no chip
  or toggle that can set it back to `false`.

**Why it matters.** The backend supports `overdue` (`filters.py:82-93`), so the filter
works — invisibly. After clicking the attention chip the list silently narrows, the
"Clear (n)" badge undercounts, and the only way to remove the filter is "Clear" (which
resets everything) or a page reload. If the user then toggles another chip, `overdue`
rides along and they cannot explain the missing rows.

**Fix.** Add `overdue: false` to `DEFAULT_QUERY`, include it in `activeCount`, and render
an "Overdue" chip in `SalesFilters` that mirrors the attention chip.

---

### C5 — Empty state lies when filters match nothing

**Where** `SalesDashboard.jsx:54-59`

```jsx
if (isLoading && leads.length === 0) return <SalesSkeleton />;
if (error && leads.length === 0) return <SalesErrorState ... />;
if (leads.length === 0) return <SalesEmptyState />;
```

`SalesEmptyState` (`SalesStatusStates.jsx:21-31`) says *"Your pipeline is empty — Leads
captured from the marketing site will automatically appear here."* That copy is only true
when there are genuinely zero leads. With an active filter that matches nothing, it is
factually wrong, and `SalesPagination` returns `null` at `count === 0`
(`SalesPagination.jsx:14`), so the user also loses the "showing 0 of N" context.

**Fix.** Branch on whether any filter is active (`activeCount > 0`) and show a
"No leads match these filters" state with a Clear-filters button.

---

## 4. Medium-severity findings

### M1 — Dead/duplicated `claimLead`
`LeadDetailPane.jsx:123-130` defines a local `claimLead` that calls
`updateLeadDetails(leadId, { assigned_to: user.id })`. The store already exposes a
`claimLead` action (`salesStore.js:206-216`) that nothing imports. Two implementations of
one behaviour; remove the store action or use it.

### M2 — Missing CRUD surfaces (lead)
Create ✔ (`LeadCreateModal`), Read ✔ (kanban/table/detail), Update ✔ (status/details/
assign), **Delete ✘**. The backend deliberately blocks it
(`SalesLeadViewSet.http_method_names`, `api_views.py:154`, and the docstring on line 149),
so this is an intentional gap rather than a bug — but there is consequently no way to
retire a junk/spam lead, and no soft-delete/archive path. Also absent: **bulk assign**
(`BulkActionsBar.jsx:84-86` only tells admins to use the detail pane), and any
duplicate-detection/merge even though `school_name` is not unique.

### M3 — Activity follow-up date is a date where the API expects a datetime
`LeadDetailPane.jsx:465-472` renders `<input type="date">` and submits
`next_follow_up_at: nextFollowUp` (line 158) in the `POST /lead-activities/` body. The model
field is a `DateTimeField` (`marketing/models.py:94`) and `LeadActivitySerializer` exposes it
as a writable `next_follow_up_at` (`marketing/serializers.py:27`). DRF's `DateTimeField`
expects a **full ISO-8601 datetime**; a bare `2026-09-14` does not match the default input
formats (Django's `parse_datetime` requires an `HH:MM` component), so the request is
normally rejected with `400 {"next_follow_up_at": ["Datetime has wrong format..."]}`. Because
this field is bundled into the *activity* payload, the failure is not isolated: selecting a
follow-up date causes the **entire activity log to fail** and the note is lost, while the
error surfaces only as a generic toast (`LeadDetailPane.jsx:167-169`).

The same bare date is also PATCHed into `next_follow_up_date` (`LeadDetailPane.jsx:161`),
which is likewise a `DateTimeField` (`models.py:51`) and has the same problem.

**Fix.** Use a `datetime-local` input (or append `T00:00:00` with an explicit offset) and
keep the two writes consistent.

**Status: proven.** `settings.py` declares no `DATETIME_INPUT_FORMATS`, so DRF's default
ISO-8601-only parsing applies. This is now asserted by
`marketing/test_lead_activities_api.py::LeadActivityFollowUpDateTests::test_date_only_follow_up_is_rejected`
(and the ISO-accepted counterpart).

**Fixed (remediation P5.2), but not as proposed below.** The `datetime-local` control is
rejected as the fix: it changes the UX (reps pick days, not times) and would still leave the
lead PATCH sending whatever the control emits. Instead `toIsoDateTime`
(`PortalFrontEnd/src/pages/Sales/salesConstants.js`) normalises the picked day to
`YYYY-MM-DDT00:00:00` by string concatenation — no `Date` round-trip, so the picked calendar day
cannot shift across a timezone — and `LeadDetailPane.jsx` sends it for **both** writes, with the
follow-up sync now reported separately so its failure can no longer be mistaken for a lost note.
This section originally described only the activity write; a second test class
(`LeadFollowUpDateWriteTests` in `marketing/test_lead_activities_api.py`) now pins the lead-side
write as well. See `SALES_REMEDIATION_PLAN.md` §11.

### M4 — Campaign CRUD/pagination gaps
- `CampaignList.jsx:33` calls `getCampaigns()` with no params; the viewset paginates
  (`SalesLeadPagination`, default 25, `api_views.py:341`), so a 30-campaign tenant sees 25
  with no way to reach the rest — and no indication that more exist.
- No search, filter, sort, or status filter on the campaign list.
- No delete/deactivate; the UI has no affordance and the viewset does not expose it.
- `CampaignDetail.jsx:39` requests `page_size: 25` recipients and never paginates; the
  `recipients` action *is* paginated (`api_views.py:417-427`), so records are hidden.
- `DISPATCHABLE = ['DRAFT', 'PAUSED_FAILED']` (line 18) gates **Launch**, but
  `PAUSED_FAILED` is set by the dispatcher on failure and the UI offers no explicit
  "resume failed sends" action or explanation — the operator must infer it from the edit
  panel.

### M5 — `STATUS_TONE` duplicated for campaigns
`CampaignList.jsx:12-18` re-declares a `STATUS_TONE` map for campaign statuses. The Sales
module's stated contract (`salesConstants.js` header, and `.agents/AGENTS.md:62-63`) is one
shared vocabulary. Extend `salesConstants.js` with campaign tones/labels instead of a local
copy; note campaign statuses are also rendered raw uppercase (`DRAFT`, `PAUSED_FAILED`)
rather than human labels.

### M6 — Priority rendered inconsistently
`SalesTable.jsx:116`, `LeadCard.jsx:49` and `LeadDetailPane.jsx:337` print the raw enum
(`HIGH`, `MEDIUM`, `LOW`) while the filters and pickers use `LEAD_PRIORITIES` labels
(`High`, `Medium`, `Low`). Add a `priorityLabel()` helper next to `statusLabel()` and use
it everywhere.

### M7 — Some lead fields are create-only
`LeadDetailPane.jsx:16-20` (`EDITABLE_FIELDS`) covers name, priority, contact, location,
population, current system, pain points, modules and subdomain — but **not** `lead_source`
or `institution_level`, both of which are editable at creation. A mis-tagged inbound lead
cannot be corrected in the portal. `last_contacted_date` is serialized and never shown.

### M8 — Assignee picker excludes ADMINs the API accepts
`api_views.py:189` returns only `role=SALES` from `.../assignees/`, while
`SalesLeadSerializer.assigned_to` (`serializers.py:36-38`) and `LeadAssignSerializer`
(`api_serializers.py:37-43`) both accept `SALES` **or** `ADMIN`. So an admin assigned to a
lead will not appear in `SalesFilters`' assignee dropdown (`SalesFilters.jsx:106-110`) or
the detail-pane reassign select (`LeadDetailPane.jsx:241-243`); the select's value is then
not among its options, rendering as blank/Unassigned and making the lead look unowned.

### M9 — `SalesProfile.css` is entirely un-tokenised
Every colour is a literal: `#94a3b8` (line 21), `rgba(30,41,59,0.6)` / `rgba(51,65,85,0.5)`
(26-27), `#e2e8f0` (41), `#cbd5e1` (69), `rgba(15,23,42,0.5)` / `rgba(71,85,105,0.5)` /
`#f8fafc` (73-77), `#06b6d4` (84), plus the `#34d399` / `#f87171` status tints. Under
`[data-theme='light']` the profile renders as a **dark card on a light page**, and the
focus ring uses a cyan that is not `--primary-accent` (`#0284c7` in light). This contradicts
the plan note that the profile was tokenised. It also mixes label conventions: this file
styles `.sales-form-group label` (line 66) while the shared sheet styles
`.sales-form-group > span` (`SalesEnhancements.css:299`). Button naming diverges too —
`.btn-sales-primary` here vs `.sales-btn-primary` in `Sales.css:546`.

**Status: fixed (remediation P3.2).** Every literal above is now a theme token
(`--color-text-*`, `--glass-bg`/`--glass-border`/`--glass-shadow`, `--color-surface*`,
`--primary-accent` + `--primary-accent-rgb`, `--card-bg-success`/`--card-bg-danger`,
`--color-success`/`--color-danger`). The two button vocabularies were collapsed onto the
shared `.sales-btn-primary` (+ `.sales-btn-inline` for auto width) and the now-empty
`.btn-sales-primary` rules deleted. While there, the profile's bare-`<input>` rules were
**scoped to `.sales-profile-container`** — unscoped, `.sales-form-group input` (specificity
0,1,1) outranked the shared `.sales-input` (0,1,0) and restyled the Add-lead modal's fields
whenever the profile chunk had been loaded.

### M10 — `Sales.css` core tokens vs hardcoded darks
These bypass the theme and will look wrong in light mode:

| Line(s) | Value | Effect in light theme |
|---|---|---|
| 56-58 | `rgba(8,145,178,.5)`, `#fff`, black shadow | active toggle becomes a low-contrast teal block |
| 62-63 | `#fff` on `rgba(255,255,255,.05)` | hover text nearly invisible on white |
| 109 | `#ef4444` | ignores `--color-danger` |
| 173 | `rgba(51,65,85,.5)` | dashed empty-column border invisible on light |
| 229-230 | `#fb7185`, `#60a5fa` | tailwind literals instead of `--color-danger` / `--primary-accent` |
| 368, 404 | `rgba(51,65,85,.5)` | detail-pane dividers vanish on light |
| 459-460, 467 | `rgba(6,182,212,…)`, `rgba(51,65,85,.5)` | timeline dot/line not tokenised |
| 548, 550, 560 | `rgba(8,145,178,.8)`, `#fff` | primary button not `--primary-accent` |

`SalesStatusStates.css` was properly tokenised (`var(--color-text-light)`,
`var(--color-danger)`, `var(--color-surface-hover)`) — `Sales.css` and `SalesProfile.css`
were not, which is the incoherence.

**Status: fixed (remediation P3.2).** Every row of the table above now resolves through a
theme token: the view toggle uses `--primary-accent` / `--text-on-header` /
`--color-surface-hover`; `.sales-error` uses `--color-danger`; the kanban dashed border,
detail-pane dividers and activity timeline use `--glass-border`; lead-card hover and the
activity dot use `--primary-accent` with `rgba(var(--primary-accent-rgb), …)` for glows;
the priority chips use `--card-bg-danger`/`--card-bg-primary` with `--color-danger`/
`--primary-accent`; and `.sales-btn-primary` now mirrors the app-wide `.btn-primary`
(`--gradient-primary` + `--text-on-header`, hover via `filter: brightness(1.08)`).

Only theme-neutral `rgba(0, 0, 0, …)` values remain, where they belong: drop shadows
(`.sales-view-toggle button.active`) and the modal/slide-over backdrops
(`.sales-detail-overlay`), which should read as black in both themes.

### M11 — Kanban wraps where it should scroll
`Sales.css:113-125` puts `overflow-x: auto` on `.sales-kanban-container` and then
`flex-wrap: wrap` on `.sales-kanban-board`. With `min-width: 280px` columns, four columns
need ≈1180px; below that they wrap onto multiple rows, so the intended horizontal-scroll
board behaviour never happens and drag targets jump between rows. `SalesStatusStates.css`
has the same class of problem: `.sales-skeleton-container` is `repeat(4, 1fr)` with
`min-width: 300px` columns and only collapses at `max-width: 1024px`, so at 1025–1200px it
overflows its parent.

### M12 — Kanban columns are unbounded in height
`.sales-kanban-col-body` (`Sales.css:164-169`) has no `max-height`/`overflow-y`, and
`.custom-scrollbar` is applied in `SalesKanban.jsx:75` without any Sales-scoped definition.
A busy stage produces a very tall column, dragging the whole page (and the header, filters
and pagination) with it. Columns also size independently, so the board is ragged.

### M13 — Accessibility gaps
- `LeadDetailPane` (`174-182`) and `LeadCreateModal` (`128-135`) declare
  `role="dialog" aria-modal="true"` and focus the pane, but there is **no focus trap** —
  Tab walks into the page behind the overlay. `SalesDashboard.jsx:140-149` even renders the
  overlay before the pane, so the first Tab target after opening is the overlay itself.
- The backdrop `<div className="sales-detail-overlay" onClick={...} aria-hidden="true">`
  (`SalesDashboard.jsx:142-146`) is clickable but not focusable or key-operable; an
  `aria-hidden` element carrying an interaction handler is contradictory.
- ~~`Sales.css:302-306` gives table rows `cursor: pointer`, but `<tr>` has no click handler
  — only the school-name button opens the pane (`SalesTable.jsx:100-106`). The visual
  affordance is false.~~ **FIXED** — resolved *toward* the affordance rather than by deleting it:
  the row now carries an `onClick` that opens the pane, so its `cursor: pointer` is honest. The
  school-name button stays as the keyboard- and screen-reader-operable control for the same
  action, and the bulk-select cell calls `stopPropagation` so ticking a box cannot also open the
  pane. This was a real trap in List mode: `.sales-table-link` has `padding: 0`
  (`SalesEnhancements.css:330-339`), so the clickable target was nothing but the name text —
  every other part of the row the cursor invited you to click did nothing.
- Kanban columns accept drag events on `<section>` (`SalesKanban.jsx:63-68`) with no
  keyboard equivalent; the per-card "Move to…" select is the compensating control (good).
- Positive: `aria-sort` on sortable headers, `aria-pressed` on chips/toggles, `aria-live`
  on the page indicator, `aria-label`s on icon-only controls, and the
  `.sales-visually-hidden` helper are all in place.

### M14 — Three "full name" formats for the same person
- `AssignableUserSerializer.get_full_name` (`api_serializers.py:28-31`) joins
  `first_name + other_names + last_name`.
- `SalesLeadSerializer._user_label` (`serializers.py:64-67`) uses
  `user.get_full_name() or username`. `User` does **not** override `get_full_name`
  (`accounts/models.py:245-323`), so this is Django's `first_name + last_name` and drops
  `other_names`.
- `User.__str__` (`accounts/models.py:319-323`) produces `"Last, First Other"`.

Net effect: the assignee dropdown can read "Ama Serwaa Mensah" while the Assignee column
reads "Ama Mensah" for the same rep. Pick one canonical formatter (preferably the
`AssignableUserSerializer` one) and reuse it.

### M15 — Duplicated label helper
`SalesKanban.jsx:8-9` defines `columnLabel()` which is byte-for-byte the behaviour of
`statusLabel()` in `salesConstants.js:71-72`. Import the shared one.

---

## 5. Low-severity findings

| ID | Detail |
|----|--------|
| L1 | `.sales-form-group.full-width` (`SalesProfile.css:62`) is never applied — Sales JSX uses `.sales-form-group-wide` (`LeadCreateModal.jsx:209`), defined in `SalesEnhancements.css:305`. |
| L2 | `.neumorphic-input` / `.neumorphic-textarea` (`Sales.css:522-544`) are referenced by no Sales component; legacy CSS. |
| L3 | `SalesErrorState` interpolates `error` directly (`SalesStatusStates.jsx:40`); a thrown non-Error could render `[object Object]`. |
| L4 | `updateLeadDetails` (`salesStore.js:218-232`) never toggles `isMutating`, so the detail pane's Save button (`LeadDetailPane.jsx:315`) shows no busy state. |
| L5 | The "Approved leads are not shown on the board" hint (`SalesKanban.jsx:55,104-108`) is computed from the **current page** of `leads`, so with filtering/pagination it appears unpredictably. |
| L6 | `LeadCreateModal`'s Escape listener depends on `form` (`LeadCreateModal.jsx:63-71`), re-registering a window listener on every keystroke. |
| L7 | After `provisionLead` succeeds the lead becomes `APPROVED`, which is not a kanban column (`salesConstants.js:47`), so the card silently disappears; only a toast and the detail-pane result block explain it. |
| L8 | `referred_by_name` and `last_contacted_date` are serialized (`serializers.py:52-54`) but never rendered anywhere in the Sales UI. |
| L9 | Neither modal nor slide-over locks body scroll; the background can scroll behind the overlay. |
| L10 | `updateLeadStatus` calls `fetchAnalytics()` on every success and `bulkUpdateStatus` calls it again (`salesStore.js:157,181`), so a 10-lead bulk action emits 10 extra analytics GETs on top of 10 PATCHes. |

---

## 6. Verified-working (no action needed)

- Workflow mirror is faithful: `workflow.py:20-29` ↔ `salesConstants.js:49-57`
  (`APPROVED` terminal; `REJECTED → PENDING/CONTACTED` revival; `ADMIN_ONLY_STATUSES =
  {APPROVED}`).
- Array query serialization is correct for django-filter: `api/sales.js:10-26` emits
  repeated keys and drops `false`/`null`/`''`; `filters.py` multi-choice filters consume
  them.
- Analytics DTO matches the dashboard exactly: `build_analytics` returns `totals.open`,
  `totals.won`, `conversion_rate`, `new_last_7_days`, `needs_attention.{overdue_followups,
  unassigned}` (`api_views.py:108-133`) — all consumed at `SalesDashboard.jsx:103-125`.
- Field-level error surfacing works: `error.data` → `fieldErrors` → inline
  `sales-field-error` (`salesStore.js:136`, `LeadCreateModal.jsx:116-125`,
  `LeadDetailPane.jsx:84-88`).
- Campaign preview shape matches the engine: `preview.audience.{matched,unique_recipients,
  invalid_phone,duplicate_phone}` and `preview.preview.{encoding,max_segments,samples}`
  (`api_views.py:368-378`, `campaign_engine.py:178-197`) ↔ `CampaignDetail.jsx:177-189`.
- Profile endpoint path is correct: `/marketing/internal/profile/`
  (`api_urls.py:24`) ↔ `SalesProfile.jsx:61`.
- Assignment semantics are correct: reps self-claim via PATCH and cannot reassign others;
  admins use the dedicated `assign` action (`serializers.py:96-110`,
  `api_views.py:194-200`, `api/sales.js:38-40`).
- Routes and sidebar agree: `routes/index.jsx:257-264`, `paths.js:34-39`,
  `Sidebar.jsx:199-216`.

---

## 7. Recommended remediation order

1. **C1** — relocate `.sales-form-grid` base rule (one-line move; unblocks all forms).
2. **C2** — add horizontal scroll to the table wrapper (or a card fallback).
3. **C3** — per-lead revert + final `fetchLeads()` in `bulkUpdateStatus`.
4. **C4 / C5** — first-class `overdue` state; filter-aware empty state.
5. **M9 / M10** — tokenise `SalesProfile.css` and the hardcoded `Sales.css` values; this is
   the single highest-leverage styling fix.
6. **M11 / M12** — `flex-wrap: nowrap` on the board + `max-height`/scroll on column bodies.
7. **M13** — focus trap in both dialogs (still open); ~~remove the false row cursor~~ **fixed the other way** — the row is genuinely clickable now.
8. **M1, M5, M6, M15** — delete dead code and centralise labels/tones in
   `salesConstants.js`.
9. ~~**M3** — switch the follow-up control to `datetime-local`.~~ **Closed differently:** the date is converted to an ISO-8601 datetime at the plain-string seam (`toIsoDateTime`), so the picker stays a date and the tested backend contract is untouched.
10. **M2, M4, M7, M8** — the CRUD/parity gaps; each needs a small backend addition
    (bulk assign, campaign list params, delete/archive policy) before it can be closed.

---

## 8. Caveats

- No Django dev server or `npm run build` was executed (the working-directory shell was
  unresponsive in this environment). Every claim above is from reading source; the lazy-CSS
  split in **C1** was corroborated by the emitted asset names in
  `Website_Portal/staticfiles/assets/` (`SalesProfile-*.css` is a distinct file from
  `SalesDashboard-*.css`), which is strong but not a substitute for a browser check.
- `Website_Portal/staticfiles/assets/*` are build artefacts and reflect an older revision;
  they were used only as corroboration, not as a source of truth.
- No Sales-specific frontend tests exist in the repo, so none were run.
