# Sales Module — Remediation Plan

**Status:** `P0.1`, `P0.2` and `P0.3` are implemented (§11). `P0.4` is **not** — blocked on decision **D6**.
**Audited revision:** `aa29d2b3` (`staging`).
**Method:** static inspection of source only. The working-directory shell produced no output for
any command in this environment, so **no item below is runtime-verified** — every claim carries a
`file:line` you can re-read, and §9 lists the commands that must pass before merge.

---

## Provenance

| Document | Covers | Status |
|---|---|---|
| `management/docs/audits/SALES_FRONTEND_AUDIT.md` | Frontend findings `C1`–`C5`, `M1`–`M15`, `L1`–`L10` | Authoritative; a few line refs are one revision stale (§7) |
| `management/docs/audits/SALES_FRONTEND_REMEDIATION_PLAN.md` | The PR plan for those findings | Phases 0–3 shipped, Phase 4+ open; §4 explicitly places the **backend out of scope** |
| **This document** | The gap: backend security surface, async/queueing, and the carried-forward frontend correctness bug (`M3` / `P5.2`) | Proposed |

This plan does not restate the frontend findings that document already tracks. It owns three
things that document did not: the backend security surface, the async story, and the `M3` UI fix
it left pending.

---

## 1. Corrections to the record

Auditing honestly means correcting myself as well as the older documents.

1. **`sales-leads/` is not delete-exposed — retracting an earlier claim of mine.** I reported that
   `ModelViewSet` left `DELETE`/`PUT` reachable. `api_views.py:155` already pins
   `http_method_names = ["get", "post", "patch", "head", "options"]`. `DELETE` has never been
   reachable on that route. The correct remaining finding is the *activity* viewset (§4.2), and
   its follow-up is a regression test (§4.3), not a fix.
2. **The activity viewset moved.** `SALES_FRONTEND_REMEDIATION_PLAN.md` §19 cites
   `api_views.py:254-272`; at `aa29d2b3` the class is at `api_views.py:275-293`. Same code,
   shifted lines.
3. **`M3` is a second bug the audit under-called.** `LeadDetailPane.jsx:149-172` sends a bare
   date to *two* `DateTimeField`s — the activity's `next_follow_up_at` (`models.py:94`, writable
   at `serializers.py:27`) **and** the lead's `next_follow_up_date` via `updateLeadDetails`. The
   audit described only the activity write. The lead's own follow-up date never persists either.
4. **The audit's proposed `M3` fix should be rejected.** `SALES_FRONTEND_AUDIT.md` §7.9 suggests
   switching the control to `datetime-local`. That changes the UX (users pick days, not minutes)
   and still leaves `updateLeadDetails` sending whatever the control emits. §4.1 fixes it at the
   serialisation seam instead.
5. **No rate limiting exists anywhere on the internal Sales API.** Stated in neither document.
   See §4.4 — the most consequential finding in this plan.

## 2. Binding constraints (from `.agents/AGENTS.md`)

1. **Never combine multiple architectural migrations in one operation** → §4 is split into
   independently revertible PRs; throttling (`P0.4`) is deliberately last and alone.
2. **Never remove code on filename/path similarity — grep for consumers first.** `P0.2` records
   its grep evidence inline.
3. **`marketing/workflow.py` ↔ `PortalFrontEnd/src/pages/Sales/salesConstants.js` mirror each
   other; change both together.** `P0.1` touches `salesConstants.js` but only *adds a
   serialisation helper*; no workflow constant is altered, so the mirror is untouched. Flag this
   in the PR description so a reviewer can confirm it rather than assume it.
4. **Never add campaign-audience columns to `InstitutionalLead`.** Nothing here needs to.
5. **No unrelated refactoring.** Touch only Sales-scoped files.
6. **Use `User.unfiltered_objects` for platform-level Sales accounts.**

## 3. Out of scope

- Replacing the `api_views.py` monolith with a service layer.
- Changing provisioning semantics or `GenesisSeedingService`.
- Changing the public intake throttle (`anon: "5/hour"`, `settings.py:400`) — §5.4 argues this
  needs a product decision, not a patch.
- Adding a frontend test runner (`SALES_FRONTEND_REMEDIATION_PLAN.md` decision **D1**).

