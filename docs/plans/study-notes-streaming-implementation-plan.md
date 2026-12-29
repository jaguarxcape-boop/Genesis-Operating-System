# Implementation Plan: Live Streaming Study Notes (`learner_notes`)

| Field | Value |
|---|---|
| **Status** | Ready for Implementation |
| **Scope** | Study Notes (`learner_notes`) generation, live SSE streaming, rendering, persistence, and export |
| **Follow-Up Chat** | **Intentionally disabled** in this milestone (`STUDY_NOTES_CHAT_ENABLED = False`) |
| **Core Architecture** | Delimiter-Framed Streaming Markdown (`<!-- block:... -->`) over SSE → compiled into canonical `study_notes` JSON |
| **Backwards Compatibility** | 100% compatible with `GeneratedLessonPlan.plan_data`, `publicLessonStorage`, `studyNotesAdapter.js`, `NotesChatReader`, `LearnerNotesDocument`, and `wordExport.js` |

---

## 1. What This Implementation Achieves

1. **~1.5–2.5s Time to First Token (TTFT):** Clicking **Generate Study Notes** opens the ChatGPT-style reader immediately and streams real AI tokens live with directional motion blur instead of waiting 15–30 seconds for buffered JSON.
2. **All Genesis OS classroom tools preserved:** Collapsible worked examples (`Show / Hide Answer`), side-by-side **Common Mix-Up vs. What Is Right** misconception cards, Key Words with Ghanaian Language (`L1`) glosses, Board Copy (with pupil copy time), lesson timeline pacing, Copy/WhatsApp, and Print/Word/PDF exports continue working without rewrite.
3. **Near-zero formatting / math crashes:** Eliminates LLM JSON-escaping failures on LaTeX (`\frac{a}{b}`, `$x < 5$`), quotes, and Ghanaian diacritics (`ɛ`, `ɔ`, `ŋ`), with a `## Heading` safety-net fallback if any model omits markers.
4. **True Stop & safe mobile recovery:** Clicking **Stop** closes the upstream OpenRouter socket immediately; mid-stream disconnects keep partial notes visible with a clean **Connection interrupted — Regenerate** banner without corrupting `localStorage` or PostgreSQL.
5. **Ready for Chat later with zero migration:** Every block maps 1:1 to a deterministic `slot_id` (`overview`, `section:0..N`, `examples`, `activity`, `key_words`, `summary`) so Named-Slot Patching plugs in cleanly once `STUDY_NOTES_CHAT_ENABLED = True`.

---

## 2. Locked Engineering Invariants (Non-Negotiable Guards)

Every phase below enforces these eight hardened rules caught during architecture review:

