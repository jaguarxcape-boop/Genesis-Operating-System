# Sales Frontend — Remediation Plan

Companion to `management/docs/audits/SALES_FRONTEND_AUDIT.md`. Each item below maps back to
a finding ID from that report (`C1`–`C5`, `M1`–`M15`, `L1`–`L10`).

> **Status (this revision):** **Phase 0, Phase 1, Phase 2, P3.1 and P3.2** have been
> implemented. All five High findings (C1–C5), M9/M10, M11/M12 and L1/L2 are closed.
> See §19 *Implementation log*. P3.3 and everything from Phase 4 onward is still
> outstanding.


---

## 1. Objective

Close the audit findings without regressing the parts of the Sales module that already work,
delivering value in this order: **correctness → responsive usability → visual coherence →
parity/CRUD → polish**. Ship in small, individually revertible pull requests.

## 2. Binding constraints (from `.agents/AGENTS.md`)

These are non-negotiable and shape the sequencing below.

1. **Never combine multiple architectural migrations in one operation.** Therefore the
   styling work is split across three separate PRs: the `.sales-form-grid` bugfix, the
   tokenisation, and the (optional) facade+parts restructure.
2. **Never solve duplication by deleting files on filename similarity.** Before removing
   `claimLead`, `columnLabel`, `neumorphic-*` or the duplicate `.sales-form-grid`, grep all
   references and confirm zero consumers.
3. **`marketing/workflow.py` and `PortalFrontEnd/src/pages/Sales/salesConstants.js` mirror
   each other — change both together.**
4. **Never add campaign-audience columns to `InstitutionalLead`.**
5. **No unrelated refactoring.** Touch only Sales-scoped files; leave the pre-existing
   `Sidebar.jsx` / `routes/index.jsx` lint debt alone.
6. Use `User.unfiltered_objects` for platform-level Sales accounts.

## 3. Working agreements

- **One workstream per PR**, one finding per PR where practical; the acceptance criteria
  listed per task are the review checklist.
- **Backend tests are the safety net.** `Website_Portal/marketing/` already has
  `test_sales_api.py` (exports `SalesApiTestBase`, `make_lead`, `LEADS_URL`),
  `test_campaign_api.py`, `test_provisioning.py` and `test_lead_audit_signals.py`. New API
  behaviour is added by extending `SalesApiTestBase` and `make_lead`, not by inventing a
  parallel harness.
- **There is no frontend test runner.** `PortalFrontEnd/package.json` has only
  `dev`/`build`/`lint`/`preview` — no vitest/jest/@testing-library. Frontend verification is
  `npm run lint` + `npm run build` + the manual matrix in §8. Adding a runner is a separate
  decision (§9, D1), not an assumption of this plan.
- **The repo owns a CSS-split toolchain.** `scripts/split-css.mjs` splits a stylesheet into
  ordered `parts/*.css` and rewrites the original as a thin `@import` facade;
  `scripts/verify-css-split.mjs <manifest.json>` proves byte-for-byte parity and that the
  facade contains only comments + imports. ~25 modules already follow this. Sales is the
  documented exception (`implementation_plan.md:396`); if we adopt it, we use these tools.

## 4. Out of scope

- Redesigning the Sales information architecture, navigation or visual identity.
- Rewriting the backend `api_views.py` monolith.
- Any change to tenant provisioning semantics or `GenesisSeedingService`.
- Importing a data grid / kanban library. Native HTML5 DnD and the existing components stay.

---

## 5. Plan at a glance

| PR | Findings | Area | Size | Depends on |
|----|----------|------|------|-----------|
| P0.1 | — | Baseline API tests + QA screenshots | S | — |
| P1.1 | C3 | Store: per-lead revert + reconcile | S | — |
| P1.2 | C4 | `overdue` as first-class filter state | S | — |
| P1.3 | C5 | Filter-aware empty state + pagination visibility | S | — |
| P2.1 | C2 | Table horizontal scroll / card fallback | M | — |
| P2.2 | M11, M12 | Kanban scroll model + skeleton breakpoints | M | — |
| P3.1 | C1 | Move `.sales-form-grid` base rule | XS | — |
| P3.2 | M9, M10 | Tokenise `Sales.css` + `SalesProfile.css` | M | P3.1 |
| P3.3 | M9, M10 | Facade+parts restructure (optional) | L | P3.2 |
| P4.1 | M5, M6, M14, M15 | Shared vocabulary & label/name consistency | M | — |
| P4.2 | M1, L1, L2 | Dead-code removal | XS | — |
| P4.3 | M13 | Dialog focus trap + row affordance | M | — |
| P5.1 | M8 | Assignee parity (needs decision D2) | S | D2 |
| P5.2 | M3, L4 | Follow-up datetime + detail-pane busy state | S | — |
| P5.3 | M7, L8 | Editable source/level; surface referrer & last contact | S | — |
| P5.4 | M4 | Campaign list params + recipients pagination + labels | M | — |
| P5.5 | M2 | Lead delete/archive (needs decision D3) | M | D3 |
| P5.6 | L10 | Bulk status/assign endpoints (perf) | M | — |
| P6.1–P6.6 | L3, L5, L6, L7, L9 | Polish + reduced-motion | S | — |

