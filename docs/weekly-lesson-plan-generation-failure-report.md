# Weekly lesson planning failure: diagnosis and solution options

**Prepared:** 20 December 2026  
**Scope:** Public weekly lesson plan generation (`POST /api/lessons/public/generate-plan/`) and the shared weekly outline validation path.

## Executive diagnosis

The supplied request log shows a deterministic backend validation failure after AI generation and one repair attempt. The generated lesson contains seven performance indicator entries, while the server accepts at most four per lesson. It consequently returns HTTP 422 with `weekly_outline_validation_failed`. The frontend message accurately reflects that response: “The lesson outline did not pass validation after one repair.” The initial 200 in the log is a separate successful request; the later generate-plan calls fail.

The immediate confirmed cause is that the repaired outline still contains more than four lesson performance indicators. The source evidence in the log does not establish how the list was produced. A related structural risk exists in the current working tree: `_apply_approved_weekly_indicators` uses coverage entries when they exist, but when they do not, it replaces the lesson's performance indicators with **all** teacher-approved indicators for every approved curriculum code assigned to that lesson. That fallback can undo distribution. The repair prompt also does not define a deterministic repartition algorithm or guarantee that an overfull lesson will be split. The validator then calls `normalize_lesson_performance_indicators(..., maximum=4)`.

The posted payload's seven `source_evidence` objects are diagnostic details flattened from coverage entries. They establish that seven performance-indicator/coverage items made it into lesson 1; `source_evidence` itself is not the field being limited. Several entries are duplicates or repeated uses for similar outcomes, but the immediate error says the lesson performance-indicator list violates the 1–4 bound. The specific code path should also ensure evidence does not inflate the count: an outcome should be counted once per lesson, with relevant sources attached to that outcome's one coverage entry.

## User-visible impact

- Teachers can spend roughly 48–57 seconds waiting for a generation attempt, then receive HTTP 422.
- The repair step does not reliably recover the outline; a second invalid draft is rejected.
- The UI directs teachers to review setup or uploaded sources even when the underlying issue is an incompatible per-lesson outcome cap and assignment behavior. That is a weak recovery instruction for this failure.
- The user reports that the manual “Lesson plan the game” workflow still fails and that users cannot plan lessons. The issue therefore affects a core workflow and warrants a release-blocking fix.

## Evidence from the provided logs

Both failed calls end in the same error:

> `Outline lesson 1 has an invalid performance indicator: Provide between 1 and 4 lesson performance indicators.`

Both return HTTP 422 after approximately 56.8 seconds and 47.8 seconds. The first diagnostic lists seven coverage/source entries: seat belts, doormat dust, bicycle motion (twice with different planned uses), fruit falling, and cycling/stirring practice (also repeated). The next attempt still lists seven entries, with a different ordering. The repeat failure after one repair shows that asking the model to repair the outline is not a sufficient safety net for this class of error.

## How the generation path works

1. The endpoint asks the AI for a weekly outline, including lesson performance indicators, coverage evidence, and optional uploaded-source citations.
2. The server applies teacher-approved outcomes to each generated lesson (`_apply_approved_weekly_indicators_to_outline`). In the current tree, if a lesson has coverage entries, their performance-indicator text is copied into the lesson's indicator list. Otherwise, it aggregates approved outcomes for every assigned code into that lesson. The log includes coverage evidence, so the fallback is a general risk, not a proven cause of this particular response.
3. The server validates the lesson with a hard maximum of four performance indicators.
4. On validation failure, the server makes one repair AI call and validates again. A second failure becomes HTTP 422.
5. The frontend displays the returned error and recovery target.

Relevant code locations:

- [`weekly.py`](../Website_Portal/lessons/views/weekly.py): `_apply_approved_weekly_indicators` (around line 315), `_validate_weekly_outline` (around line 90; max 4 around line 168), generation and single repair path (around line 1490).
- [`outcomes.py`](../Website_Portal/lessons/outcomes.py): `normalize_lesson_performance_indicators`, which enforces minimum/maximum list length.
- [`outline/instructions.txt`](../Website_Portal/lessons/prompt_templates/weekly_plan/outline/instructions.txt): prompt constraints for distributing teacher-approved outcomes, per-lesson maximum, coverage, and source citations.
- [`outline/repair_instructions.txt`](../Website_Portal/lessons/prompt_templates/weekly_plan/outline/repair_instructions.txt) and [`outline/repair_request.txt`](../Website_Portal/lessons/prompt_templates/weekly_plan/outline/repair_request.txt): one-shot repair prompt.