---

## 4. Phase 1 — P0 (correctness and security)

| ID | Sev | Finding | Evidence | Files | Depends |
|----|-----|---------|----------|-------|---------|
| P0.1 | High | Follow-up date `400`s and the note is lost | `LeadDetailPane.jsx:149-172`, `models.py:94`, `serializers.py:27` | `salesConstants.js`, `LeadDetailPane.jsx` | — |
| P0.2 | Med | Append-only activity log accepts `PATCH` | `api_views.py:280` | `api_views.py` | — |
| P0.3 | Low | Method-allowlist contract is untested | `api_views.py:155`, `api_views.py:280` | `test_sales_hardening.py` (new) | — |
| P0.4 | High | No throttling on any internal Sales endpoint | `settings.py:399-406`, `api_views.py:229-272,470-540` | `throttles.py` (new), `api_views.py`, `settings.py` | §9 cache check |

**Sequencing.** PR 1 = `P0.1` + `P0.3` (frontend fix + its proof). PR 2 = `P0.2` (one line plus
its test). PR 3 = `P0.4` (security; gated on the `createcachetable` check in §9).

### 4.1 — P0.1: the follow-up date is a date where the API requires a datetime (`M3` / `P5.2`)

**Evidence.** The `<input type="date">` control in `LeadDetailPane.jsx` yields `YYYY-MM-DD`;
`submitActivity` (`:149-172`) posts it as `next_follow_up_at` and then PATCHes the lead with
`next_follow_up_date`. DRF's `DateTimeField` defaults to ISO-8601-only input
(`rest_framework/settings.py:107`) and `settings.py` declares no `DATETIME_INPUT_FORMATS`
override, so a bare date is rejected. This is *deliberately pinned* by
`marketing/test_lead_activities_api.py::LeadActivityFollowUpDateTests::test_date_only_follow_up_is_rejected`.

**Why it matters.** The activity `POST` fails, so **the typed note is destroyed** — the form is
cleared and the toast reads "Failed to log activity". The lead PATCH sits inside the same `try`,
so it never runs: the follow-up date silently never persists in either place. A rep loses real
work with no recovery path.

**Change (frontend only — the backend contract is correct and tested, so it stays).**

1. Add `toIsoDateTime(value)` to `PortalFrontEnd/src/pages/Sales/salesConstants.js`, the module's
   shared-utility home (alongside `buildFilterTokens` / `countActiveFilters`). Pin the time
   **string-wise**: for a value matching `^\d{4}-\d{2}-\d{2}$`, return the value with `T00:00:00`
   appended; return `null` for empty; pass through anything that already carries a time.
   Critically, **no `Date` round-trip** — `new Date(...).toISOString()` can shift the chosen
   calendar day backwards in any UTC+ timezone.
2. Use it for **both** payloads in `submitActivity`.
3. Split the two writes: give the `updateLeadDetails` call its own `try`, so a follow-up-sync
   failure surfaces as *"Activity logged, but the follow-up date could not be saved"* rather than
   being reported as a lost note — and so the list/analytics refresh still runs.

**Tests.** Extend the backend suite (there is no frontend runner): `next_follow_up_at` set to
`2026-09-14T00:00:00` → `201`; set to `2026-09-14` → `400`. That pair is what makes the frontend
helper non-negotiable rather than stylistic.

**Acceptance.** Logging a note **with** a follow-up date persists the activity *and* the lead's
`next_follow_up_date`, survives a reload, and is visible to the already-fixed `overdue` board
filter (`C4`).

**Deliberately not doing.** `datetime-local` (audit §7.9), and relaxing the backend to accept
date-only. Both trade a tested contract for convenience.

### 4.2 — P0.2: the activity timeline is mutable

**Evidence.** `api_views.py:280` — `http_method_names = ["get", "post", "patch", "head", "options"]`
on `LeadActivityViewSet`.

**Consumer grep (required by constraint 2).** `getLeadActivities` (`api/sales.js:50-51`) has
**zero importers** anywhere in `PortalFrontEnd/src`. `createLeadActivity` (`api/sales.js:53-54`)
is imported in exactly one place, `LeadDetailPane.jsx:5`, and is `POST`-only. Nothing PATCHes an
activity. The `patch` verb is a writer-less surface.

