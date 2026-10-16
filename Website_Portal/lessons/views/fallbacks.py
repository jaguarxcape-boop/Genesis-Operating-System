from ..pedagogy import build_pedagogy_directive
from .constants import LEARNER_NOTES_UNAVAILABLE


class DeterministicPlanMixin:
    """
    Mixin providing deterministic offline fallback generators and prompt builders
    for AILessonPlanView.

    When the external LLM is offline or unconfigured, these methods generate
    authoritative, GES-standard lesson notes and learner study notes directly
    from the persisted NaCCA taxonomy.
    """

    def _build_learner_notes_prompts(self, subject, level, strand, sub_strand,
                                     content_standard, indicator, week_number,
                                     duration_minutes, class_size, teacher_notes,
                                     nacca_context, competencies_formatted,
                                     practices_formatted):
        """
        Builds the (system, user) prompt pair for learner-facing study notes.

        Deliberately separate from the lesson-plan prompt: that schema forces the
        model to emit Phase 1/2/3 teaching steps, which is the wrong artifact when
        a teacher asks for notes for the learners.
        """
        # Same subject routing as the lesson plan, but the directive is scoped to
        # the SUBJECT CONTENT so it can never turn notes back into a lesson plan.
        pedagogy_directive = build_pedagogy_directive(subject.name)

        system_prompt = f"""You are the official GenesisOS Ghana NaCCA Learner Notes Engine.
Your mission is to write clear, accurate STUDY NOTES that a learner copies into their exercise book.
Write directly to the learner ("you"). This is a study/revision document, NOT a lesson plan.

{nacca_context}

CRITICAL RULES:
1. This document is FOR LEARNERS. It is NOT a lesson plan and NOT a scheme of work.
2. DO NOT include teacher instructions, teaching steps, "Phase 1/2/3" or "Step 1" labels,
   activity plans, classroom management notes, materials lists, time allocations, or any
   "the teacher should..." / "guide learners to..." text.
3. DO NOT reproduce the Official Exemplars above as the notes. Those are classroom ACTIVITIES
   for the teacher. Instead explain the underlying SUBJECT CONTENT they point at in simple,
   factual language the learner can revise from.
4. Use short sentences and vocabulary appropriate to {level.name} learners.
5. Ground every statement in the NaCCA content standard and indicator above. Do not invent facts.
6. Reflect the subject practices ({practices_formatted}) and core competencies
   ({competencies_formatted}) through the ideas and examples you present.
7. Output MUST be a valid JSON object matching the exact schema specified.

{pedagogy_directive}

The pedagogy directive above shapes the SUBJECT CONTENT only. It never overrides
rules 1-3: this document remains learner-facing study notes, never a lesson plan.
"""

        user_prompt = f"""Write learner study notes for:
- Subject: {subject.name}
- Level: {level.name}
- Indicator Code: {indicator.code} ({indicator.description})
- Content Standard: {content_standard.code} ({content_standard.description})
- Week: {week_number}
- Duration: {duration_minutes} minutes
- Class Size: {class_size}
- Teacher's Focus / Custom Notes: {teacher_notes or 'Standard GES curriculum coverage'}

Return ONLY a valid JSON object matching this schema:
{{
  "curriculum_metadata": {{
    "subject": "{subject.name}",
    "level": "{level.name}",
    "strand_code": "{strand.code}",
    "strand_name": "{strand.name}",
    "sub_strand_code": "{sub_strand.code}",
    "sub_strand_name": "{sub_strand.name}",
    "content_standard_code": "{content_standard.code}",
    "content_standard_description": "{content_standard.description}",
    "indicator_code": "{indicator.code}",
    "indicator_description": "{indicator.description}"
  }},
  "study_notes": {{
    "topic": "{sub_strand.name}",
    "week": {week_number},
    "introduction": "2-4 short sentences introducing the topic to the learner",
    "sections": [
      {{
        "heading": "short section heading",
        "points": [
          "one clear factual statement the learner should know",
          "another clear factual statement the learner should know"
        ]
      }}
    ],
    "key_words": [
      {{ "term": "important word", "meaning": "simple meaning a learner at this level understands" }}
    ],
    "examples": [
      "a concrete, everyday example the learner can relate to"
    ],
    "summary": "3-5 sentence recap of the most important ideas",
    "review_questions": [
      "a question the learner can answer from these notes",
      "another revision question"
    ]
  }}
}}"""

        return system_prompt, user_prompt

    def _build_deterministic_learner_notes(self, subject, level, strand, sub_strand,
                                           content_standard, indicator, week_number):
        """
        Builds learner-facing study notes directly from the persisted NaCCA
        taxonomy when the external LLM is offline or unconfigured.

        The lesson-plan fallback reuses ``indicator.exemplars``, but those are
        classroom teaching activities ("Learners go outside...", "Engage
        learners to..."), so they are deliberately NOT reused here.
        """
        sections = [
            {
                "heading": indicator.description,
                "points": [content_standard.description],
            },
        ]
        if indicator.subject_specific_practices:
            sections.append({
                "heading": "Skills You Will Practise",
                "points": list(indicator.subject_specific_practices),
            })

        key_words = []
        for term in [sub_strand.name, strand.name] + list(indicator.core_competencies[:2]):
            term = str(term or '').strip()
            if term and all(term.lower() != existing['term'].lower() for existing in key_words):
                key_words.append({
                    "term": term,
                    "meaning": f"An important idea in {sub_strand.name}.",
                })

        return {
            "curriculum_metadata": {
                "subject": subject.name,
                "level": level.name,
                "strand_code": strand.code,
                "strand_name": strand.name,
                "sub_strand_code": sub_strand.code,
                "sub_strand_name": sub_strand.name,
                "content_standard_code": content_standard.code,
                "content_standard_description": content_standard.description,
                "indicator_code": indicator.code,
                "indicator_description": indicator.description,
                "core_competencies": indicator.core_competencies,
                "subject_specific_practices": indicator.subject_specific_practices,
            },
            "study_notes": {
                "topic": sub_strand.name,
                "week": week_number,
                "introduction": indicator.description,
                "sections": sections,
                "key_words": key_words,
                "examples": [],
                "summary": f"You have learnt about {sub_strand.name} as part of {strand.name}.",
                "review_questions": [
                    f"What is {sub_strand.name}?",
                    f"Explain two important ideas about {sub_strand.name}.",
                ],
            },
        }

    def _build_deterministic_plan(
        self, subject, level, strand, sub_strand, content_standard, indicator,
        week_number, duration_minutes, lesson_number=1, total_lessons=1,
        target_performance_indicator=None
    ):
        """
        Builds an authoritative, GES-standard lesson note directly from the
        persisted NaCCA taxonomy when the external LLM is offline or unconfigured.
        Partitions exemplars across lessons when total_lessons > 1.
        """
        all_exemplars = list(indicator.exemplars) if indicator.exemplars else ["Guide learners through direct observation and inquiry."]
        
        # Partition exemplars across lessons if this indicator spans multiple lessons
        if total_lessons > 1 and len(all_exemplars) > 1:
            n = len(all_exemplars)
            slice_start = min((lesson_number - 1) * n // total_lessons, n - 1)
            slice_end = max(lesson_number * n // total_lessons, slice_start + 1)
            active_exemplars = all_exemplars[slice_start:slice_end]
        else:
            active_exemplars = all_exemplars

        first_exemplar = active_exemplars[0]
        other_exemplars = active_exemplars[1:] if len(active_exemplars) > 1 else [first_exemplar]

        main_steps = []
        for i, ex in enumerate(other_exemplars, start=1):
            main_steps.append({
                "step": f"Step {i}",
                "title": f"Investigation and Practical Exploration {i}",
                "teacher_activities": f"Facilitate and guide learner inquiry: {ex}",
                "learner_activities": f"Engage in hands-on observation, discussion, and recording: {ex}",
                "core_competencies_applied": indicator.core_competencies[:2]
            })

        if not main_steps:
            main_steps.append({
                "step": "Step 1",
                "title": "Core Investigation",
                "teacher_activities": f"Demonstrate and guide learners through: {first_exemplar}",
                "learner_activities": "Observe, discuss in pairs, and record findings in science exercise books.",
                "core_competencies_applied": indicator.core_competencies[:2]
            })

        # Distribute whatever time is left after the fixed 10-minute starter
        # and 10-minute reflection across the Phase 2 steps, in whole minutes,
        # so the fallback plan never ships without per-step timing either.
        remaining_minutes = max(duration_minutes - 20, len(main_steps) * 5)
        per_step, leftover = divmod(remaining_minutes, len(main_steps))
        for i, step in enumerate(main_steps):
            bonus = leftover if i == len(main_steps) - 1 else 0
            step["duration"] = f"{per_step + bonus} mins"

        if target_performance_indicator:
            performance_indicators = [target_performance_indicator]
        elif total_lessons > 1:
            performance_indicators = [
                f"Learners will be able to demonstrate understanding of {indicator.description.lower()} (Lesson {lesson_number} of {total_lessons})."
            ]
        else:
            performance_indicators = [
                f"Learners will be able to demonstrate understanding of {indicator.description.lower()}."
            ]

        lesson_label = f"Lesson {lesson_number} of {total_lessons}" if total_lessons > 1 else "Lesson 1 of 1"

        return {
            "curriculum_metadata": {
                "subject": subject.name,
                "level": level.name,
                "strand_code": strand.code,
                "strand_name": strand.name,
                "sub_strand_code": sub_strand.code,
                "sub_strand_name": sub_strand.name,
                "content_standard_code": content_standard.code,
                "content_standard_description": content_standard.description,
                "indicator_code": indicator.code,
                "indicator_description": indicator.description,
                "core_competencies": indicator.core_competencies,
                "subject_specific_practices": indicator.subject_specific_practices,
                "exemplars": indicator.exemplars,
            },
            "lesson_overview": {
                "week": week_number,
                "lesson_number": lesson_number,
                "total_lessons": total_lessons,
                "lesson_label": lesson_label,
                "duration": f"{duration_minutes} mins",
                "topic": sub_strand.name,
                "performance_indicators": performance_indicators,
                "teaching_learning_materials": [
                    "Charts and realia related to " + sub_strand.name,
                    "Learner science workbooks",
                    "Classroom specimen and display materials"
                ],
                "key_words": [sub_strand.name, strand.name] + [comp.split()[0] for comp in indicator.core_competencies[:3]]
            },
            "phases": {
                "phase_1_starter": {
                    "duration": "10 mins",
                    "teacher_activities": f"Review prior knowledge related to {strand.name}. Guide learners with opening prompt: {first_exemplar}",
                    "learner_activities": "Respond to questions, participate in class brainstorming, and state expected lesson goals."
                },
                "phase_2_main_activities": main_steps,
                # Activity instructions are deliberately NOT rendered as notes
                # here (see LEARNER_NOTES_UNAVAILABLE). The block still appears
                # so the teacher knows where the note belongs, but it states
                # plainly that the note has to be written.
                "detailed_student_notes": LEARNER_NOTES_UNAVAILABLE,
                "notes_status": "unavailable",
                "class_exercises": [
                    f"Explain in your own words what {sub_strand.name} means.",
                    f"List two real-world examples related to {indicator.description.lower()}."
                ],
                "phase_3_reflection": {
                    "duration": "10 mins",
                    "summary_plenary": f"Summarize key learnings regarding {indicator.description}. Let learners share insights.",
                    "formative_assessment_questions": [
                        f"State the primary concept of {sub_strand.name}.",
                        f"Explain how {indicator.description.lower()} applies to our daily environment."
                    ],
                    "homework_or_project": [
                        indicator.exemplars[-1] if indicator.exemplars else "Write a short summary in exercise books.",
                        f"Identify three applications of {sub_strand.name} around your home."
                    ]
                }
            },
            "differentiation": {
                "remedial_support": "Pair struggling learners with peers for collaborative tasks and provide concrete realia.",
                "extension_activities": "Encourage advanced learners to formulate additional inquiry questions and lead mini-group demonstrations."
            }
        }
