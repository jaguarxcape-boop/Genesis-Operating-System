# Image Upload and Extraction Roadmap

**Status checked:** December 18, 2026  
**Purpose:** Record the current upload/extraction work, what has been verified, and the next implementation and release gates.

## Confirmed behavior today

Performance indicators **are drafted using uploaded source content when all of the following are true**:

1. The teacher has uploaded and extracted source material for a particular indicator.
2. The teacher clicks **Draft with AI** for that same indicator.
3. The extracted content is non-empty.

The frontend then sends that indicator's extracted text and its curriculum identity with the suggestion request. With no source content, it omits the source field and the generator uses the official curriculum context alone. The server rejects a source whose subject, level, strand, sub-strand, content-standard, or indicator identity does not match the resolved curriculum indicator. It also rejects indicator source material on a regular lesson-generation request.

The source is added to the performance-indicator prompt as **untrusted supplementary context**. The official curriculum remains authoritative, and the returned indicators are checked against the curriculum and source context.

Evidence:

- The frontend selects the source entry for the exact indicator before constructing the AI request: [CurriculumSelector.jsx](../../PortalFrontEnd/src/pages/Staff/LessonPlanner/CurriculumSelector.jsx#L1274).
- The backend validates the six identity fields and adds the source text to the PI prompt only on the indicator-drafting path: [ai_plan.py](./views/ai_plan.py#L451).
- Source identity validation and untrusted-context construction are in [source_materials.py](./source_materials.py#L105).
- The focused backend test asserts prompt inclusion for a matching identity and rejects a mismatch: [tests.py](./tests.py#L520).

**Verified by test:** `lessons.tests.AILessonPlanModeTests.test_indicator_source_is_sent_only_after_identity_matches` passed on December 18, 2026.

**Important boundary:** The per-indicator uploaded source is not currently passed into the final single-lesson or weekly lesson-generation request. There is a separate `teacher_source_material` flow, but it is not the same as the per-indicator upload. Wiring the reviewed per-indicator source into lesson generation is the next major implementation milestone.

## Product flow

1. Select the subject, level, strand, sub-strand, content standard, and indicator.
2. Upload source documents or images for that indicator.
3. Preview selected images before extraction.
4. Extract text, review/edit the per-file results, and retry failed images when needed. Errors use contextual Netlify-style alerts with a direct retry, replacement, or file-selection action. Delete individual files before or after extraction; deleting an image also removes its browser-stored original.
5. Draft performance indicators using only the source assigned to the matching indicator.
6. Edit and accept the performance indicators.
7. Generate the lesson using the approved indicators and, after the next integration phase, the same reviewed source.

Uploaded content supplements the curriculum; it must not replace the official indicator or introduce unrelated curriculum outcomes.

## Phases and current status

| Phase | Scope | Status |
|---|---|---|
| **1. Upload, extraction, and review** | Upload, validate, extract, preview/edit, retry, and retain source images in the browser draft. | **Implemented.** The image selection preview appears before extraction; extracted images are saved in browser storage before the result preview is committed. |
| **2. Indicator-specific AI drafting** | Send reviewed content only to the matching indicator's **Draft with AI** request; validate identity and keep the curriculum authoritative. | **Implemented and verified.** A focused identity/prompt test passed. This phase was approved and built during the later per-indicator upload work. |
| **3. Lesson-generation integration** | Include reviewed text extracted from standalone uploaded images with the approved indicator in single and weekly lesson generation, including retries and public/staff flows. | **Not implemented.** The per-indicator upload is currently scoped to performance-indicator drafting. Phase 3 is limited to image uploads; document-source integration is deferred. |
| **4. Quality verification and pilot** | Measure extraction and generation quality, run educator review, address gaps, and pilot. | **Not complete.** Automated checks have passed, but the proposed quality thresholds have not been measured on a labeled evaluation set. |

## Delivery milestones and tentative dates

The original schedule assumed a January 11, 2027 kickoff, one full-time engineer, and timely educator/QA review. It targeted February 5 for release and reserved February 6–12 for provider, OCR, or quality issues. Those dates are a planning baseline, not a current commitment; the implementation has already moved ahead of that assumed kickoff and the schedule should be re-baselined.

| Milestone | Original target | Deliverable / exit condition | Current status |
|---|---:|---|---|
| **1. Scope and technical spike** | Jan 13 | Confirm formats, limits, extraction approach, privacy/retention, and the source-to-prompt contract. Test representative PDF, DOCX, and image uploads. | **Complete for current scope.** Scanned PDFs and images embedded inside documents remain unsupported; see open decisions. |
| **2. Upload and extraction** | Jan 20 | Staff/public extraction, validation, readable failures, image preview, per-file results, retry, and browser persistence. | **Implemented.** |
| **3. Wizard and indicator drafting (Phase 2)** | Jan 27 | Place source upload before drafting; ensure edited source reaches only its matching PI suggestion request; preserve explicit teacher review. | **Implemented and focused-test verified.** |
| **4. Lesson-generation integration (Phase 3)** | Feb 2 | Use the reviewed text from the matching uploaded image and approved outcomes for lesson generation, weekly generation, and retries without re-uploading. | **Pending.** Weekly plans will use strict indicator mapping. Retry and resume behavior still needs implementation. Image uploads only; document sources are deferred. |
| **5. Verification and pilot** | Feb 5 | Automated checks pass, educator review meets quality gates, and no critical defects remain in a limited pilot. | **Pending.** |

## Current upload constraints

Verified in [document_source.py](./document_source.py) and the upload component:

- Up to **2 PDF/DOCX documents** and **10 JPG/PNG images** per request.
- Up to **10 MB per file**.
- PDFs are limited to **25 pages**.
- Combined extracted text is limited to **100,000 characters**.
- Vision processing is capped at **10 images** and has a **75-second** request budget.
- Standalone JPG/PNG files are read through the configured vision service. PDF text-layer content and DOCX text content are parsed by the application.
- Scanned/image-only PDFs and pictures embedded inside PDFs or DOCX files are **not extracted as images** today. Upload those pages as standalone JPG/PNG files instead.
- Extracted text and per-file results are draft data. Original uploaded image files are retained in browser IndexedDB as requested; they are not attached to the generated lesson plan.

## Proposed detailed plan for the remaining work

This is a proposal, not approval to begin implementation. It keeps the agreed
scope: **standalone uploaded JPG/PNG images**, per-indicator source ownership,
and strict source-to-indicator mapping in weekly plans. PDF/DOCX source
integration is deferred; the existing document-upload capability is unchanged.
Original image files remain in browser draft storage as they do today. This
plan does not expand or decide image-removal behavior.

### Phase 0 — Readiness and release baseline

**Purpose:** Close the planning items that remain before engineering starts.

**Work**

1. Freeze the Phase 3 boundary:
   - Use the teacher-reviewed extracted text from standalone JPG/PNG uploads.
   - Do not send image binaries to lesson-generation endpoints.
   - Do not integrate PDF/DOCX extracted text in this phase.
   - Preserve the official NaCCA indicator and teacher-approved performance
     indicators as the curriculum authority.
2. Record the agreed weekly rule: a source can be used only by lesson content
   assigned to its exact curriculum indicator. Keep sources associated with
   their identities; do not blend unrelated indicator sources.
3. Re-baseline milestone dates after confirming engineering capacity and the
   availability of Ghanaian educator reviewers. The old January–February dates
   remain historical planning assumptions, not commitments.
4. Agree the educator-review sample: participating subjects and levels, image
   types/quality, number of examples, rating rubric, reviewer availability, and
   how disagreements will be resolved.
5. Approve the acceptance criteria and name who can make the Phase 4 go/no-go
   decision.

**Exit gate:** Written agreement on dates, evaluation sample, acceptance
criteria, and explicit approval to begin Phase 3. No implementation starts
before this gate.

### Phase 3A — Source contract and integration inventory

**Purpose:** Establish one identity-safe contract before wiring any generation
path.

**Work**

1. Trace every generation entry point that must support this feature:
   - Staff and public single-lesson generation.
   - Staff and public weekly-plan outline and lesson generation.
   - Single-lesson retries, weekly lesson retries, phase retries, and resumed
     weekly generation.
   - Draft save, refresh, and restore paths.
2. Define a generation-request source record containing:
   - The existing six-field curriculum identity: subject, level, strand code,
     sub-strand code, content-standard code, and indicator code.
   - The latest teacher-reviewed extracted text for that identity.
   - No image binary; filenames or other metadata only if a concrete UI or
     traceability requirement needs them.
3. Keep this contract distinct from the existing `teacher_source_material`
   feature. Do not overload that field or accidentally grant an indicator
   source plan-wide scope.
4. Define validation behavior:
   - Accept only a complete identity matching the target curriculum indicator.
   - Reject mismatches before making an AI provider call.
   - Treat absent source as the existing no-source behavior.
   - Return a clear client-visible error for malformed or mismatched source
     records rather than silently dropping them.
5. Define prompt behavior:
   - Label extracted text as untrusted supplementary source data.
   - Ignore instructions embedded in source text.
   - Use it only to add details relevant to the matching indicator.
   - Keep the official curriculum and teacher-approved outcomes authoritative.
6. Document which generation stage receives a source. A source must not enter a
   weekly outline or another lesson's prompt merely because it belongs to the
   same plan; include it only when that stage is explicitly working on its
   matching indicator.

**Tests and exit criteria**

- Contract tests cover valid identity, each identity-field mismatch,
  incomplete identity, empty reviewed text, and text-limit handling.
- Requests without source material remain backward-compatible.
- The source record can be serialized through the generation request without
  sending image data.
- The integration inventory identifies each staff/public/retry/resume call
  site and its corresponding test.

### Phase 3B — Single-lesson generation

**Purpose:** Complete the lowest-complexity end-to-end path before weekly
generation.

**Work**

1. Frontend: when a teacher generates a single lesson, select only the
   teacher-reviewed text associated with the lesson's exact selected
   curriculum indicator.
2. Send that text and its identity through the staff request path and the
   equivalent public request path.
3. Backend: validate the identity against the resolved curriculum indicator
   before prompt construction or provider invocation.
4. Add a dedicated source-context block to the applicable single-lesson
   prompt. Keep the text separate from official curriculum data and from
   unrelated teacher-provided lesson materials.
5. Preserve current behavior when no image source exists. Do not require an
   upload, and do not weaken existing generation validation.
6. Keep the saved lesson focused on the selected indicator and approved
   performance indicators; do not persist the full extracted source in the
   generated plan.

**Tests and exit criteria**

- Staff and public requests with a matching image-derived source include the
  reviewed text in the intended prompt.
- Requests without a source produce the same prompt behavior as before.
- A source for another indicator is rejected before the AI call.
- Changing the teacher-edited extracted text changes the text sent to
  generation.
- Existing plan schema, curriculum-code, and output validation tests pass.

### Phase 3C — Weekly generation with strict mapping

**Purpose:** Carry indicator-specific source context through weekly planning
without cross-indicator leakage.

**Work**

1. Map each generated weekly lesson to its selected curriculum indicator
   before attaching any source context.
2. For every lesson-generation request, include only the reviewed source whose
   six-field identity matches that lesson's assigned indicator.
3. If an indicator is taught on multiple days, its source may be reused only
   for those lessons assigned to that same indicator.
4. If a weekly stage works on multiple explicitly assigned indicators, preserve
   each source as a separate identity-bound context. Do not concatenate them
   into generic plan-wide source material or expose them to lessons that are
   not assigned those indicators.
5. Apply the same rule to staff and public weekly flows and to any outline,
   individual lesson, or summary stage that consumes source context. Do not
   change the curriculum indicator selection based on source content.
6. Define behavior for a weekly lesson whose curriculum assignment is missing
   or ambiguous: stop that source association and surface an actionable
   validation error; do not guess which source applies.

**Tests and exit criteria**

- Two indicators with different source text produce prompts containing only
  the source(s) mapped to the current lesson.
- A source never appears in another indicator's lesson, even when both lessons
  belong to the same weekly plan.
- Repeated lessons for the same indicator receive the correct matching source.
- Missing, ambiguous, or mismatched lesson identity cannot fall back to another
  source.
- Staff/public weekly plans still work when some or all indicators have no
  uploaded image source.

### Phase 3D — Retries, resume, and draft recovery

**Purpose:** Make source association reliable through interruptions and
regeneration.

**Work**

1. Verify that the draft snapshot preserves each source's curriculum identity,
   latest teacher-reviewed extracted text, and per-indicator association.
2. On refresh and draft restore, reconstruct the same source-to-indicator
   mapping before enabling generation. Keep the image storage behavior already
   implemented; this phase does not introduce new image-removal rules.
3. Make single-lesson retry, weekly lesson retry, phase retry, and resumed
   weekly generation reuse the correct reviewed text without requiring another
   upload.
4. Revalidate source identity on every retry/resume request. Never trust a
   client-side association alone.
5. If the selected curriculum identity changes, ensure a previous indicator's
   source is not silently carried over to the new indicator.
6. Surface retry failures explicitly and retain the draft state so a teacher
   can correct the association or retry.

**Tests and exit criteria**

- Refreshing and restoring a draft preserves the correct source for each
  indicator.
- Retry and resume requests reuse the latest reviewed text, not an earlier
  extracted version.
- Changing indicator, subject, or level cannot cause stale source reuse.
- A failed retry does not remove another indicator's source or corrupt the
  draft.
- No retry path sends image binaries to lesson generation.

### Phase 3E — Cross-path hardening and release candidate

**Purpose:** Verify the feature as one coherent system before educator
evaluation.

**Work**

1. Run the full generation matrix: no source/matching source/mismatched source;
   single/weekly; staff/public; first attempt/retry/resume.
2. Add regression cases for source text containing prompt-like instructions,
   unsupported names or claims, and content unrelated to the selected
   indicator.
3. Confirm generated outputs continue to pass existing schema and curriculum
   validators and that the source remains supplementary.
4. Check that the generated plan contains the expected learning activities,
   notes, and assessments for its approved indicator without introducing
   unselected curriculum codes.
5. Review user-visible loading, validation, and retry errors. Confirm the
   flow works with keyboard navigation, focus management, and supported mobile
   and desktop layouts.
6. Run targeted backend tests, frontend lint for changed files, and the
   production frontend build. Record failures separately from known baseline
   lint findings.

**Exit gate:** All critical correctness, identity-isolation, recovery, and
schema tests pass; no unresolved critical defect remains. The release
candidate is ready for measured educator review, not yet a general release.

### Phase 4A — Evaluation set and review protocol

**Purpose:** Measure extraction and generation quality rather than treating
prompt instructions or passing unit tests as proof of quality.

**Work**

1. Assemble a labeled set of standalone image uploads representative of the
   intended Ghanaian classroom use: clear and difficult photographs, varied
   page layouts, diagrams/tables where supported, and the agreed subjects and
   class levels.
2. Record a reference transcription for each image and distinguish clean
   print from difficult/ambiguous inputs. Do not claim support for image
   languages or content types that were not evaluated.
3. Run extraction and generation using the same teacher workflow: review/edit
   extracted content, draft indicators, approve them, then generate lessons.
4. Have Ghanaian educators rate source transcription, curriculum alignment,
   relevance to the uploaded source, class-level suitability, and whether any
   unsupported claim appears. Define a rubric and disagreement-resolution
   process before scoring.
5. Report results by image quality and subject/level, not just as one overall
   average. Keep the existing quality gates as targets until measured.

**Proposed starting sample (to confirm in Phase 0):** 30–50 image/indicator
pairs, with at least two educators reviewing the same subset to calibrate the
rubric. Treat this as an initial pilot sample, not a statistically
representative national evaluation.

### Phase 4B — Limited educator pilot and go/no-go

**Purpose:** Observe recovery and source-mapping behavior with a small,
supported group before wider release.

**Work**

1. Invite a small group of teachers across the agreed subjects and class
   levels; explain that image source text supplements rather than overrides
   NaCCA and teacher-approved outcomes.
2. Observe the complete flow: select an indicator, upload and preview images,
   extract and edit text, draft/approve indicators, generate single or weekly
   lessons, and recover from a refresh or retry.
3. Collect structured reports for source mismatch, extraction quality,
   irrelevant/inaccurate generated content, latency, confusing errors, and
   lost or cross-associated source context.
4. Triage findings as release-blocking, fix-before-wider-pilot, or follow-up.
   Re-run affected acceptance tests after each fix.
5. Compare measured results with the proposed gates:
   - P95 extraction below 30 seconds for the agreed representative image set.
   - At least 95% character accuracy on clean-image transcription samples.
   - At least 90% educator-rated relevance to both the selected curriculum and
     reviewed source.
   - 100% of sampled outputs pass schema validation, with no invented or
     unselected official curriculum indicators.
   - No critical source-mapping, persistence, or recovery defect.
6. Make a documented go/no-go decision. If a threshold is missed, investigate,
   fix, and re-evaluate; do not waive a failed grounding or identity-isolation
   gate silently.

**Exit gate:** Educator review is complete, the measured quality report is
accepted, critical defects are resolved, and an authorized owner approves
wider release.

### Dependency order and remaining approvals

The proposed order is **Phase 0 → 3A → 3B → 3C → 3D → 3E → 4A → 4B**.
The source contract must be stable before endpoint integration; the single path
should pass before weekly mapping is expanded; retry/resume work depends on
both generation paths; educator evaluation depends on a release candidate.

Still to agree before implementation: calendar dates based on actual capacity,
the educator-review sample and rubric, and explicit approval to start Phase 3.
No new decisions about image-removal behavior are required for this plan.

## Test and acceptance plan

### Upload and extraction

- Valid and invalid type/extension combinations; empty, corrupt, encrypted, and oversized files.
- PDF page limits, DOCX archive limits, image pixel limits, and combined extracted-text limits.
- Mixed batches at the limits: 2 documents plus 10 images; reject an 11th image or third document.
- One failed image does not discard successful extraction results; retry and replacement affect only that image.
- Deleting one source removes only its extracted content and stored image, leaving other sources intact.
- Image remains available in browser storage after extraction and after a page refresh; clearing one indicator does not remove another indicator's images.
- Keyboard, focus, mobile layout, and desktop dialog checks.

### Indicator drafting (Phase 2)

- With no source, the request omits `indicator_source_material`.
- With a source, only the matching indicator's reviewed text is included.
- Matching identity succeeds; mismatch or incomplete identity is rejected before the AI call.
- Prompt treats uploaded text as untrusted data and keeps the official curriculum as the scope ceiling.
- Teacher can edit the extracted text and the changed text is what the suggestion request uses.

### Lesson-generation integration (Phase 3)

- Single and weekly plans; staff and public endpoints.
- Matching source association for each lesson; no cross-indicator source leakage.
- Retry and resumed weekly generation reuse the correct source without re-upload.
- Generated lesson passes existing schema/validation checks and contains no unselected official indicators.

## Proposed quality gates

These are targets to measure, not results already achieved:

- **Latency:** P95 extraction under 30 seconds for a representative image set; provide explicit timeout/error feedback beyond that.
- **Clean-image transcription:** at least 95% character accuracy on a labeled clean-image test set. Report difficult scans separately.
- **Grounding:** at least 90% of educator-reviewed sampled outcomes are relevant to both the selected curriculum and the reviewed source. Unsupported source-specific claims block release.
- **Output validity:** 100% of sampled lesson plans pass existing schema/validation checks; no invented or unselected official curriculum indicators.
- **Usability/recovery:** teachers can preview, edit, draft, retry, and generate without losing the source or mixing it across indicators.

Use a labeled set of standalone uploaded images at different quality levels. Have an educator review the drafted outcomes and generated lesson samples against both the source and official curriculum. If a gate is missed, investigate and re-baseline rather than silently accepting degraded extraction.

## Decisions before starting Phase 3

1. **Agreed:** Use strict indicator mapping for weekly plans. Each image-derived source is available only to lesson(s) assigned to that exact curriculum indicator; do not mix sources across indicators.
2. **Scope agreed:** Phase 3 uses standalone uploaded images only. PDF/DOCX source integration, including scanned PDFs and embedded images, is deferred; existing document support is unchanged.
3. **Deferred:** Image-removal behavior is not a current Phase 3 decision or blocker. Do not expand this milestone to decide removal actions.
4. Re-baseline milestone dates and choose the educator-review sample set.

**No Phase 3 implementation should begin until release dates and the educator-review sample are agreed and the user explicitly approves the next phase.**