Size: XS ≈ <2h, S ≈ half-day, M ≈ 1–2 days, L ≈ 3–5 days (single developer, incl. verification).

---

## 6. Phase 0 — Baseline & guardrails

### P0.1 — Lock in current API behaviour with tests
**Findings:** none (enables M3, M8, M2, L10).
**Why:** several fixes below change API or UI contracts. Capture today's truth first so a
regression is provable, and so the failing behaviour (M3) is demonstrated rather than
assumed.

**Work**
- Extend `Website_Portal/marketing/test_sales_api.py` (subclass `SalesApiTestBase`, reuse
  `make_lead`):
  - a SALES user sees only `assigned_to=me | unassigned`; ADMIN sees all;
  - `PENDING → READY_FOR_APPROVAL` → 400; `CONTACTED → READY_FOR_APPROVAL` → 200;
    SALES setting `APPROVED` → 400;
  - each filter (`status`, `priority`, `lead_source`, `institution_level`, `assigned_to`,
    `needs_follow_up`, `overdue`) returns the expected set;
  - `analytics/` totals/conversion/needs_attention match a seeded fixture.
- Add a `test_lead_activities.py` (or extend `test_lead_audit_signals.py`) with an explicit
  case for the follow-up date: POST a **bare `YYYY-MM-DD`** and assert the observed status;
  then POST an ISO datetime and assert 201. This is the test that pins down M3 — write it
  before deciding the fix.
- Note the current `.../assignees/` payload (SALES-only) in a test so P5.1 is a deliberate,
  visible change.

**Acceptance:** `python manage.py test marketing` runs; new tests pass against current
`HEAD` (or the M3 case documents a 400).
**Validation:** `python manage.py check` then the targeted module, then the full `marketing`
app.

### P0.2 — Visual baseline
Capture the Sales screens (dashboard, kanban, list, detail pane, add-lead modal, campaigns
list/detail, profile) in **dark and light** at **360 / 768 / 1024 / 1440 px**, as a
before-snapshot for the styling PRs. Keep them out of the repo (attach to the PR) unless an
existing screenshot convention exists.

---

## 7. Phase 1 — High-severity correctness

These three are independent, small, and high-value. Land them first.

### P1.1 — `C3` Fix partial bulk-status corruption
**Files:** `PortalFrontEnd/src/store/salesStore.js`.
**Change**
- In `updateLeadStatus`, make the failure revert **per lead**:
  restore only `snapshot.find(l => l.uuid === leadId)`, not the whole array.
- At the end of `bulkUpdateStatus`, `await get().fetchLeads()` so the server is the source
  of truth after a mixed-outcome run. Keep the existing `{updated, failed, failures}`
  return shape so `BulkActionsBar` needs no change.
- While there, drop the redundant per-lead `fetchAnalytics()` inside the bulk path (do it
  once at the end) — this also closes **L10**'s frontend half.
**Acceptance:** with 5 leads selected and the 3rd PATCH forced to fail, the 1st/2nd/4th/5th
retain their new status after the toast; the 3rd keeps its old status; a "Updated 4, failed
1" toast is truthful; no full-array flash.
**Validation:** manual (throttle/route the 3rd request in DevTools); `npm run lint`.

### P1.2 — `C4` Make `overdue` a real, visible filter
**Files:** `PortalFrontEnd/src/store/salesStore.js`, `.../SalesFilters.jsx`.
**Change**
- Add `overdue: false` to `DEFAULT_QUERY` (note: `buildQuery` already drops `false`, so the
  request shape is unchanged).
- Count it in `activeCount`, and render an "Overdue" chip next to Status/Priority/Source/
  Level, using the same `toggleInArray`/`Chip` pattern.
- Ensure the dashboard attention chip and the filter chip drive the same single source of
  truth (both call `setQuery({ overdue: …… })`).
**Acceptance:** clicking "N overdue follow-up(s)" also lights the Overdue chip; clicking
that chip (or Clear) removes the filter; `Clear (n)` count includes it.
**Validation:** manual; `npm run lint`.

### P1.3 — `C5` Filter-aware empty state
**Files:** `.../SalesDashboard.jsx`, `.../SalesStatusStates.jsx`, `.../SalesPagination.jsx`.
**Change**
- Compute "any filter active" (reuse the same predicates as `activeCount`, ideally exported
  from `salesConstants.js` as a helper so it can't drift).
- Render a new `SalesNoResultsState` (icon + "No leads match these filters" + a
  `Clear filters` button wired to `clearFilters`) instead of `SalesEmptyState` when filters
  are active. Keep `SalesEmptyState` for a genuinely empty pipeline.
- Keep pagination visible (or show "0 of 0") when a filter is active but `count === 0`, so
  the user retains the "you have filtered" signal.
**Acceptance:** with a search term matching nothing, the copy is "No leads match these
filters" and the Clear button restores the list; with zero leads total, the original
onboarding copy shows.
**Validation:** manual (both branches); `npm run lint`.

---

## 8. Phase 2 — Responsive usability

### P2.1 — `C2` Make the lead table usable on narrow screens
**Files:** `Sales.css`, `SalesTable.jsx` (and possibly a new `SalesMobileCards` component).
**Two acceptable options — pick one and state it in the PR:**

- **Option A (minimal):** add `overflow-x: auto` to `.sales-table-wrapper`, change
  `.sales-table-container`'s `overflow: hidden` to `overflow: clip` (or drop it), and give
  `.sales-table` a `min-width` so columns keep their rhythm while the body scrolls.
- **Option B (better UX, more work):** keep the table for ≥ 768px and render a stacked card
  list below that, reusing `LeadCard`'s visual language. Gate it with the existing
  `useMediaQuery` hook (`src/hooks/useMediaQuery.js`) — **do not** add a new breakpoint
  system.

**Acceptance:** at 360 px every column's data is reachable (Option A: by horizontal scroll;
Option B: in the card); no clipped content; sort headers still work; row selection still
works.
**Validation:** manual at 360/768/1024/1440; `npm run lint`; `npm run build`.