**Why it matters.** The timeline is evidence of who said what, when — `created_by` and
`created_at` are stamped server-side (`serializers.py:28`, `perform_create` at
`api_views.py:287-293`). Allowing `PATCH` lets a rep rewrite the `description` or backdate
`next_follow_up_at` on a note attributed to them, with no record of the edit. Permission
(`IsSalesOrAdmin`) and lead scoping (`get_queryset` at `:282-285`) are not the gap — mutability is.

**Change.** Drop `"patch"` from the allowlist and say why in the docstring. One line, no loss.

**Tests.** `PATCH /lead-activities/{id}/` → `405`; `PUT` and `DELETE` → `405`; `POST` → `201`
(proves the tightening did not break the only writer); `GET` list → `200`.

### 4.3 — P0.3: pin the method allowlists with a regression test

**Evidence.** `api_views.py:155` (leads) and `api_views.py:280` (activities).

**Why it matters.** Those allowlists are the *only* thing preventing `DELETE` on a
`ModelViewSet` subclass. Nothing tests them, so a future refactor that drops the line would
silently expose destructive verbs with no failing test to catch it — which is precisely the
mistake I made when auditing it from memory (§1.1).

**Change.** Add `Website_Portal/marketing/test_sales_hardening.py`, reusing `SalesApiTestBase`,
`make_lead` and the URL constants from `test_sales_api.py:43-89` — per the working agreement that
new API behaviour extends the existing harness rather than inventing a parallel one. Assert
`DELETE` → `405` and `PUT` → `405` on both viewsets, so both allowlists are pinned.

### 4.4 — P0.4: no throttling on the internal Sales API

**Evidence.**

- `settings.py:399-406` **defines** scopes (`user: "1000/day"`, `profile_mutation: "12/hour"`,
  `sensitive_user_action: "20/hour"`), but `REST_FRAMEWORK` declares no
  `DEFAULT_THROTTLE_CLASSES` and no marketing view sets `throttle_classes`. The rates are
  declared and never enforced. `profile_mutation` and `portal/api/throttles.py:12-13`'s
  `ProfileMutationThrottle` already exist and are simply not wired to `SalesProfileUpdateView`
  (`api_views.py:305-324`).
- Only the **public** intake carries a throttle (`AnonRateThrottle`, `anon: "5/hour"`). Every
  `/api/marketing/internal/*` endpoint is unthrottled.

**Why it matters — ranked by blast radius.**

1. `provision` (`api_views.py:229-272`, admin-only) creates a `School` **and** an admin user
   **and** emails a temporary password. Unthrottled, a compromised or merely impatient admin
   session can mass-create tenants and mail out credentials.
2. `launch` (`api_views.py:470-540`) dispatches real SMS to real people — **direct telco spend**.
   `claim_campaign_for_dispatch` prevents *duplicate* dispatch of one campaign, but nothing
   prevents dispatching many campaigns back to back.
3. Lead and activity writes are unbounded per user, which also lets one client inflate the funnel
   analytics that every other rep is reading.

**Change.** Add `Website_Portal/marketing/throttles.py` following the existing
`portal/api/throttles.py` convention, then wire it up:

| Class | Scope | Applied to |
|---|---|---|
| `MarketingLeadWriteThrottle` | `marketing_lead_write` | `SalesLeadViewSet`, `LeadActivityViewSet` |
| `MarketingProvisionThrottle` | `marketing_provision` | `@action provision` |
| `MarketingCampaignDispatchThrottle` | `marketing_campaign_dispatch` | `@action launch`, `@action retry_failed` |
| *(reuse)* `ProfileMutationThrottle` | `profile_mutation` | `SalesProfileUpdateView` |

Add the three new rates to `settings.py:399` beside the existing entries. Suggested starting
values, all env-tunable: `marketing_lead_write: "600/hour"`, `marketing_provision: "20/hour"`,
`marketing_campaign_dispatch: "20/hour"`.

**Two design points that matter more than the numbers.**

