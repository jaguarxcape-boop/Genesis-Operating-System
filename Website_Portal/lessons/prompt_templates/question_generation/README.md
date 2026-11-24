# Question generation guidance

These prompt fragments guide difficulty for the curriculum question generator.
Python selects and assembles them using the subject and difficulty in the
generation request. Backend validation remains responsible for enforcing the
requested difficulty, question count, option structure, and indicator coverage.

| Template | Why it exists |
| --- | --- |
| [`difficulty_rules.txt`](difficulty_rules.txt) | Defines Foundation, Core, and Extended in subject-neutral terms while preserving the selected Bloom thinking skill and curriculum scope. |
| [`subjects/mathematics.txt`](subjects/mathematics.txt) | Adds Mathematics-specific guidance about number load, calculation, units, representations, and misconception-based distractors. |
| [`subjects/language_reading.txt`](subjects/language_reading.txt) | Guides language and reading questions while keeping text complexity subordinate to the target skill. |
| [`subjects/scientific_reasoning.txt`](subjects/scientific_reasoning.txt) | Guides Science and Integrated Science questions about phenomena, evidence, and investigations. |
| [`subjects/social_values.txt`](subjects/social_values.txt) | Guides source-based social science and values questions with respectful, balanced content. |
| [`subjects/practical_applied.txt`](subjects/practical_applied.txt) | Guides applied questions for Computing, Creative Arts, Career Technology, and related subjects. |
| [`subjects/general.txt`](subjects/general.txt) | Provides a curriculum-grounded fallback for subjects without a dedicated module. |
| [`tutor_system.txt`](tutor_system.txt) | Restrains voice-tutor replies to short, curriculum-grounded help and prevents answer disclosure before reveal. |
| [`tutor_request.txt`](tutor_request.txt) | Supplies the current question, learner turn, reveal state, and short conversation history for one voice-tutor reply. |

The shared rubric applies across all subjects. Python maps curriculum subject
names to a subject module; unmapped subjects use the general module. Keep
Foundation-only constraints clearly labelled so they do not restrict Core or
Extended questions. Keep returned JSON aligned
with `AIService.generate_waec_questions` and the public question API; internal
self-checks belong in the prompt but should not become extra response fields.

Templates are UTF-8 text, cached for the Django process lifetime. Restart Django
after editing them.