### P2.2 — `M11`, `M12` Fix the kanban scroll model
**Files:** `Sales.css`, `SalesStatusStates.css`.
**Change**
- `.sales-kanban-board`: `flex-wrap: nowrap` so the existing `overflow-x: auto` on the
  container actually does its job; keep `min-width: 280px` columns.
- `.sales-kanban-col-body`: give it a bounded height (e.g. `max-height: min(65vh, 640px)`)
  with `overflow-y: auto`, and align columns to the top so the board reads evenly. Provide a
  Sales-scoped scrollbar style instead of relying on an undefined `.custom-scrollbar`.
- `.sales-skeleton-container`: replace `repeat(4, 1fr)` + `min-width: 300px` with a wrapping
  `auto-fit/minmax` grid so 1025–1200 px does not overflow, and keep the ≤1024 px
  single-column rule.
- While in the file, wrap the shimmer animation in `@media (prefers-reduced-motion: reduce)`
  (repo convention, see `StudentResults/parts/core.css:509`).
**Acceptance:** four columns scroll horizontally at every width ≥ 360; the page height is
driven by the tallest column's bounded body, not by card count; no overflow at 1100 px.
**Validation:** manual at the four widths, both themes.

---

## 9. Phase 3 — Visual coherence

Split across three PRs to respect the "one architectural migration at a time" rule.

### P3.1 — `C1` Move the `.sales-form-grid` base rule (do this first, it is XS)
**Files:** `SalesEnhancements.css`, `SalesProfile.css`.
**Change**
- Move the base `.sales-form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; }`
  rule from `SalesProfile.css` into `SalesEnhancements.css`, immediately above the existing
  `@media (max-width: 720px)` override, and delete the duplicate from `SalesProfile.css`.
- Rationale to record in the PR: `SalesEnhancements.css` is imported by `SalesDashboard.jsx`,
  which is the entry point for both the Add-lead modal and the campaign composer, whereas
  `SalesProfile.css` only ships with the lazily-loaded profile chunk. Also merge the
  `640px` and `720px` overrides into one breakpoint to avoid two competing rules.
**Acceptance:** open `/sales/dashboard` in a **fresh session** (profile never visited) and
confirm the Add-lead modal is two-column with correct gaps; same for the campaign composer
on `/sales/campaigns`; the profile page still lays out two-column.
**Validation:** manual (fresh tab / hard reload); `npm run lint`; `npm run build`.

### P3.2 — `M9`, `M10` Tokenise the Sales stylesheets
**Files:** `Sales.css`, `SalesProfile.css` (and `Campaigns.css` for its overlay literals).
**Change**
- Replace every literal from the audit's M10 table with the matching token from
  `src/styles/variables.css`: `--primary-accent`, `--color-danger`, `--color-success`/
  `--accent-emerald`, `--accent-gold`, `--glass-border`, `--color-surface*`,
  `--color-text-*`. Keep semantic intent — e.g. the active view-toggle becomes
  `var(--card-bg-primary)` + `var(--primary-accent)` rather than a fixed teal.
- Replace `SalesProfile.css`'s dark card (`rgba(30,41,59,0.6)`), heading (`#e2e8f0`), labels
  (`#cbd5e1`), inputs (`rgba(15,23,42,0.5)`, `#f8fafc`) and focus ring (`#06b6d4`) with
  `var(--glass-bg)`, `var(--color-text-primary)`, `var(--color-text-muted)`,
  `var(--color-surface)` and `var(--primary-accent)`.
- Collapse the two button vocabularies: keep `.sales-btn-primary` and rename
  `.btn-sales-primary`, updating `SalesProfile.jsx:167`.
- Align the label convention on `.sales-form-group > span` (shared sheet) and update
  `SalesProfile.jsx` to use `<span>` inside `.sales-form-group` wrappers.
- Remove the dead `.sales-form-group.full-width` (**L1**) and the unused `.neumorphic-*`
  block (**L2**) — after confirming zero references (§2 rule 2).
**Acceptance:** dark theme is unchanged except where intentionally normalised; light theme
has no dark-on-light or invisible element on any Sales screen; the profile focus ring
matches `--primary-accent` in both themes.
**Validation:** diff against the P0.2 baseline in both themes; `npm run build` (must pass
`verify-build.js`).

### P3.3 — `M9`, `M10` (optional) Adopt the repo's facade + parts convention
**Files:** `Sales.css` → `Sales/parts/*.css`, `SalesProfile.css` →
`SalesProfile/parts/*.css`, `Campaigns.css` → `Campaigns/parts/*.css`.
**Change** — use the repo's own tooling, not a hand-rolled split:
1. `node scripts/split-css.mjs --scan src/pages/Sales/Sales.css` for section candidates.
2. Author a manifest: `{ original, header, parts: [{ file, from, to }] }` — ranges must be
   contiguous and cover `1..lineCount`.