1. **Exempt safe methods.** `MarketingLeadWriteThrottle` must return `True` for
   `GET`/`HEAD`/`OPTIONS`. The board polls, and a bulk status change issues **one PATCH per
   selected lead** — with `PAGE_SIZE: 50` (`settings.py:397`) that is a legitimate 50-request
   burst. A naive throttle would break the core workflow; a write-only budget bounds abuse
   without penalising reads. (The same reasoning is why the existing `L10` fan-out in §5.3 is
   worth fixing on its own merits.)
2. **Prefer reuse over reinvention:** import `ProfileMutationThrottle` rather than re-declaring it.

**Deployment prerequisite — do not skip.** `settings.py:484-487` sets the cache backend to
`DatabaseCache` (with the `createcachetable genesis_cache_table` reminder at `:482`). DRF
throttling reads and writes through that cache, so if the table is absent, **every throttled
request `500`s**. Verify it exists in each environment (dev, staging, prod) before this PR ships.
Also confirm every scope has a rate: `SimpleRateThrottle.__init__` raises `ImproperlyConfigured`
for an unconfigured scope, which takes the endpoint down rather than degrading it.

**Tests.** Patch the class rate down with `mock.patch.object(Throttle, "rate", "2/hour")` and call
`cache.clear()` in `setUp`/`tearDown`. Patching the *attribute* avoids
`override_settings(REST_FRAMEWORK=...)`, which would replace the whole dict and strip the auth and
permission defaults the suite depends on. Assert: the 3rd unsafe request → `429`; and `N+1` `GET`s
→ still `200`, proving the safe-method exemption.

**Not in scope here.** The global `user: "1000/day"` is a blunt instrument — a whole workday's
budget applied to every endpoint. Scoped limits are the right shape; leave it declared.

---

## 5. Phase 2 — P1 (architecture; each needs a decision or a spike)

Not bugs. These are the reasons the module misbehaves under load, and every one needs a design
decision before code.

### 5.1 — There is no queue; async work is a bare daemon thread

`campaign_engine.py:648-652` starts `threading.Thread(target=self._thread_entrypoint,
name=f"genesis-sms-campaign-{pk}", daemon=True)`, and `notification_service.py:448-451` does the
same for lead alerts. No Celery, no RQ, no broker.

**Consequences.** Work dies with the worker — a `daemon=True` thread is killed at process exit,
mid-campaign, with recipients already marked sent. There is no retry, no visibility, no
backpressure, and two independent ad-hoc thread pools competing for the same web workers.

**The saving grace:** dispatch is claimed optimistically (`claim_campaign_for_dispatch`,
`api_views.py:508-517`), so two workers cannot double-send one campaign. That part is sound.
**The gap:** nothing reaps a claim abandoned by a crashed thread, so a campaign can sit in
`PROCESSING` forever.

**Recommended order:** (a) add a stale-claim reaper as a management command on cron — cheap,
closes the worst hole, needs no new infrastructure; (b) only then evaluate a real broker. Do not
do both in one operation (constraint 1).

### 5.2 — Provisioning runs inside the request/response cycle

`api_views.py:253-255` calls `GenesisSeedingService.provision_new_tenant(...)` synchronously, so
`POST /sales-leads/{uuid}/provision/` blocks on tenant creation + admin creation + seeding +
credential email. That is the longest request in the module, it will hit gateway timeouts, and a
client retry after a timeout is a second full provisioning attempt — idempotency makes that *safe*,
not *cheap*. Move it behind the §5.1 worker with a status poll, exactly as campaigns already do.

### 5.3 — Bulk actions fan out N+1

`salesStore.js` refreshes analytics on every `updateLeadStatus` success and `bulkUpdateStatus`
refreshes again (frontend `L10`); the bulk path is N PATCHes plus redundant GETs. Two options: a
bulk endpoint on `SalesLeadViewSet`, or a single debounced refresh. **Prefer the refresh fix
first** — the hook already exists in the frontend plan and it needs no API change.

### 5.4 — Public intake is throttled per-IP at 5/hour

`settings.py:400` — `anon: "5/hour"` behind a campus or school NAT means one shared IP exhausts the
allowance for everyone behind it and real applicants get `429`s. This is a **product** decision
(spam protection vs. conversion), not a code fix. Either keep it and instrument the `429` rate, or
key a second bucket on the submitted email/domain. Do not quietly raise it: it is the only spam
control on an unauthenticated endpoint.

