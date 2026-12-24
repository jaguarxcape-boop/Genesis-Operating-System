# Question generation guidance

These prompt fragments guide the curriculum question generator. Python selects
and assembles difficulty and subject guidance for multiple-choice generation.
The subjective templates define a separate Primary Mathematics written-response
contract. Backend validation enforces the requested main-question range, optional
question-part count per main question, selected lettered or letter-and-Roman
part layout, nested response structure, answer guidance, and indicator coverage.
Subjective generation does not assign marks; teachers add marks after downloading.

| Template | Why it exists |
| --- | --- |
| [`difficulty_rules.txt`](difficulty_rules.txt) | Defines Foundation, Core, and Extended in subject-neutral terms while preserving the selected Bloom thinking skill, distractor integrity, visual self-containment, and curriculum scope. |
| [`bands/kg.txt`](bands/kg.txt) | Calibrates KG 1–2 stem length, vocabulary, early-grade scope, and read-aloud friendliness (with 4 balanced `A–D` options). |
| [`bands/lower_primary.txt`](bands/lower_primary.txt) | Calibrates Basic 1–3 reading load, sub-grade scope, and everyday Ghanaian contexts (with 4 balanced `A–D` options). |
| [`bands/upper_primary.txt`](bands/upper_primary.txt) | Calibrates Basic 4–6 single-grade progression, tables/scenarios, and reading ceiling (with 4 balanced `A–D` options). |
| [`bands/jhs.txt`](bands/jhs.txt) | Calibrates Basic 7–9 / BECE CCP readiness, technical precision, and pre-CCP guards (with 4 balanced `A–D` options). |
| [`subjects/mathematics.txt`](subjects/mathematics.txt) | Adds Mathematics-specific guidance about number load, calculation, units, representations, and misconception-based distractors. |
| [`subjects/language_reading.txt`](subjects/language_reading.txt) | Guides language and reading questions while keeping text complexity subordinate to the target skill. |
| [`subjects/ghanaian_language.txt`](subjects/ghanaian_language.txt) | Guides Ghanaian Language questions (Twi, Fante, Ewe, Ga) with dialect consistency and BGL Unicode orthography rules. |
| [`subjects/scientific_reasoning.txt`](subjects/scientific_reasoning.txt) | Guides Science and Integrated Science questions about phenomena, evidence, and investigations. |
| [`subjects/social_values.txt`](subjects/social_values.txt) | Guides source-based social science and values questions with respectful, balanced content. |
| [`subjects/practical_applied.txt`](subjects/practical_applied.txt) | Guides applied questions for Computing, Creative Arts, Career Technology, and related subjects. |
| [`subjects/general.txt`](subjects/general.txt) | Provides a curriculum-grounded fallback for subjects without a dedicated module. |
| [`tutor_system.txt`](tutor_system.txt) | Restrains voice-tutor replies to short, curriculum-grounded help and prevents answer disclosure before reveal. |
| [`tutor_request.txt`](tutor_request.txt) | Supplies the current question, learner turn, reveal state, and short conversation history for one voice-tutor reply. |
| [`subjective_system.txt`](subjective_system.txt) | Sets the Primary Mathematics written-response role and structural requirements for part layouts, model answers, and unscored marking guidance. |
| [`subjective_request.txt`](subjective_request.txt) | Supplies curriculum context, main-question count, optional part count, layout, indicator coverage, and the unscored paper JSON shape. |

The multiple-choice rubric applies across all supported subjects. Python maps
curriculum class levels to one active `bands/*.txt` module (SHS and unmapped
levels omit a band block until an SHS corpus is calibrated) and maps curriculum
subject names to a subject module; unmapped subjects use the general module. Keep
Foundation-only constraints clearly labelled so they do not restrict Core or
Extended questions. Keep returned JSON aligned
with the matching generation path and public question API; internal self-checks
belong in the prompt but should not become extra response fields.

Templates are UTF-8 text, cached for the Django process lifetime. Restart Django
after editing them.