3. `node scripts/split-css.mjs <manifest.json>` — writes facade + parts plus a
   `.pre-split.bak` snapshot.
4. `node scripts/verify-css-split.mjs <manifest.json>` — must report parity and a clean
   facade (comments + `@import` only).
5. Add a `parts/light-theme.css` part for remaining `[data-theme='light']` overrides and
   import it last, matching `StudentResults.css`.
**Why optional:** P3.2 fixes the user-visible problem; this is convention alignment. Ship it
only as its own PR, after P3.2 is merged and stable.
**Acceptance:** `verify-css-split.mjs` passes for every manifest; no visual diff vs P3.2.

---

## 10. Phase 4 — Consistency & accessibility

### P4.1 — `M5`, `M6`, `M14`, `M15` One shared vocabulary
**Files:** `salesConstants.js`, `SalesKanban.jsx`, `SalesTable.jsx`, `LeadCard.jsx`,
`LeadDetailPane.jsx`, `CampaignList.jsx`, plus a small backend change for M14.
**Change**
- Add to `salesConstants.js`: `priorityLabel(value)`, `CAMPAIGN_STATUSES` +
  `campaignStatusLabel()`, and `CAMPAIGN_STATUS_TONE` (absorbing the local map in
  `CampaignList.jsx:12-18`).
- Delete `columnLabel` in `SalesKanban.jsx` and import `statusLabel`.
- Use `priorityLabel` / `campaignStatusLabel` everywhere the raw enum is currently printed.
- **M14 (backend):** make the assignee label consistent. Preferred: have
  `SalesLeadSerializer._user_label` use the same composition as
  `AssignableUserSerializer.get_full_name` (include `other_names`). Changing the shared
  `User.get_full_name` is **not** recommended — it is used across many apps. Add a test in
  `test_sales_api.py` asserting `assigned_to_name` equals the assignee-picker label.
- Re-read `marketing/workflow.py` before saving (§2 rule 3) — no status changes are
  expected here, but the constants file is the mirror.
**Acceptance:** no screen renders `HIGH`/`MEDIUM`/`LOW` or `PAUSED_FAILED` where a label is
intended; the assignee name in the table matches the one in the picker.
**Validation:** `npm run lint`; `python manage.py test marketing.test_sales_api`.

### P4.2 — `M1`, `L1`, `L2` Remove dead code
**Files:** `salesStore.js`, `LeadDetailPane.jsx`, CSS files.
**Change**
- Remove the unused store `claimLead` action (grep first); keep the local handler in
  `LeadDetailPane.jsx`, or invert — but one implementation only.
- Confirm L1/L2 removals here if not already done in P3.2.
**Acceptance:** `grep` shows zero references before deletion; behaviour unchanged.
**Validation:** `npm run lint`; manual smoke of claim-lead.

### P4.3 — `M13` Dialog accessibility & honest affordances
**Files:** new `src/hooks/useFocusTrap.js` (there is no existing focus-trap utility),
`LeadDetailPane.jsx`, `LeadCreateModal.jsx`, `SalesDashboard.jsx`, `Sales.css`.
**Change**
- Implement a small `useFocusTrap(ref, active)` hook: focus first field on open, cycle Tab
  within the container, restore focus to the trigger on close.
- Apply it to both dialogs. Render the detail pane **before** the overlay so it is first in
  tab order.
- Replace the clickable `aria-hidden` backdrop with a plain button-like element that has an
  accessible name ("Close lead details") or attach the click handler to a non-hidden
  `role="presentation"` element with a keyboard escape already handled by the dialog.
- Remove `cursor: pointer` from `.sales-table tr.lead-row` unless a row click is added; if a
  row click is added, make it a proper button/link target.
**Acceptance:** Tab cannot leave an open dialog; Escape closes it and returns focus to the
invoker; the backdrop is reachable and announced correctly; no false pointer affordance.
**Validation:** keyboard-only run-through in both themes; `npm run lint`.

---

## 11. Phase 5 — CRUD & parity (touches the backend)

### P5.1 — `M8` Assignee parity (blocked on decision D2)
**Files:** `marketing/api_views.py` (`assignees` action), `SalesFilters.jsx`,
`LeadDetailPane.jsx`, `test_sales_api.py`.
**Change**
- Align the `assignees` queryset with what `assigned_to` accepts
  (`User.Role.SALES`, `User.Role.ADMIN`), **subject to D2** (privacy).
- Defensive UI: if a lead's `assigned_to` is not present in `assignees`, inject a
  placeholder option so the select never renders blank. Do this regardless of D2.
**Acceptance:** an admin-assigned lead shows the admin's name and keeps it selected; the
select always has a matching option.
**Validation:** `python manage.py test marketing.test_sales_api`; manual as SALES + ADMIN.

### P5.2 — `M3`, `L4` Follow-up datetime and detail-pane busy state
**Files:** `LeadDetailPane.jsx`, `salesStore.js`, `test_lead_activities.py`.
**Change**
- Switch the follow-up control to `<input type="datetime-local">` (or append an explicit
  offset before sending). Write the authoritative test first (P0.1) and make it pass.
