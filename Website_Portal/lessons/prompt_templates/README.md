# Lesson generation prompt catalog

This catalog describes every editable prompt template alongside this file.
Each entry says where the template is used and why the application needs it.

The templates contain wording sent to the AI. Python supplies live curriculum
data, selects the relevant template, validates the result, and saves or renders
the plan. Keeping those responsibilities separate lets reviewers edit prompt
wording without changing application logic.

## How a prompt is assembled

- `instructions.txt` gives the AI its role, constraints, and quality rules.
- `request.txt` or `request_schema.txt` supplies the task and expected response
  structure. Templates with a schema constrain the returned JSON shape.
- `[[UPPERCASE_PLACEHOLDERS]]` are runtime values supplied by Python. Keep each
  placeholder spelled exactly as it appears.
- JSON braces are literal examples and do not need escaping.
- Subject pedagogy guidance is appended to applicable generation instructions
  according to the selected subject.
- Teacher source-material policy is appended by
  [`source_materials.py`](../source_materials.py) to single-lesson, coverage, and
  every weekly generation/retry prompt. For poetry-dependent work, the request
  must contain teacher-provided poem text or explicitly state that the teacher
  will select the poem; the AI must not invent or recommend one.

## Individual lesson plan

Used by [`views/ai_plan.py`](../views/ai_plan.py) when generating a single GES
lesson plan.

| Template | Why it exists |
| --- | --- |
| [`lesson_plan/instructions.txt`](lesson_plan/instructions.txt) | Establishes the GES/NaCCA planning role and the rules for curriculum accuracy, lesson phases, timing, teaching notes, and learner study notes. |
| [`lesson_plan/request_schema.txt`](lesson_plan/request_schema.txt) | Supplies the selected lesson details and exact JSON structure expected by the lesson validator and document renderer. |

## Learner study notes

Used by [`views/fallbacks.py`](../views/fallbacks.py) when the requested document
is learner-facing notes rather than a teacher lesson plan.

| Template | Why it exists |
| --- | --- |
| [`learner_notes/instructions.txt`](learner_notes/instructions.txt) | Keeps the response learner-facing, grounded in the selected curriculum, and free of teacher directions or lesson phases. |
| [`learner_notes/request_schema.txt`](learner_notes/request_schema.txt) | Provides the selected indicator and the JSON fields used to render notes, key words, examples, summaries, and review questions. |
| [`learner_notes/performance_indicators/instructions.txt`](learner_notes/performance_indicators/instructions.txt) | Drafts 1–5 distinct, observable outcomes that provide meaningful evidence of the official NaCCA learning without watering down or exceeding its demand. |
| [`learner_notes/performance_indicators/request.txt`](learner_notes/performance_indicators/request.txt) | Supplies the official curriculum context, 1–5 outcome requirement, and JSON response shape for the pre-notes outcome drafting step. |

## Weekly lesson plan

Used by [`views/weekly.py`](../views/weekly.py). The staged flow first creates an
outline, then creates individual lessons, and can retry a missing phase. The
complete pair supports the one-shot weekly-generation path. Their instructions map
lesson performance indicators to Bloom cognitive levels while preserving the official
indicator's demand; the backend reports the specific invalid indicator when wording
fails validation.

| Template | Why it exists |
| --- | --- |
| [`weekly_plan/outline/instructions.txt`](weekly_plan/outline/instructions.txt) | Guides the AI to distribute selected indicators across a coherent week before lesson details are written. |
| [`weekly_plan/outline/request.txt`](weekly_plan/outline/request.txt) | Provides week, schedule, duration, teacher guidance, and the compact outline response shape. |
| [`weekly_plan/lesson/instructions.txt`](weekly_plan/lesson/instructions.txt) | Constrains generation to one lesson in the approved outline, with its assigned indicators and full scheduled duration. |
| [`weekly_plan/lesson/request_schema.txt`](weekly_plan/lesson/request_schema.txt) | Supplies lesson-specific context and the JSON shape for phases, activities, notes, exercises, and assessment. |
| [`weekly_plan/phase_retry/instructions.txt`](weekly_plan/phase_retry/instructions.txt) | Regenerates a requested missing phase while telling the AI to preserve the existing lesson content and timing total. |
| [`weekly_plan/phase_retry/request.txt`](weekly_plan/phase_retry/request.txt) | Identifies the lesson and phase being retried and passes the phase-specific requirements. |
| [`weekly_plan/complete/instructions.txt`](weekly_plan/complete/instructions.txt) | Guides the one-shot path to cover all selected indicators in a single coherent weekly document. |
| [`weekly_plan/complete/request_schema.txt`](weekly_plan/complete/request_schema.txt) | Supplies one-shot weekly context and the complete lesson JSON structure expected by validation. |

