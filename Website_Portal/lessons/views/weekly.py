import json
import logging
import re
import threading

from rest_framework import status
from rest_framework.response import Response

from ..models import GeneratedLessonPlan, CurriculumIndicator
from ..pedagogy import build_pedagogy_directive
from ..richtext import normalise_note_blocks

logger = logging.getLogger('portal')

MAX_WEEKLY_INDICATORS = 8
MAX_WEEKLY_LESSONS = 5
MAX_WEEKLY_CONTEXT_CHARS = 24000
MAX_WEEKLY_TEACHER_NOTES = 1000
WEEKLY_GENERATION_LOCK = threading.Lock()


class WeeklyPlanMixin:
    """Generate one bounded weekly sequence across selected sub-strand indicators."""

    @staticmethod
    def _weekly_minutes(value):
        if isinstance(value, bool):
            return None
        if isinstance(value, int):
            return value
        match = re.fullmatch(r'\s*(\d+)(?:\s*(?:mins?|minutes?))?\s*', str(value or ''), re.I)
        return int(match.group(1)) if match else None

    @staticmethod
    def _weekly_text(value, field, *, required=True, max_length=4000):
        if not isinstance(value, str):
            raise ValueError(f'{field} must be text.')
        cleaned = value.strip()
        if required and not cleaned:
            raise ValueError(f'{field} cannot be empty.')
        if len(cleaned) > max_length:
            raise ValueError(f'{field} exceeds the {max_length}-character limit.')
        return cleaned

    @staticmethod
    def _weekly_list(value, field, *, minimum=0, maximum=20, max_item_length=1000):
        if not isinstance(value, list) or len(value) < minimum or len(value) > maximum:
            raise ValueError(
                f'{field} must contain between {minimum} and {maximum} items.'
            )
        result = []
        for index, item in enumerate(value):
            if not isinstance(item, str) or not item.strip():
                raise ValueError(f'{field}[{index}] must be non-empty text.')
            item = item.strip()
            if len(item) > max_item_length:
                raise ValueError(f'{field}[{index}] is too long.')
            result.append(item)
        return result

    def _normalise_weekly_lesson(self, lesson, index, selected_by_code, available_minutes):
        if not isinstance(lesson, dict):
            raise ValueError(f'Lesson {index + 1} must be an object.')

        title = self._weekly_text(lesson.get('title'), f'Lesson {index + 1} title', max_length=160)
        focus = self._weekly_text(lesson.get('focus'), f'Lesson {index + 1} focus', max_length=500)
        codes = lesson.get('indicator_codes')
        if not isinstance(codes, list) or not codes:
            raise ValueError(f'Lesson {index + 1} must name at least one covered indicator.')
        if any(not isinstance(code, str) or code not in selected_by_code for code in codes):
            raise ValueError(f'Lesson {index + 1} refers to an indicator outside the selected scope.')
        codes = list(dict.fromkeys(codes))

        phases = lesson.get('phases')
        if not isinstance(phases, dict):
            raise ValueError(f'Lesson {index + 1} must include all three phases.')
        starter = phases.get('phase_1_starter')
        main_steps = phases.get('phase_2_main_activities')
        reflection = phases.get('phase_3_reflection')
        if not isinstance(starter, dict) or not isinstance(main_steps, list) or not main_steps:
            raise ValueError(f'Lesson {index + 1} has an incomplete Starter or Main phase.')
        if len(main_steps) > 5 or not all(isinstance(step, dict) for step in main_steps):
            raise ValueError(f'Lesson {index + 1} must have between one and five Main activities.')
        if not isinstance(reflection, dict):
            raise ValueError(f'Lesson {index + 1} has no Reflection phase.')

        starter_minutes = self._weekly_minutes(starter.get('duration_minutes'))
        reflection_minutes = self._weekly_minutes(reflection.get('duration_minutes'))
        step_minutes = [
            self._weekly_minutes(step.get('duration_minutes')) for step in main_steps
        ]
        durations = [starter_minutes, *step_minutes, reflection_minutes]
        if any(minutes is None or minutes < 1 for minutes in durations):
            raise ValueError(f'Lesson {index + 1} has invalid phase or activity durations.')

        planned_minutes = sum(durations)
        if planned_minutes <= 0 or planned_minutes > available_minutes:
            raise ValueError(
                f'Lesson {index + 1} plans {planned_minutes} minutes, but only '
                f'{available_minutes} minutes are available.'
            )
        reported_minutes = lesson.get('planned_duration_minutes')
        if reported_minutes is not None and self._weekly_minutes(reported_minutes) != planned_minutes:
            raise ValueError(f'Lesson {index + 1} planned duration does not match its phases.')

        starter_result = {
            'duration': f'{starter_minutes} mins',
            'teacher_activities': self._weekly_text(
                starter.get('teacher_activities'), f'Lesson {index + 1} Starter teacher activities'
            ),
            'learner_activities': self._weekly_text(
                starter.get('learner_activities'), f'Lesson {index + 1} Starter learner activities'
            ),
        }
        normalised_steps = []
        for step_index, step in enumerate(main_steps):
            normalised_steps.append({
                'step': f'Step {step_index + 1}',
                'title': self._weekly_text(
                    step.get('title'), f'Lesson {index + 1} Main activity {step_index + 1} title',
                    max_length=160,
                ),
                'duration': f'{step_minutes[step_index]} mins',
                'teacher_activities': self._weekly_text(
                    step.get('teacher_activities'),
                    f'Lesson {index + 1} Main activity {step_index + 1} teacher activities',
                ),
                'learner_activities': self._weekly_text(
                    step.get('learner_activities'),
                    f'Lesson {index + 1} Main activity {step_index + 1} learner activities',
                ),
                'core_competencies_applied': self._weekly_list(
                    step.get('core_competencies_applied', []),
                    f'Lesson {index + 1} Main activity {step_index + 1} competencies',
                    maximum=8,
                ),
            })

        questions = self._weekly_list(
            reflection.get('formative_assessment_questions'),
            f'Lesson {index + 1} formative assessment questions',
            minimum=2,
            maximum=6,
        )
        exercises = self._weekly_list(
            phases.get('class_exercises'),
            f'Lesson {index + 1} class exercises',
            minimum=2,
            maximum=6,
        )
        homework = self._weekly_list(
            reflection.get('homework_or_project', []),
            f'Lesson {index + 1} homework or project',
            maximum=4,
        )
        reflection_result = {
            'duration': f'{reflection_minutes} mins',
            'summary_plenary': self._weekly_text(
                reflection.get('summary_plenary'),
                f'Lesson {index + 1} Reflection summary',
            ),
            'formative_assessment_questions': questions,
            'homework_or_project': homework,
        }

        notes = phases.get('detailed_student_notes')
        if not isinstance(notes, (str, dict)) or not notes:
            raise ValueError(f'Lesson {index + 1} must include learner-facing board notes.')
        materials = self._weekly_list(
            lesson.get('teaching_learning_materials'),
            f'Lesson {index + 1} teaching and learning materials',
            minimum=1,
            maximum=12,
        )
        performance_indicators = self._weekly_list(
            lesson.get('performance_indicators'),
            f'Lesson {index + 1} performance indicators',
            minimum=1,
            maximum=4,
        )

        normalised_phases = {
            **phases,
            'phase_1_starter': starter_result,
            'phase_2_main_activities': normalised_steps,
            'class_exercises': exercises,
            'phase_3_reflection': reflection_result,
            'detailed_student_notes': normalise_note_blocks(notes),
        }
        return {
            'day_number': index + 1,
            'title': title,
            'focus': focus,
            'weekday': '',
            'duration': f'{planned_minutes} mins',
            'available_duration': f'{available_minutes} mins',
            'planned_duration_minutes': planned_minutes,
            'available_duration_minutes': available_minutes,
            'unallocated_minutes': available_minutes - planned_minutes,
            'indicator_codes': codes,
            'performance_indicators': performance_indicators,
            'teaching_learning_materials': materials,
            'phases': normalised_phases,
            'differentiation': lesson.get('differentiation') or {},
        }

    def _generate_weekly_plan(
        self, request, primary_indicator, subject, level, strand, sub_strand,
        week_number, week_number_defaulted, duration_minutes, class_size,
        teacher_notes,
    ):
        raw_codes = request.data.get('indicator_codes')
        if not isinstance(raw_codes, list) or not raw_codes:
            return Response(
                {'error': "'indicator_codes' must be a non-empty list for a weekly plan."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if len(raw_codes) > MAX_WEEKLY_INDICATORS:
            return Response(
                {'error': f'A weekly plan can include at most {MAX_WEEKLY_INDICATORS} indicators. Select a smaller scope.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not 1 <= int(week_number) <= 53:
            return Response(
                {'error': 'Week number must be between 1 and 53.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if any(not isinstance(code, str) or not code.strip() for code in raw_codes):
            return Response(
                {'error': 'Every selected indicator code must be non-empty text.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        codes = list(dict.fromkeys(code.strip() for code in raw_codes))
        if len(codes) != len(raw_codes) or codes[0] != primary_indicator.code:
            return Response(
                {'error': 'Indicator codes must be unique, with the primary indicator first.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not 30 <= int(duration_minutes) <= 120:
            return Response(
                {'error': 'Available minutes per lesson must be between 30 and 120.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not 5 <= int(class_size) <= 100:
            return Response(
                {'error': 'Class size must be between 5 and 100 learners.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if teacher_notes is not None and not isinstance(teacher_notes, str):
            return Response(
                {'error': 'Teacher guidance must be text.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if len(teacher_notes or '') > MAX_WEEKLY_TEACHER_NOTES:
            return Response(
                {'error': f'Teacher guidance cannot exceed {MAX_WEEKLY_TEACHER_NOTES} characters.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        indicators = list(
            CurriculumIndicator.objects.select_related(
                'content_standard__sub_strand__strand__subject',
                'content_standard__sub_strand__strand__level',
            ).filter(
                code__in=codes,
                content_standard__sub_strand_id=sub_strand.id,
                content_standard__sub_strand__strand__subject=subject,
                content_standard__sub_strand__strand__level=level,
            )
        )
        by_code = {item.code: item for item in indicators}
        if len(by_code) != len(codes) or primary_indicator.code not in by_code:
            return Response(
                {'error': 'All selected indicators must belong to the selected subject, level, and sub-strand.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        indicators = [by_code[code] for code in codes]

        contexts = []
        for item in indicators:
            standard = item.content_standard
            exemplars = list(item.exemplars or [])
            contexts.append({
                'indicator_code': item.code,
                'indicator_description': item.description,
                'content_standard_code': standard.code,
                'content_standard_description': standard.description,
                'core_competencies': item.core_competencies or [],
                'subject_specific_practices': item.subject_specific_practices or [],
                'official_exemplars': exemplars,
            })
        context_json = json.dumps(contexts, ensure_ascii=False)
        if len(context_json) > MAX_WEEKLY_CONTEXT_CHARS:
            return Response(
                {
                    'error': (
                        'The selected curriculum scope is too large for one safe weekly '
                        'generation. Select fewer indicators and try again.'
                    ),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        system_prompt = f"""You are the GenesisOS Ghana NaCCA weekly lesson-planning engine.
Create ONE weekly lesson-plan document for {subject.name}, {level.name}, sub-strand
"{sub_strand.name}". The official curriculum JSON below is authoritative.

{json.dumps(contexts, ensure_ascii=False)}

Planning rules:
- Plan the selected indicators as one coherent week. Cover every selected indicator.
- Recommend the fewest sensible complete lessons. Combine related, light indicators
  and exemplars in one lesson when they genuinely fit; do not create a lesson per
  exemplar by default. Split a substantial indicator only for a clear learning reason.
- Return between 1 and {MAX_WEEKLY_LESSONS} lessons. An indicator may continue across
  lessons when needed. Every lesson must identify its covered indicator codes.
- Each lesson must have a complete GES Phase 1 Starter, Phase 2 Main, and Phase 3
  Reflection/Assessment. Include concrete teacher and learner actions, at most five
  main activities, meaningful assessment, and concise board notes.
- Estimate real minutes for each phase/activity. Their total is the lesson's planned
  duration and MUST NOT exceed {duration_minutes} available minutes. Do not pad or
  invent activities to fill unused time. Return honest unallocated minutes.
- Respect the subject pedagogy guidance below.
- Use only selected indicator codes, and do not claim an indicator is covered unless
  the lesson activities and assessment teach it.
- Return JSON only; no markdown or commentary.

{build_pedagogy_directive(subject.name)}
"""
        user_prompt = f"""Prepare the weekly plan for week {week_number}.
Available duration per lesson: {duration_minutes} minutes.
Estimated class size: {class_size}.
Teacher guidance: {teacher_notes or 'None provided.'}
Return this JSON shape:
{{
  "title": "short weekly plan title",
  "lessons": [
    {{
      "title": "Lesson 1: short title",
      "focus": "what learners will learn in this lesson",
      "indicator_codes": ["selected official indicator codes taught in this lesson"],
      "planned_duration_minutes": 32,
      "performance_indicators": ["specific measurable learner outcome"],
      "teaching_learning_materials": ["specific needed resource"],
      "phases": {{
        "phase_1_starter": {{
          "duration_minutes": 5,
          "teacher_activities": "teacher actions",
          "learner_activities": "learner actions"
        }},
        "phase_2_main_activities": [
          {{
            "title": "short activity title",
            "duration_minutes": 20,
            "teacher_activities": "specific teaching guidance",
            "learner_activities": "specific learner actions",
            "core_competencies_applied": ["selected relevant competencies"]
          }}
        ],
        "detailed_student_notes": {{
          "title": "board-note title",
          "sections": [
            {{"heading": "short heading", "kind": "bullets", "points": ["factual learner note"]}}
          ]
        }},
        "class_exercises": ["in-class question one", "in-class question two"],
        "phase_3_reflection": {{
          "duration_minutes": 7,
          "summary_plenary": "how learning is reviewed",
          "formative_assessment_questions": ["question one", "question two"],
          "homework_or_project": []
        }}
      }}
    }}
  ]
}}
The phase and activity minute values must be whole numbers. planned_duration_minutes
must equal their sum and must be no greater than {duration_minutes}. Use [] only for
optional homework when none is appropriate. Include all selected indicator codes
across the lessons, without adding any other code.
"""

        if not WEEKLY_GENERATION_LOCK.acquire(blocking=False):
            response = Response(
                {'error': 'A weekly lesson plan is already being generated. Please retry shortly.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
            response['Retry-After'] = '30'
            return response
        try:
            generated, error_msg, provider = self._weekly_ai_generate(
                prompt=user_prompt,
                system_message=system_prompt,
                temperature=0.2,
                max_tokens=6000,
            )
        except Exception:
            logger.exception(
                'Weekly lesson-plan generation raised an exception for %s.',
                primary_indicator.code,
            )
            return Response(
                {'error': 'Weekly lesson-plan generation failed. Please try again.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        finally:
            WEEKLY_GENERATION_LOCK.release()
        if not isinstance(generated, dict):
            logger.warning(
                'Weekly lesson-plan generation failed for %s: %s',
                primary_indicator.code, error_msg,
            )
            return Response(
                {'error': 'The AI service could not generate this weekly plan. Please try again.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        raw_lessons = generated.get('lessons')
        if not isinstance(raw_lessons, list) or not 1 <= len(raw_lessons) <= MAX_WEEKLY_LESSONS:
            return Response(
                {'error': f'The generated plan must contain between 1 and {MAX_WEEKLY_LESSONS} complete lessons. Please retry.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        try:
            teaching_days = [
                self._normalise_weekly_lesson(
                    lesson, index, by_code, int(duration_minutes),
                )
                for index, lesson in enumerate(raw_lessons)
            ]
        except ValueError as exc:
            logger.warning(
                'Rejected invalid weekly lesson-plan response for %s: %s',
                primary_indicator.code, exc,
            )
            return Response(
                {'error': f'The generated weekly plan was incomplete or invalid: {exc} Please retry.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        covered_codes = {
            code for lesson in teaching_days for code in lesson['indicator_codes']
        }
        missing_codes = [code for code in codes if code not in covered_codes]
        if missing_codes:
            return Response(
                {
                    'error': (
                        'The generated plan did not cover every selected indicator '
                        f'({", ".join(missing_codes)}). Please retry.'
                    ),
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )

        unique_standards = list(dict.fromkeys(item.content_standard for item in indicators))
        metadata = {
            'subject': subject.name,
            'level': level.name,
            'strand_code': strand.code,
            'strand_name': strand.name,
            'sub_strand_code': sub_strand.code,
            'sub_strand_name': sub_strand.name,
            'content_standard_code': unique_standards[0].code if len(unique_standards) == 1 else '',
            'content_standard_description': (
                unique_standards[0].description if len(unique_standards) == 1 else ''
            ),
            'content_standards': [
                {'code': standard.code, 'description': standard.description}
                for standard in unique_standards
            ],
            'indicator_code': primary_indicator.code,
            'indicator_description': primary_indicator.description,
            'indicator_codes': codes,
            'indicators': [
                {
                    'code': item.code,
                    'description': item.description,
                    'content_standard_code': item.content_standard.code,
                    'core_competencies': item.core_competencies or [],
                    'subject_specific_practices': item.subject_specific_practices or [],
                }
                for item in indicators
            ],
            'core_competencies': list(dict.fromkeys(
                competency
                for item in indicators
                for competency in (item.core_competencies or [])
            )),
            'subject_specific_practices': list(dict.fromkeys(
                practice
                for item in indicators
                for practice in (item.subject_specific_practices or [])
            )),
            'exemplars': [
                exemplar
                for item in indicators
                for exemplar in (item.exemplars or [])
            ],
        }
        plan = {
            'doc_type': GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN,
            'weekly_plan': True,
            'weekly_plan_status': 'complete',
            'curriculum_metadata': metadata,
            'lesson_overview': {
                'week': int(week_number),
                'topic': sub_strand.name,
                'duration': f'{int(duration_minutes)} mins available per lesson',
                'session_count': len(teaching_days),
                'total_lessons': len(teaching_days),
                'performance_indicators': [
                    item.description for item in indicators
                ],
                'teaching_learning_materials': list(dict.fromkeys(
                    material
                    for lesson in teaching_days
                    for material in lesson['teaching_learning_materials']
                )),
                'key_words': [],
            },
            'phases': {},
            'teaching_days': teaching_days,
            'class_size': int(class_size),
            '_ai_generated': True,
            '_provider': provider,
            '_week_number_defaulted': week_number_defaulted,
        }
        title = generated.get('title')
        if isinstance(title, str) and title.strip():
            plan['lesson_overview']['weekly_title'] = title.strip()[:160]

        plan_record = None
        if self.persist:
            plan_record = GeneratedLessonPlan.objects.create(
                teacher=request.user,
                indicator=primary_indicator,
                doc_type=GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN,
                class_duration=int(duration_minutes),
                class_size=int(class_size),
                plan_data=plan,
            )
            plan['plan_id'] = plan_record.id
        else:
            plan['plan_id'] = None

        return Response(plan, status=status.HTTP_200_OK)

    @staticmethod
    def _weekly_ai_generate(*args, **kwargs):
        from portal.services.ai_service import AIService

        return AIService.generate_chat_json(*args, **kwargs)