## Measures already used

The repository history shows a series of broader lesson-planning measures. These are helpful context, but the current failure shows that they did not close the end-to-end validation gap.

| Measure | Evidence in repository history | What it addressed | Remaining gap exposed here |
|---|---|---|---|
| Bounded weekly planning | `b1664f2a` (13 Oct 2026), `Website_Portal/lessons/views/weekly.py`, tests, frontend flow | Split weekly generation into a bounded outline/lesson flow, with a controlled lesson count and coverage validation | Still depends on the AI returning a valid outline and strict server validation agreeing with prompt semantics |
| Resumable generation and more time per step | `4bd3673a`, `4f7023e1` (13 Oct 2026) | Added resumable weekly steps and increased the step timeout | Longer generation does not prevent semantic/shape validation failures |
| Better indicator coverage and automatic repair | `265cc7b2` (20 Oct 2026), weekly prompts, repair path, tests | Added indicator coverage checks and one automatic repair | Repair is another probabilistic model response; it can preserve or recreate the invalid structure |
| Indicator-based lessons without exemplars | `68b22313` (late Oct 2026) | Allowed planning directly from selected indicators | Does not resolve the mismatch between approved outcome count and per-lesson cap |
| Restore performance-indicator generation | `54403a56` (1 Nov 2026) | Reworked frontend generation behavior | UI changes cannot fix server-side count/assignment invariants |
| Current uncommitted prompt/backend changes | Working tree on 20 Dec 2026 | Adds source passage IDs, source-aware coverage, rationale, stronger outcome distribution language, and a more flexible repair prompt | These changes still leave the helper/validator interaction described above; the supplied live result confirms the user-facing problem remains |

The working tree contains many unrelated user changes, including frontend edits and built frontend assets. This report does not modify or attribute those changes. The backend and prompt files cited above are themselves modified in the working tree, so the analysis describes the checked-out code as found, not only the last committed version.

## One-for-all solution options

### Option A — Keep strict 1–4 per lesson; make assignment deterministic and validate before calling AI

Treat teacher-approved performance indicators as the canonical set. Assign them to lessons before generation (or have the model return explicit outcome IDs), then generate lesson content against those assignments. Never overwrite a model's per-lesson distribution with the entire approved set for every assigned curriculum code. Deduplicate exact/near-identical outcomes and normalize source citations so each outcome has one coverage row. Validate that the number assigned per lesson is 1–4 before lesson generation; if a code has more than four approved outcomes overall, split that code across lessons automatically. Return clear setup feedback if no valid split is possible under a teacher-fixed lesson count.

**Pros:** Preserves the current pedagogical cap; makes the constraint enforceable; avoids silent model rearrangement; easier to reason about and test; scales to source evidence without counting citations as new outcomes.

**Cons:** Requires a real outcome-to-lesson assignment stage; may create additional lessons; more migration work for prompts and saved outline shapes; deterministic splitting can be pedagogically crude unless model suggestions remain available within constraints.

### Option B — Allow more than four indicators per lesson

Raise or remove the maximum in both prompt and backend validation to match the possible number of teacher-approved outcomes.

**Pros:** Smallest code change; avoids rejecting a list solely because it contains five or more outcomes.

**Cons:** Likely produces overloaded lessons, weak assessment, crowded lesson plans, and more lengthy AI outputs; does not fix duplicated outcomes or the helper's broad reassignment; weakens an intentional quality guard. Not recommended as the main fix.

### Option C — Do not change the approved outcomes; permit partial coverage per lesson, enforce full coverage across the week

