# Implementation Plan — Sales Dashboard Filter UI

> Design plan (no code yet). Draws on Pinterest's filtering model — minimal always-on
> chrome, one scrolling row, progressive disclosure into a tray, and removable
> applied-filter tokens — adapted to the existing Genesis OS Sales module and design tokens.

## [Overview]

Replace the Sales dashboard's six stacked filter rows with a **one-row command bar + a
single scrolling facet rail + a conditional applied-filter token rail**, moving the facet
options into a disclosure panel (desktop) / bottom sheet (mobile). The goal is to reclaim
the vertical space currently spent on filter chrome so the pipeline board is the hero, and
to make *what is currently filtered* obvious and individually removable.

**Scope:** frontend only (`PortalFrontEnd/src/pages/Sales/**`, `salesConstants.js`,
`SalesEnhancements.css`). No new npm packages. No backend change required for Phase 1–2.

---

## [Current state — what is actually wrong]

Evidence from `SalesFilters.jsx` and `SalesEnhancements.css` as they stand today.

| # | Problem | Evidence |
|---|---|---|
| 1 | **Six stacked rows of chrome** before any lead is visible | `SalesFilters.jsx:69-186` renders 5 labelled chip rows (Status, Priority, Source, Level, Focus) + a controls row. `.sales-filters { flex-direction: column; gap: .75rem; padding: 1rem }` (`SalesEnhancements.css:73-79`). That is roughly 200px of vertical cost on desktop and **more on mobile**, where each row wraps. |
| 2 | **18 chips are always on screen** | 5 status + 3 priority + 4 source + 4 level + 1 focus + search + 2 selects + a checkbox + a clear link. Most are irrelevant at any given moment. |
| 3 | **Duplicated affordance** — the same state has two controls in two places | `SalesDashboard.jsx` attention chips ("N overdue follow-up(s)", "N unassigned") live in the header *and* `SalesFilters.jsx:178-186` now has an "Overdue follow-ups" chip. Both call `setQuery`, so they are two UIs for one filter. |
| 4 | **No facet counts** — the user cannot tell what a filter will yield before clicking | `analytics.funnel`, `analytics.by_source`, `analytics.by_priority` and `analytics.needs_attention` are **already fetched** by the dashboard (`api_views.py:108-145`) and the counts are simply unused. |
| 5 | **No applied-filter summary** | The only feedback is a subtle tint (`.sales-chip.active` = `--card-bg-primary` background) and a "Clear (n)" link. Nothing tells you *which* filters are on without scanning every row. |
| 6 | **"Clear (n)" counts values, not facets** | `countActiveFilters` (`salesConstants.js`) counts each selected value. Selecting 3 statuses + 2 sources reads "Clear (5)", which is not a meaningful number. |
| 7 | **Touch targets are too small** | `.sales-chip { padding: 0.25rem 0.7rem; font-size: 0.75rem }` (`SalesEnhancements.css:112-122`) ≈ 26px tall — well under the ~44px mobile minimum. |
| 8 | **Ragged wrapping on narrow screens** | The controls row holds search (`flex: 1 1 260px; min-width: 200px`), sort, assignee, a checkbox and a link — all `flex-wrap: wrap`. At 360px this produces 4–5 ragged lines. |
| 9 | **Always-on micro-labels waste horizontal room** | `.sales-filters-label` ("STATUS", "PRIORITY", "SOURCE", "LEVEL", "FOCUS") repeats 5× and is purely decorative once the facets are grouped. |
| 10 | **Overlapping semantics in different groups** | "Needs follow-up" (a checkbox in the controls row) and "Overdue follow-ups" (a chip in the Focus row) are both follow-up concepts but appear in two different visual groups. |
| 11 | **No keyboard affordance** | No shortcut to focus search, no per-facet clear, no `Esc` behaviour (there is nothing to close). |
| 12 | **No acknowledgement of result count** | `SalesPagination` has an `aria-live="polite"` region, but it is below the fold and not tied to filter changes. |

**Net effect:** the single most-used surface (the pipeline) surrenders ~20–30% of the
viewport to controls it does not need.

---

## [Design principles borrowed from Pinterest (and adapted)]

