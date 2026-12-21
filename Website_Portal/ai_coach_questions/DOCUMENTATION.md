# Genesis OS — Question Generator Module Documentation

> **Scope:** `Website_Portal/ai_coach_questions/` (backend Django app) and future React frontend for assessment/tutoring

---

## Table of Contents

1. [Overview](#1-overview)
2. [Data Models](#2-data-models)
3. [API Endpoints](#3-api-endpoints)
4. [Question Generation Pipeline](#4-question-generation-pipeline)
5. [Bloom's Taxonomy Mapping](#5-blooms-taxonomy-mapping)
6. [Configuration Guide](#6-configuration-guide)
7. [Quality Metrics & Approval](#7-quality-metrics--approval)
8. [Known Constraints & Edge Cases](#8-known-constraints--edge-cases)

---

## 1. Overview

The **Question Generator** module is Genesis OS's AI-powered assessment tool for Ghanaian schools. It enables teachers to generate **WAEC-standard objective questions** grounded in the **NaCCA curriculum**, aligned with **Bloom's taxonomy levels 3–6** (Apply through Create).

### Key Capabilities

| Capability | Description |
|---|---|
| **Curriculum-Linked Generation** | Every question tests a specific NaCCA indicator |
| **Question Type Support** | Multiple Choice (4 options), True/False, Matching, Fill-in-the-Blank |
| **Bloom's Taxonomy** | Levels 3–6 (no recall/recognition); critical thinking focus |
| **Quality Scoring** | Automatic quality assessment (0–100) based on structure, content, wording, and subject alignment |
| **Approval Workflow** | Pending → Approved / Approved with Warnings / Needs Refinement / Rejected |
| **Editing & Versioning** | Teachers can refine generated questions; original preserved for audit trail |
| **Public Mode** | Unauthenticated question generation (rate-limited, anonymous feedback tracked) |
| **Tutoring Integration** | Optional interactive tutoring mode (explain answer, speech input, transcription) |
| **Analytics & Logging** | Usage tracking, response timing, difficulty calibration over time |

---

## 2. Data Models

Defined in [`ai_coach_questions/models.py`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System/Website_Portal/ai_coach_questions/models.py).

### `QuestionGeneratorConfig`

Configuration template for generating a batch of questions linked to one curriculum indicator.

| Field | Type | Purpose |
|---|---|---|
| `id` | `UUIDField` | Primary key (auto) |
| `indicator` | `FK → CurriculumIndicator` | The curriculum indicator questions will test |
| `name` | `CharField` | User-friendly name (e.g., "B5.1 Basic Skills Check") |
| `difficulty_level` | `CharField` | `foundation` / `core` / `extended`; aligns with curriculum level |
| `question_type` | `CharField` | `MC` (Multiple Choice) / `TF` (True/False) / `Matching` / `FillBlank` |
| `quantity` | `PositiveIntegerField` | Number of questions to generate (1–40) |
| `bloom_level` | `PositiveIntegerField` | Minimum Bloom's level: 3 (Apply), 4 (Analyze), 5 (Evaluate), 6 (Create) |
| `created_by` | `FK → User` | Teacher who created this config |
| `created_at` | `DateTimeField` | Timestamp (indexed) |
| `updated_at` | `DateTimeField` | Last modification time |

**Key Constraint:** Questions are **system-wide** (not school-scoped), but configurations are **user-scoped** (created by one teacher). Multiple teachers can use the same generated question pool.

**Method:** `get_context_for_ai()` — Returns a serialized dictionary of parameters for the AI service.

### `GeneratedQuestion`

A WAEC-standard objective question produced by AI, linked to a curriculum indicator and config.

| Field | Type | Purpose |
|---|---|---|
| `id` | `UUIDField` | Primary key (auto) |
| `config` | `FK → QuestionGeneratorConfig` | The config that generated this question |
| `indicator` | `FK → CurriculumIndicator` | The indicator this question tests |
| `question_text` | `TextField` | The stem/prompt of the question |
| `options` | `JSONField` | `{"A": "text", "B": "text", "C": "text", "D": "text"}` |
| `correct_answer` | `CharField` | The correct option: `A`, `B`, `C`, `D`, `T` (True), or `F` (False) |
| `explanation` | `TextField` | Why the answer is correct (teacher feedback) |
| `bloom_level` | `PositiveIntegerField` | Bloom's level this question tests (3–6) |
| `critical_thinking_score` | `DecimalField` | 0–100: How well does this test critical thinking? |
| `quality_score` | `DecimalField` | 0–100: Composite quality (structure + content + wording + Bloom + subject alignment) |
| `approval_status` | `CharField` | `pending` / `approved` / `approved_with_warnings` / `needs_refinement` / `rejected` |
| `original_version` | `FK → self` | If edited, links to original; enables version history |
| `edited_by` | `FK → User (nullable)` | Teacher who edited this question |
| `edited_at` | `DateTimeField (nullable)` | When this version was edited |
| `edit_reason` | `TextField` | Why this question was edited |
| `usage_count` | `PositiveIntegerField` | Times this question was used in assessments |
| `is_archived` | `BooleanField` | Soft-delete flag (questions never hard-deleted) |
| `created_at` | `DateTimeField` | Timestamp (indexed) |
| `updated_at` | `DateTimeField` | Last modification |

**Key Design:**
- Questions are **immutable after AI generation** (edits create new versions)
- Original always preserved for audit/revert
- System records who approved, edited, and when
- `usage_count` calibrates difficulty over time

### `QuestionEditHistory`

Audit trail for all edits to generated questions.

| Field | Type | Purpose |
|---|---|---|
| `question` | `FK → GeneratedQuestion` | The edited question |
| `edited_by` | `FK → User` | Teacher who made the edit |
| `before_text` | `TextField` | Question text before edit |
| `after_text` | `TextField` | Question text after edit |
| `change_type` | `CharField` | `stem_edit` / `option_edit` / `answer_change` / `explanation_edit` |
| `created_at` | `DateTimeField` | When this edit was made |

### `QuestionUsageLog`

Tracks when and how students encounter questions.

| Field | Type | Purpose |
|---|---|---|
| `question` | `FK → GeneratedQuestion` | The question taken |
| `assessment` | `FK (nullable)` | The assessment/quiz this question was used in (future integration) |
| `student_response` | `CharField` | The option student selected |
| `is_correct` | `BooleanField` | Whether response matches correct answer |
| `time_taken_seconds` | `PositiveIntegerField` | Seconds student spent on this question |
| `difficulty_perception` | `CharField` | Optional: `too_easy` / `just_right` / `too_hard` |
| `created_at` | `DateTimeField` | When question was answered (indexed) |

**Analysis:** Over time, usage logs enable:
- Difficulty calibration (if 95% get it right, it's too easy)
- Bloom's level validation (measure whether Apply vs Create questions behave differently)
- Fairness checks (do different student cohorts perform similarly?)

### `RateLimitTracker` and `SystemRateLimitTracker`

Fine-grained rate limiting per user and system-wide.

| Field | Type | Purpose |
|---|---|---|
| `user` | `FK → User (nullable)` | Null = anonymous; non-null = authenticated teacher |
| `visitor_id` | `UUIDField` | For anonymous tracking (privacy-safe) |
| `request_count` | `PositiveIntegerField` | Current request count in window |
| `window_start` | `DateTimeField` | When this window started |
| `is_throttled` | `BooleanField` | Whether this user/visitor is currently throttled |

**Thresholds:**
- Authenticated teachers: 100 requests per hour
- Anonymous visitors: 20 requests per hour
- System-wide: 1000 requests per hour (burst limit)

### `PublicQuestionGeneration`

Metadata for unauthenticated public question-generation requests.

| Field | Type | Purpose |
|---|---|---|
| `visitor_id` | `UUIDField` | Anonymous browser session identifier |
| `status` | `CharField` | `pending` / `succeeded` / `failed` |
| `indicator_code` | `CharField` | The NaCCA indicator questions test |
| `question_type` | `CharField` | The type of question generated (`MC`, `TF`, etc.) |
| `bloom_level` | `PositiveIntegerField` | Bloom's level of questions |
| `quantity` | `PositiveIntegerField` | Number of questions requested |
| `duration_ms` | `PositiveIntegerField` | Time AI took to generate (ms) |
| `http_status` | `PositiveSmallIntegerField` | HTTP response code |
| `created_at` | `DateTimeField` | Request timestamp (indexed) |
| `ip_address_hash` | `CharField` | Hashed IP for rate-limiting (privacy-safe) |

**Important:** Stores **metadata only**; actual questions are user-visible but not persisted for anonymous users.

### `PublicQuestionFeedback`

Anonymous feedback on publicly generated questions.

| Field | Type | Purpose |
|---|---|---|
| `generation` | `FK → PublicQuestionGeneration` | Link to the generation request |
| `rating` | `IntegerField` | 1–5 star rating |
| `comment` | `TextField` | Optional feedback (max 500 chars) |
| `helpful_aspects` | `JSONField` | List of tags user found helpful (e.g., ["clear", "realistic", "challenging"]) |
| `improvement_suggestions` | `JSONField` | List of suggestion tags (e.g., ["simpler_language", "more_options", "explain_better"]) |
| `created_at` | `DateTimeField` | When feedback was submitted |

---

## 3. API Endpoints

All routes under `/api/ai_coach_questions/` (declared in [`ai_coach_questions/urls.py`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System/Website_Portal/ai_coach_questions/urls.py)).

### Public Endpoints (Unauthenticated, Rate-Limited)

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/ai_coach_questions/public/generate/` | Generate questions for one indicator (anonymous) |
| `POST` | `/api/ai_coach_questions/public/tutor/` | Interactive tutoring mode (explain answer, hints) |
| `POST` | `/api/ai_coach_questions/public/tutor/transcribe/` | Transcribe student speech response |
| `POST` | `/api/ai_coach_questions/public/tutor/speech/` | Generate speech output for question (text-to-speech) |
| `GET` | `/api/ai_coach_questions/public/events/` | Fetch recent question-generation events (analytics) |
| `GET` | `/api/ai_coach_questions/public/timings/` | Fetch timing statistics (difficulty calibration) |
| `POST` | `/api/ai_coach_questions/public/feedback/` | Submit anonymous feedback on generated questions |
| `GET` | `/api/ai_coach_questions/public/recent/` | Fetch recently generated questions |

### Authenticated Endpoints (Teachers)

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/ai_coach_questions/configs/` | List this teacher's question-generator configurations |
| `POST` | `/api/ai_coach_questions/configs/` | Create a new question-generator config |
| `GET` | `/api/ai_coach_questions/configs/<id>/` | Retrieve one config with details |
| `PATCH` | `/api/ai_coach_questions/configs/<id>/` | Update a config (name, difficulty, Bloom level, etc.) |
| `DELETE` | `/api/ai_coach_questions/configs/<id>/` | Soft-delete a config (hides from UI) |
| `POST` | `/api/ai_coach_questions/configs/<id>/generate/` | Generate questions using this config |
| `GET` | `/api/ai_coach_questions/questions/` | List questions generated by this teacher |
| `GET` | `/api/ai_coach_questions/questions/<id>/` | Retrieve one question (view full content + options) |
| `PATCH` | `/api/ai_coach_questions/questions/<id>/` | Edit a question (stem, options, explanation) |
| `POST` | `/api/ai_coach_questions/questions/<id>/approve/` | Approve a question (admin/coordinator only) |
| `POST` | `/api/ai_coach_questions/questions/<id>/reject/` | Reject a question with reason |
| `GET` | `/api/ai_coach_questions/questions/<id>/history/` | Fetch edit history for a question |
| `GET` | `/api/ai_coach_questions/analytics/` | View usage analytics for this teacher's questions |

### Admin Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/ai_coach_questions/admin/approval-queue/` | Questions awaiting review (Coordinator/Admin) |
| `POST` | `/api/ai_coach_questions/admin/bulk-approve/` | Approve multiple questions at once |
| `GET` | `/api/ai_coach_questions/admin/quality-report/` | Quality metric report (all questions) |

---

### `/api/ai_coach_questions/public/generate/` — Request Body

**Generate a batch of objective questions for a specific curriculum indicator (unauthenticated).**

```json
{
  "indicator_code": "B5.1.1.1.1",
  "question_type": "MC",
  "quantity": 5,
  "difficulty_level": "core",
  "bloom_level": 3,
  "language": "english",
  "context": "Optional teacher notes for question personalization"
}
```

**Response (200 OK):**
```json
{
  "generation_id": "uuid-...",
  "status": "succeeded",
  "questions": [
    {
      "id": "uuid-...",
      "question_text": "Which of the following represents 50% of 80?",
      "options": {
        "A": "30",
        "B": "40",
        "C": "50",
        "D": "60"
      },
      "correct_answer": "B",
      "bloom_level": 3,
      "quality_score": 92,
      "approval_status": "approved"
    },
    // ... 4 more questions
  ],
  "generation_duration_ms": 3200,
  "visitor_feedback_url": "api/ai_coach_questions/public/feedback/?generation_id=..."
}
```

**Rate Limiting:**
- Anonymous: 20 requests/hour per visitor
- Authenticated: 100 requests/hour per teacher
- System-wide: 1000 requests/hour

**Error Responses:**
- `400 Bad Request`: Invalid `indicator_code`, `bloom_level` out of range (3–6), `quantity` > 40
- `429 Too Many Requests`: Rate limit exceeded
- `500 Server Error`: AI service failure (see `status` and `error_detail`)

### `/api/ai_coach_questions/public/feedback/` — Request Body

**Submit optional feedback on publicly generated questions.**

```json
{
  "generation_id": "uuid-...",
  "rating": 4,
  "comment": "Questions were realistic and well-worded.",
  "helpful_aspects": ["clear", "relevant_to_curriculum"],
  "improvement_suggestions": ["more_options_for_matching", "simpler_language_for_foundation"]
}
```

**Response (201 Created):**
```json
{
  "id": "uuid-...",
  "generation_id": "uuid-...",
  "rating": 4,
  "created_at": "2026-12-14T07:03:33Z"
}
```

---

## 4. Question Generation Pipeline

### Request Flow

```
1. User submits config (indicator, type, quantity, Bloom level)
         ↓
2. Backend validates: indicator exists, Bloom level ∈ [3, 6], quantity ∈ [1, 40]
         ↓
3. Rate limit check (per visitor or user)
         ↓
4. Serialize config → AI service (OpenAI GPT-4 or fallback)
         ↓
5. AI returns: question_text, options, correct_answer, explanation, bloom_level
         ↓
6. Quality scoring (structure, content, wording, subject alignment)
         ↓
7. Approval status assignment (based on quality_score)
         ↓
8. Store in database (GeneratedQuestion)
         ↓
9. Record usage (PublicQuestionGeneration or via config)
         ↓
10. Return to user (browser/mobile stores in localStorage)
```

### AI Service Integration

**Location:** `ai_coach_questions/ai_service.py`

**Service Class:** `QuestionAIService`

**Key Methods:**
- `generate_questions(config, quantity, language='english')` → List[dict]
- `validate_question_set(questions)` → validation_report
- `compute_quality_score(question)` → float (0–100)

**Fallback Behavior:**
If AI times out or quota exhausted, system returns:
- Pre-generated template questions (deterministic, no personalization)
- Quality score: 60 (baseline)
- Approval status: `needs_refinement`
- User is informed: "Using template questions; personalization unavailable"

### Quality Scoring Algorithm

**Inputs:**
- `question_text` length and complexity
- Number of plausible distractors (option analysis)
- Subject alignment (curriculum match)
- Bloom's level vs. actual question difficulty

**Scoring Factors:**
- Structure (20%): Are options parallel? Is stem clear?
- Content (30%): Does it test the stated indicator? Is it factually correct?
- Wording (20%): Grammar, clarity, Ghanaian context, appropriate length
- Bloom's Taxonomy (20%): Does question-type align with stated level?
- Subject Alignment (10%): Does it fit GES pedagogy for this subject?

**Approval Logic:**
- Quality ≥ 85 → `approved`
- Quality ∈ [70, 85) → `approved_with_warnings`
- Quality ∈ [50, 70) → `needs_refinement`
- Quality < 50 → `rejected`

---

## 5. Bloom's Taxonomy Mapping

### Level 3: Apply

**Definition:** Use information in a new situation

**Example Question (Mathematics, B5.1 — Number Operations):**
> "If you have 24 oranges and want to share them equally among 6 friends, how many oranges does each friend get?"

**Question Type:** Multiple Choice or Fill-in-the-Blank  
**Key Words in Stem:** "solve", "calculate", "apply", "use", "show how"  
**Distractors:** Common procedural errors

### Level 4: Analyze

**Definition:** Break information into component parts; examine relationships

**Example Question (English Language, B5.4.2 — Reading Comprehension):**
> "Read the passage. Why did the character decide to go to the market? Choose the BEST answer."

**Question Type:** Multiple Choice  
**Key Words in Stem:** "why", "how", "what is the relationship", "compare", "contrast"  
**Distractors:** Plausible but incorrect interpretations

### Level 5: Evaluate

**Definition:** Justify a decision or choice; appraise based on criteria

**Example Question (Science, B5.2.1 — Materials):**
> "Which of these materials would be BEST for making a water container that must not rust? Explain your reasoning."

**Question Type:** Multiple Choice with explanation or Fill-in-the-Blank  
**Key Words in Stem:** "judge", "evaluate", "best", "most appropriate", "defend"  
**Distractors:** Reasonable alternatives with trade-offs

### Level 6: Create

**Definition:** Put elements together to form something new; design

**Example Question (Creative Arts, B6.1 — Visual Arts):**
> "Design a poster that communicates the importance of environmental protection to other students. What colors, images, and words would you use? Why?"

**Question Type:** Matching or Extended (open-ended)  
**Key Words in Stem:** "design", "create", "invent", "compose", "plan"  
**Assessment:** May require teacher scoring (not fully objective)

---

## 6. Configuration Guide

### Environment Variables

```bash
# AI Service
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4-turbo-preview  # or gpt-3.5-turbo for cost-saving fallback
AI_REQUEST_TIMEOUT_SEC=50

# Rate Limiting
QUESTION_GEN_ANON_RATE_LIMIT=20/hour
QUESTION_GEN_AUTH_RATE_LIMIT=100/hour
QUESTION_GEN_SYSTEM_RATE_LIMIT=1000/hour

# Quality Thresholds
QUESTION_MIN_QUALITY_APPROVED=85
QUESTION_MIN_QUALITY_WARNING=70
QUESTION_MIN_QUALITY_REFINEMENT=50
```

### Django Settings

```python
# settings.py
INSTALLED_APPS = [
    # ...
    'ai_coach_questions',
]

# Rate limiting configuration
REST_FRAMEWORK = {
    'DEFAULT_THROTTLE_CLASSES': [
        'ai_coach_questions.throttles.QuestionAnonThrottle',
        'ai_coach_questions.throttles.QuestionUserThrottle',
        'ai_coach_questions.throttles.QuestionSystemThrottle',
    ]
}

# AI Service
AI_SERVICE_TIMEOUT = 50  # seconds
AI_FALLBACK_POOL_SIZE = 100  # pre-generated template questions
```

### Management Commands

```bash
# Seed template questions (fallback pool)
python manage.py seed_question_templates --subject=mathematics --level=basic5

# Recompute quality scores (if algorithm changes)
python manage.py recompute_question_quality --indicator=B5.1.1.1.1

# Generate sample configs for teachers
python manage.py create_demo_question_configs --school=demo_school

# Archive old questions (soft-delete)
python manage.py archive_old_questions --before=2026-06-01
```

---

## 7. Quality Metrics & Approval

### Teacher Workflow

**For Authenticated Teachers:**

1. **Create Config**
   - Select indicator
   - Choose question type, difficulty, Bloom level
   - Set quantity (1–40)
   - Save config

2. **Generate Questions**
   - System fetches 5–40 questions from AI
   - Displays with quality score and approval status
   - Shows explanation for each

3. **Review & Edit**
   - Teacher can edit any question (creates new version)
   - Original preserved in `original_version` FK
   - Edit reason tracked
   - Approval status updates on edit

4. **Approve for Classroom Use**
   - Coordinator or admin reviews pending questions
   - Can approve, approve-with-warnings, or reject
   - Rejection reason recorded
   - Approved questions become visible to other teachers

### Coordinator/Admin Workflow

**Approval Queue:**
```
GET /api/ai_coach_questions/admin/approval-queue/?sort=-created_at&limit=50
```

**Response:**
```json
{
  "count": 237,
  "pending": [
    {
      "id": "uuid-...",
      "question_text": "...",
      "quality_score": 78,
      "bloom_level": 4,
      "created_by": "teacher_name",
      "created_at": "2026-12-14T07:00:00Z",
      "approval_recommendation": "approved_with_warnings"
    },
    // ... more
  ]
}
```

**Bulk Approve:**
```
POST /api/ai_coach_questions/admin/bulk-approve/
{
  "question_ids": ["uuid-1", "uuid-2", "uuid-3"],
  "approval_status": "approved",
  "review_notes": "Reviewed for subject alignment"
}
```

### Quality Report

**Admin View:**
```
GET /api/ai_coach_questions/admin/quality-report/?subject=mathematics&timespan=30d
```

**Metrics:**
- Average quality score by subject
- Approval distribution (approved vs. rejected)
- Mean generation time
- Teacher performance (questions they've edited/rejected)
- Trending difficulty (questions getting used less often = too hard?)

---

## 8. Known Constraints & Edge Cases

### Constraint 1: Question Type & Options Consistency

**Rule:** `question_type` must match the number and format of options.

| Type | Constraint |
|---|---|
| `MC` | Exactly 4 options (`A`, `B`, `C`, `D`) |
| `TF` | Exactly 2 options (`True`, `False`) |
| `Matching` | 2–8 pairs; options can be text or images |
| `FillBlank` | 1 blank in stem; correct answer is a phrase (not options-based) |

**Validation:** Backend enforces via model `clean()` method.

### Constraint 2: Bloom's Level vs. Question Type

**Recommended Mapping:**

| Bloom | Best Types |
|---|---|
| Level 3 (Apply) | MC, Fill-Blank |
| Level 4 (Analyze) | MC, Matching |
| Level 5 (Evaluate) | MC with explanation, Matching with reasoning |
| Level 6 (Create) | Fill-Blank, Extended response (not fully objective) |

**Note:** Level 6 (Create) is challenging to assess with purely objective formats.

### Constraint 3: Curriculum Alignment

**Rule:** Every question must reference an **existing curriculum indicator** (CurriculumIndicator in database).

If indicator is not found during validation:
- Request is rejected with `400 Bad Request`
- Error message: `"Indicator B5.1.1.1.1 not found in curriculum"`

**Seeding:** Curriculum indicators are seeded via `lessons/management/commands/seed_curriculum.py`.

### Constraint 4: Edit Immutability

**Rule:** Once a question is approved and in use, edits create a new version; the original is never overwritten.

**Scenario:**
1. AI generates question Q1 → quality_score=82 → approved
2. Teacher edits Q1 (changes one option)
3. System creates Q1_edited (copy with edited_by, edited_at, original_version=Q1)
4. Original Q1 is preserved; Q1_edited enters approval queue again
5. If Q1_edited is rejected, teacher can revert to Q1

### Constraint 5: Rate Limiting & Quota

**Per-User Limits:**
- Authenticated teacher: 100 requests/hour
- Anonymous visitor: 20 requests/hour

**System-Wide Limit:**
- 1000 requests/hour (burst protection)

**Rate Limit Window:**
- Sliding window (not fixed hourly bucket)
- Tracked via `RateLimitTracker` model

**Throttle Reset:**
- Automatic when window slides (1-hour window)
- No manual reset available

### Constraint 6: AI Service Timeout

**Timeout:** 50 seconds per request

**Failure Modes:**
1. **Partial response:** Backend got some questions; uses them + fills gap with templates
2. **Timeout:** No response within 50 seconds; system returns templates
3. **API Error (4xx/5xx):** Logged; templates returned

**User Communication:**
- If quality < 70, UI displays: "⚠️ Using template questions (personalization unavailable)"
- Teacher can retry (resubmit same config)

### Constraint 7: Ghanaian Context & Language

**Default Language:** English

**Future Support:** Twi, Ewe, Ga (Phase 2)

**Localization:**
- Question text must include Ghana-relevant examples (marketplace, community, etc.)
- Avoid foreign context unless curriculum-specified
- Currency: GHS (Ghana Cedis)
- Units: Metric (not imperial, unless specifically curriculum-required)

---

## Integration with Lesson Plans

### How Questions Link to Lesson Plans

**Current Status:** Integration in progress (Phase 1)

**Planned Workflow (Lesson Plan Canvas):**
1. Teacher generates lesson plan (via `lessons/` app)
2. At **Assessment Phase**, teacher can optionally embed questions
3. Teacher clicks "Add Assessment Questions"
4. Modal opens: `/pages/Staff/LessonPlanner/AssessmentQuestionSelector.jsx`
5. Teacher selects previously generated questions or generates new ones
6. Questions are embedded in plan PDF/Word export
7. Teacher can print + use in classroom

---

## Troubleshooting

### "Indicator not found" Error

**Problem:** User selects indicator B5.1.1.1.1, but backend rejects it.

**Check:**
1. Curriculum seeded? `python manage.py seed_curriculum --auto`
2. Indicator code matches exactly (case-sensitive)
3. Subject and level are supported (see `lessons/data/curriculum/`)

### "Rate limit exceeded" Error

**Problem:** User trying to generate but gets 429.

**Check:**
1. User role (teacher vs. anon)?
2. How many requests in last hour?
3. System-wide quota (may be under heavy load)?

**Reset:** Delete old `RateLimitTracker` entries or wait for window to slide.

### Low Quality Scores

**Problem:** Generated questions consistently score < 70.

**Possible Causes:**
1. Bloom level too high (Level 6 often scores lower)
2. Question type mismatch (e.g., Matching used for factual recall)
3. AI model degradation (check API key, model version)
4. Curriculum not matching subject pedagogy

**Fix:**
1. Try a different Bloom level (3 or 4 for more reliable quality)
2. Use Multiple Choice for foundation level
3. Update API key or model version
4. Check curriculum JSON files for subject-specific pedagogy

---

## Related Documentation

- **Lesson Planner:** `Website_Portal/lessons/DOCUMENTATION.md`
- **Curriculum Models:** `Website_Portal/lessons/models.py` (CurriculumIndicator, etc.)
- **AI Service:** `Website_Portal/ai_coach_questions/ai_service.py`
- **API Tests:** `Website_Portal/ai_coach_questions/tests/`

---

**Last Updated:** December 14, 2024  
**Version:** 1.0  
**Status:** Ready for Phase 1 Development

---

## 9. Maths Checker & Answer Challenge (Safeguards A & B)

### Code-Based Maths Checker (`ai_coach_questions/math_checker.py`)
- Evaluates pure arithmetic expressions using Python's `ast` and `fractions.Fraction` (no `eval()` and no external dependencies).
- Handles `+`, `−`, `×`, `÷`, brackets, powers, decimals, fractions, mixed numbers (`2 1/2`), and percentages (`15% of 240`). Anything ambiguous returns `not_checkable`.
- Runs inside `PublicQuestionGenerationView` for Mathematics subjects: auto-corrects mismatched keys when a single option matches, drops questions matching zero or multiple options, and logs `math_verified`, `math_corrected`, and `math_dropped` on `PublicQuestionGeneration`.
- Runs first during Challenge AI requests so checkable arithmetic is verified deterministically without an AI call.

### Answer Challenge (`POST public/challenge/`)
- Anonymous, throttled (`public_question_challenge`, default `10/hour`), feature-flagged via `ANSWER_CHALLENGE_ENABLED`.
- For non-checkable maths and all non-maths questions, calls `AIService.generate_grounded_json()` (Gemini-only with `tools: [{"google_search": {}}]`).
- Citations come strictly from Gemini `groundingMetadata.groundingChunks`; model-written URLs are stripped and unlinked evidence points are dropped. Missing sources force `verdict = "inconclusive"`.
- Results are cached for 24 hours and audited in `PublicAnswerChallenge` (hashed question only — no question text stored).
- Follow-up endpoint `POST public/challenge/<id>/response/` records `learner_accepted`; continued disagreement also files a `PublicQuestionFeedback(helpful=False, reason='accuracy')` row.

