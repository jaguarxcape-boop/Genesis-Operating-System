# Lesson generation prompt catalog

This catalog describes every editable prompt template in
[`prompt_templates/`](prompt_templates/). Each entry says where the template is
used and why the application needs it.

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

## Individual lesson plan

Used by [`views/ai_plan.py`](views/ai_plan.py) when generating a single GES
lesson plan.

| Template | Why it exists |
| --- | --- |
| [`lesson_plan/instructions.txt`](prompt_templates/lesson_plan/instructions.txt) | Establishes the GES/NaCCA planning role and the rules for curriculum accuracy, lesson phases, timing, teaching notes, learner study notes, and compulsory feasible homework. |
| [`lesson_plan/request_schema.txt`](prompt_templates/lesson_plan/request_schema.txt) | Supplies the selected lesson details and exact JSON structure expected by the lesson validator and document renderer. |

## Learner study notes

Used by [`views/fallbacks.py`](views/fallbacks.py) when the requested document
is learner-facing notes rather than a teacher lesson plan.

| Template | Why it exists |
| --- | --- |
| [`learner_notes/instructions.txt`](prompt_templates/learner_notes/instructions.txt) | Keeps the response learner-facing, grounded in the selected curriculum, and free of teacher directions or lesson phases. |
| [`learner_notes/request_schema.txt`](prompt_templates/learner_notes/request_schema.txt) | Provides the selected indicator and the JSON fields used to render notes, key words, examples, summaries, and review questions. |
| [`learner_notes/performance_indicators/instructions.txt`](prompt_templates/learner_notes/performance_indicators/instructions.txt) | Drafts 1–5 distinct, observable outcomes that provide meaningful evidence of the official NaCCA learning without watering down or exceeding its demand. |
| [`learner_notes/performance_indicators/request.txt`](prompt_templates/learner_notes/performance_indicators/request.txt) | Supplies the official curriculum context, 1–5 outcome requirement, and strict JSON shape for indicator drafting. |

## Weekly lesson plan

Used by [`views/weekly.py`](views/weekly.py). The staged flow first creates an
outline, then creates individual lessons, and can retry a missing phase. The
complete pair supports the one-shot weekly-generation path.

| Template | Why it exists |
| --- | --- |
| [`weekly_plan/outline/instructions.txt`](prompt_templates/weekly_plan/outline/instructions.txt) | Guides the AI to distribute selected indicators across a coherent week before lesson details are written. |
| [`weekly_plan/outline/request.txt`](prompt_templates/weekly_plan/outline/request.txt) | Provides week, schedule, duration, teacher guidance, and the compact outline response shape. |
| [`weekly_plan/outline/repair_instructions.txt`](prompt_templates/weekly_plan/outline/repair_instructions.txt) and [`weekly_plan/outline/repair_request.txt`](prompt_templates/weekly_plan/outline/repair_request.txt) | Repair an outline that omitted selected indicators by assigning only the missing codes to existing lessons, then let the normal validator approve or reject it. |
| [`weekly_plan/lesson/instructions.txt`](prompt_templates/weekly_plan/lesson/instructions.txt) | Constrains generation to one lesson in the approved outline, with its assigned indicators, full scheduled duration, and compulsory feasible homework. |
| [`weekly_plan/lesson/request_schema.txt`](prompt_templates/weekly_plan/lesson/request_schema.txt) | Supplies lesson-specific context and the JSON shape for phases, activities, notes, exercises, and assessment. |
| [`weekly_plan/phase_retry/instructions.txt`](prompt_templates/weekly_plan/phase_retry/instructions.txt) | Regenerates a requested missing phase while telling the AI to preserve the existing lesson content and timing total. |
| [`weekly_plan/phase_retry/request.txt`](prompt_templates/weekly_plan/phase_retry/request.txt) | Identifies the lesson and phase being retried and passes the phase-specific requirements. |
| [`weekly_plan/complete/instructions.txt`](prompt_templates/weekly_plan/complete/instructions.txt) | Guides the one-shot path to cover all selected indicators in a single coherent weekly document with compulsory feasible homework for each lesson. |
| [`weekly_plan/complete/request_schema.txt`](prompt_templates/weekly_plan/complete/request_schema.txt) | Supplies one-shot weekly context and the complete lesson JSON structure expected by validation. |

## Exemplar coverage plan

Used only when the teacher explicitly requests full exemplar coverage. The
default indicator-based lesson instead follows teacher-approved performance
indicators; official exemplars do not determine its lesson count.

| Template | Why it exists |
| --- | --- |
| [`exemplar_coverage/request_schema.txt`](prompt_templates/exemplar_coverage/request_schema.txt) | Requires one ordered, independently teachable lesson per exemplar, compulsory feasible homework, and a predictable JSON shape so coverage can be checked. |

## Lesson copilot

Used by [`views/copilot.py`](views/copilot.py) for additions to an existing
lesson plan.