| Pinterest pattern | What it does for them | Translation here |
|---|---|---|
| **Category chip rail** — one horizontally scrolling row of pills under the feed tabs | Lets dozens of categories exist without stacking rows | Collapse the 5 facet rows into **one scrolling rail** of 4–5 *facet* chips. |
| **Filter tray / "Filters" button** | Most facets are hidden until asked for; the feed stays the hero | A single **Filters** button opens a disclosure panel (desktop) or bottom sheet (mobile) holding the actual options. |
| **Applied-filter pills with ×** | You can always see and remove what is narrowing the feed | A conditional **applied-filter token rail**: `Pending ×`, `High ×`, `Search: "st mary" ×`, plus `Clear all`. |
| **Counts on facets** ("Saved · 12") | You know the payoff before committing | Show counts from the analytics payload already in the store. |
| **Sticky, translucent feed tabs** | Controls stay reachable while content scrolls | Make the command bar `position: sticky` with the existing glass treatment. |
| **Masonry density** | Chrome never competes with content | The bar collapses to ~56–64px tall when nothing is expanded. |
| **Mobile-first sheets** | Mobile gets a purpose-built surface, not a squeezed desktop UI | ≤768px: search + `Filters (n)` button → full-height sheet with 44px targets and a sticky footer. |

**Top-tier-UI borrowings that complement the above**

- **Airbnb/Linear: intent grouping.** Group facets by *what the user is trying to do*, not by
  database column: **Focus** (needs attention) → **Stage** (pipeline lifecycle) → **Qualify**
  (priority, source, level). This also fixes problem #10.
- **Linear: `/` to focus search**, `Esc` to dismiss the panel, `⌫` in the search clears it.
- **GitHub/Linear: token rail as the source of truth.** One removable token per *applied
  value*, so "what is filtered" is readable at a glance and individually reversible.
- **Stripe/Vercel: honest empty chrome.** Render no rail at all when nothing is filtered —
  do not leave an empty ghost row.

## [Target layout]

```
┌─ Sales Pipeline header (existing) ─────────────────────────────────────────┐
│  H1 + subtitle                                   [+ Add lead] [Kanban|List]│
│  ┌ Stat cards ─────────────────────────────────────────────────────────────┐│
│  │ New (7d)   Open   Won   Conversion                                     ││
│  └────────────────────────────────────────────────────────────────────────┘│
└────────────────────────────────────────────────────────────────────────────┘
┌─ COMMAND BAR  (sticky, glass, ~60px) ──────────────────────────────────────┐
│  [🔍 Search school, email, phone or location  ⌘/]  [Sort: Newest ▾]        │
│                                            [☰ Filters (2)]  [Clear all]   │
├─ FACET RAIL  (one scrolling row, ~40px) ───────────────────────────────────┤
│  [Stage (5)] [Qualify ▾ (7)] [Focus (3)]        ← opens the panel          │
├─ APPLIED TOKENS  (only when active, ~40px) ────────────────────────────────┤
│  Pending ×  Contacted ×  Referral ×  Overdue ×  Search: “st mary” ×        │
└────────────────────────────────────────────────────────────────────────────┘
   ▼ (desktop) disclosure panel rendered *below* the bar, pushing content down
   ▼ (mobile)  bottom sheet over the content

┌─ PIPELINE (kanban or table) ───────────────────────────────────────────────┐
│  … board / table / no-results state …                                      │
└────────────────────────────────────────────────────────────────────────────┘
```

Collapsed height goes from ~200px+ to **~60px** (no filters) or **~100px** (filters active).

### Facet grouping (final)

1. **Focus** — `Overdue follow-ups`, `Needs follow-up`, `Unassigned`, `Stale (14d+)`.
   Absorbs the header attention chips and the stray checkbox, collapsing problem #3 and #10.
2. **Stage** — the 5 `LEAD_STATUSES`.
3. **Qualify** — `Priority` (3) + `Source` (4) + `Institution level` (4), shown as three
   labelled sub-groups inside one panel section.

`Sort` and `Assignee` stay as compact selects in the command bar: they are single-value
controls, not facets, and turning them into chips would be worse.

---

## [Types]

### Frontend: derived filter tokens (`salesConstants.js`)

A pure helper turning the query object into an ordered, labelled, removable token list — the
single source of truth for the token rail, the Filters badge and per-facet clearing.