| # | Invariant | Implementation Requirement |
|---|---|---|
| **1** | **Safe OpenRouter SSE Parsing** | Guard empty/usage frames with `(chunk.get("choices") or [{}])[0]`, ignore SSE comments (`: ...`), and explicitly detect inline HTTP-200 error frames (`chunk.get("error")`). |
| **2** | **Zero-Lag Stream Reading (No `chunk_size=1`)** | Read upstream bytes with `response.iter_content(chunk_size=None, decode_unicode=False)` + `codecs.getincrementaldecoder("utf-8")()` + manual `\n` framing. Never use `iter_lines(chunk_size=1)` (avoids per-byte GIL churn) or default `chunk_size=512` (avoids stutter). |
| **3** | **Non-Blocking `<` & Anti-Deadlock Marker Buffer** | In `StudyNotesStreamParser`, hold a trailing `<` **only** while it remains a valid prefix of `<!--` (`<`, `<!`, `<!-`, `<!--`). Flush immediately if the next character breaks the prefix (e.g., `$x < 5$`, `<b>`) **or** if lookahead after `<!--` exceeds **120 chars or hits `\n`** without `-->`. |
| **4** | **No Worked-Example Spoiler Flash** | During live streaming of `<!-- block:example -->`, match `/(?:^|\n)\s*(?:\*\*|__)?(?:Final\s+)?Answer\s*:(?:\*\*|__)?/i`, suppress raw answer text, and immediately display a collapsed **`Preparing answer…`** pill (switching to **`Show answer`** on `block_end` / `complete`) so there is no spoiler and no layout jump. |
| **5** | **No Double-Streaming & No Reflow on `complete`** | Pass `streamedLive={true}` on `event: complete` so `NotesChatReader` keeps `streamChars = null` and never replays from character 0. Verify Python and JS block parsers against the **same shared golden fixtures** so swapping live blocks for canonical `plan_data` causes zero visual reflow. |
| **6** | **Mid-Stream Disconnect & Silent Stall Protection** | Add a per-chunk inactivity watchdog in `lessonsStream.js` (`35s` pre-first-token, `20s` idle mid-stream) for flaky mobile networks. On mid-stream error/EOF, preserve rendered text, display **Connection interrupted — Regenerate**, never write partial notes to `localStorage` / DB, and mark `PublicPlanGeneration.status = 'failed'`. |
| **7** | **Django Multi-Tenancy & DB Pool Safety** | Call `close_old_connections()` **before** opening the upstream OpenRouter stream so no PostgreSQL connection is pinned during streaming. Capture `school_id = get_current_school_id()` before returning `StreamingHttpResponse` and re-enter `set_current_school_id(school_id)` (with `finally: clear_current_school_id()`) before saving `GeneratedLessonPlan`, because `TenantMiddleware` clears its `ContextVar` when the view returns the response object. |
| **8** | **Ghanaian Language Model Routing Preserved** | Pass `_ghanaian_language_ai_call_kwargs(subject.name)` (`ghanaian_language_openrouter_models`) into `stream_openrouter_text` so Asante Twi, Akuapem Twi, and Fante notes keep their specialized models. |

---

## 3. Canonical Delimiter-Framed Markdown Grammar

```markdown
<!-- block:topic -->
The Solar System

<!-- block:overview -->
5-8 complete sentences orienting the topic, activating prior knowledge, and connecting to the NaCCA indicator...

<!-- block:concept title="The Sun: Our Central Star" -->
- Multi-sentence explanation covering core concept, definitions, mechanisms, and Ghanaian context.
- Markdown bold, inline LaTeX ($E = mc^2$), and GFM pipe tables are supported natively.

<!-- block:misconceptions -->
- Wrong: The Moon produces its own light. | Right: The Moon reflects sunlight toward Earth.

<!-- block:example -->
Question: Clear, concrete problem or classroom scenario...
Steps:
1. First reasoning step...
2. Second reasoning step...
Answer: Concise final answer or conclusion.

<!-- block:activity -->
One practical, no-special-equipment hands-on activity or demonstration.

<!-- block:keywords -->
- Solar System: The Sun and every planet, moon, and object that orbits it.
- Orbit (L1: optional Ghanaian gloss): The curved path an object follows around a star or planet.

<!-- block:summary -->
8-10 sentence synthesis of core ideas, relationships, and classroom applications.
```

---

## 4. Phased Implementation Plan

### Phase 0 — Infrastructure, Feature Flags & Shared Golden Contract
**Goal:** Establish safe rollout flags, verify production concurrency capacity, and lock the parser contract before writing streaming code.

#### Tasks
1. **Runtime Feature Flags**
   - **`Website_Portal/Website_Portal/settings.py`**: Add:
     - `STUDY_NOTES_STREAMING_ENABLED = env_bool("STUDY_NOTES_STREAMING_ENABLED", default=False)`
     - `STUDY_NOTES_CHAT_ENABLED = env_bool("STUDY_NOTES_CHAT_ENABLED", default=False)`
   - **`Website_Portal/Website_Portal/urls.py`** (`__GENESIS_CONFIG__` injection around lines 374–392): Expose `studyNotesStreamingEnabled` and `studyNotesChatEnabled`.
   - **`PortalFrontEnd/src/api/config.js`**: Add helpers `isStudyNotesStreamingEnabled()` and `isStudyNotesChatEnabled()` reading `getRuntimeConfig()`.
