from ..pedagogy import build_pedagogy_directive
from ..prompting import render_prompt


class DeterministicPlanMixin:
    """
    Mixin providing blank editable templates and prompt builders for
    AILessonPlanView. Provider failures must not be replaced with invented
    lesson content; only selected curriculum/setup metadata is retained.
    """

    def _build_learner_notes_prompts(self, subject, level, strand, sub_strand,
                                     content_standard, indicator, week_number,
                                     duration_minutes, class_size, teacher_notes,
                                     nacca_context, competencies_formatted,
                                     practices_formatted,
                                     approved_performance_indicators=None):
        """
        Builds the (system, user) prompt pair for learner-facing study notes.

        Deliberately separate from the lesson-plan prompt: that schema forces the
        model to emit Phase 1/2/3 teaching steps, which is the wrong artifact when
        a teacher asks for notes for the learners.
        """
        # Same subject routing as the lesson plan, but the directive is scoped to
        # the SUBJECT CONTENT so it can never turn notes back into a lesson plan.
        pedagogy_directive = build_pedagogy_directive(subject.name)

        system_prompt = render_prompt(
            'learner_notes/instructions.txt',
            {
                'NACCA_CONTEXT': nacca_context,
                'LEVEL_NAME': level.name,
                'PRACTICES_FORMATTED': practices_formatted,
                'COMPETENCIES_FORMATTED': competencies_formatted,
                'PEDAGOGY_DIRECTIVE': pedagogy_directive,
            },
        )

        user_prompt = render_prompt(
            'learner_notes/request_schema.txt',
            {
                'SUBJECT_NAME': subject.name,
                'LEVEL_NAME': level.name,
                'INDICATOR_CODE': indicator.code,
                'INDICATOR_DESCRIPTION': indicator.description,
                'CONTENT_STANDARD_CODE': content_standard.code,
                'CONTENT_STANDARD_DESCRIPTION': content_standard.description,
                'WEEK_NUMBER': week_number,
                'DURATION_MINUTES': duration_minutes,
                'CLASS_SIZE': class_size,
                'TEACHER_GUIDANCE': teacher_notes or 'Standard GES curriculum coverage',
                'APPROVED_PERFORMANCE_INDICATORS': '\n'.join(
                    f'- {item}' for item in (approved_performance_indicators or [])
                ) or 'No teacher-approved performance indicators supplied.',
                'STRAND_CODE': strand.code,
                'STRAND_NAME': strand.name,
                'SUB_STRAND_CODE': sub_strand.code,
                'SUB_STRAND_NAME': sub_strand.name,
            },
        )

        return system_prompt, user_prompt

    def _build_deterministic_learner_notes(self, subject, level, strand, sub_strand,
                                           content_standard, indicator, week_number,
                                           approved_performance_indicators=None):
        """
        Return an empty learner-notes template for manual completion.
        """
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
                "approved_performance_indicators": approved_performance_indicators or [],
            },
            "study_notes": {
                "topic": sub_strand.name,
                "week": week_number,
                "introduction": "",
                "sections": [],
                "key_words": [],
                "examples": [],
                "summary": "",
                "review_questions": [],
            },
        }

    def _build_deterministic_plan(
        self, subject, level, strand, sub_strand, content_standard, indicator,
        week_number, duration_minutes, lesson_number=1, total_lessons=1,
        target_performance_indicator=None
    ):
        """Return a blank lesson-plan template for the teacher to complete."""
        lesson_label = (
            f"Lesson {lesson_number} of {total_lessons}"
            if total_lessons > 1 else "Lesson 1 of 1"
        )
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
            },
            "lesson_overview": {
                "week": week_number,
                "lesson_number": lesson_number,
                "total_lessons": total_lessons,
                "lesson_label": lesson_label,
                "duration": f"{duration_minutes} mins",
                "topic": sub_strand.name,
                "performance_indicators": [],
                "teaching_learning_materials": [],
                "key_words": [],
            },
            "phases": {
                "phase_1_starter": {
                    "duration": "",
                    "teacher_activities": "",
                    "learner_activities": "",
                },
                "phase_2_main_activities": [],
                "detailed_student_notes": "",
                "class_exercises": [],
                "phase_3_reflection": {
                    "duration": "",
                    "summary_plenary": "",
                    "formative_assessment_questions": [],
                    "homework_or_project": [],
                },
            },
            "differentiation": {
                "remedial_support": "",
                "extension_activities": "",
            },
        }