```js
/**
 * @typedef {Object} FilterToken
 * @property {string} id         Stable React key, e.g. "status:PENDING", "search"
 * @property {'search'|'status'|'priority'|'lead_source'|'institution_level'
 *            |'assigned_to'|'needs_follow_up'|'overdue'} facet
 * @property {string} label      Human label, e.g. "Pending Review" / 'Search: "st mary"'
 * @property {*}      value      The value to remove (undefined for scalar facets)
 * @property {string} [tone]     Optional STATUS_TONE key for status tokens
 */

export const buildFilterTokens = (query, { assignees = [] } = {}) => { /* … */ }

/** Number of FACETS in play (not values) — replaces the misleading "Clear (5)". */
export const countActiveFacets = (query) => { /* … */ }
```

`countActiveFacets` counts facets, so 3 statuses + 2 sources reads **"Filters (2)"**.
`countActiveFilters` stays (the empty-state and pagination guards use it) — the two must not
be conflated.

### Frontend: facet counts (`salesConstants.js`)

```js
/**
 * @typedef {Object} FacetCounts
 * @property {Record<string, number>} status    keyed by LEAD_STATUSES value
 * @property {Record<string, number>} priority  keyed by LEAD_PRIORITIES value
 * @property {Record<string, number>} lead_source
 * @property {number} all
 */
export const buildFacetCounts = (analytics) => { /* … */ }
```

Sources, all already present in the store — **no new API calls**:

| Count | Comes from |
|---|---|
| `status.*` | `analytics.funnel[].{status,count}` (`api_views.py:108-115`) |
| `priority.*` | `analytics.by_priority[].{priority,count}` (`api_views.py:139-141`) |
| `lead_source.*` | `analytics.by_source[].{lead_source,count}` (`api_views.py:134-138`) |
| `all` | `analytics.totals.all` |
| Focus chips | `analytics.needs_attention.{overdue_followups, unassigned, stale_14_days}` (`api_views.py:120-133`) |

**Honesty requirement:** these counts are computed over the user's *whole scoped pipeline*,
not the current result set. A facet count must therefore be labelled as a pipeline total (a
subtle "of 120" hint or a tooltip), **never** presented as "results if you click this". If
Phase 3 adds backend facet counts, they can replace this without a UI change.

---

## [Files]

### New

| Path | Purpose |
|---|---|
| `PortalFrontEnd/src/pages/Sales/SalesFilterPanel.jsx` | The facet panel *contents* — three labelled sections (Focus / Stage / Qualify). Rendered once, hosted either by the desktop disclosure `<div>` or the mobile sheet, so there is exactly one implementation of the facet UI. |

### Modified

| Path | Change |
|---|---|
| `PortalFrontEnd/src/pages/Sales/SalesFilters.jsx` | Rewritten as the orchestrator: command bar (search + sort + assignee + `Filters (n)` + `Clear all`), facet rail, token rail, and the panel host. Keeps ownership of `searchDraft`/debounce so the search token can clear the input. |
| `PortalFrontEnd/src/pages/Sales/salesConstants.js` | Add `FOCUS_FACETS`, `buildFilterTokens`, `countActiveFacets`, `buildFacetCounts`. Keep `countActiveFilters`/`hasActiveFilters` untouched (the empty state and pagination guard depend on them). |
| `PortalFrontEnd/src/pages/Sales/SalesEnhancements.css` | Replace the `.sales-filters-row` / `.sales-filters-label` / stacked-row rules with the new command-bar, facet-rail, token and panel styles. Keep the existing `.sales-chip` look as the base (it already uses tokens) but raise hit areas. |
| `PortalFrontEnd/src/pages/Sales/SalesDashboard.jsx` | Remove the header attention chips (`SalesDashboard.jsx:108-127`) now that Focus facets own that state — this is the fix for the duplicated affordance. Wrap the filter bar in a sticky container. |
| `PortalFrontEnd/src/pages/Sales/SalesStatusStates.jsx` | No structural change; the `SalesNoResultsState` "Clear filters" button already calls `clearFilters` and stays the terminal escape hatch. Verify its copy still matches the token rail's language ("Clear all filters"). |

### NOT touched (deliberately)