---

## 6. Phase 3 — P2 (parity gaps)

Tracked in the frontend audit as `M2`, `M4`, `M7`, `M8`; listed here only so the ordering is
visible. Each needs a small backend addition before the UI can change: a lead delete/archive
policy (a real tombstones-vs-hard-delete decision, not a checkbox), bulk assign, campaign list
pagination/filter/sort, and editable `lead_source` / `institution_level`. `M7` is the sharpest of
these — a lead whose source was mis-keyed at capture can never be corrected, which quietly
corrupts the funnel numbers the module exists to report.

---

## 7. Cross-check against the two existing documents

Net: I agree with both. The divergences are line drift, one under-call, and one fix
recommendation I would reject.

| # | Existing document says | At `aa29d2b3` | Verdict |
|---|---|---|---|
| 1 | Activity viewset at `api_views.py:254-272` | `275-293` | **Stale line ref** — code identical |
| 2 | `M3` = the activity `next_follow_up_at` write | Also the lead's `next_follow_up_date` | **Under-called** — two broken writes, not one (§4.1) |
| 3 | `M3` fix = switch to `datetime-local` | — | **Disagree** — fixes neither write and changes the UX (§4.1) |
| 4 | `models.py:94`, `serializers.py:27`, `test_sales_api.py:248` | Confirmed by re-read | Accurate |
| 5 | §4 places the backend explicitly out of scope | — | **Gap closed by this document** (§4.2, §4.4, §5) |
| 6 | Phase 4+ outstanding; `M3`/`P5.2` pending | Still pending | Accurate |
| 7 | `M3` contract "proven" by `test_lead_activities_api.py` | Test exists, both directions | Accurate — which is why §4.1 must fix the frontend, not the API |

Also verified rather than assumed while writing this: the `overdue` filter is first-class in
`InstitutionalLeadFilter` (`implementation_plan.md:211`), and the activity viewset still scopes
its queryset and its create path to visible leads (`api_views.py:282-293`).

## 8. Decisions required

| ID | Decision | Recommendation |
|---|---|---|
| D5 | Throttle scopes and rates for the internal API (§4.4) | `600`/`20`/`20` per hour, env-tunable |
| D6 | Is `DatabaseCache` provisioned in every environment? (§4.4) | Verify `genesis_cache_table` first; if absent, `P0.4` is blocked |
| D7 | Reaper first, or broker directly? (§5.1) | Reaper first |
| D8 | Public intake `anon: "5/hour"` (§5.4) | Keep this cycle; instrument `429`s before changing |

## 9. Verification status and how to unblock it

**Nothing in this plan is runtime-verified.** Every command in this environment returned no output
— including `Get-Location` — and `Get-ChildItem` on `management/docs/audits` exited `1` with an
empty result, so the shell is unusable rather than merely slow. The companion documents hit the
same wall (`SALES_FRONTEND_AUDIT.md` §8; `SALES_FRONTEND_REMEDIATION_PLAN.md` §19).

These commands are therefore the **acceptance gate for every PR in §4**, not a nice-to-have:

```powershell
cd Website_Portal
python manage.py test marketing.test_sales_api marketing.test_lead_activities_api marketing.test_campaign_api marketing.test_sales_hardening
python manage.py createcachetable genesis_cache_table   # confirm it exists in this env (D6)
python manage.py shell -c "from django.core.cache import cache; cache.set('k', 1); print(cache.get('k'))"

cd ..\PortalFrontEnd
npm run lint
npm run build
```

Then the manual matrix, which is the only thing that can catch a timezone regression:

1. Log a note **with** a follow-up date; confirm the timeline entry *and* the lead's follow-up
   chip both appear (the `P0.1` acceptance test).
2. Reload the board and re-open the lead; confirm the date is unchanged and still on the intended
   calendar day, not shifted by one.
3. `PATCH` and `DELETE` `/api/marketing/internal/lead-activities/{id}/` from a REST client;
   confirm `405`, not a silent write.
4. Exceed a throttle deliberately; confirm a `429` with `Retry-After` — **not** a `500`, which is
   what a missing cache table would produce (D6).

## 10. Appendix — how to prompt for a better audit