Keep the 1–4 lesson cap. A lesson may include only the approved outcomes assigned to that lesson; the backend validates each coverage row and checks that every approved outcome appears at least once across all lessons. Generate lesson-level content only after the complete weekly assignment passes. If the model omits outcomes, use a targeted repair or deterministic split.

**Pros:** Aligns with current prompt intent and pedagogical constraints; preserves all approved outcomes verbatim; allows outcomes to be distributed; reduces overloading.

**Cons:** Requires careful mapping from outcome to curriculum code and stable identity; the existing text-based matching may confuse duplicated/near-duplicate wording; repair may still fail unless the server can repartition safely.

### Option D — Generate one lesson at a time from canonical assigned outcomes

First create a validated weekly assignment (lesson count, codes, and outcome IDs). Then generate each lesson independently using only that lesson's outcomes and source passages. Save successful steps and retry only the failed lesson.

**Pros:** Failure isolation; smaller prompts and outputs; clear progress/retry behavior; suitable for uploaded sources and longer weekly plans.

**Cons:** More orchestration and state-management complexity; consistency across lessons must be checked at finalize time; adds latency and multiple model calls.

## Recommended unified direction

Combine **A + C**, and use **D** for execution where resumable step generation is already available:

1. Define a canonical outcome record with a stable ID, official curriculum code, exact approved wording, and optional source IDs.
2. Create a weekly assignment that maps each canonical outcome to one or more lesson IDs. Keep the per-lesson limit at four unless curriculum owners explicitly choose another pedagogical threshold.
3. Remove the behavior that injects every approved outcome for a code into each lesson carrying that code. Only use the exact outcomes assigned to that lesson.
4. Treat source passages as evidence attached to an outcome, never as separate outcomes. Deduplicate citations by source ID and planned use; deduplicate outcome identities separately.
5. Validate the complete assignment before expensive phase generation: every selected curriculum code appears; every approved outcome is covered at least once; every lesson has 1–4 distinct outcomes; each has exactly one coverage record; evidence and sources are valid.
6. If the AI draft violates a constraint, first repair/repartition the structured assignment. Do not repeatedly ask it to rewrite the whole outline blindly. Permit one bounded repair, then return actionable diagnostics (e.g., “7 outcomes assigned to Lesson 1; split across at least 2 lessons”) and preserve completed work.
7. Make public and staff generation use the same validator and assignment service. Keep frontend messages keyed to backend error codes and show the actual corrective action.

This approach preserves strict learning-plan quality while letting the system accommodate high outcome counts by creating a coherent sequence. Option B can be evaluated later with actual user data, but should not be the emergency workaround.

## Required regression coverage before release

Add focused backend tests for:

- One selected code with seven approved outcomes: they are distributed across multiple lessons and generation does not fail on the four-outcome cap.
- One lesson with five supplied source-evidence entries for four outcomes: source rows do not inflate performance-indicator count.
- Duplicate outcomes and duplicate source IDs: deduplication is stable and preserves exact approved wording.
- A fixed requested lesson count that cannot contain all outcomes under the cap: deterministic, actionable validation response before phase generation.
- Repair output that remains invalid: completed steps remain saved and error details identify the exact lesson/count mismatch.
- Both public and staff endpoint paths, since the user manually tried the public workflow and this shared backend is intended to serve both.

These are proposed acceptance checks, not tests run as part of preparing this report.

## Current status and handoff prompt

Current status: not fixed in the user's observed environment. The shared endpoint returned HTTP 422 twice after one repair. The source-level inspection identifies a probable invariant conflict that should be confirmed against the deployed revision/configuration before selecting a patch. There is no evidence in the provided logs that a deployment of the current uncommitted backend changes is live.

Suggested prompt for another AI:

> Diagnose and propose a production-safe, unified fix for the weekly lesson-plan generation failure described in this report. Trace both public and staff paths and compare the checked-out/deployed code. Preserve the Ghana NaCCA curriculum anchor, exact teacher-approved outcomes, evidence requirements, and a pedagogically sensible per-lesson outcome cap. Explain the root cause, propose alternatives with pros and cons, recommend one approach, list files and data-flow changes, and define regression tests. Do not simply raise the cap or add another model retry unless you can show why that closes the invariant gap.