- `PortalFrontEnd/src/store/salesStore.js` — **the query shape does not change.** `query.status/priority/lead_source/institution_level/assigned_to/search/ordering/needs_follow_up/overdue` all stay exactly as they are, so `buildQuery` in `api/sales.js` and `InstitutionalLeadFilter` on the backend keep working with zero changes.
- `PortalFrontEnd/src/api/sales.js`, `api/marketing.js`, all backend code, routes, `Sidebar.jsx`.
- `MarketingCampaigns/*` — out of scope.

---

## [Components]

| Component | File | Responsibility |
|---|---|---|
| `SalesFilters` (rewritten) | `SalesFilters.jsx` | Owns local UI state: `panelOpen`, `searchDraft`, debounce ref. Composes the three primitives below. Reads `query`, `analytics`, `assignees` from the store. |
| `FilterCommandBar` (internal) | `SalesFilters.jsx` | Search input (with clear-× and `/` shortcut), `Sort` select, `Assignee` select, `Filters (n)` toggle (`aria-expanded`, `aria-controls`), `Clear all` (only when active). |
| `FilterFacetRail` (internal) | `SalesFilters.jsx` | One horizontally scrollable row of facet *group* chips: `Focus`, `Stage`, `Qualify`. Each shows a selected-count badge and toggles the panel to that section. |
| `FilterTokenRail` (internal) | `SalesFilters.jsx` | Renders `buildFilterTokens(query)` as removable pills + `Clear all`. Returns `null` when there are no tokens (no ghost row). |
| `SalesFilterPanel` | `SalesFilterPanel.jsx` | Pure presentational facet picker. Props: `{ query, counts, facets, onChange, onClearFacet }`. Renders Focus / Stage / Qualify sections with counts. **No store access** — keeps it trivially reusable in the sheet. |
| `FacetSection` / `FacetChip` (internal) | `SalesFilterPanel.jsx` | A labelled group + its toggle chips, with count display and `aria-pressed`. |

**Why `SalesFilterPanel` is presentational:** the desktop disclosure and the mobile sheet must
not drift. One component, two hosts.

### Reused (nothing new invented)

- `PremiumModal` (`src/components/Common/PremiumModal.jsx`, props `isOpen, onClose, title, children, footer, size, maxWidth`) — hosts the **mobile** sheet for Phase 1. It is portal-based, so it escapes the kanban's `overflow` context, and it already handles the overlay and Esc-to-close.
- `useMediaQuery` (`src/hooks/useMediaQuery.js`) — `const isCompact = useMediaQuery('(max-width: 768px)')` picks disclosure vs sheet.
- `countActiveFilters` / `hasActiveFilters` (existing, from the earlier remediation) — unchanged consumers.
- `analytics` slice already in `salesStore` — the counts need **no** new fetch.

---

## [Functions]

All new functions are pure and live in `salesConstants.js` so they can be unit-tested the
moment a runner exists, and reused by the token rail, the badge, and the panel alike.

| Signature | Behaviour |
|---|---|
| `buildFilterTokens(query, { assignees } = {}) -> FilterToken[]` | Walks the query in a fixed display order (search → status → focus → priority → source → level → assignee) and emits one token per applied *value*. `search` emits one token labelled `Search: “<value>”`. `assigned_to` resolves `''`→nothing, `'me'`→"Assigned to me", `'unassigned'`→"Unassigned", otherwise looks the id up in `assignees`. Status tokens carry `tone` from `STATUS_TONE` so the pill matches the board. |
| `countActiveFacets(query) -> number` | Counts the number of *facets* with any value (`search`, `status`, `priority`, `lead_source`, `institution_level`, `assigned_to`, `needs_follow_up`, `overdue`). Drives `Filters (n)` and the badge on the facet rail. |
| `buildFacetCounts(analytics) -> FacetCounts` | Normalises `analytics.funnel`, `analytics.by_priority`, `analytics.by_source` into `Record<value, count>` maps, defensively (`null`/partial payloads → `{}`). Returns `all: analytics?.totals?.all ?? 0`. |
| `clearFacet(query, facet, value) -> patch` | Returns the `setQuery` patch that removes exactly one value from one facet: arrays filter the value out, scalars reset to the facet default (`''`, `false`). Keeps token removal logic out of the component and identical for every facet. |