## Exemplar coverage plan

Used by [`views/coverage.py`](../views/coverage.py) for the mode that creates
one complete lesson for each official exemplar.

| Template | Why it exists |
| --- | --- |
| [`exemplar_coverage/request_schema.txt`](exemplar_coverage/request_schema.txt) | Requires one ordered, independently teachable lesson per exemplar and a predictable JSON shape so coverage can be checked. |

## Lesson copilot

Used by [`views/copilot.py`](../views/copilot.py) for additions to an existing
lesson plan.

| Template | Why it exists |
| --- | --- |
| [`lesson_copilot/instructions.txt`](lesson_copilot/instructions.txt) | Sets shared formatting and curriculum-accuracy rules for the lesson copilot actions. |
| [`lesson_copilot/differentiation.request_schema.txt`](lesson_copilot/differentiation.request_schema.txt) | Requests remedial support and extension tasks in the fields the plan can save. |
| [`lesson_copilot/warmup.request_schema.txt`](lesson_copilot/warmup.request_schema.txt) | Requests a short starter activity in the structured section format used by lesson notes. |
| [`lesson_copilot/ghana_context.request_schema.txt`](lesson_copilot/ghana_context.request_schema.txt) | Requests relevant Ghanaian community examples as a structured lesson-note section. |

## Quick Assist

Used by [`views/copilot.py`](../views/copilot.py) to suggest edits to an individual
field. Suggestions are returned for review; the prompt does not directly edit
the field.

| Template | Why it exists |
| --- | --- |
| [`quick_assist/instructions.txt`](quick_assist/instructions.txt) | Sets shared rules to edit only the requested text, preserve curriculum meaning, and return a concise result. |
| [`quick_assist/request.txt`](quick_assist/request.txt) | Passes the field label, current text, selected action, and action guidance to the AI. |
| [`quick_assist/actions/enrich_field.instructions.txt`](quick_assist/actions/enrich_field.instructions.txt) | Adds useful teaching detail while keeping the field concise and faithful to its original meaning. |
| [`quick_assist/actions/regenerate_field.instructions.txt`](quick_assist/actions/regenerate_field.instructions.txt) | Produces a fresh replacement while retaining the field's purpose and curriculum facts. |
| [`quick_assist/actions/align_nacca.instructions.txt`](quick_assist/actions/align_nacca.instructions.txt) | Rephrases learner outcomes with a Bloom cognitive action verb while preserving the official indicator's thinking demand. |
| [`quick_assist/actions/generate_example.instructions.txt`](quick_assist/actions/generate_example.instructions.txt) | Creates a sample question or exercise that checks the supplied concept. |
| [`quick_assist/actions/simplify.instructions.txt`](quick_assist/actions/simplify.instructions.txt) | Makes wording clearer and shorter without removing conditions or changing meaning. |
| [`quick_assist/actions/fix_grammar.instructions.txt`](quick_assist/actions/fix_grammar.instructions.txt) | Limits the edit to spelling, grammar, and punctuation so content does not drift. |

## Question generation

Used by [`portal/services/ai_service.py`](../../portal/services/ai_service.py)
when generating curriculum-aligned multiple-choice questions. The shared rubric
defines difficulty across subjects, and Python selects a domain-specific module
from the curriculum subject name, with a general fallback.