| Template | Why it exists |
| --- | --- |
| [`lesson_copilot/instructions.txt`](prompt_templates/lesson_copilot/instructions.txt) | Sets shared formatting and curriculum-accuracy rules for the lesson copilot actions. |
| [`lesson_copilot/differentiation.request_schema.txt`](prompt_templates/lesson_copilot/differentiation.request_schema.txt) | Requests remedial support and extension tasks in the fields the plan can save. |
| [`lesson_copilot/warmup.request_schema.txt`](prompt_templates/lesson_copilot/warmup.request_schema.txt) | Requests a short starter activity in the structured section format used by lesson notes. |
| [`lesson_copilot/ghana_context.request_schema.txt`](prompt_templates/lesson_copilot/ghana_context.request_schema.txt) | Requests relevant Ghanaian community examples as a structured lesson-note section. |

## Quick Assist

Used by [`views/copilot.py`](views/copilot.py) to suggest edits to an individual
field. Suggestions are returned for review; the prompt does not directly edit
the field.

| Template | Why it exists |
| --- | --- |
| [`quick_assist/instructions.txt`](prompt_templates/quick_assist/instructions.txt) | Sets shared rules to edit only the requested text, preserve curriculum meaning, and return a concise result. |
| [`quick_assist/request.txt`](prompt_templates/quick_assist/request.txt) | Passes the field label, current text, selected action, and action guidance to the AI. |
| [`quick_assist/actions/enrich_field.instructions.txt`](prompt_templates/quick_assist/actions/enrich_field.instructions.txt) | Adds useful teaching detail while keeping the field concise and faithful to its original meaning. |
| [`quick_assist/actions/regenerate_field.instructions.txt`](prompt_templates/quick_assist/actions/regenerate_field.instructions.txt) | Produces a fresh replacement while retaining the field's purpose and curriculum facts. |
| [`quick_assist/actions/align_nacca.instructions.txt`](prompt_templates/quick_assist/actions/align_nacca.instructions.txt) | Rephrases learner outcomes using an observable NaCCA/GES-aligned action statement. |
| [`quick_assist/actions/generate_example.instructions.txt`](prompt_templates/quick_assist/actions/generate_example.instructions.txt) | Creates a sample question or exercise that checks the supplied concept. |
| [`quick_assist/actions/simplify.instructions.txt`](prompt_templates/quick_assist/actions/simplify.instructions.txt) | Makes wording clearer and shorter without removing conditions or changing meaning. |
| [`quick_assist/actions/fix_grammar.instructions.txt`](prompt_templates/quick_assist/actions/fix_grammar.instructions.txt) | Limits the edit to spelling, grammar, and punctuation so content does not drift. |

## Subject pedagogy guidance

Loaded and combined by [`pedagogy.py`](pedagogy.py) for applicable lesson,
weekly, learner-notes, and exemplar-coverage prompts.

| Template | Why it exists |
| --- | --- |
| [`pedagogy/shared_rules.txt`](prompt_templates/pedagogy/shared_rules.txt) | Applies common rules across subjects for complete teacher cues and learner outputs, curriculum-aligned activity order, realistic and safe materials, usable exercises and homework, ongoing assessment, and cross-disciplinary cognitive demand. |
| [`pedagogy/subject/mathematics.txt`](prompt_templates/pedagogy/subject/mathematics.txt) | Adds Mathematics-specific expectations such as concrete-to-abstract teaching, worked examples, and contextual practice. |
| [`pedagogy/subject/languages.txt`](prompt_templates/pedagogy/subject/languages.txt) | Adds language-specific expectations for the four skills, vocabulary, model sentences, and practice. |
| [`pedagogy/subject/sciences.txt`](prompt_templates/pedagogy/subject/sciences.txt) | Adds inquiry, procedure, safety, and real-world application expectations for science-related subjects. |
| [`pedagogy/subject/humanities.txt`](prompt_templates/pedagogy/subject/humanities.txt) | Adds thematic, civic, cultural, case-based, and reflective expectations for humanities-related subjects. |
| [`pedagogy/subject/general.txt`](prompt_templates/pedagogy/subject/general.txt) | Provides a grounded fallback when a subject has no more specific domain routing. |

## Editing and review

1. Edit the relevant UTF-8 `.txt` template. Keep every `[[PLACEHOLDER]]`
   unchanged unless you also update its Python value mapping.
2. Keep required response keys compatible with Python validation and the
   document renderer. Prompt wording alone cannot change those contracts.
3. Review curriculum grounding, timing, required fields, and intended audience
   after changing a generation prompt.
4. Restart Django after editing because template contents are cached for the
   process lifetime.

The template reader is [`prompting.py`](prompting.py). It resolves paths inside
`prompt_templates/` and rejects paths that escape that directory. Do not put
credentials or secrets in prompt templates.