**Existing functions:** `countActiveFilters` and `hasActiveFilters` are **not** modified —
`SalesDashboard` (empty-state branch) and `SalesPagination` (visibility guard) depend on
their current semantics. `countActiveFacets` is additive and used only for display.

### Store interactions (unchanged API)

- Every chip/token/removal calls the existing `setQuery(patch)` — which already resets `page` to 1 and refetches.
- `Clear all` and `SalesNoResultsState`'s button both call the existing `clearFilters()`, which still honours `page_size` and now also resets `overdue`/`needs_follow_up` (fixed in the earlier remediation).
- No store change means **no risk of breaking the `?` querystring contract** verified earlier in the audit.

---

## [Visual spec]

Built from the existing token set only (`.agents/AGENTS.md` / `styles/variables.css`), so
light and dark both work without new overrides.

| Element | Spec |
|---|---|
| Command bar | `glass-panel`, `position: sticky; top: 0; z-index: 20`, `padding: 0.75rem 1rem`, `display: flex; gap: .5rem; align-items: center`. Mirrors `Navbar.css:12` (sticky + glass) — an established pattern in this repo. |
| Search | `flex: 1 1 auto; min-width: 0` (so it shrinks instead of wrapping), leading `Search` icon, trailing clear-× when non-empty, visually-hidden `/` hint. |
| `Filters (n)` | `.sales-btn-secondary` base (already tokenised). Badge is a `--primary-accent` pill; when `n === 0` the badge is hidden and the label reads just "Filters". |
| Facet rail | `overflow-x: auto`, `flex-wrap: nowrap`, `gap: .5rem`, hidden scrollbar on desktop, `scroll-snap-type: x proximity` so chips land cleanly on mobile. Fades at the edges via a `mask-image` gradient to signal more content (the Pinterest rail tell). |
| Facet chip | Reuses `.sales-chip`; opens the panel to that section. Adds a count suffix `· 12` in `--color-text-muted`. |
| Token pill | `.sales-chip` + `.active` styling (high contrast, `--primary-accent` text) **plus** a trailing `×` button with its own `aria-label`. Not the same element as a facet chip — a filled token reads as "applied", an outline chip reads as "available". |
| Panel (desktop) | Rendered *below* the bar inside the same `glass-panel`; animates height/opacity over ~160ms. A disclosure, **not** a floating popover — avoids positioning bugs and needs no library. |
| Panel section | `grid` with a small uppercase label (`--color-text-muted`, letter-spacing .06em) and a wrapping chip group. `max-width` per section so "Institution level" labels don't stretch full width. |
| Hit areas | Every chip `min-height: 2.25rem` desktop / **`2.75rem` (44px)** ≤768px; `font-size: 0.8125rem` (up from `.75rem`). |
| Motion | Chip state changes are instant. Panel height/opacity transition only, wrapped in `@media (prefers-reduced-motion: reduce) { transition: none }` — matching the convention added to `SalesStatusStates.css`. |
| Counts | `12` rendered as a low-emphasis suffix, with `title`/`aria-label` clarifying it is the pipeline total ("120 leads in your pipeline"), per the honesty requirement above. |

---

## [Responsive behaviour]

| Breakpoint | Behaviour |
|---|---|
| **≥1025px** | Full command bar + facet rail + token rail. `Filters` opens an inline **disclosure panel** below the bar (no overlay, content is pushed down). Panel sections lay out in 2–3 columns. |
| **769–1024px** | Same, but the panel sections stack to one column and the facet rail scrolls. |
| **≤768px** (`useMediaQuery('(max-width: 768px)')`) | Command bar becomes **two lines**: search (full width) on line 1; `Sort`, `Assignee`, `Filters (n)` on line 2. Tapping `Filters` opens a **bottom sheet hosted by `PremiumModal`** (`maxWidth` ~`520px`) containing the same `SalesFilterPanel`, with a sticky footer: `Clear all` (left) and `Show results` (right). Chips are 44px tall. The token rail stays above the content and scrolls horizontally. |

**Deliberate call:** the mobile sheet is `PremiumModal` in Phase 1 rather than a bespoke
slide-up sheet. `PremiumModal` scales from the centre rather than sliding from the bottom, so
it reads as a dialog — acceptable, and it avoids inventing a new primitive. A true slide-up
sheet is an optional Phase 2 polish item (the repository has no generic sheet component today).