| Template | Why it exists |
| --- | --- |
| [`question_generation/difficulty_rules.txt`](question_generation/difficulty_rules.txt) | Defines Foundation, Core, and Extended in subject-neutral, observable terms and preserves the selected Bloom skill. |
| [`question_generation/subjects/mathematics.txt`](question_generation/subjects/mathematics.txt) | Adds Mathematics-specific number, calculation, units, representations, and distractor guidance. |
| [`question_generation/subjects/language_reading.txt`](question_generation/subjects/language_reading.txt) | Guides language and reading questions while keeping text complexity subordinate to the target skill. |
| [`question_generation/subjects/ghanaian_language.txt`](question_generation/subjects/ghanaian_language.txt) | Guides Ghanaian Language questions (Twi, Fante, Ewe, Ga) with dialect consistency and BGL Unicode orthography rules. |
| [`question_generation/subjects/scientific_reasoning.txt`](question_generation/subjects/scientific_reasoning.txt) | Guides Science and Integrated Science questions about phenomena, evidence, and investigations. |
| [`question_generation/subjects/social_values.txt`](question_generation/subjects/social_values.txt) | Guides source-based social science and values questions with respectful, balanced content. |
| [`question_generation/subjects/practical_applied.txt`](question_generation/subjects/practical_applied.txt) | Guides applied questions for Computing, Creative Arts, Career Technology, and related subjects. |
| [`question_generation/subjects/general.txt`](question_generation/subjects/general.txt) | Provides a curriculum-grounded fallback for subjects without a dedicated module. |
| [`question_generation/calibration_examples.md`](question_generation/calibration_examples.md) | Provides draft examples across four subjects and class levels for teacher review of whether the rubric generalizes and preserves the selected thinking skill. |
| [`question_generation/tutor_system.txt`](question_generation/tutor_system.txt) | Keeps Interactive Stage voice tutoring concise and curriculum-grounded while protecting answers before reveal. |
| [`question_generation/tutor_request.txt`](question_generation/tutor_request.txt) | Passes the current question, learner turn, answer visibility, and short conversation history to the tutor. |

## Subject pedagogy guidance

Loaded and combined by [`pedagogy.py`](../pedagogy.py) for applicable lesson,
weekly, learner-notes, and exemplar-coverage prompts.

| Template | Why it exists |
| --- | --- |
| [`pedagogy/shared_rules.txt`](pedagogy/shared_rules.txt) | Applies common rules across subjects, including realistic and safe materials, explicit fallbacks for unavailable or insufficient TLRs, connected anchor examples across representations, varied learner response methods, usable exercises and homework, ongoing assessment, and cross-disciplinary cognitive demand. |
| [`pedagogy/subject/mathematics.txt`](pedagogy/subject/mathematics.txt) | Adds Mathematics-specific expectations such as carrying the same numbers and relationships across CPA representations, practical number-card/manipulative fallbacks, worked examples, and contextual practice. |
| [`pedagogy/subject/languages.txt`](pedagogy/subject/languages.txt) | Adds language-specific expectations for the four skills, vocabulary, model sentences, and practice. |
| [`pedagogy/subject/sciences.txt`](pedagogy/subject/sciences.txt) | Adds inquiry, procedure, safety, and real-world application expectations for science-related subjects. |
| [`pedagogy/subject/humanities.txt`](pedagogy/subject/humanities.txt) | Adds thematic, civic, cultural, case-based, and reflective expectations for humanities-related subjects. |
| [`pedagogy/subject/general.txt`](pedagogy/subject/general.txt) | Provides a grounded fallback when a subject has no more specific domain routing. |

## Editing and review

1. Edit the relevant UTF-8 `.txt` template. Keep every `[[PLACEHOLDER]]`
   unchanged unless you also update its Python value mapping.
2. Keep required response keys compatible with Python validation and the
   document renderer. Prompt wording alone cannot change those contracts.
3. Review curriculum grounding, timing, required fields, and intended audience
   after changing a generation prompt.
4. Restart Django after editing because template contents are cached for the
   process lifetime.

The template reader is [`prompting.py`](../prompting.py). It resolves paths inside
`prompt_templates/` and rejects paths that escape that directory. Do not put
credentials or secrets in prompt templates.
