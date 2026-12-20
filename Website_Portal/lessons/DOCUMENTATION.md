# Genesis OS — Lesson Planner Module Documentation

> **Scope:** `Website_Portal/lessons/` (backend Django app) and
> `PortalFrontEnd/src/pages/Staff/LessonPlanner/` (React frontend)

---

## Table of Contents

1. [Overview](#1-overview)
2. [Architecture Diagram](#2-architecture-diagram)
3. [Backend — Django App (`lessons/`)](#3-backend--django-app-lessons)
   - [Data Models](#31-data-models)
   - [Curriculum Data Files](#32-curriculum-data-files)
   - [Level Profiles & Language Policy](#33-level-profiles--language-policy)
   - [Subject Pedagogy Routing](#34-subject-pedagogy-routing)
   - [API Endpoints](#35-api-endpoints)
   - [AI Generation Pipeline](#36-ai-generation-pipeline)
   - [Honesty Guards](#37-honesty-guards)
   - [Fallback / Deterministic Generator](#38-fallback--deterministic-generator)
   - [Exemplar Coverage Mode](#39-exemplar-coverage-mode)
   - [Copilot Actions](#310-copilot-actions)
   - [Plan Editing (PATCH)](#311-plan-editing-patch)
   - [Rich Text & Note Normalisation](#312-rich-text--note-normalisation)
4. [Frontend — React Components](#4-frontend--react-components)
   - [Component Tree](#41-component-tree)
   - [LessonPlanner.jsx — Shell Orchestrator](#42-lessonplannerjsx--shell-orchestrator)
   - [CurriculumSelector.jsx — Teacher-First Planning Wizard](#43-curriculumselectorjsx--teacher-first-planning-wizard)
   - [LessonPlanView.jsx — Document Canvas](#44-lessonplanviewjsx--document-canvas)
   - [SmartboardPresenter.jsx — Presentation Mode](#45-smartboardpresenterjsx--presentation-mode)
   - [Mobile Components](#46-mobile-components)
   - [Word Export (`wordExport.js`)](#47-word-export-wordexportjs)
   - [Rich Text Rendering (`RichText.jsx`, `RichTextEditor.jsx`)](#48-rich-text-rendering)
   - [Draft Persistence (Browser and Account)](#49-draft-persistence-browser-and-account)
   - [Public vs Authenticated Mode](#410-public-vs-authenticated-mode)
5. [API Client Layer](#5-api-client-layer)
6. [Document Schemas](#6-document-schemas)
   - [Lesson Plan Schema (`doc_type: lesson_plan`)](#61-lesson-plan-schema)
   - [Learner Notes Schema (`doc_type: learner_notes`)](#62-learner-notes-schema)
7. [Multi-Tenancy & Security](#7-multi-tenancy--security)
8. [Curriculum JSON Files](#8-curriculum-json-files)
9. [Known Constraints & Edge Cases](#9-known-constraints--edge-cases)

---

## 1. Overview

The **Lesson Planner** module is Genesis OS's AI-powered teaching document studio for Ghanaian
basic schools. It enables teachers to produce **GES/NaCCA-aligned lesson plans** and
**learner-facing study notes** grounded in the official national curriculum, without needing to
construct the document from scratch.

### Key Capabilities

| Capability | Description |
|---|---|
| **Curriculum Cascade** | Subject → Level/Class → Strand → Sub-Strand → Content Standard → Indicator, with exemplars and competencies |
| **Weekly Lesson Plan** | Teacher-facing weekly document for 1–5 lessons and up to 8 indicators from one sub-strand |
| **Single-Indicator Learner Notes** | Learner-facing revision notes grounded in one selected indicator |
| **AI Generation** | GPT-powered synthesis of GES 3-phase lesson plans or learner study notes |
| **Deterministic Fallback** | Template-based plan generation when AI is offline or rate-limited |
| **Coverage Plan** | Special mode: one complete lesson per official exemplar of the selected indicator |
| **Pedagogical Copilot** | Post-generation AI assistant: differentiation, warmup games, and Ghana context |
| **Inline Editing** | Teachers can reword AI output; edits are stored separately from the engine's text |
| **Word Export** | `.docx` export and clipboard HTML copy via the `docx` npm library |
| **Smartboard Mode** | Full-screen presentation mode for classroom display |
| **Public Mode** | Unauthenticated generation (rate-limited; document content stays in browser `localStorage`, anonymous usage metadata and optional feedback are stored server-side) |

---

## 2. Architecture Diagram

```mermaid
graph TD
    subgraph Frontend ["React Frontend"]
        LP["LessonPlanner.jsx\n(Shell Orchestrator)"]
        CS["CurriculumSelector.jsx\n(Teacher-First Wizard)"]
        LPV["LessonPlanView.jsx\n(Document Canvas)"]
        SP["SmartboardPresenter.jsx"]
        MB["Mobile Components\n(BottomSheet, Toast, Roadmap)"]
    end

    subgraph Backend ["Django Backend - lessons app"]
        CAT["CurriculumCatalogView\nGET /catalog/"]
        TREE["CurriculumTreeView\nGET /tree/"]
        AI["AILessonPlanView\nPOST /generate-plan/"]
        PAI["PublicAILessonPlanView\nPOST /public/generate-plan/"]
        METRICS["PublicPlanGeneration\n(metadata only)"]
        FEEDBACK["PublicPlanFeedback"]
        COP["AILessonCopilotView\nPOST /copilot/"]
        PL["GeneratedLessonPlanListView\nGET /plans/"]
        PD["GeneratedLessonPlanDetailView\nGET|PATCH /plans/{pk}/"]
    end

    subgraph AILayer ["AI Layer"]
        AIS["AIService.generate_chat_json()"]
        PED["pedagogy.py\nDomain Router"]
        FALL["DeterministicPlanMixin\nFallback Generator"]
        COV["ExemplarCoverageMixin\nCoverage Builder"]
        GUARD["PlanGuardsMixin\nHonesty Guards"]
    end

    subgraph DB ["Database"]
        IND["CurriculumIndicator"]
        PLAN["GeneratedLessonPlan\n(TenantAwareModel)"]
    end

    LP --> CS
    LP --> LPV
    LP --> SP
    LP --> MB
    CS -- "fetchCurriculumCatalog" --> CAT
    CS -- "fetchCurriculumTree" --> TREE
    LP -- "generateLessonPlan" --> AI
    LP -- "generateLessonPlanPublic" --> PAI
    LP -- "submitPublicPlanFeedback" --> FEEDBACK
    LP -- "runCopilotAction" --> COP
    LP -- "fetchSavedLessonPlans" --> PL
    LPV -- "updateSavedLessonPlan" --> PD

    AI --> PED
    AI --> COV
    AI --> GUARD
    AI --> AIS
    AIS -- "fails/timeout" --> FALL
    AI --> PLAN
    PAI --> METRICS
    METRICS --> FEEDBACK
    CAT --> IND
    TREE --> IND
```

---

## 3. Backend — Django App (`lessons/`)

### 3.1 Data Models

Defined in [`lessons/models.py`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/lessons/models.py).

#### Curriculum Taxonomy (Platform-Level, Not Tenant-Aware)

```
CurriculumSubject        ← National subject (e.g., "Mathematics", "English Language")
    └── CurriculumStrand ← High-level topic area (e.g., "B5.1 - Number")
        └── CurriculumSubStrand ← Sub-theme (e.g., "B5.1.1 - Number Operations")
            └── CurriculumContentStandard ← Learning target (e.g., "B5.1.1.1")
                └── CurriculumIndicator ← Granular NaCCA indicator (e.g., "B5.1.1.1.1")
```

These are **platform-level models** (no `school` FK). They represent the national NaCCA 2019
curriculum and are seeded via a management command (`python manage.py seed_curriculum --auto`).

#### `CurriculumIndicator` — Key Fields

| Field | Type | Purpose |
|---|---|---|
| `code` | `CharField` | NaCCA indicator code, e.g. `B5.1.1.1.1` |
| `description` | `TextField` | Official learning indicator text |
| `core_competencies` | `JSONField` | List of GES competencies |
| `subject_specific_practices` | `JSONField` | Subject-level practices |
| `exemplars` | `JSONField` | Official classroom activities (NOT revision material) |
| `learner_content` | `JSONField` | AI-drafted, teacher-reviewed study notes per indicator |
| `content_status` | `CharField` | `missing` / `draft` / `reviewed` |
| `notes_mode` | `CharField` | `oral` (KG/Lower Primary) / `written` (Upper Primary) / `exam` (JHS) |
| `content_revision` | `CharField` | SHA-256 fingerprint — detects content edits |
| `content_reviewed_by` | `FK → User` | Teacher who reviewed learner content |

> [!IMPORTANT]
> `exemplars` are NaCCA *classroom activities* (what the teacher does in class). They are **not** revision material and must never be printed verbatim into learner notes. The `PlanGuardsMixin` enforces this.

#### `GeneratedLessonPlan` — Key Fields

This is a `TenantAwareModel` — it belongs to a **school**, not an individual teacher.

| Field | Type | Purpose |
|---|---|---|
| `teacher` | `FK → User (SET_NULL)` | Authorship only; plan survives teacher departure |
| `indicator` | `FK → CurriculumIndicator` | The NaCCA indicator this plan teaches |
| `doc_type` | `CharField` | `lesson_plan` or `learner_notes` |
| `class_duration` | `IntegerField` | Lesson duration in minutes |
| `class_size` | `IntegerField` | Estimated class size for pacing |
| `plan_data` | `JSONField` | Full structured AI output payload |
| `version` | `PositiveIntegerField` | Incremented on each persisted document change; protects against stale edits |
| `edited_by` | `FK → User (SET_NULL)` | Teacher who last edited the document |
| `edited_at` | `DateTimeField` | When the last edit was saved |

Teacher edits live in `plan_data['edits']` (a field-path-keyed dict), **separated from the AI's original text**. This enables:
- "Revert to AI version" (drop the edits key)
- Accurate provenance on print (`edited by X on Y`)
- Exact diff visibility

#### `LessonPlanDraft`

An in-progress wizard attempt owned by one authenticated teacher. Drafts are separate
from school-scoped generated plans and are deleted only after a plan is successfully
saved or the teacher explicitly deletes the draft. The JSON draft data includes wizard
selections, reviewed source text, and the active step; uploaded image binaries remain
in the teacher's browser.

#### `PublicPlanGeneration` — Metadata for Public Requests

Stores **anonymous usage statistics** for unauthenticated public generation requests. The plan content itself is **never stored** (stays in browser `localStorage`); only metadata is recorded server-side.

| Field | Type | Purpose |
|---|---|---|
| `visitor_id` | `UUIDField` | Anonymous browser session identifier (not user-tied) |
| `status` | `CharField` | `pending` / `succeeded` / `failed` |
| `indicator_code` | `CharField` | The NaCCA indicator that was selected |
| `subject` | `CharField` | Subject name (e.g., "Mathematics") |
| `level` | `CharField` | Level (e.g., "Basic 5") |
| `doc_type` | `CharField` | `lesson_plan` or `learner_notes` |
| `is_regeneration` | `BooleanField` | True if the user regenerated the same plan |
| `duration_ms` | `PositiveIntegerField` | Time taken for AI service to respond |
| `http_status` | `PositiveSmallIntegerField` | HTTP response code (200, 429, 500, etc.) |
| `created_at` | `DateTimeField` | Timestamp of request |
| `ip_address_hash` | `CharField` | Hashed IP for basic rate-limit tracking (privacy-safe) |

**Important:** This model is **platform-level** (not school-specific) and stores no identifying user information.

#### `PublicPlanFeedback` — Public Feedback on Generated Plans

Anonymous feedback ratings and comments on publicly generated plans.

| Field | Type | Purpose |
|---|---|---|
| `generation` | `FK → PublicPlanGeneration` | Link to the generation request that prompted this feedback |
| `rating` | `IntegerField` | 1–5 star rating |
| `comment` | `TextField` | Optional feedback text (max 500 chars) |
| `helpful_aspects` | `JSONField` | List of tags user found helpful (e.g., ["clear", "realistic"]) |
| `improvement_suggestions` | `JSONField` | List of suggestion tags (e.g., ["more_examples", "shorter"]) |
| `created_at` | `DateTimeField` | When feedback was submitted |

**Usage:** Teachers may optionally rate and comment on public plans, helping to identify content quality issues without user authentication.

---

### 3.2 Curriculum Data Files

Location: [`Website_Portal/lessons/data/curriculum/`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/lessons/data/curriculum)

The seeder reads these JSON files and populates the curriculum taxonomy tables.

| Directory | Contents |
|---|---|
| `lower-primary/mathematics/` | Basic 1, 2, 3 Mathematics |
| `lower-primary/science/` | Basic 1, 2, 3 Science |
| `upper-primary/mathematics/` | Basic 4, 5, 6 Mathematics |
| `upper-primary/english-language/` | Basic 4, 5, 6 English |
| `upper-primary/creative-arts/` | Basic 4, 5, 6 Creative Arts |
| `upper-primary/science/` | Basic 5 Science |
| `jhs/english-language/` | JHS 1–3 English |
| `jhs/career-technology/` | JHS 1–3 Career Technology |
| `jhs/social-studies/` | JHS 1, 3 Social Studies |
| `jhs/integrated-science/` | JHS 1 Integrated Science |
| `jhs/religious-and-moral-education/` | JHS 1–3 RME |

**JSON Structure per file:**
```json
{
  "subject": "Mathematics",
  "level": "Basic 5",
  "strands": [
    {
      "code": "B5.1",
      "name": "Number",
      "sub_strands": [
        {
          "code": "B5.1.1",
          "name": "Counting, Representation and Cardinality",
          "content_standards": [
            {
              "code": "B5.1.1.1",
              "description": "...",
              "indicators": [
                {
                  "code": "B5.1.1.1.1",
                  "description": "...",
                  "core_competencies": ["..."],
                  "exemplars": ["..."]
                }
              ]
            }
          ]
        }
      ]
    }
  ]
}
```

---

### 3.3 Level Profiles & Language Policy

Defined in [`lessons/curriculum.py`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/lessons/curriculum.py).

| Level | Notes Mode | Period (mins) | Language Policy |
|---|---|---|---|
| KG 1–2, Basic 1–3 | `oral` | 30 | `l1_first` (L1 gloss required) |
| Basic 4–6 | `written` | 40 | `english_with_l1_gloss` |
| JHS 1–3 | `exam` | 40 | `english` |

- **`oral`** — Notes are teacher-delivered; learners do not copy into exercise books
- **`written`** — Learners write board notes into exercise books
- **`exam`** — Written notes + exam-style practice questions

---

### 3.4 Subject Pedagogy Routing

Defined in [`lessons/pedagogy.py`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/lessons/pedagogy.py).

The AI generation system prompt is augmented with a **subject-domain directive** so every subject
gets curriculum-appropriate pedagogy:

| Domain | Subjects | Directive Focus |
|---|---|---|
| **Mathematics** | Mathematics, Numeracy | Concrete-Pictorial-Abstract; worked examples; word problems from Ghanaian daily life |
| **Languages** | English, Twi, Ewe, French, etc. | Four skills (L/S/R/W); vocabulary register; grammar through model sentences |
| **Sciences** | Science, Computing, ICT, Agriculture | Scientific inquiry; apparatus list; numbered procedure; safety precautions |
| **Humanities** | Social Studies, RME, Creative Arts, History | Thematic points; civic/moral anchor; case scenarios; reflective prompts |
| **General** | Fallback for unrecognised subjects | Explicit definitions and facts |

Routing uses **word-boundary prefix matching** (`\b` regex) so short language codes like `ga`
and `ewe` cannot accidentally match inside unrelated words.

---

### 3.5 API Endpoints

All routes under `/api/lessons/` (declared in [`lessons/urls.py`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/lessons/urls.py)).

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/lessons/catalog/` | Public | All seeded (subject, level) pairs with indicator counts |
| `GET` | `/lessons/tree/` | Public | Full cascading curriculum tree for a `?subject=&level=` pair |
| `GET` | `/lessons/search-index/` | Public | Compact full-curriculum index for client-side full-text search |
| `GET` | `/lessons/b5-science/tree/` | Public | Backwards-compatible alias for Science / Basic 5 |
| `POST` | `/lessons/source-material/extract/` | 🔒 Auth | Extract and return reviewed source text from PDF, DOCX, JPG, or PNG uploads |
| `POST` | `/lessons/public/source-material/extract/` | Public (rate-limited) | Public source extraction; originals are not attached to saved plans |
| `POST` | `/lessons/generate-plan/` | 🔒 Auth | Generate + persist an AI lesson plan or learner notes |
| `POST` | `/lessons/ai-plan/` | 🔒 Auth | Alias for `/generate-plan/` |
| `POST` | `/lessons/public/generate-plan/` | Public (rate-limited) | Generate without auth; stores anonymous usage metadata, not plan content |
| `POST` | `/lessons/public/feedback/` | Public (rate-limited) | Submit or update an anonymous rating and optional details |
| `GET` | `/lessons/plans/` | 🔒 Auth | List this teacher's saved plans (most recent 50) |
| `POST` | `/lessons/plans/` | 🔒 Auth | Retry saving a generated plan retained after a transient database failure |
| `GET` | `/lessons/plans/<pk>/` | 🔒 Auth | Retrieve a saved plan by ID |
| `PATCH` | `/lessons/plans/<pk>/` | 🔒 Auth | Save teacher edits with an `expected_version` concurrency check |
| `GET` | `/lessons/drafts/` | 🔒 Auth | List this teacher's resumable lesson-plan drafts |
| `GET` | `/lessons/drafts/<uuid>/` | 🔒 Auth | Retrieve one draft and its wizard state |
| `PUT` | `/lessons/drafts/<uuid>/` | 🔒 Auth | Create or update a draft with an `expected_revision` concurrency check |
| `DELETE` | `/lessons/drafts/<uuid>/` | 🔒 Auth | Delete one of this teacher's drafts |
| `GET` | `/lessons/indicators/<code>/` | 🔒 Auth | Inspect a single NaCCA indicator by code |
| `POST` | `/lessons/copilot/` | 🔒 Auth | Run a pedagogical copilot action |
| `GET` | `/lessons/plans/<plan_id>/support-notes/` | 🔒 Auth | Generate support notes for teacher guidance |

#### Lesson source extraction

The staff and public source-extraction routes accept multipart form data with one or
more `files` fields. The supported formats are PDF, DOCX, JPG, and PNG; each request
accepts up to two PDF/DOCX documents and twenty JPG/PNG images, each no larger than 10 MB.
PDFs are limited to 25 pages,
and combined extracted text is limited to 100,000 characters for review. This extraction
limit matches the 100,000-character limit on teacher-provided source text accepted by
lesson generation. The extraction preview is still not automatically passed into
generation. PDF and DOCX text are parsed on the server; only separately uploaded JPG/PNG
images are sent to Gemini 3.1 Flash Lite through OpenRouter. Images embedded in PDF or
DOCX files are not processed. Public uploads are rate-limited to five requests per
hour per IP; authenticated uploads use the existing vision extraction rate limit.
Image failures are reported per file and do not discard text extracted from other
files. A successful response contains `content` (combined text from successful files),
`files` (successfully extracted filenames), `total_characters`, and `sources` (one
result per uploaded file, including its original index, filename, kind, status,
extracted content, and any error). A batch with only failed images still returns a
reviewable response so the teacher can retry an image or replace it. Each lesson-plan
wizard attempt is autosaved as an independent draft with its selections, reviewed text,
and active step. Signed-in drafts sync to the teacher's account; public drafts remain
browser-local. Image binaries are stored in browser IndexedDB, never in the account
draft JSON, and are not available on another device. If browser image storage fails,
the extracted text remains saved and the UI reports that the original image may need
to be uploaded again. Drafts are retained after generation errors or interrupted
generation and removed only after the generated plan is saved or the user deletes the
draft. In the indicator-selection step, each selected indicator has its own optional
source panel. Its reviewed extraction is sent only with that indicator's performance-
indicator drafting request; it is not sent to another indicator or to lesson-plan
generation. The server verifies the uploaded source's subject, level, strand,
sub-strand, content-standard, and indicator identity against the resolved curriculum
record. Uploaded content is treated as untrusted supplementary data and cannot expand
the official indicator's scope. Reuse across indicators requires attaching/uploading
the source separately to each intended indicator.

The `indicator_source_material` request property is available only when preparing
performance indicators. It contains an `identity` object with the six curriculum
fields above, extracted `content`, and optional source `files`. Content is limited to
100,000 characters. Legacy draft sources that lack indicator identity remain
unassigned until the teacher explicitly attaches them to one indicator.

#### `/lessons/generate-plan/` — Request Body

For a teacher-facing **weekly lesson plan**, select one subject, level, and sub-strand,
then send the indicators the teacher intends to cover that week. The initial outline
request accepts this planning context:

```json
{
  "weekly_plan": true,
  "indicator_code": "B5.1.1.1.1",
  "indicator_codes": ["B5.1.1.1.1", "B5.1.1.2.1"],
  "subject": "Science",
  "level": "Basic 5",
  "mode": "lesson_plan",
  "term": "Term 1",
  "class_stream": "Basic 5 Blue",
  "week_number": 3,
  "date_range": {"start": "2026-10-19", "end": "2026-10-23"},
  "lesson_count_mode": "teacher_selected",
  "lesson_count": 3,
  "teaching_days": ["Monday", "Wednesday", "Friday"],
  "duration_minutes": 40,
  "class_size": 35,
  "teacher_notes": "Optional teaching guidance",
  "teacher_source_material": {
    "mode": "teacher_will_select",
    "type": "poem",
    "title": "",
    "content": ""
  }
}
```

`teacher_source_material` is available on lesson-plan, coverage, and learner-notes
requests, including every weekly outline, lesson, phase-retry, and finalize request.
Its `mode` is `not_required`, `teacher_provided`, or `teacher_will_select`.
Teacher-provided material requires text or a description in `content`. The source
option remains optional even when the curriculum or teacher performance indicator
depends on poetry. If a source is supplied or the teacher chooses one, its type
must be `poem`; if no source is supplied, the AI keeps activities adaptable and
must not recommend or invent a poem or make source-specific claims.
Other material types are optional and subject-specific: language subjects offer
literary sources, mathematics offers diagrams, data displays, and manipulatives,
science and technical subjects offer practical/visual resources, and humanities
offer maps, documents, and artefacts. The source details are kept in plan metadata
for retry continuity; the plan lists the material requirement, not the pasted
source text, in its teaching and learning materials.

The first entry in `indicator_codes` must match `indicator_code`. The server verifies
that every selected indicator belongs to the same subject, level, and sub-strand.
Weekly generation accepts at most 8 indicators and returns at most 5 lessons. When
`lesson_count_mode` is `teacher_selected`, `lesson_count` must be 1–5 and the outline
must contain exactly that many lessons. `ai_decide` lets the outline select 1–5 lessons.
When teaching days are supplied, they must be unique weekdays; teacher-selected lesson
counts must match the number of supplied days. Dates must be valid ISO calendar dates
with the end on or after the start. Term and stream text is trimmed and length-limited.
The selected indicators are the intended scope for this week, not a request to generate
one separate document per indicator.

The staff UI generates an outline, then requests each complete lesson independently,
and finally submits the results for coverage validation and persistence. Each AI request is capped
at 50 seconds, and each HTTP request has a 50-second client timeout. The browser stores
the outline and completed lesson responses in session storage, so retrying resumes at
the unfinished step rather than repeating successful calls. Finalization performs no
AI call and rejects a plan unless every selected indicator is covered and every phase
is complete. A lesson response may be retained as a partial draft when one or more
phases are absent or invalid; the browser displays valid content and requests only the
missing phase. Phase 2 retries include its main activities, learner-facing notes, and
class exercises. The replacement phase is merged without overwriting the other phases.
Each AI step is
serialized with a non-blocking per-process lock; while the Render web process is
generating another weekly step, a new request receives `503 Service Unavailable` with
`Retry-After: 30` instead of competing for memory. Weekday names are carried through
outline and finalization when supplied. Term, class/stream, date range, lesson-count mode,
requested lesson count, teaching days, and authenticated tenant/teacher display names are
saved in `curriculum_metadata`. Each returned `teaching_days` lesson
includes its covered indicator codes, complete GES phases, estimated planned duration,
available duration, and unallocated minutes. Phase/activity estimates must add up to the
planned duration, which may be less than the available period; the generator must not add
filler to consume unused time.

The follow-up requests use `weekly_plan_step` with the same weekly request fields:
include `teacher_source_material` unchanged in each request.

```json
{"weekly_plan": true, "weekly_plan_step": "lesson", "weekly_outline": {}, "lesson_index": 0}
{"weekly_plan": true, "weekly_plan_step": "phase", "weekly_outline": {}, "lesson_index": 0, "phase_name": "phase_3_reflection", "weekly_lesson": {}}
{"weekly_plan": true, "weekly_plan_step": "finalize", "weekly_outline": {}, "weekly_lessons": []}
```

The outline response contains validated indicator assignments. A lesson response
contains a complete lesson or a partial draft marked with `missing_phases`. Each
missing phase can be retried independently; `phase_2_main_activities` also regenerates
board notes and class exercises. Finalization revalidates every phase, checks full
indicator coverage, and saves one weekly document without calling the AI.

The single-indicator request shape remains supported for existing clients and standalone
learner-note generation:

```json
{
  "indicator_code": "B5.1.1.1.1",
  "subject": "Mathematics",
  "level": "Basic 5",
  "mode": "lesson_plan",
  "week_number": 3,
  "lesson_number": 1,
  "total_lessons": 2,
  "duration_minutes": 60,
  "class_size": 35,
  "exemplar_scope": "single",
  "target_performance_indicator": "Optional: override what learners achieve",
  "teacher_notes": "Optional: teacher's custom context or focus",
  "plan_id": null,
  "regenerate_indexes": null
}
```

> [!NOTE]
> `subject` and `level` are required to avoid ambiguity — the same indicator code can exist across
> multiple subjects at the same level. Omitting them triggers a warning and may return the wrong subject.

---

### Indicator-based lesson (default for a single-indicator plan)

The default single-indicator flow creates **one lesson from the teacher-approved
performance indicators**, even when the curriculum indicator has several official
exemplars. Exemplars may support classroom examples, but they do not set the
lesson count or add learning targets. If the teacher asks GenesisOS to draft
performance indicators, it may use the official curriculum context and exemplars
to draft them for teacher review before lesson generation.

### 3.6 AI Generation Pipeline

Defined in [`lessons/views/ai_plan.py`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/lessons/views/ai_plan.py).

```mermaid
sequenceDiagram
    participant Client
    participant AILessonPlanView
    participant CurriculumDB
    participant pedagogy.py
    participant AIService
    participant Fallback
    participant Guards
    participant DB

    Client->>AILessonPlanView: POST /generate-plan/ {indicator_code(s), ...}
    AILessonPlanView->>CurriculumDB: Fetch CurriculumIndicator (with full hierarchy)
    CurriculumDB-->>AILessonPlanView: indicator + strand/sub_strand/content_standard
    AILessonPlanView->>pedagogy.py: resolve_subject_domain(subject.name)
    pedagogy.py-->>AILessonPlanView: domain + directive
    alt Weekly plan requested
        Client->>AILessonPlanView: outline step (bounded AI request)
        AILessonPlanView->>AIService: generate concise indicator-to-lesson map
        AIService-->>AILessonPlanView: validated weekly outline
        loop One request per outlined lesson
            Client->>AILessonPlanView: lesson step (bounded AI request)
            AILessonPlanView->>AIService: generate one complete lesson
            AIService-->>AILessonPlanView: validated lesson
        end
        Client->>AILessonPlanView: finalize outline + completed lessons
        AILessonPlanView->>AILessonPlanView: validate full coverage and pacing
    else Single-indicator request
        AILessonPlanView->>AIService: generate_chat_json(system_prompt, user_prompt)
        AIService-->>AILessonPlanView: parsed_plan OR error
        alt AI Failed
            AILessonPlanView->>Fallback: _build_deterministic_plan()
            Fallback-->>AILessonPlanView: disclosed template-based plan
        end
    end
    AILessonPlanView->>DB: GeneratedLessonPlan.objects.create(...)
    DB-->>AILessonPlanView: plan_record with ID
    AILessonPlanView-->>Client: plan payload + plan_id
```

To use OpenRouter alone for text generation, set `AI_PROVIDER=openrouter` and
`OPENROUTER_MODEL=deepseek/deepseek-v4.1-flash-1017`. Set `OPENROUTER_API_KEY`
in deployment secrets or the ignored `.env` file; without that key, text
generation cannot reach OpenRouter and uses the existing offline fallback.
Setting `AI_PROVIDER=auto` enables failover across OpenRouter, NVIDIA, Groq, and
Gemini. Lesson-source image uploads use the fixed OpenRouter model
`google/gemini-3.1-flash-lite` and require `OPENROUTER_API_KEY`; this image route
does not fall back to another provider or model. Other vision extraction continues
to use direct Gemini and requires `GEMINI_API_KEY`. Keep provider keys in deployment
secrets or local environment configuration, never in source control.

**System prompt guardrails include:**
1. **Anti-hallucination** — must use the exact indicator and content standard codes from the DB
2. **Hard time budget** — phase durations must sum exactly to `duration_minutes`
3. **No empty fields** — every array must have real items (no `"N/A"`, no empty lists)
4. **Consistent counts** — if 4 properties are named, 4 must appear everywhere
5. **Content shape** — `detailed_student_notes` is a structured document, not prose
6. **Learner study notes** — always generated alongside the lesson plan (teacher board note ≠ learner notes)
7. **Lesson scoping** — when `total_lessons > 1`, plan only the content for that specific lesson

---

### 3.7 Honesty Guards

Defined in [`lessons/views/guards.py`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/lessons/views/guards.py).

Applied post-generation on every AI response:

#### `_guard_learner_notes_block`
- **Empty notes block** → replaced with `LEARNER_NOTES_UNAVAILABLE` notice
- **Verbatim exemplar passthrough** → replaced with the same notice (exemplars are classroom activities, not revision material)
- Rescues notes placed at the plan root instead of inside `phases` (AI mis-placement)

#### `_guard_assessment_and_pacing`
- **`formative_assessment_questions` < 2 real items** → replaced with `ASSESSMENT_GAP_NOTICE`
- **`class_exercises` empty** → replaced with `ASSESSMENT_GAP_NOTICE`
- **Phase durations don't sum to `duration_minutes`** → `pacing_status: 'mismatch: ...'`
- **No per-step duration in Phase 2** → `pacing_status: 'missing_step_timing'`

These guards make defects **visible on the printed document** rather than silently shipping broken content.

---

### 3.8 Fallback / Deterministic Generator

Defined in [`lessons/views/fallbacks.py`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/lessons/views/fallbacks.py).

When the AI service is unavailable, rate-limited, or returns an unusable response, a
**deterministic plan** is built directly from the NaCCA database content. The resulting document:
- Uses the authoritative `indicator.exemplars` as Phase 2 activities
- Fills all required structural fields with GES-standard templates
- Sets `_ai_generated: false` and `_fallback_reason` on the payload
- Has **no `study_notes`** block (unlike AI output) — the client and tests expect this leaner shape

---

### 3.9 Exemplar Coverage Mode

Defined in [`lessons/views/coverage.py`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/lessons/views/coverage.py).

> [!IMPORTANT]
> **What explicit exemplar coverage covers:** Coverage mode operates on the **official NaCCA exemplars of a
> single, already-selected indicator**. A NaCCA indicator carries a list of `exemplars` — concrete
> classroom activity instructions (e.g. "Learners go outside and measure...", "Present a chart
> and..."). Coverage mode means: **one complete lesson per exemplar of that one indicator**.
> This is an explicit teacher-selected option; it is not the default indicator-based lesson flow.
>
> It does **not** span multiple indicators. The UI selects exactly one indicator at a time;
> there is no multi-indicator selection. If a content standard has 4 indicators, you would
> need to generate 4 separate plans (one per indicator).

Triggered by `exemplar_scope: "all"` in the request. Only activates when the selected indicator
has **more than one exemplar** — a single-exemplar indicator has nothing to split and always
produces a regular single-lesson document regardless of the scope value.

**How it works:**
1. One AI call is made **per exemplar** (e.g. 3 exemplars → 3 AI calls)
2. All calls share a single wall-clock budget (`AI_COVERAGE_BUDGET_SECONDS`, default 90 s), split evenly
3. Each call receives exactly **one exemplar** in its prompt and is asked for one complete lesson for that exemplar
4. The results are assembled into a single document with an `exemplar_lessons` array — one entry per exemplar, in curriculum order
5. The document also includes a `phases` week-overview block mapping the period-by-period schedule

**When AI compliance fails (known limitation):**
Even when explicitly instructed to produce one lesson per exemplar, the AI model sometimes
collapses all exemplars into a single summarised lesson instead of returning the expected
`exemplar_lessons` array. When this happens:
- `_coverage_lesson_is_complete()` rejects the response (no `phases` object = not a usable lesson)
- The fallback `_build_coverage_lesson()` rebuilds that day's lesson from the authoritative NaCCA taxonomy
- The rebuilt day is listed in `exemplars_pending` with status `exemplar_coverage_status: "shortfall — ..."`
- The teacher can use the per-day **Regenerate** buttons in `LessonPlanView` to retry only the failed days

**Partial regeneration:**
The client can send `plan_id + regenerate_indexes: [2, 4]` to rebuild only the specified
exemplar lesson numbers, merging them back into the same saved document without touching the
teacher's accepted days or edits.

### 3.9.1 Weekly Lesson Plan

Weekly planning treats the selected curriculum scope as **one weekly subject document**.
Teachers can provide their term, class/stream, week, date range, lesson count, teaching
days, available minutes, and class size before choosing curriculum indicators. Indicators
are grouped under their content standards in the selector, and the normal planning boundary
is one sub-strand.

The AI groups related indicators and exemplars where appropriate. Each lesson has its own
complete Phase 1/2/3, and its `indicator_codes` identify what it covers. The server rejects
missing indicator coverage, incomplete phases, invalid timings, and lessons that exceed
the configured available minutes. It does not silently save a partial weekly plan or
substitute a success-shaped fallback when the AI call fails. Planned minutes can be lower
than the available lesson period; the difference is shown as unallocated time rather than
padded with unnecessary work. The schedule, selected indicators, and teacher context are
saved and included in print, Word, plain-text, and Smartboard views.

The single-indicator request path creates one lesson from the approved performance
indicators. Official exemplars remain supporting context and do not determine the
number of lessons. `exemplar_scope: "all"` is the explicit per-exemplar coverage
behavior described above.

---

### 3.10 Three Types of Note Content

This is one of the most confusing naming issues in the module. There are **three distinct note
concepts**, not two. Understanding the difference is critical for reading both the UI and the
JSON payload correctly.

| Name | Where it lives | Who it's for | What it contains |
|---|---|---|---|
| **Board Note** (`detailed_student_notes`) | `plan_data.phases.detailed_student_notes` | Teacher (written on the board during Phase 2) | Structured document the teacher copies/dictates for learners to write into exercise books *during the lesson*. Sections keyed `steps`, `bullets`, or `paragraph`. |
| **Study Notes** (`study_notes`) | `plan_data.study_notes` | Learner (revision after the lesson) | Learner-facing revision material embedded inside every **lesson plan** document. Written directly to the learner ("you will learn..."). Contains `introduction`, `sections`, `key_words`, `examples`, `summary`, `review_questions`. |
| **Learner Notes document** (`doc_type: learner_notes`) | Root of `plan_data` | Learner (standalone document) | A completely separate document type requested instead of a lesson plan. The *entire* document is the `study_notes` block — there are no teaching phases, no board note, no Phase 1/2/3. Requested by setting `mode: "learner_notes"` in Step 2. |

**In plain terms:**
- A **lesson plan** (`doc_type: lesson_plan`) always contains *both* a board note (`detailed_student_notes`) AND a study notes section (`study_notes`).
- A **learner notes document** (`doc_type: learner_notes`) contains *only* the study notes — it is the standalone revision sheet a teacher prints for learners to keep, with no teaching steps at all.
- The **board note** (`detailed_student_notes`) is what the teacher puts on the board during the lesson. It is *not* the same as the revision notes in `study_notes`.

> [!NOTE]
> The `PlanGuardsMixin._guard_learner_notes_block()` guard applies to the **board note** only
> (`detailed_student_notes`). It has no bearing on the `study_notes` section or on the standalone
> `learner_notes` document type.

---

### 3.11 Copilot Actions

Defined in [`lessons/views/copilot.py`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/lessons/views/copilot.py).

Post-generation AI assistant. All actions require authentication and an `indicator_code` (or `plan_id`).

#### Standard Actions

| Action Key | What It Generates | Merged Into |
|---|---|---|
| `differentiate` | Remedial scaffolding + extension tasks | `plan_data.differentiation` |
| `warmup_game` | 5-minute interactive Phase 1 starter game | Prepended to `phases.detailed_student_notes.sections` |
| `ghana_context` | Authentic Ghanaian cultural/community examples | Appended to `phases.detailed_student_notes.sections` |

#### Field-Level Quick Help Actions

| Action Key | What It Does |
|---|---|
| `enrich_field` | Expands a field's text with pedagogical depth |
| `align_nacca` | Rephrases using Bloom's Taxonomy verbs |
| `generate_example` | Creates a sample exercise for the section |
| `simplify` | Simplifies wording for learner level |
| `fix_grammar` | Grammar and spelling correction |

Copilot actions have **deterministic fallbacks** when the AI is offline. The API and UI
identify fallback content explicitly so the teacher can review it before applying.

---

### 3.11 Plan Editing (PATCH)

Defined in [`lessons/views/plan_detail.py`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/lessons/views/plan_detail.py).

- Only the **original author** may edit their plan (`teacher_id == request.user.id`)
- Edits are submitted as the **full draft** (not a diff); `sanitize_edits()` drops fields that still match the engine's text
- Edited fields live in `plan_data['edits']` keyed by field path (`"phases.phase_1_starter.teacher_activities"`)
- `edited_by` and `edited_at` are stamped for provenance
- `rejected_fields` is returned (non-fatal) for any path outside the server's whitelist
- Saves require the `version` returned by GET/generation; stale drafts receive `409` and retain the local draft

---

### 3.12 Rich Text & Note Normalisation

Defined in [`lessons/richtext.py`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/lessons/richtext.py).

`normalise_note_blocks(raw)` ensures `detailed_student_notes` is always a structured object:
```json
{
  "title": "Board note title",
  "sections": [
    { "heading": "...", "kind": "steps|bullets|paragraph", "points": ["..."] }
  ]
}
```
- A legacy string is parsed and converted to this shape
- An already-valid object is validated and returned as-is
- An unusable value becomes an empty-section document the sheet renders as guidance

---

## 4. Frontend — React Components

### 4.1 Component Tree

```
LessonPlanner.jsx (Shell Orchestrator)
├── [view: selector]
│   └── CurriculumSelector.jsx (Teacher-First Wizard)
├── [view: generating]
│   └── (inline skeleton animation)
├── [view: viewer]
│   ├── left-module-rail (Unit Roadmap)
│   ├── center-canvas-stage
│   │   └── LessonPlanView.jsx (Document Canvas)
│   │       ├── RichText.jsx
│   │       └── RichTextEditor.jsx
│   └── right-copilot-drawer (Copilot & NaCCA Standards)
├── [view: saved]
│   └── (Saved Notes Grid)
├── MobileToast.jsx
├── CopilotBottomSheet.jsx (mobile Copilot)
├── UnitRoadmapDrawer.jsx (mobile Roadmap)
└── MobileBottomNav.jsx
```

---

### 4.2 LessonPlanner.jsx — Shell Orchestrator

File: [`LessonPlanner.jsx`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/pages/Staff/LessonPlanner/LessonPlanner.jsx)

The root component. Manages global state and orchestrates all views.

**Accepts:** `isPublic = false` — when `true`, switches to unauthenticated public mode (no token, `localStorage` persistence, rate-limited generation).

#### View States

| `activeView` | What Renders |
|---|---|
| `'selector'` | `CurriculumSelector` wizard (kept mounted, never unmounted, to preserve state across retries) |
| `'generating'` | Animated skeleton with AI generation progress steps |
| `'viewer'` | 3-pane workspace: Left Rail + `LessonPlanView` + Right Copilot Drawer |
| `'saved'` | Saved Plans browsing grid |

#### Key State

| State | Purpose |
|---|---|
| `currentPlanData` | The active plan's full JSON payload |
| `currentPlanId` | DB id (or `local_*` for public plans) |
| `lastPayload` | Last generation payload; used for retry |
| `copilotLoadingAction` | Which copilot action is in-flight |
| `curriculumMeta` | Strand/sub-strand/indicator counts from the tree (drives the banner stats) |
| `leftRailCollapsed / rightDrawerCollapsed` | 3-pane collapsible rail states |

#### `applyPlanEnvelope(envelope)`
Normalises the saved-plan envelope from `GET /plans/<pk>/` into the shape `LessonPlanView`
expects. Both GET and PATCH return this shape, so opening and saving a plan use the same
code path.

#### Partial-Day Regeneration (`handleRegenerateRemaining`)
Accepts `pendingIndexes` (an array of exemplar lesson numbers that need regeneration) and calls
`/generate-plan/` with `regenerate_indexes + plan_id`. Merges the rebuilt days into the same saved
document without touching the teacher's accepted days or edits.

---

### 4.3 CurriculumSelector.jsx — Teacher-First Planning Wizard

File: [`CurriculumSelector.jsx`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/pages/Staff/LessonPlanner/CurriculumSelector.jsx)

The wizard starts with the artifact choice, then gathers the class/week context and
teaching time before curriculum selection:

| Control | Options | Default |
|---|---|---|
| Artifact | Weekly Lesson Plan / Single-Indicator Learner Notes / Coverage Plan | Weekly Lesson Plan |
| Class and week | Subject, level/class, term, week, optional stream and date range | — |
| Teaching time | 1–5 teacher-selected lessons or AI decision; minutes per lesson; weekdays | AI decision |
| Curriculum scope | Strand → Sub-Strand → Content Standard → Indicator | — |
| Indicator selection | Indicators grouped under standards, with select-all/clear-all and selected count | — |

Weekly plans accept at most 8 indicators from one sub-strand. The UI warns when more
than 8 are selected. Learner Notes remains a single-indicator artifact; Coverage Plan is
the separate one-lesson-per-exemplar mode. The generation screen describes the current
artifact and exposes retry/resume progress for completed weekly steps.

#### Draft Persistence
The selector edits one draft at a time, and the fixed, slide-down Drafts library
supports creating, resuming, refreshing, and deleting independent attempts. It can be
dismissed with Escape, the close control, or the backdrop. Browser-local draft metadata is stored
under `genesis_lesson_plan_drafts_v1`; the active draft ID uses
`genesis_lesson_plan_active_draft_v1`. Authenticated users also sync JSON state to
`/lessons/drafts/`, with optimistic revisions to detect edits from another tab or
device. Public users keep draft metadata in local storage only. Uploaded images are
stored separately in IndexedDB by draft and source ID; account sync never includes
image binaries.

Each snapshot includes the wizard's `activeStep`, curriculum selections, performance
indicators, date and lesson settings, teacher notes, and reviewed source text keyed by
the complete curriculum identity of its indicator. Image files are stored separately
in IndexedDB by draft and source ID and can be restored for retry after a refresh in
the same browser. Clearing one indicator's upload removes only that indicator's image
records. Another device restores the extracted text and navigation but requires the
image to be uploaded again for retry. A draft survives failed, interrupted, and
partially completed generation; it is removed after successful plan persistence or an
explicit delete.

---

### 4.4 LessonPlanView.jsx — Document Canvas

File: [`LessonPlanView.jsx`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/pages/Staff/LessonPlanner/LessonPlanView.jsx)

The primary document renderer. Handles both `doc_type: lesson_plan` and `doc_type: learner_notes`.

**Capabilities:**
- Renders the full printable GES lesson plan or study notes
- Displays curriculum metadata header (subject, level, indicator codes)
- Shows **Honesty Guard notices** (`LEARNER_NOTES_UNAVAILABLE`, `ASSESSMENT_GAP_NOTICE`, pacing status)
- **Inline editable fields** via `RichTextEditor` (authenticated only)
- **Save Edits** via `PATCH /plans/<pk>/` with the `usePlanEditor` hook
- **Revert to AI** clears the teacher's edits
- **Print / PDF export** via `window.print()` (CSS `@media print` hides chrome)
- **Word Export** via `wordExport.js`
- **Coverage Plan Day Navigation** — tab strip for multi-exemplar plans
- **Pending day regeneration** — per-day "Regenerate" buttons for `exemplars_pending`
- **Smartboard** — button to open `SmartboardPresenter`

---

### 4.5 SmartboardPresenter.jsx — Presentation Mode

File: [`SmartboardPresenter.jsx`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/pages/Staff/LessonPlanner/SmartboardPresenter.jsx)

Full-screen, presentation-optimised view of the lesson plan for classroom display.
- Large fonts, high contrast
- Phase-by-phase navigation
- Hides all editor chrome

---

### 4.6 Mobile Components

| Component | File | Purpose |
|---|---|---|
| `MobileToast` | [`components/MobileToast.jsx`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/pages/Staff/LessonPlanner/components/MobileToast.jsx) | Floating notification with optional action button (e.g. "Retry") |
| `CopilotBottomSheet` | [`components/CopilotBottomSheet.jsx`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/pages/Staff/LessonPlanner/components/CopilotBottomSheet.jsx) | Mobile bottom drawer for Copilot actions |
| `UnitRoadmapDrawer` | [`components/UnitRoadmapDrawer.jsx`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/pages/Staff/LessonPlanner/components/UnitRoadmapDrawer.jsx) | Mobile bottom drawer showing the unit roadmap and recent plans |
| `MobileBottomNav` | [`components/MobileBottomNav.jsx`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/pages/Staff/LessonPlanner/components/MobileBottomNav.jsx) | Sticky bottom navigation bar for mobile (Selector / Notes / Saved / Copilot / Roadmap) |

---

### 4.7 Word Export (`wordExport.js`)

File: [`wordExport.js`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/pages/Staff/LessonPlanner/wordExport.js)

Uses the [`docx`](https://www.npmjs.com/package/docx) npm library to generate native Office Open XML (`.docx`) files.

- Renders both `lesson_plan` and `learner_notes` document types
- Table-based GES layout with professional Calibri styling
- Section shading, borders, and alignment matching the print stylesheet
- **HTML clipboard copy** — also copies a high-fidelity HTML version for pasting directly into Google Docs or Word

---

### 4.8 Rich Text Rendering

| File | Purpose |
|---|---|
| [`RichText.jsx`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/pages/Staff/LessonPlanner/RichText.jsx) | Read-only renderer for structured note blocks (`steps`, `bullets`, `paragraph`) |
| [`RichTextEditor.jsx`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/pages/Staff/LessonPlanner/RichTextEditor.jsx) | Inline editable version; sends changes to `usePlanEditor` |
| [`richText.js`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/pages/Staff/LessonPlanner/richText.js) | Client-side rich text utilities (field path resolution, edit diffing) |
| [`usePlanEditor.js`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/pages/Staff/LessonPlanner/usePlanEditor.js) | Custom hook managing edit state, save debounce, and PATCH calls |

---

### 4.9 Draft Persistence (Browser and Account)

Lesson-plan wizard attempts are stored independently rather than replacing one
singleton draft. Local storage preserves draft JSON and active navigation for all
users; authenticated users sync the same JSON to user-owned account drafts. The API
uses a revision number so concurrent edits return a conflict instead of silently
overwriting one another.

Image files are kept in browser IndexedDB, keyed by draft and source, and are excluded
from server requests. A resumed draft restores its exact wizard step and all text
state. The browser can also restore source images for retries; cross-device resumes
restore the extracted text but not the image file. Generation failures leave the
draft intact. Cleanup occurs only after successful plan persistence, including a
successful retry of pending plan persistence.

---

### 4.10 Public vs Authenticated Mode

`LessonPlanner` is rendered as `<LessonPlanner isPublic={true}>` from
[`PublicLessonPlanner.jsx`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/pages/Public/LessonPlanner/PublicLessonPlanner.jsx)
for unauthenticated visitors.

| Behaviour | Auth Mode | Public Mode |
|---|---|---|
| Plan generation endpoint | `/lessons/generate-plan/` | `/lessons/public/generate-plan/` |
| Rate limiting | None | 5 requests / hour / IP |
| Plan persistence | PostgreSQL `GeneratedLessonPlan` | `localStorage` (keyed `publicLessonPlan_*`) |
| Draft persistence | User-owned `/lessons/drafts/` API plus local browser copy | Browser `localStorage` only |
| Usage metrics | Not applicable | Server-side metadata; unique browser IDs are counted among plan generators |
| Feedback | Not applicable | Optional one-tap rating with optional reason/comment |
| Plan listing source | `GET /lessons/plans/` | `localStorage` keys |
| Copilot access | ✅ Full | ❌ Blocked (toast prompt to sign in) |
| Inline editing | ✅ Full | ❌ No PATCH |
| Max saved plans | Unlimited | Browser storage limit |
| Delete plans | Not available (only author can) | ✅ Available (trash icon) |

Public usage records retain a random browser UUID, curriculum selection, request outcome,
response time, and whether the deterministic fallback was used. Generated document content
and teacher notes are not copied to these records. Public generation summaries and feedback
are available in Django admin; the summary respects the active list filters. Optional feedback
comments are limited to 1,000 characters and users are asked not to include personal information.
Unique-browser counts distinguish all generation attempts from browsers with a successful plan.
The admin summary separates first-time plan generations from regeneration requests so retries or
partial coverage updates are not mistaken for newly created plans.
The Django platform-admin dashboard displays a rolling 30-day summary and links directly to
feedback records; school administrators and the React school-admin dashboard do not receive
platform-wide anonymous metrics.
Usage and associated feedback should be purged after 12 months by scheduling
`python manage.py purge_public_plan_metrics` to run monthly in the deployment environment.

---

## 5. API Client Layer

| File | Purpose |
|---|---|
| [`src/api/staff/lessons.js`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/api/staff/lessons.js) | Authenticated API functions |
| [`src/api/public/lessons.js`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/api/public/lessons.js) | Unauthenticated public API functions |

**Coverage mode timeouts:** `exemplar_scope === 'all'` uses a 300 000 ms (5-minute) timeout;
all other requests use 150 000 ms (2.5 minutes). This is needed because coverage mode runs
one AI call per exemplar in sequence within one HTTP request budget.

---

## 6. Document Schemas

### 6.1 Lesson Plan Schema

(`doc_type: "lesson_plan"`)

```json
{
  "doc_type": "lesson_plan",
  "plan_id": 42,
  "_ai_generated": true,
  "_provider": "openai",
  "curriculum_metadata": {
    "subject": "Mathematics",
    "level": "Basic 5",
    "strand_code": "B5.1",
    "strand_name": "Number",
    "sub_strand_code": "B5.1.1",
    "sub_strand_name": "Counting, Representation and Cardinality",
    "content_standard_code": "B5.1.1.1",
    "content_standard_description": "...",
    "indicator_code": "B5.1.1.1.1",
    "indicator_description": "...",
    "core_competencies": ["Critical Thinking", "Communication"],
    "subject_specific_practices": ["..."],
    "exemplars": ["..."]
  },
  "lesson_overview": {
    "week": 3,
    "lesson_number": 1,
    "total_lessons": 2,
    "lesson_label": "Lesson 1 of 2",
    "session_count": 2,
    "duration": "60 mins",
    "topic": "Counting, Representation and Cardinality",
    "performance_indicators": ["Learner can..."],
    "teaching_learning_materials": ["Number line", "..."],
    "key_words": ["Place value", "..."]
  },
  "phases": {
    "phase_1_starter": {
      "duration": "10 mins",
      "teacher_activities": "...",
      "learner_activities": "..."
    },
    "phase_2_main_activities": [
      {
        "step": "Step 1",
        "title": "...",
        "duration": "25 mins",
        "teacher_activities": "...",
        "learner_activities": "...",
        "core_competencies_applied": ["..."]
      }
    ],
    "detailed_student_notes": {
      "title": "Board Note Title",
      "sections": [
        { "heading": "...", "kind": "steps|bullets|paragraph", "points": ["..."] }
      ]
    },
    "class_exercises": ["Exercise 1", "Exercise 2"],
    "phase_3_reflection": {
      "duration": "10 mins",
      "summary_plenary": "...",
      "formative_assessment_questions": ["Q1", "Q2"],
      "homework_or_project": ["Task 1"]
    },
    "pacing_status": "ok",
    "assessment_status": "ok"
  },
  "differentiation": {
    "remedial_support": "...",
    "extension_activities": "..."
  },
  "teaching_days": [
    {
      "day_number": 1,
      "title": "Day 1",
      "focus": "Introduce and explore the concept",
      "weekday": "Monday",
      "duration": "60 mins",
      "performance_indicators": ["Learner can..."],
      "teaching_learning_materials": ["Number line"],
      "phases": {
        "phase_1_starter": { "duration": "10 mins", "teacher_activities": "...", "learner_activities": "..." },
        "phase_2_main_activities": [{ "step": "Step 1", "title": "...", "duration": "40 mins", "teacher_activities": "...", "learner_activities": "..." }],
        "phase_3_reflection": { "duration": "10 mins", "summary_plenary": "...", "formative_assessment_questions": ["Q1", "Q2"] }
      }
    },
    {
      "day_number": 2,
      "title": "Day 2: Apply the concept",
      "focus": "Practise and apply the concept",
      "weekday": "",
      "duration": "60 mins",
      "performance_indicators": ["Learner can apply the concept..."],
      "teaching_learning_materials": ["Number line", "Counters"],
      "phases": {
        "phase_1_starter": { "duration": "10 mins", "teacher_activities": "...", "learner_activities": "..." },
        "phase_2_main_activities": [{ "step": "Step 1", "title": "...", "duration": "40 mins", "teacher_activities": "...", "learner_activities": "..." }],
        "phase_3_reflection": { "duration": "10 mins", "summary_plenary": "...", "formative_assessment_questions": ["Q1", "Q2"] }
      }
    }
  ],
  "study_notes": { "...": "learner-facing notes — see schema below" },
  "edits": {},
  "class_size": 35,
  "created_on": "2026-10-10T14:00:00Z"
}
```

### 6.2 Learner Notes Schema

(`doc_type: "learner_notes"`)

```json
{
  "doc_type": "learner_notes",
  "plan_id": 43,
  "curriculum_metadata": { "...": "same as lesson plan" },
  "study_notes": {
    "topic": "Counting, Representation and Cardinality",
    "week": 3,
    "introduction": "In this topic, you will learn...",
    "sections": [
      {
        "heading": "What is Place Value?",
        "points": ["Each digit in a number has a place value.", "..."]
      }
    ],
    "key_words": [
      { "term": "Place Value", "meaning": "The value of a digit based on its position" }
    ],
    "examples": ["The number 345 has 3 hundreds, 4 tens, 5 ones."],
    "summary": "In this topic you learned...",
    "review_questions": ["What is the place value of 4 in 345?", "..."]
  }
}
```

---

## 7. Multi-Tenancy & Security

- `GeneratedLessonPlan` extends `TenantAwareModel`: every plan is **school-owned**
- The tenant manager automatically filters plans to the authenticated user's school
- A plan from school A is a 404 to school B — not a 403 (does not reveal existence)
- Only the **original author** can PATCH a plan (`teacher_id == request.user.id`)
- `teacher` is `SET_NULL` so deleting a user account does not cascade-delete teaching records
- The public endpoint is `AllowAny` but `persist = False` — anonymous plans never touch the DB
- AI-generated `curriculum_metadata` is **overwritten** server-side with the authoritative DB values before persistence, regardless of what the model emitted

---

## 8. Curriculum JSON Files

All 31 curriculum JSON files must be **valid JSON** and follow the schema described in §3.2.

To validate all files:
```bash
python -c "
import json, os, glob
base = 'Website_Portal/lessons/data/curriculum'
for f in glob.glob(os.path.join(base, '**', '*.json'), recursive=True):
    try:
        json.load(open(f, encoding='utf-8'))
        print('OK', f)
    except json.JSONDecodeError as e:
        print('ERROR', f, e)
"
```

To seed the database from the JSON files:
```bash
python manage.py seed_curriculum --auto
```

The planner catalog and tree intentionally omit Creche and Nursery levels. Curriculum
indicators also preserve the optional `nb_alerts` and `projects` fields when seeded;
empty indicator lists are valid and render as empty content-standard groups. Validate
curriculum JSON hierarchy before seeding: every indicator belongs under a content
standard, and malformed nested `indicators` objects should be corrected at the source
rather than compensated for in the selector.

---

## 9. Known Constraints & Edge Cases

| Issue | Details |
|---|---|
| **Ambiguous indicator codes** | The same code (e.g. `B5.1.1.1.1`) can exist in both Science and Mathematics at the same level. Always send `subject` + `level` to avoid 400 `Ambiguous indicator code` errors. |
| **Early-years catalog scope** | Creche and Nursery are intentionally excluded from the planner catalog/tree for now. |
| **Weekly plan boundaries** | Up to 8 indicators from one subject, level, and sub-strand; teacher-selected lesson count is 1–5. Learner Notes remains single-indicator and is rejected in weekly-plan mode. |
| **Curriculum source corrections** | English Basic 4 `B4.4.11.2` is a content standard with indicator `B4.4.11.2.1`; the inspected Basic 6 `B6.4.15` letter-writing subtree has populated indicators. |
| **Coverage mode: AI summarisation failure** | Even with explicit instructions, the AI sometimes collapses all exemplars into one summarised lesson instead of producing separate lessons per exemplar. The guard (`_coverage_lesson_is_complete`) detects and rejects these. The affected days are rebuilt from the NaCCA taxonomy and listed in `exemplars_pending`. Use the per-day Regenerate buttons to get a proper AI lesson for the failed days. |
| **Coverage mode: scope is per-indicator, not per-content-standard** | Coverage mode covers the exemplars of **one selected indicator only**. It does not generate one lesson per indicator within a content standard. If a content standard has multiple indicators, each indicator requires a separate generation request. |
| **Coverage mode timeout** | All exemplar calls share one 90-second wall-clock budget. Indicators with many exemplars (> 5) will almost always have some `exemplars_pending`. |
| **Public rate limit** | Public generation starts (including weekly outlines) are limited to 5/hour/IP. Follow-up weekly steps have a separate 40/hour/IP limit so a five-lesson plan can complete without treating each step as a new generation. |
| **Pacing mismatch** | The AI sometimes emits durations that don't sum correctly. The guard surfaces this as `pacing_status: 'mismatch'` on the payload — visible in the printed document. |
| **Learner notes for KG/Lower Primary** | Notes mode is `oral` for Basic 1–3; the board note and study notes sections are teacher-delivered, not copied into exercise books. |
| **Edit auth scope** | Only the original author can edit. A school that wants head-teacher corrections must widen the `_may_edit` check to `plan.school_id == user.school_id`. |
| **`_week_number_defaulted`** | Set to `true` when `week_number` was not supplied. The printed sheet shows the correct week only if the teacher provides it. |
| **Board note ≠ Study notes** | `phases.detailed_student_notes` (board note) and `study_notes` (revision notes) are two different fields in a lesson plan. See §3.10 for a full breakdown. |

---

### 9.1 Weekly Lesson Plan Flow Audit

**Consolidated from LEARNER_PLAN_AUDIT.md** — This section captures teacher UX findings for the lesson planner setup flow.

#### Logical Flow (Teacher Perspective)

1. Teacher opens **Staff > Lesson Planner**
2. Teacher selects **subject** and **level**
3. Teacher selects **strand** and **sub-strand**
4. System pre-selects all indicators in the chosen sub-strand (for weekly mode)
5. Teacher reviews selected indicators (can unselect; max 8 for weekly)
6. Teacher chooses **document type**: "Weekly Lesson Plan" or "Learner Notes"
7. Teacher sets **pacing**: duration per lesson, week number, class size
8. Teacher clicks **"Generate [Document Type]"**
9. Backend creates outline (1–5 lessons for weekly mode)
10. Frontend generates each lesson in serial, storing completions in `sessionStorage` (resumable)
11. If phase missing, frontend shows retry option (phase-level, not full lesson retry)
12. Backend finalizes (no new AI call) and validates: lesson count, phase completeness, indicator coverage
13. Teacher receives one weekly document with schedule table, lesson sections, board notes, exercises, assessments

#### Weekly Plan Artifact Capability

| Scenario | Supported? | Notes |
|---|---|---|
| **One weekly lesson plan for teacher** | ✅ YES | Selecting 1–8 indicators, keeping `doc_type: lesson_plan` (default) produces one multi-lesson document with teaching days. |
| **One weekly learner-notes handout** | ❌ NO | Learner notes are single-indicator only; a teacher expecting one weekly learner-facing document must generate notes repeatedly. |
| **Timetable-shaped planning** | ⚠️ PARTIAL | Teacher can assign weekday names after generation, but system does not ask for actual timetable (class stream, term, school periods, double periods, number of periods before generation). AI decides lesson count, not teacher's real weekly schedule. |

#### Teacher UX Friction Points

**High Friction:**
- **CTA says "Generate Learner Plan" for all modes** — Low-confidence teacher may expect learner notes even when generating weekly lesson plans
- **Document type chosen late** — Teacher selects indicators before understanding whether output will be lessons or notes
- **System auto-selects all indicators in sub-strand** — New teacher may not know they can deselect; may hit 8-indicator cap or generate too broad a week
- **Weekly generation is multi-step** — Outline + per-lesson generation + phase retry + finalization feels fragile to first-time user
- **Naming: "learner plan", "lesson plan", "learner notes", "coverage plan"** — Terms are inconsistent across UI; mental model is muddy

**Medium Friction:**
- **Weekday assignment is after generation** — Teacher naturally plans from Monday/Tuesday; here they generate first, then fit lessons into days
- **AI chooses number of lessons** — Useful, but teachers know their timetable (1/2/3/4/5 periods/week)
- **No term or class stream in setup** — Exported document requires manual cleanup before staff-room sharing
- **Public mode edits are not persistent** — Public visitors can generate and export, but server-side edits are disabled
- **Learner notes are not weekly** — Contradicts the implied "one document for the week" promise

#### Recommended UX Flow (Future)

1. **Choose document type first** (not last): "Weekly Lesson Plan" or "Learner Notes"
2. **Choose subject, level, week**
3. **Choose real teaching days or number of periods** before generating
4. **Choose curriculum indicators** for that week (pre-filter sub-strand to what will be taught)
5. **Generate** with clear progress and resumability language
6. **Review one document**, optionally assign weekdays if not supplied
7. **Export** to Word/PDF with term and class stream pre-filled

#### Current Naming Standard (Phase 1)

Standardized around **three distinct artifacts:**
- **"Weekly Lesson Plan"** — Multi-indicator, multi-lesson, teacher-facing (default; `doc_type: lesson_plan`, `weekly_plan: true`)
- **"Learner Notes"** — Single-indicator revision material for students (learner-facing; `doc_type: learner_notes`)
- **"One-Indicator Coverage Plan"** — Special mode covering all exemplars of one indicator as separate lessons (future enhancement; `coverage_mode: true`)