**Sticky caveat:** the kanban board sits in an `overflow-x: auto` container
(`Sales.css`, `.sales-kanban-container`). A `position: sticky` bar above it is safe because the
bar is a *sibling*, not a descendant — but this must be verified at 768px with the board
scrolled, since sticky inside a scroll container is a classic source of jank.

## [Accessibility]

- **Facet chips:** `aria-pressed` (kept from the current implementation) and `aria-controls` pointing at the panel section.
- **`Filters` button:** `aria-expanded` + `aria-controls`; the badge is included in the accessible name ("Filters, 2 active").
- **Token pills:** the `×` is a real `<button>` with `aria-label={`Remove ${label} filter`}` — never a clickable `<span>`.
- **Panel:** `role="region"` + `aria-label="Lead filters"` for the inline disclosure; the `PremiumModal` host already supplies dialog semantics for the sheet.
- **Keyboard:** `/` focuses search (ignored while typing in an input), `Esc` closes the panel/sheet, `Backspace` in an empty search clears it, `Tab` order follows the DOM (bar → rail → tokens → content).
- **Live region:** reuse the `aria-live="polite"` pattern already in `SalesPagination.jsx:61`; announce filter changes as "Showing 12 of 120 leads" when the query settles, so screen-reader users get the same feedback sighted users get from the count changing.
- **Contrast:** tokens use `--primary-accent` text on `--card-bg-primary` — the same pairing already used by `.sales-chip.active`; verified against both themes in the earlier tokenisation work.
- **No colour-only meaning:** count/selection is conveyed by text + `aria-pressed`, not tint alone.

---

## [Testing]

**Frontend has no test runner** (`PortalFrontEnd/package.json` exposes only `dev`, `build`,
`lint`, `preview` — confirmed earlier). So:

Automated:
- `npm run lint` (must stay at 0 errors for Sales files).
- `npm run build` (runs `scripts/verify-build.js`).

Manual matrix — `role ∈ {SALES, ADMIN}` × `theme ∈ {dark, light}` × `viewport ∈ {360, 768, 1024, 1440}`:

| # | Scenario | Expected |
|---|---|---|
| 1 | No filters applied | No token rail rendered at all; bar is ~60px; `Filters` shows no badge |
| 2 | Apply 3 statuses + 2 sources | Badge reads `Filters (2)`; 5 tokens render; `Clear all` visible |
| 3 | Remove one token | Only that value clears; the other 4 remain; list refetches; page resets to 1 |
| 4 | Remove the search token | The input itself clears (proves `searchDraft` ownership is correct) |
| 5 | `Clear all` from the rail **and** from the no-results state | Both fully reset; rails disappear; `overdue`/`needs_follow_up` reset too |
| 6 | Select `Overdue follow-ups` | The old header attention chip is gone (no duplicate control) |
| 7 | Facet counts | Match the stat cards / funnel for the same values; labelled as pipeline totals |
| 8 | `/` then type, then `Esc` | Focus moves to search; panel closes; focus is not trapped |
| 9 | 360px: open `Filters` | Sheet; 44px targets; sticky footer; board not scrollable behind |
| 10 | 768px with the kanban scrolled horizontally | Sticky bar stays put, no double scrollbar, no jank |
| 11 | Keyboard-only pass | Every chip/token reachable and toggleable with visible focus |
| 12 | OS "reduce motion" | Panel opens without transition |
| 13 | Screen reader (NVDA/VoiceOver) | Facet state, token removal and result-count announcements are intelligible |

**Regression guards (must not break):** `SalesPagination` visibility at `count === 0`,
`SalesNoResultsState` copy, kanban drag-and-drop, bulk-selection bar, and the sticky bar not
covering the first kanban card.

## [Implementation order]

**Phase 1 — the layout change (primary value; no backend, no new deps)**
1. Add `FOCUS_FACETS`, `buildFilterTokens`, `countActiveFacets`, `buildFacetCounts`, `clearFacet` to `salesConstants.js`.
2. Build `SalesFilterPanel.jsx` (presentational; Focus / Stage / Qualify sections with counts).
3. Rewrite `SalesFilters.jsx` as command bar + facet rail + token rail + panel host.
4. Restyle in `SalesEnhancements.css`; delete the five-row rules.
5. Remove the header attention chips from `SalesDashboard.jsx`; add the sticky wrapper.
6. `npm run lint` + `npm run build`; work manual rows 1–7 and 11.