2. **Production Concurrency & Proxy Check**
   - **`Website_Portal/gunicorn.conf.py`**: Increase `threads` from `2` to `8` (and evaluate `workers = 2` against container RAM).
   - **Deployment start script check (`Website_Portal/Procfile` → `start_addinyhost.sh`)**: Verify `start_addinyhost.sh` does not override `gunicorn.conf.py` with `--threads 2` or `--worker-class sync`, and confirm reverse proxy respects `X-Accel-Buffering: no`.
3. **Shared Golden Fixtures**
   - Create `docs/plans/fixtures/study_notes_stream_golden.json` (containing 3 raw delimiter-framed Markdown streams: standard Science with misconceptions + worked example, Mathematics with `$x < 5$` and `$$\frac{a}{b}$$`, and Ghanaian Language with `(L1: ...)` glosses + a 4th fallback fixture with `## Heading` markers only) and their expected canonical `study_notes` JSON outputs.

#### Exit Criteria
- Runtime flags visible on `window.__GENESIS_CONFIG__` with both defaulting to `false` until staging sign-off.
- Gunicorn thread budget confirmed active in deployment config.
- Golden fixtures committed for Phase 1 & Phase 3 parity tests.

---

### Phase 1 — Backend Streaming Provider, Prompts & Incremental Block Parser
**Goal:** Stream tokens cleanly from OpenRouter with pre-first-token failover, and parse arbitrary chunk boundaries into typed block events + canonical `study_notes` JSON.

#### Tasks
1. **Streaming OpenRouter Client (`Website_Portal/portal/services/ai_service.py`)**
   - Add `AIService.stream_openrouter_text(api_key, prompt, system_prompt, temperature=0.2, max_tokens=8192, models=None, deadline=None)` returning `(delta_iterator, close_upstream)`.
   - Keep `AIService.generate_chat_json` completely untouched.
   - Use `stream: True` (omit `response_format: json_object`), read via `iter_content(chunk_size=None, decode_unicode=False)` + `codecs.getincrementaldecoder("utf-8")()`.
   - Implement pre-first-token failover across `_order_candidates_with_cooldown(models)` on 429/5xx/inline error frames; once `first_token_emitted` is `True`, propagate error cleanly to SSE layer.
   - Scrub em-dashes (`\u2014` → ` - `) on the fly and guard `(chunk.get("choices") or [{}])[0]`.
2. **Incremental Block Parser (`Website_Portal/lessons/notes_stream_parser.py`)**
   - Implement `StudyNotesStreamParser`:
     - `feed(chunk) -> list[dict]` yielding `block_start`, `delta`, `block_end`.
     - Strict `<!--` prefix buffering (flushes `< 5`, `<b>`, etc. immediately) + 120-char / `\n` anti-deadlock cap after `<!--`.
     - Strips conversational preamble before first `<!-- block:... -->`.
     - `finish() -> list[dict]` flushing remaining buffer and closing the active block.
     - `to_canonical_study_notes(fallback_topic) -> dict` compiling `{ topic, introduction, sections, examples, activity, key_words, summary, review_questions: [] }`, including `## Heading` fallback parsing if markers were omitted.