Ranked by payoff, based on what actually worked and failed across this exercise.

1. **Scope to a revision or a diff, not a folder.** "Audit `PortalFrontEnd/src/pages/Sales/**`"
   invites line drift the moment `staging` moves; "review this commit range" makes every citation
   re-checkable. Most divergences in §7 are drift, not disagreement.
2. **Name the adversary.** "Assume an authenticated insider is hostile" produces §4.2 and §4.4
   unprompted. "Review the Sales module" produces a feature inventory.
3. **Require a falsifier per finding.** `file:line` + the concrete failure it causes + the test
   that would prove it. That format is what forced the correction in §1.1 and surfaced the `M3`
   under-call — a bare claim would have passed unchallenged.
4. **State whether the backend is in scope, explicitly, both ways.** The frontend plan excluded it
   in §4, so the module could be audited repeatedly without anyone examining an unthrottled
   provisioning endpoint.
5. **Separate inventory from critique into two passes.** An opinion-free description of what
   exists, then a critique against it. Mixing them let a whole category hide — §5's queueing story
   is not a bug in any file and is invisible to a file-by-file read.
6. **Tell the auditor the environment's limits, and expect it to declare them.** "The shell may be
   dead; if so, say so" saves effort and — more importantly — prevents a static finding from being
   reported as verified. §9 exists because the earlier documents declared their caveats; that
   convention is worth keeping.
7. **Fix the output shape before you start.** Severity scale, ID scheme, and a mandatory
   acceptance test per item. That consistency is what makes the §7 comparison table possible.
8. **Ask for the prompt back in the same pass.** "What would have made this audit better?" is the
   cheapest improvement loop available — it produced this appendix.

---

## 11. Implementation log

Landed this revision. The §9 gate has **not** been run — see §9 for why, and treat these as
"written and self-reviewed" rather than "proven".

| Item | Status | Change |
|---|---|---|
| `P0.1` | **Done** | `toIsoDateTime` added to `PortalFrontEnd/src/pages/Sales/salesConstants.js` (time pinned by string concatenation, no `Date` round-trip). `LeadDetailPane.jsx` `submitActivity` sends it for **both** writes, clears the form only after the activity has saved, and reports a follow-up-sync failure separately via a `warning` toast — a lost note can no longer be masqueraded by a follow-up error. |
| `P0.2` | **Done** | `LeadActivityViewSet.http_method_names` (`api_views.py`) no longer includes `"patch"`; the class docstring records that the timeline is append-only and why the verb was writer-less. |
| `P0.3` | **Done** | `Website_Portal/marketing/test_sales_hardening.py` (new): `DELETE` and `PUT` → `405` on both viewsets, with `PATCH`-lead / `POST`-activity / `GET`-activity kept as live contrasts. Authenticated as an admin so a `405` proves the *method* is blocked rather than the caller lacking rights. |
| `P0.1` tests | **Done** | New `LeadFollowUpDateWriteTests` in `marketing/test_lead_activities_api.py` pins the **lead-side** write, which nothing covered: an ISO datetime is persisted and round-trips to the same calendar day at midnight; a bare date is rejected *and* nothing is written. The date is computed relative to today, so it cannot go stale, and it asserts the `Africa/Accra` resolution the fix depends on. |

**Deviation from the plan's PR split — recorded deliberately.** §4 sequenced `P0.2` into a PR of its
own. It shipped alongside `P0.3` because `P0.3`'s new test file asserts that
`PATCH /lead-activities/{id}/` returns `405`, and that can only pass once `P0.2` lands. Shipping the
test without the fix would have meant a red suite; shipping the fix without the test would have left
the tightening unpinned. They are one line plus one assertion, and separate cleanly in review.
`P0.4` is untouched and still gated on **D6**.

**Also corrected for truth:** `SALES_FRONTEND_AUDIT.md`'s `M3` entries (the §2 remediation-status
note, the severity table row, the `M3` section, and recommendation §7.9) — its proposed
`datetime-local` fix is now recorded as rejected in favour of the serialisation-seam fix, so a future
reader does not implement the discarded approach.

**Deliberately not done:** `P0.4` (throttling — needs D5/D6), and the frontend plan's `P5.2` wording
that assumed the control would change to `datetime-local`.