**Phase 2 — polish**
7. `/` shortcut, `Esc` handling, edge-fade on the rail, reduced-motion coverage (rows 8, 12).
8. Optional: bespoke slide-up sheet for ≤768px instead of `PremiumModal`.
9. Optional: split `SalesEnhancements.css` with the repo's `split-css.mjs` if the sheet grows past ~500 lines.

**Phase 3 — optional accuracy upgrade**
10. Backend `?facets=1` on `sales-leads/` returning counts computed *under the active filters*,
    then swap `buildFacetCounts` to consume it. The only item touching the backend, and optional.

## [Risks]

| Risk | Impact | Mitigation |
|---|---|---|
| Sticky bar interacts badly with the kanban's horizontal scroll | Janky scrolling, double scrollbars | Verify row 10 first; if it misbehaves, drop `position: sticky` and keep the static bar — the layout win is independent of stickiness |
| Hiding facets behind a click slows the most common action | Power users resent extra clicks | The facet rail keeps all three groups one click away; tokens keep state visible; counts show the payoff |
| Facet counts misread as "results for this filter" | Actively misleading UI | Counts labelled as pipeline totals (`title`/`aria-label`), or deferred to Phase 3 |
| `countActiveFacets` vs `countActiveFilters` confusion | Wrong badge, or a broken empty state | Keep both; only display uses the new one; `hasActiveFilters` consumers untouched |
| Removing the header attention chips hides the "needs attention" nudge | Users miss overdue leads | The chips move into the Focus facet **with counts**, one click from the bar; optionally keep one compact "N overdue" shortcut in the stat cards |
| Duplicated facet UI across disclosure + sheet drifts | Inconsistent behaviour | One presentational `SalesFilterPanel`, two hosts |
| `.sales-chip` restyle leaks into Campaigns | Campaign pages share `.sales-chip` (`CampaignComposer.jsx:89,103,117,132`) | Scope new rules under `.sales-filters`, or verify Campaigns visually |

## [Open decisions]

1. **Header "needs attention" chips — remove entirely, or keep one compact shortcut?**
   Recommend removing them and surfacing the count inside the Focus facet badge.
2. **`Sort` / `Assignee` in the panel, or inline?** Recommend inline — single-value and high-frequency.
3. **Facet counts always visible, or only inside the opened panel?** Recommend an aggregate
   suffix on the rail chip plus per-option counts inside the panel.
4. **Is a bespoke bottom sheet worth building in Phase 2?** Or is `PremiumModal` good enough?

---

## [Implementation Log]

**Status: Phase 1 implemented, NOT verified.** The shell (`run_commands`) was unresponsive for
the whole session, so `npm run lint` and `npm run build` were **not executed**. Correctness was
established by reading the source, not by running it.

### Delivered

| Item | Change | File |
|---|---|---|
| Label helpers | `priorityLabel`, `sourceLabel`, `levelLabel` — one lookup per vocabulary so chips and tokens share wording. | `salesConstants.js` |
| Focus facets | `FOCUS_FACETS` — each entry owns `isActive(query)` + `patchFor(query)` because the three are not uniform (two booleans, one rides on `assigned_to`). | `salesConstants.js` |
| Facet counting | `countActiveFacets(query)` — counts **facets touched**, not values. Drives `Filters (n)` and the rail badges. | `salesConstants.js` |
| Counts | `buildFacetCounts(analytics)` → `{status, priority, lead_source, needs_attention, all}` from the payload already in the store. **No new requests.** | `salesConstants.js` |
| Tokens | `buildFilterTokens(query, {assignees})` → ordered removable tokens. | `salesConstants.js` |
| Removal | `clearFacet(query, facet, value)` → the `setQuery` patch removing exactly one value, keeping siblings. | `salesConstants.js` |
| Panel | New `SalesFilterPanel` — presentational Focus/Stage/Qualify picker; exports `FILTER_SECTIONS` + `ALL_FILTER_SECTION_IDS` so the rail labels can't drift. | `SalesFilterPanel.jsx` **(new)** |
| Bar | Rewritten as command bar + facet rail + token rail + panel host, with `/` shortcut, `Esc` dismiss, search clear-×, and a compact/desktop split. | `SalesFilters.jsx` |
| De-duplication | Removed the header "needs attention" chips and the now-unused `setQuery` selector. | `SalesDashboard.jsx` |
| Styling | Sticky glass bar, rails, tokens, panel, sheet footer, 44px mobile targets, reduced-motion guard. | `SalesEnhancements.css` |
| Dead CSS | Removed `.sales-attention*` (orphaned with the chips) and the orphaned `.sales-filters-search` rule. | `SalesEnhancements.css` |