3. **Streaming Prompt Templates**
   - Create `Website_Portal/lessons/prompt_templates/learner_notes/stream_instructions.txt` and `stream_request.txt`, preserving all NaCCA depth/pedagogy rules from [instructions.txt](file:///home/freduah/Documents/Genesis-Operating-System/Website_Portal/lessons/prompt_templates/learner_notes/instructions.txt) and [request_schema.txt](file:///home/freduah/Documents/Genesis-Operating-System/Website_Portal/lessons/prompt_templates/learner_notes/request_schema.txt) while switching output format to `<!-- block:... -->`.
4. **Unit Tests (`Website_Portal/lessons/test_notes_stream_parser.py`)**
   - 1-byte and 7-byte random chunk-boundary splitting across every golden fixture.
   - Math `<` expressions (`$x < 5$`, `2 < 3 < 5`), HTML tags (`<b>`), unclosed `<!--` anti-deadlock test.
   - Em-dash removal, Ghanaian `L1` glosses, Markdown pipe tables, and `## Heading` fallback.
   - `stream_openrouter_text` tests: `choices: []`, inline `{"error": ...}`, pre-first-token failover on 429, `close_upstream()` socket cleanup.

#### Exit Criteria
- `python manage.py test lessons.test_notes_stream_parser` passes 100%.

---

### Phase 2 — Backend SSE Endpoints, Tenant Safety & Persistence
**Goal:** Expose authenticated and public SSE endpoints with full throttling, NaCCA grounding, DB connection hygiene, tenant-context restoration, and telemetry.

#### Tasks
1. **SSE Views (`Website_Portal/lessons/views/stream_notes.py`)**
   - Implement `StreamLearnerNotesView` (`IsAuthenticated`) and `PublicStreamLearnerNotesView` (`AllowAny` + `PublicLessonPlanThrottle`).
   - Run all validation, NaCCA `CurriculumIndicator` resolution, uploaded source material attachment, and throttle checks **before** returning `StreamingHttpResponse` (so `400`/`401`/`403`/`429` return standard JSON).
   - Capture `school_id = get_current_school_id()` (and `user_id = request.user.id` for staff), create `PublicPlanGeneration(status='pending')` for public requests, and call `close_old_connections()` **before** opening the OpenRouter stream.
   - Pass `_ghanaian_language_ai_call_kwargs(subject.name)` model overrides when applicable.
   - Wrap the SSE generator in `CleanupStreamIterator` (calling `close_upstream()` on client disconnect and marking `PublicPlanGeneration.status = 'failed'` if stream never reached `complete`).
   - Set headers: `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-cache, no-transform`, `X-Accel-Buffering: no`, `X-Content-Type-Options: nosniff`.
   - On stream completion:
     - Compile `plan_data` via `parser.to_canonical_study_notes(...)` + attach `curriculum_metadata`, `doc_type: 'learner_notes'`, `_ai_generated: True`.
     - Run `PlanGuardsMixin._guard_learner_notes_block(plan_data, indicator)` and completeness check (`introduction` + `>= 2` sections + (`key_words` or `summary`)).
     - For authenticated staff: restore `set_current_school_id(school_id)` inside `try / finally: clear_current_school_id()`, save `GeneratedLessonPlan`, and return `plan_id`.
     - For public guests: finalize `PublicPlanGeneration` with `status='succeeded'`, `duration_ms`, and log `ttft_ms`.
     - Emit `event: complete` with `{ plan_id, usage_id, plan_data, stats }`.
2. **URL Wiring (`Website_Portal/lessons/urls.py`)**
   - Register `path('stream-notes/', StreamLearnerNotesView.as_view(), name='stream_learner_notes')`
   - Register `path('public/stream-notes/', PublicStreamLearnerNotesView.as_view(), name='public_stream_learner_notes')`
3. **Integration Tests (`Website_Portal/lessons/test_stream_notes_view.py`)**
   - Full SSE sequence verification (`thinking` → `block_start` → `delta` → `block_end` → `complete`) for both public and authenticated endpoints.
   - Verify `GeneratedLessonPlan` persists with the right tenant `school` after `TenantMiddleware` teardown.
   - Verify `close_old_connections()` called prior to upstream streaming.
   - Verify mid-stream exception emits `event: error`, does NOT create a truncated `GeneratedLessonPlan`, and marks `PublicPlanGeneration.status = 'failed'`.
   - Verify client disconnect (`response.close()`) triggers `close_upstream()`.
   - Verify `429` throttle and `STUDY_NOTES_STREAMING_ENABLED=False` (`404`/`503`) responses.

#### Exit Criteria
- `python manage.py test lessons.test_stream_notes_view lessons.test_notes_stream_parser` passes 100%.
- Existing `lessons/tests.py` and `lessons/test_copilot_refine.py` remain 100% green.

---

### Phase 3 — Frontend SSE Client, Live Block Mapper & Motion-Blur UI
**Goal:** Stream live server tokens straight into `NotesChatReader` with GPU motion blur, zero spoiler flash, zero double-streaming, clean disconnect recovery, and disabled follow-up chat composer.

#### Tasks
1. **SSE Client (`PortalFrontEnd/src/api/lessonsStream.js`)**
   - Implement `streamStudyNotes(payload, { isPublic, signal, onEvent })` using `fetch()` + `response.body.getReader()` + `TextDecoder({ stream: true })`.
   - Handle non-SSE JSON error responses (preserving `err.status`, `err.data`, and `retry_after_seconds` for rate-limit UI).
   - Add inactivity watchdog timer (`35s` before first `block_start`, `20s` between chunks) that aborts stalled connections cleanly.
2. **Live Block Mapper (`PortalFrontEnd/src/pages/Learn/NotesChat/liveBlocksToAdapted.js`)**
   - Pure ESM mapper converting incremental `{ slot_id, kind, title, text, closed }[]` into the exact `adapted` object expected by `NotesChatMessageStream.jsx` (returning `{ adapted, activeFieldId }`).
   - Implement worked-example spoiler shield: match `/(?:^|\n)\s*(?:\*\*|__)?(?:Final\s+)?Answer\s*:(?:\*\*|__)?/i`, hide answer prose during streaming, and flag `answerStreaming: true` so `FlatWorkedExample` shows a collapsed **`Preparing answer…`** pill (switching to **`Show answer`** when closed/complete).
   - Match Python parser rules identically against the Phase 0 golden fixtures.
3. **Reader, Stream & Composer Updates**
   - **`PortalFrontEnd/src/pages/Learn/NotesChat/NotesChatReader.jsx`**:
     - Accept `liveStreamBlocks`, `liveStreamStatus` (`'idle' | 'thinking' | 'streaming' | 'interrupted' | 'complete'`), `streamedLive`, `chatEnabled = isStudyNotesChatEnabled()`, and `onRetryGeneration`.
     - When `liveStreamStatus === 'streaming'`: collapse `NotesThinkingBlock` on first `block_start`, batch incoming deltas via `requestAnimationFrame` (max 60 updates/sec), feed `liveBlocksToAdapted` to `NotesChatMessageStream`, and auto-follow scroll unless user scrolled up.
     - When `event: complete` arrives (`streamedLive === true`): swap seamlessly to canonical `planData` with `streamChars = null` (preventing double-streaming).
   - **`PortalFrontEnd/src/pages/Learn/NotesChat/NotesChatMessageStream.jsx`**:
     - Support `answerStreaming` collapsed pill inside `FlatWorkedExample`.
     - When `liveStreamStatus === 'interrupted'`, keep rendered partial blocks visible and display an inline **`Connection interrupted — Regenerate`** action bar (wired to `onRetryGeneration`).
   - **`PortalFrontEnd/src/pages/Learn/NotesChat/NotesChatComposer.jsx`**:
     - Accept `chatEnabled = false`.
     - While `isGenerating || isStreaming`, render only the minimal floating **Stop** control (`onStop` aborts `AbortController`).
     - When `!chatEnabled && !isGenerating && !isStreaming`, render `null` (clean, distraction-free study notes view).
4. **Orchestration Wiring (`LessonPlanner.jsx` & `LessonPlanView.jsx`)**
   - In [LessonPlanner.jsx](file:///home/freduah/Documents/Genesis-Operating-System/PortalFrontEnd/src/pages/Staff/LessonPlanner/LessonPlanner.jsx):
     - When `payload.mode === 'learner_notes' && !payload.weekly_plan && isStudyNotesStreamingEnabled()`:
       - Call `streamStudyNotes(payload, { isPublic, signal: abortController.signal, onEvent })`.
       - If an error occurs **before** first `block_start` (e.g., proxy strips SSE), fall back automatically to existing `generateLessonPlanPublic` / `generateLessonPlan` (fixing `signal` forwarding on those calls too).
       - If an error or stall occurs **after** `block_start`, set `liveStreamStatus = 'interrupted'` (do **not** save truncated note to `localStorage`).
       - On `event: complete`, save to `localStorage` (public) or bind `plan_id` (staff), set `streamedLive = true`, and transition to `'viewer'` on the same `activeNotesStreamKey`.
5. **Frontend Tests**
   - `PortalFrontEnd/src/api/lessonsStream.test.js`: Split SSE frames, UTF-8 multi-byte boundaries, `AbortController`, HTTP 429 JSON error, inactivity watchdog timeout.
   - `PortalFrontEnd/src/pages/Learn/NotesChat/liveBlocksToAdapted.test.js`: Golden fixture parity against Python compiler + `Answer:` / `**Answer:**` spoiler shield tests.

#### Exit Criteria
- `node --test src/api/lessonsStream.test.js src/pages/Learn/NotesChat/liveBlocksToAdapted.test.js src/pages/Learn/NotesChat/notesStreamSlicer.test.js` passes 100%.
- `npx eslint` passes with 0 errors/warnings on all touched files.
- `npm run build` (including `verify-build.js`) passes cleanly.

---

### Phase 4 — QA Verification, Staged Rollout & Monitoring
**Goal:** Validate real-world UX across devices and networks, then roll out safely behind the feature flag.

#### Verification Checklist (Staging with `STUDY_NOTES_STREAMING_ENABLED=True`, `STUDY_NOTES_CHAT_ENABLED=False`)
- [ ] **Speed:** First study-note words stream live within `1.5–2.5s` on normal network.
- [ ] **Math & Languages:** Test SHS Maths (`$x < 5$`, `$$\frac{a}{b}$$`), Basic 5 Science (misconceptions + worked examples), and Ghanaian Language (Asante Twi / Fante `L1` glosses).
- [ ] **No Spoiler & No Jump:** Confirm worked example answers stay hidden behind `Preparing answer…` → `Show answer` and `event: complete` causes zero reflow and zero double-streaming.
- [ ] **Stop Button:** Click Stop mid-stream; verify browser aborts request and backend logs confirm `close_upstream()` closed the OpenRouter socket.
- [ ] **Mid-Stream Disconnect:** Throttle/go offline at ~50% stream in DevTools; confirm partial notes stay visible with **Connection interrupted — Regenerate** and nothing truncated is saved to `localStorage` or DB.
- [ ] **Exports & Views:** Verify **Board Copy**, **Copy**, **WhatsApp**, **Print & Edit**, **Word (`.docx`)**, **PDF**, **Light/Dark themes**, **Mobile (`375px`)**, and `prefers-reduced-motion: reduce`.
- [ ] **Chat Gated Off:** Confirm follow-up chat composer is hidden after generation finishes.
- [ ] **Pre-First-Token Fallback:** Simulate SSE blocked/502 before first token; confirm seamless automatic fallback to `/generate-plan/`.

#### Production Rollout & Rollback
1. Deploy code with `STUDY_NOTES_STREAMING_ENABLED=False` (dark launch; zero behavior change).
2. Confirm Gunicorn thread concurrency (`threads >= 8`) and reverse proxy `X-Accel-Buffering: no`.
3. Enable `STUDY_NOTES_STREAMING_ENABLED=True` in staging → monitor `ttft_ms`, `marker_fallback_used`, `stream_aborted`, and error rates for 24–48h.
4. Enable in production; instant rollback at any time via `STUDY_NOTES_STREAMING_ENABLED=False` (no deploy required).

---

## 5. Next Milestone Readiness (When Chat Is Enabled Later)

When you are ready to enable conversational Study Notes follow-up in the next phase:
1. Flip `STUDY_NOTES_CHAT_ENABLED = True` to reveal `NotesChatComposer`.
2. Every saved study note already stores canonical slot boundaries (`introduction`, `sections[0..N]`, `examples`, `activity`, `key_words`, `summary`), enabling **Option A (Named-Slot Patching)** + Read-Only Skeleton Index + Compact Intent Ledger with **zero data migration and zero export rewrite**.