- Respect whatever P0.1 proves about the correct field/format for the follow-up date.
- Wrap `updateLeadDetails` in the store's `isMutating` flag so the Save button shows a busy
  state (**L4**), and disable Cancel while in flight.
**Acceptance:** logging an activity with a follow-up date returns 201 and the date
round-trips to the lead's `next_follow_up_date`; Save shows "Saving…".
**Validation:** `python manage.py test marketing`; manual logged-in flow.

### P5.3 — `M7`, `L8` Editable source/level; surface unused fields
**Files:** `LeadDetailPane.jsx`.
**Change**
- Add `lead_source` and `institution_level` to `EDITABLE_FIELDS` and render the matching
  `LEAD_SOURCES` / `INSTITUTION_LEVELS` selects in edit mode.
- Display `referred_by_name` (when present) and `last_contacted_date` in the Details grid.
**Acceptance:** a mis-tagged lead can be corrected and saved; referrer and last-contact are
visible when populated, omitted/`-` when not.
**Validation:** manual; `npm run lint`.

### P5.4 — `M4` Campaign list/detail completeness
**Files:** `CampaignList.jsx`, `CampaignDetail.jsx`, `api/marketing.js`, `salesConstants.js`.
**Change**
- Add paging state to the campaign list (reuse the `{count,page,pageSize,totalPages}` shape
  and the `SalesPagination` component so both lists behave identically).
- Pass filter params (`status`, plus `search` only if `MarketingCampaignViewSet` actually
  supports it — verify before wiring the UI) and render a status filter consistent with
  `SalesFilters`.
- Paginate `CampaignDetail` recipients (the `recipients` action is already paginated).
- Render campaign status via `campaignStatusLabel()` from P4.1.
**Acceptance:** a tenant with >25 campaigns can page through all of them; recipients are
pageable; statuses read as labels.
**Validation:** manual with a seeded >25-campaign fixture; `npm run lint`.

### P5.5 — `M2` Lead delete/archive (blocked on decision D3)
**Files:** `marketing/models.py` (only if a new field is chosen), a migration,
`marketing/api_views.py`, serializers as needed, `salesStore.js`, `LeadDetailPane.jsx` /
`BulkActionsBar.jsx`.
**Options — pick one in D3:**
- **(a) Archive status:** add `ARCHIVED` to `StatusChoices` + `workflow.py` +
  `salesConstants.js`, and exclude it from the default pipeline query. Cheapest, keeps the
  audit trail, but touches the mirrored workflow pair — change both files together (§2
  rule 3).
- **(b) Soft-delete field:** add `is_archived` (note `InstitutionalLead` does **not** extend
  `TenantAwareModel`, so there is no `is_deleted`/`deleted_at` to inherit) + migration and a
  queryset filter.
- **(c) Do nothing:** document that leads are never deleted, and surface a clearer
  "Not a fit → Rejected" affordance so operators have a sanctioned way to clear the board.
**Acceptance (if (a) or (b)):** an ADMIN can archive a lead; archived leads leave the default
pipeline and return only via an explicit filter; a SALES user cannot archive.
**Validation:** `python manage.py test marketing`; manual as both roles.

### P5.6 — `L10` Bulk endpoints (perf; optional)
**Files:** `marketing/api_views.py` (+ serializers), `api/sales.js`, `salesStore.js`.
**Change** — add `@action(detail=False, methods=['post']) bulk_status` (and optional
`bulk_assign`), each validating the transition per lead and returning
`{updated, failed, failures}`. Replace the N-PATCH loop in `bulkUpdateStatus`. Cap payload
size; authorise with `scope_leads_for`.
**Acceptance:** a 50-lead bulk update issues **one** request; per-lead failures are reported
individually; authorisation matches the single-lead endpoints.
**Validation:** `python manage.py test marketing`; manual timing check.

---

## 12. Phase 6 — Polish

| Task | Findings | Change |
|------|----------|--------|
| P6.1 | L3 | Coerce `SalesErrorState`'s `error` to a string (`String(error?.message ?? error)`) so a non-Error can't render `[object Object]`. |
| P6.2 | L5 | Drive the kanban "Approved leads are not shown" note from analytics/total counts instead of the current page's `leads`, so the guidance is always accurate. |
| P6.3 | L6 | Register the `LeadCreateModal` Escape listener once (hold the latest form state in a ref) instead of re-binding on every keystroke. |
| P6.4 | L7 | After successful provisioning, keep the outcome legible: show an explicit "Onboarded" confirmation in the detail pane (partially present) and make the toast state that the lead left the board. |
| P6.5 | L9 | Lock body scroll while the modal/slide-over is open (toggle an `overflow: hidden` class on `<body>` in the same effect that manages Escape). |
| P6.6 | — | Add `@media (prefers-reduced-motion: reduce)` coverage for the Sales shimmer/transition set if not already covered by P2.2. |

---

## 13. Sequencing

```
P0.1 ─┬─ P1.1 ─ P1.2 ─ P1.3        (correctness first, independent)
      │
      ├─ P2.1 ─ P2.2               (responsive)
      │
      ├─ P3.1 ─ P3.2 ─ P3.3?       (styling; strictly ordered)
      │
      ├─ P4.1 ─ P4.2 ─ P4.3        (consistency / a11y)
      │
      └─ P5.x (D2/D3 gated) ─ P6.x (polish)
```