### Verified statically

- Query shape, `setQuery`, `clearFilters`, `countActiveFilters` and `hasActiveFilters` are **untouched**, so `api/sales.js::buildQuery`, `InstitutionalLeadFilter` and the
  `SalesPagination` / `SalesNoResultsState` guards keep working unchanged.
- Every `var(--token)` used exists in `variables.css` for both themes.
- Imports in `SalesFilters.jsx` are all consumed (`useMemo`, `Search`, `SlidersHorizontal`, `X`, `PremiumModal`, `useMediaQuery`, `SalesFilterPanel`, `ALL_FILTER_SECTION_IDS`, `FILTER_SECTIONS`, `FOCUS_FACETS`, `buildFacetCounts`, `buildFilterTokens`, `clearFacet`, `countActiveFacets`).
- `SalesDashboard.jsx` no longer references `setQuery` or `analytics.needs_attention`.
- **Kept deliberately:** `.sales-filters-row`, `.sales-filters-chips`, `.sales-filters-label` and `.sales-filters-toggle` are still used by `CampaignComposer.jsx` (lines 84, 96, 111, 126, 141) — they were NOT deleted despite looking like Sales-only filter CSS.

### Deviations from the plan (all deliberate)

1. **Sticky needed no navbar offset.** The plan flagged this as the phase's main risk. Reading `Layout.css:35-45` resolved it: `.layout` is `position: fixed; overflow: hidden` (Layout.css:1-13) and `.layout-content` is the scroll container, already below the navbar — so `top: 0` is correct and `top: 80px` would have introduced a gap. A comment now guards against a future "fix".
2. **Rail = section switcher, not redundant chips.** The desktop disclosure renders only the active section (plus the rail badge), so the facet rail is a tab strip rather than a duplicate of the panel. On mobile the sheet renders **all** sections (scrolling is natural there) — handled by the single `sections` prop.
3. **No `<Chip>` wrapper for rail/token elements.** The old inline `Chip` helper was dropped; the panel has its own `FacetChip` and the rail uses plain buttons, because the rail chip (tab) and facet chip (toggle) and token (removable) are three different affordances that should not share markup.
4. **`stale_14_days` deliberately omitted.** The analytics payload exposes it but `InstitutionalLeadFilter` has no `stale` filter, so a chip for it could not filter anything. Documented in `salesConstants.js`.
5. **The "nudge" affordance is gone.** Removing the header chips (recommended in Open Decision 1) also removes the pre-activation count that told you overdue leads exist. If testing shows users miss it, the cheap fix is a secondary badge on the Focus rail chip driven by `counts.needs_attention.overdue_followups` — deferred rather than guessed at.

### Verification debt (highest priority)

```bash
cd PortalFrontEnd
npm run lint
npm run build      # also runs scripts/verify-build.js
```

Then work the manual matrix in this document, especially:

| Row | Why it matters |
|---|---|
| 1, 2 | Confirms the collapsed height and that the token rail is absent when nothing is filtered |
| 4 | Proves `searchDraft` ownership — removing the search token must clear the input |
| 6 | Confirms no duplicate overdue control remains |
| 9, 10 | The sticky bar + mobile sheet, and the kanban's horizontal scroll interaction |
| 11 | Keyboard-only pass (`/`, `Esc`, tab order, token removal) |

### Known loose ends

- `SalesNoResultsState` still says "Clear filters" while the token rail says "Clear all" — worth aligning the wording.
- `useMediaQuery` (`src/hooks/useMediaQuery.js`) initialises `false` and listens on `resize` rather than the media query's `change` event, so there is a one-frame desktop→mobile flash on first paint. Pre-existing; not introduced here.
- `.sales-filters-search` is gone from the CSS but `implementation_plan.md` may still reference it.