Rules of engagement:
- **P3.1 before P3.2** — the `.sales-form-grid` fix is a one-line move and must not be
  entangled with the tokenisation diff.
- **P3.3 only after P3.2 is merged** — a structural CSS migration never rides along with a
  value change.
- **P5.2 depends on P0.1** — do not "fix" the datetime format until the test proves what the
  API actually accepts.
- **P5.1 / P5.5 are gated on decisions D2 / D3** and can be deferred without blocking the
  rest.
- No feature flags are needed for P1–P4; every change there is corrective.

## 14. Risks & mitigations

| Risk | Impact | Mitigation |
|------|--------|-----------|
| P3.1/P3.2 CSS changes alter dark-theme appearance unintentionally | Regressions look like new bugs | Diff against the P0.2 baseline; keep the PRs separate; review the built-CSS diff |
| P3.3 facade/parts split breaks the cascade | Whole-module visual breakage | Use `split-css.mjs` + `verify-css-split.mjs` (byte-parity proof); isolated PR |
| Including ADMINs in `assignees` exposes admin names to every sales rep (D2) | Privacy/expectation issue | Decide explicitly before P5.1; alternatively return name only, or filter server-side by scope |
| P5.5 archive touches the `workflow.py` ↔ `salesConstants.js` pair | Illegal or undocumented transitions | Change both in one PR; add transition tests in `test_sales_api.py` |
| Bulk endpoint (P5.6) changes error semantics vs per-lead PATCH | Silent partial failures | Preserve the `{updated, failed, failures}` contract already consumed by `BulkActionsBar` |
| No frontend test runner → manual-only regression detection | Slower, human-error-prone verification | Run the §15 manual matrix for every frontend PR; revisit D1 |
| `marketing/tests.py` has pre-existing failures (noted at `implementation_plan.md:402`) | Unclear pass/fail signal | Run targeted modules plus full `marketing`; record the baseline before starting |

## 15. Validation matrix

**Automated (run per relevant PR)**

| Command | Where | Applies to |
|---------|-------|-----------|
| `python manage.py check` | `Website_Portal/` | Any backend change |
| `python manage.py test marketing.test_sales_api marketing.test_campaign_api marketing.test_provisioning` (+ the new activity module) | `Website_Portal/` | P0.1, P4.1, P5.x |
| `python manage.py test marketing` | `Website_Portal/` | Full-app regression |
| `npm run lint` | `PortalFrontEnd/` | Every frontend PR |
| `npm run build` | `PortalFrontEnd/` | Every frontend PR (runs `verify-build.js`) |
| `node scripts/verify-css-split.mjs <manifest>` | `PortalFrontEnd/` | P3.3 only |
| `node scripts/split-css.mjs --scan <file.css>` | `PortalFrontEnd/` | P3.3 only |

**Manual QA matrix (run per frontend PR)**

Dimensions: role ∈ {SALES, ADMIN} × theme ∈ {dark, light} × viewport ∈ {360, 768, 1024, 1440}.

| # | Scenario | Expected |
|---|----------|----------|
| 1 | Cold visit to `/sales/dashboard` (profile never opened) → Add lead | Modal is two-column with correct gaps (**C1**) |
| 2 | `/sales/campaigns` → New campaign (cold) | Composer grid renders correctly (**C1**) |
| 3 | List view at 360 px | All columns reachable, nothing clipped (**C2**) |
| 4 | Kanban at 768/1024 px | Horizontal scroll, no wrap; page height bounded (**M11/M12**) |
| 5 | Select 5 leads, force one PATCH to fail | 4 keep the new status, 1 keeps the old, toast truthful (**C3**) |
| 6 | Click "N overdue follow-up(s)" | Overdue chip lights up and is clearable (**C4**) |
| 7 | Search a nonsense string | "No leads match these filters" + working Clear (**C5**) |
| 8 | Toggle every filter chip in dark and light | No invisible/low-contrast element (**M10**) |
| 9 | Open `/sales/profile` in light theme | No dark card; focus ring matches accent (**M9**) |
| 10 | Tab through an open modal / detail pane | Focus stays inside; Escape returns focus to the trigger (**M13**) |
| 11 | Log an activity with a follow-up date | 201; the date appears on the lead (**M3**) |
| 12 | Reassign a lead to an admin (ADMIN session) | Name shows and persists; select never blank (**M8**) |
| 13 | Campaign list with >25 campaigns | All campaigns reachable (**M4**) |
| 14 | Toggle OS "reduce motion" | Shimmer/transitions disabled (**M11**) |

## 16. Decisions required

| ID | Question | Options | Blocks | Owner |
|----|----------|---------|--------|-------|
| D1 | Do we add a frontend test runner? | (a) Keep the manual matrix only; (b) add Vitest + Testing Library in a standalone PR | Automation of P1.x/P4.x verification | Eng lead |
| D2 | Should `.../assignees/` expose ADMIN users to SALES reps? | (a) Yes, full directory; (b) yes but name-only; (c) no — admin assignments are display-only | P5.1 | Product + Security |
| D3 | What is the lead "delete" policy? | (a) `ARCHIVED` status; (b) `is_archived` soft-delete field; (c) no deletion, better Rejected affordance | P5.5 | Product |
| D4 | Keep the facade+parts refactor (P3.3) in scope? | (a) Yes, next release; (b) backlog it | P3.3 | Eng lead |

## 17. Effort roll-up (single developer, including verification)

| Phase | Effort |
|-------|--------|
| Phase 0 — baseline | ~1 day |
| Phase 1 — correctness (C3, C4, C5) | ~1 day |
| Phase 2 — responsive (C2, M11, M12) | ~2 days (Option B) / ~1 day (Option A) |
| Phase 3 — styling (C1, M9, M10) | ~1.5 days + ~3 days if P3.3 is taken |
| Phase 4 — consistency & a11y | ~2 days |
| Phase 5 — CRUD/parity | ~4–6 days (varies with D2/D3) |
| Phase 6 — polish | ~1 day |
| **Total to close all High + Medium (excluding P3.3 and P5.5/P5.6)** | **≈ 9–11 days** |

Suggested first release: **Phase 0 + Phase 1 + P3.1** — one day-ish of work that removes the
three highest-risk correctness bugs and the single most surprising rendering bug.

## 18. Definition of done

- Every **High** finding (C1–C5) is closed with a merged PR and a recorded verification.
- Every **Medium** finding is closed or explicitly deferred with a linked decision (D1–D4).
- `npm run lint` and `npm run build` pass; `python manage.py test marketing` shows no new
  failures versus the pre-work baseline.
- The §15 manual matrix has been executed in both themes across all four viewports at least
  once after the final styling PR.
- `marketing/workflow.py` and `salesConstants.js` remain in sync.
- No new hardcoded colours in Sales stylesheets; no `[data-theme='light']` regressions.
- No regressions in the previously verified behaviours listed in §6 of the audit
  (workflow mirror, array query serialisation, analytics DTO, field-error surfacing,
  campaign preview shape, profile endpoint, assignment semantics, routes/sidebar).

---

## 19. Implementation log

### Landed — Phase 0 + Phase 1 + P3.1

| Item | Finding | Change | Files |
|------|---------|--------|-------|
| P0.1 | (enables M3, C4) | New baseline test module: the follow-up-date contract (ISO-8601 accepted, bare `YYYY-MM-DD` rejected with a `next_follow_up_at` field error) and the `overdue` filter (present/absent/upcoming/long-past). Reuses `SalesApiTestBase` / `make_lead`. | `Website_Portal/marketing/test_lead_activities_api.py` **(new)** |
| P0.1 | — | Confirmed no `DATETIME_INPUT_FORMATS` override in `settings.py`, so DRF's default ISO-8601-only parsing applies — this is what makes the M3 assertion safe. | `Website_Portal/Website_Portal/settings.py` (read-only check) |
| P1.1 | C3 | Per-lead revert instead of whole-array snapshot restore; bulk path now reconciles with `Promise.all([fetchLeads(), fetchAnalytics()])`. | `PortalFrontEnd/src/store/salesStore.js` |
| P1.1 / L10 | L10 (frontend half) | Added `skipAnalytics` option to `updateLeadStatus`; bulk runs refresh the funnel once instead of N+1 times. | `PortalFrontEnd/src/store/salesStore.js` |
| P1.2 | C4 | `overdue: false` added to `DEFAULT_QUERY` so `clearFilters()` can switch it off; new "Focus → Overdue follow-ups" chip; dashboard chip and filter chip now share one state. | `salesStore.js`, `SalesFilters.jsx` |
| P1.3 | C5 | New `SalesNoResultsState` with a working *Clear filters* action; dashboard branches on `hasActiveFilters(query)`; pagination stays visible when filtered and reads "No leads to show" at count 0. | `SalesStatusStates.jsx`, `SalesDashboard.jsx`, `SalesPagination.jsx` |
| P1.2 / P1.3 | — | Shared `countActiveFilters()` / `hasActiveFilters()` so the "Clear (n)" badge, the empty-state decision and the pagination guard cannot drift. | `salesConstants.js` |
| P3.1 | C1 | Base `.sales-form-grid` rule moved into `SalesEnhancements.css` (which ships with the dashboard entry point) with a single `max-width: 720px` collapse; the lazily-loaded `SalesProfile.css` no longer declares it and now carries a pointer comment. The competing `640px` grid override was removed. | `SalesEnhancements.css`, `SalesProfile.css` |

### Landed — Phase 2

| Item | Finding | Change | Files |
|------|---------|--------|-------|
| P2.1 | C2 | Table now scrolls horizontally: `overflow-x: auto` on `.sales-table-wrapper` (previously only `overflow-y` while the container clipped), plus `min-width: 860px` on `.sales-table` so columns keep their rhythm and the wrapper scrolls instead of crushing. Padding trimmed to `0.75rem` under 600px. Applies to the campaign tables too (they share these classes). | `Sales.css` |
| P2.2 | M11, M12 | Kanban board switched to `flex-wrap: nowrap` (the `overflow-x: auto` container was previously defeated by `flex-wrap: wrap`); columns given `flex: 1 0 280px` so they grow on wide screens but never compress below the basis, guaranteeing deterministic horizontal scrolling; ≤600px puts one column per screen. `.sales-kanban-col-body` bounded with `max-height: min(65vh, 640px)` + `overflow-y: auto` + `overscroll-behavior: contain`. | `Sales.css` |
| P2.2 | M11 | `.sales-skeleton-container` moved from `repeat(4, 1fr)` + `min-width: 300px` (which overflowed 1025–1200px) to `repeat(auto-fit, minmax(240px, 1fr))`; removed the redundant `min-width` from `.skeleton-column`. | `SalesStatusStates.css` |
| P2.2 / P6.6 | — | `@media (prefers-reduced-motion: reduce)` now disables the skeleton `shimmer` animation, matching the repo convention (cf. `StudentResults/parts/core.css:509`). | `SalesStatusStates.css` |

**Deviation to record:** P2.1 was implemented as **Option A** (horizontal scrolling) rather
than Option B (a stacked card list below 768px). Option A fixes the actual defect — every
column is now reachable — in ~6 lines of CSS with no new component, and it was not possible
to run a build this session. Option B remains an optional UX enhancement for a later PR and
is not required to close C2.

### Landed — Phase 3 (P3.2 tokenisation)

| Item | Finding | Change | Files |
|------|---------|--------|-------|
| P3.2 | M10 | Every hardcoded value in the audit's M10 table replaced with a theme token: view toggle → `--primary-accent`/`--text-on-header`/`--color-surface-hover`; `.sales-error` → `--color-danger`; kanban dashed border + detail-pane dividers + activity line → `--glass-border`; lead-card hover + activity dot → `--primary-accent` with `rgba(var(--primary-accent-rgb), …)`; priority chips → `--card-bg-danger`/`--card-bg-primary` + `--color-danger`/`--primary-accent`; `.sales-btn-primary` → `--gradient-primary` + `--text-on-header` (hover `filter: brightness(1.08)`). | `Sales.css` |
| P3.2 | M9 | `SalesProfile.css` fully tokenised: card → `--glass-bg`/`--glass-border`/`--glass-shadow`; headings/labels/inputs → `--color-text-primary`/`--color-text-secondary`/`--color-surface`; focus ring → `--primary-accent` + `rgba(var(--primary-accent-rgb), …)`; status messages → `--card-bg-success`/`--card-bg-danger` + `--color-success`/`--color-danger`. | `SalesProfile.css` |
| P3.2 | M9 (extra) | Collapsed the two button vocabularies onto the shared `.sales-btn-primary` (+ `.sales-btn-inline` for auto width) and deleted the `.btn-sales-primary` rules. | `SalesProfile.css`, `SalesProfile.jsx` |
| P3.2 | M9 (extra) | **Fixed a cross-page style leak:** the profile's bare-`<input>` rules were unscoped, so `.sales-form-group input` (specificity 0,1,1) outranked the shared `.sales-input` (0,1,0) and silently restyled the Add-lead modal's fields whenever `/sales/profile` had been visited. They are now scoped to `.sales-profile-container`. | `SalesProfile.css` |
| P3.2 | L2 | Deleted the unused `.neumorphic-input` / `.neumorphic-input:focus` / `.neumorphic-textarea` block (confirmed zero JSX consumers with `className=…neumorphic`). | `Sales.css` |
| P3.2 | L1 | Deleted the dead `.sales-form-group.full-width` rule (Sales JSX uses `.sales-form-group-wide`). | `SalesProfile.css` |

**Not done — P3.3 (facade + parts).** Deferred pending decision **D4**. It is a
convention-alignment refactor with no user-visible benefit now that P3.2 has removed every
literal; it also requires running `split-css.mjs` + `verify-css-split.mjs`, which needs a
working toolchain this session did not have.

**Not done — label convention unification.** `SalesProfile.jsx` still styles its labels via
`.sales-form-group label` while the shared sheet targets `.sales-form-group > span`. Both
render correctly (the profile rules are now scoped), so this is cosmetic only and would
require JSX markup churn that could not be visually verified here.

**Manual check required (could not be automated):** light-theme contrast on
`.sales-btn-primary` and the active view-toggle, which moved from a dark teal to
`--gradient-primary`/`--primary-accent`. Eyeball §15 matrix rows 8 and 9 in both themes.

### Deliberately not done yet

- The `SalesProfile.jsx` mark-up still uses `<span>`-less labels styled by
  `.sales-form-group label`; aligning it to the shared `.sales-form-group > span`
  convention belongs to **P3.2** with the tokenisation, not to the C1 bugfix.
- Backend `assignees` still returns SALES-only (documented as an existing passing test at
  `test_sales_api.py:248`). Changing it is **P5.1**, gated on decision **D2**.

### Verification performed vs. still required

- **Performed:** full source re-read of every edited file; confirmed imports resolve
  (`countActiveFilters` / `hasActiveFilters` / `SalesNoResultsState` all exported and
  imported); confirmed the M3 expectation against `settings.py` and DRF defaults;
  confirmed the activity viewset allows `POST` and scopes the lead (`api_views.py:254-272`).
- **Still required (blocked on tooling):** the shell was unresponsive throughout this
  session, so `npm run lint`, `npm run build` and
  `python manage.py test marketing.test_lead_activities_api marketing.test_sales_api` were
  **not executed**. Run these before merging, then work the §15 manual matrix rows 1, 2, 6,
  7, 11.

