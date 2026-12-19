import json
import logging
import re
import threading
from datetime import date

from rest_framework import status
from rest_framework.response import Response

from ..rate_limits import ai_rate_limit_response
from ..models import GeneratedLessonPlan, CurriculumIndicator
from ..outcomes import normalize_lesson_performance_indicators
from ..pedagogy import build_pedagogy_directive
from ..prompting import render_prompt
from ..richtext import normalise_note_blocks
from ..source_materials import (
    apply_teacher_source_material_to_plan,
    build_teacher_source_directive,
    normalize_teacher_source_material,
    has_poetry_source_context,
)
from .constants import (
    enforce_nacca_core_competencies,
    normalise_nacca_core_competencies,
    _env_int,
    _env_seconds,
)

logger = logging.getLogger('portal')

MAX_WEEKLY_INDICATORS = 8
MAX_WEEKLY_LESSONS = 5
MAX_WEEKLY_CONTEXT_CHARS = 24000
MAX_WEEKLY_TEACHER_NOTES = _env_int('MAX_WEEKLY_TEACHER_NOTES', 2000, minimum=1)
WEEKLY_STEP_BUDGET_SECONDS = _env_seconds('WEEKLY_STEP_BUDGET_SECONDS', 50.0)
WEEKLY_GENERATION_LOCK = threading.Lock()


class WeeklyPlanMixin:
    """Generate one bounded weekly sequence across selected sub-strand indicators."""

    @staticmethod
    def _validate_weekly_generated_text(value, path='lesson'):
        """Reject known corruption and dangling references in generated plan text."""
        strings = []

        def collect(node, node_path):
            if isinstance(node, str):
                strings.append((node_path, node))
            elif isinstance(node, dict):
                for key, child in node.items():
                    collect(child, f'{node_path}.{key}')
            elif isinstance(node, list):
                for index, child in enumerate(node):
                    collect(child, f'{node_path}[{index}]')

        collect(value, path)
        all_text = '\n'.join(text for _, text in strings)
        checklist_supplied = bool(re.search(r'\bchecklist\s*:\s*\S', all_text, re.IGNORECASE))
        checks = (
            (re.compile(r'\bmandala\b', re.IGNORECASE), 'contains the banned word "mandala"'),
            (re.compile(r'\bmandatory\b', re.IGNORECASE), 'contains the banned word "mandatory"'),
            (re.compile(r'\[\[[^\]]+\]\]'), 'contains an unresolved prompt placeholder'),
            (re.compile(r'\b([\w]+)\s*\(\s*\1\s*\)', re.IGNORECASE), 'contains a duplicated word in parentheses'),
            (re.compile(r'\bthe\s+diagram\s+below\b', re.IGNORECASE), 'refers to a missing diagram below'),
            (re.compile(r'\bthe\s+checklist\b', re.IGNORECASE) if not checklist_supplied else None,
             'refers to a checklist that is not supplied'),
            (re.compile('\u2014'), 'contains an em dash'),
        )
        for text_path, text in strings:
            for pattern, message in checks:
                if pattern is not None and pattern.search(text):
                    raise ValueError(f'{text_path} {message}.')

    @staticmethod
    def _validate_weekly_outline(
        outline, codes, expected_count=None, indicator_descriptions=None,
        repair_generated_verbs=False, approved_performance_indicators_by_code=None,
    ):
        if not isinstance(outline, dict):
            raise ValueError('The weekly outline must be an object.')
        WeeklyPlanMixin._validate_weekly_generated_text(outline, path='Weekly outline')
        title = outline.get('title')
        if not isinstance(title, str) or not title.strip() or len(title.strip()) > 160:
            raise ValueError('The weekly outline must include a short title.')
        lessons = outline.get('lessons')
        if not isinstance(lessons, list) or not 1 <= len(lessons) <= MAX_WEEKLY_LESSONS:
            raise ValueError(
                f'The weekly outline must contain between 1 and {MAX_WEEKLY_LESSONS} lessons.'
            )
        if expected_count is not None and len(lessons) != expected_count:
            raise ValueError(
                f'The weekly outline must contain exactly {expected_count} lessons.'
            )
        selected = set(codes)
        indicator_descriptions = indicator_descriptions or {}
        approved_performance_indicators_by_code = (
            approved_performance_indicators_by_code or {}
        )
        normalized_lessons = []
        covered = set()
        for index, lesson in enumerate(lessons):
            if not isinstance(lesson, dict):
                raise ValueError(f'Outline lesson {index + 1} must be an object.')
            lesson_title = lesson.get('title')
            focus = lesson.get('focus')
            lesson_codes = lesson.get('indicator_codes')
            if not isinstance(lesson_title, str) or not lesson_title.strip() or len(lesson_title) > 160:
                raise ValueError(f'Outline lesson {index + 1} must include a short title.')
            if (
                not isinstance(lesson_codes, list)
                or not lesson_codes
                or any(not isinstance(code, str) or code not in selected for code in lesson_codes)
            ):
                raise ValueError(
                    f'Outline lesson {index + 1} must assign selected indicator codes.'
                )
            lesson_codes = list(dict.fromkeys(lesson_codes))
            if focus is not None and not isinstance(focus, str):
                raise ValueError(f'Outline lesson {index + 1} focus must be text.')
            if isinstance(focus, str) and len(focus) > 500:
                raise ValueError(f'Outline lesson {index + 1} focus must be 500 characters or fewer.')
            if not isinstance(focus, str) or not focus.strip():
                approved_focus = [
                    outcome
                    for code in lesson_codes
                    for outcome in approved_performance_indicators_by_code.get(code, [])
                ]
                focus = ' '.join(approved_focus) or ' '.join(
                    str(indicator_descriptions.get(code, '')).strip()
                    for code in lesson_codes
                    if str(indicator_descriptions.get(code, '')).strip()
                )
                if not focus:
                    focus = (
                        'Teach and assess the selected official NaCCA indicator(s): '
                        f'{", ".join(lesson_codes)}.'
                    )
                focus = focus[:500].rstrip()
            try:
                outcomes = normalize_lesson_performance_indicators(
                    lesson.get('performance_indicators', []),
                    repair_generated_verbs=repair_generated_verbs,
                )
            except ValueError as exc:
                raise ValueError(
                    f'Outline lesson {index + 1} has an invalid performance indicator: {exc}'
                ) from exc
            covered.update(lesson_codes)
            normalized_lessons.append({
                'title': lesson_title.strip(),
                'focus': focus.strip(),
                'indicator_codes': lesson_codes,
                'performance_indicators': outcomes,
            })
        missing = [code for code in codes if code not in covered]
        if missing:
            raise ValueError(
                f'The outline did not assign every selected indicator ({", ".join(missing)}).'
            )
        return {'title': title.strip(), 'lessons': normalized_lessons}

    @staticmethod
    def _apply_approved_weekly_indicators(lesson, approved_by_code):
        if not isinstance(lesson, dict):
            return
        lesson_codes = lesson.get('indicator_codes')
        if not isinstance(lesson_codes, list):
            return

        approved = []
        has_unapproved_code = False
        for code in lesson_codes:
            outcomes = (
                (approved_by_code.get(code) or [])
                if isinstance(code, str) else []
            )
            if outcomes:
                approved.extend(item for item in outcomes if item not in approved)
            else:
                has_unapproved_code = True
        if not approved:
            return

        if has_unapproved_code:
            generated = lesson.get('performance_indicators')
            if isinstance(generated, list):
                approved.extend(item for item in generated if item not in approved)
        lesson['performance_indicators'] = approved

    @staticmethod
    def _apply_approved_weekly_indicators_to_outline(outline, approved_by_code):
        if not isinstance(outline, dict) or not isinstance(outline.get('lessons'), list):
            return
        for lesson in outline['lessons']:
            WeeklyPlanMixin._apply_approved_weekly_indicators(
                lesson, approved_by_code,
            )

    @staticmethod
    def _missing_weekly_outline_codes(outline, codes):
        lessons = outline.get('lessons') if isinstance(outline, dict) else None
        if not isinstance(lessons, list):
            return list(codes)
        covered = {
            code
            for lesson in lessons if isinstance(lesson, dict)
            for code in (
                lesson.get('indicator_codes')
                if isinstance(lesson.get('indicator_codes'), list) else []
            )
            if isinstance(code, str)
        }
        return [code for code in codes if code not in covered]

    def _weekly_ai_step(self, *, prompt, system_message, indicator_code, max_tokens=None):
        if not WEEKLY_GENERATION_LOCK.acquire(blocking=False):
            response = Response(
                {
                    'error': 'A weekly lesson-plan generation step is already running. Please retry shortly.',
                    'retryable': True,
                    'retry_after_seconds': WEEKLY_STEP_BUDGET_SECONDS,
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
            response['Retry-After'] = str(WEEKLY_STEP_BUDGET_SECONDS)
            return None, response
        try:
            generated, error_msg, provider = self._weekly_ai_generate(
                prompt=prompt,
                system_message=system_message,
                temperature=0.2,
                max_tokens=max_tokens,
                budget_seconds=WEEKLY_STEP_BUDGET_SECONDS,
            )
        except Exception:
            logger.exception(
                'Weekly lesson-plan generation step raised an exception for %s.',
                indicator_code,
            )
            return None, Response(
                {'error': 'This weekly-plan step failed. Your completed steps are saved; retry this step.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        finally:
            WEEKLY_GENERATION_LOCK.release()
        if not isinstance(generated, dict):
            logger.warning(
                'Weekly lesson-plan generation step failed for %s: %s',
                indicator_code, error_msg,
            )
            rate_limit_response = ai_rate_limit_response(error_msg)
            if rate_limit_response is not None:
                return None, rate_limit_response
            return None, Response(
                {'error': 'The AI service could not complete this weekly-plan step. Retry this step.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return (generated, provider), None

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
        if isinstance(value, list):
            if any(not isinstance(item, str) for item in value):
                raise ValueError(f'{field} must contain only text items.')
            value = '\n'.join(item.strip() for item in value if item.strip())
        elif not isinstance(value, str):
            raise ValueError(f'{field} must be text.')
        cleaned = value.strip()
        if required and not cleaned:
            raise ValueError(f'{field} cannot be empty.')
        if len(cleaned) > max_length:
            raise ValueError(f'{field} exceeds the {max_length}-character limit.')
        return cleaned

    @staticmethod
    def _weekly_date_range(value):
        if value is None or value == '':
            return None
        if not isinstance(value, dict):
            raise ValueError('date_range must be an object with start and end dates.')
        start = value.get('start')
        end = value.get('end')
        if (
            not isinstance(start, str)
            or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', start)
            or not isinstance(end, str)
            or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', end)
        ):
            raise ValueError('date_range start and end must be valid YYYY-MM-DD dates.')
        try:
            start_date = date.fromisoformat(start)
            end_date = date.fromisoformat(end)
        except ValueError as exc:
            raise ValueError('date_range contains an invalid calendar date.') from exc
        if end_date < start_date:
            raise ValueError('date_range end must be on or after its start.')
        return {'start': start, 'end': end}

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

    @classmethod
    def _weekly_assessment_questions(cls, value, field, *, minimum=0, maximum=20):
        if not isinstance(value, list) or len(value) < minimum or len(value) > maximum:
            raise ValueError(
                f'{field} must contain between {minimum} and {maximum} items.'
            )

        result = []
        for index, item in enumerate(value):
            if isinstance(item, dict):
                item = item.get('question', item.get('prompt'))
            if not isinstance(item, str) or not item.strip():
                raise ValueError(f'{field}[{index}] must be non-empty text.')
            item = item.strip()
            if len(item) > 1000:
                raise ValueError(f'{field}[{index}] is too long.')
            result.append(item)
        return result

    @classmethod
    def _normalize_phase_retry_payload(cls, generated, phase_name):
        if not isinstance(generated, dict):
            return None

        phase_keys = {
            'phase_1_starter': {'phase_1_starter'},
            'phase_2_main_activities': {
                'phase_2_main_activities',
                'detailed_student_notes',
                'class_exercises',
            },
            'phase_3_reflection': {'phase_3_reflection'},
        }.get(phase_name)
        if not phase_keys:
            return None

        phase_data = generated.get('phase')
        if not isinstance(phase_data, dict) and phase_keys.issubset(generated):
            phase_data = generated

        if not isinstance(phase_data, dict):
            return None

        if phase_name == 'phase_2_main_activities':
            if phase_name in phase_data and isinstance(phase_data[phase_name], dict):
                inner = phase_data[phase_name]
                if 'phase_2_main_activities' in inner:
                    phase_data = inner

            if (
                'class_exercises' not in phase_data
                and isinstance(phase_data.get('detailed_student_notes'), dict)
                and isinstance(phase_data['detailed_student_notes'].get('class_exercises'), list)
            ):
                phase_data = dict(phase_data)
                nested_notes = dict(phase_data['detailed_student_notes'])
                phase_data['class_exercises'] = nested_notes.pop('class_exercises', [])
                phase_data['detailed_student_notes'] = nested_notes

        elif phase_name in {'phase_1_starter', 'phase_3_reflection'}:
            if (
                phase_name in phase_data
                and isinstance(phase_data[phase_name], dict)
                and phase_name in phase_data[phase_name]
                and isinstance(phase_data[phase_name][phase_name], dict)
            ):
                phase_data = {phase_name: phase_data[phase_name][phase_name]}
            elif not phase_keys.issubset(phase_data):
                phase_data = {phase_name: phase_data}

        if not isinstance(phase_data, dict) or not phase_keys.issubset(phase_data):
            return None

        return phase_data

    def _normalise_weekly_lesson(self, lesson, index, selected_by_code, available_minutes):
        if not isinstance(lesson, dict):
            raise ValueError(f'Lesson {index + 1} must be an object.')
        self._validate_weekly_generated_text(lesson, path=f'Lesson {index + 1}')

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
        if planned_minutes < available_minutes:
            raise ValueError(
                f'Lesson {index + 1} uses {planned_minutes} of {available_minutes} '
                'available minutes. Add meaningful guided practice, learner practice, '
                'or feedback so the lesson uses its full scheduled time.'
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

        questions = self._weekly_assessment_questions(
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
            minimum=1,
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
        try:
            performance_indicators = normalize_lesson_performance_indicators(
                lesson.get('performance_indicators'),
                maximum=4,
            )
        except ValueError as exc:
            raise ValueError(
                f'Lesson {index + 1} has an invalid performance indicator: {exc}'
            ) from exc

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

    def _weekly_missing_phases(self, lesson, index):
        phases = lesson.get('phases')
        phases = phases if isinstance(phases, dict) else {}
        missing = []

        try:
            starter = phases.get('phase_1_starter')
            if not isinstance(starter, dict):
                raise ValueError
            minutes = self._weekly_minutes(starter.get('duration_minutes'))
            if minutes is None or minutes < 1:
                raise ValueError
            self._weekly_text(starter.get('teacher_activities'), f'Lesson {index + 1} Starter teacher activities')
            self._weekly_text(starter.get('learner_activities'), f'Lesson {index + 1} Starter learner activities')
        except ValueError:
            missing.append('phase_1_starter')

        try:
            steps = phases.get('phase_2_main_activities')
            if not isinstance(steps, list) or not 1 <= len(steps) <= 5:
                raise ValueError
            for step_index, step in enumerate(steps):
                if not isinstance(step, dict):
                    raise ValueError
                minutes = self._weekly_minutes(step.get('duration_minutes'))
                if minutes is None or minutes < 1:
                    raise ValueError
                self._weekly_text(step.get('title'), f'Lesson {index + 1} Main activity {step_index + 1} title')
                self._weekly_text(step.get('teacher_activities'), f'Lesson {index + 1} Main activity teacher activities')
                self._weekly_text(step.get('learner_activities'), f'Lesson {index + 1} Main activity learner activities')
            notes = phases.get('detailed_student_notes')
            if not isinstance(notes, (str, dict)) or not notes:
                raise ValueError
            self._weekly_list(
                phases.get('class_exercises'),
                f'Lesson {index + 1} class exercises',
                minimum=2,
                maximum=6,
            )
        except ValueError:
            missing.append('phase_2_main_activities')

        try:
            reflection = phases.get('phase_3_reflection')
            if not isinstance(reflection, dict):
                raise ValueError
            minutes = self._weekly_minutes(reflection.get('duration_minutes'))
            if minutes is None or minutes < 1:
                raise ValueError
            self._weekly_text(reflection.get('summary_plenary'), f'Lesson {index + 1} Reflection summary')
            self._weekly_assessment_questions(
                reflection.get('formative_assessment_questions'),
                f'Lesson {index + 1} formative assessment questions',
                minimum=2,
                maximum=6,
            )
            self._weekly_list(
                reflection.get('homework_or_project'),
                f'Lesson {index + 1} compulsory homework',
                minimum=1,
                maximum=4,
            )
        except ValueError:
            missing.append('phase_3_reflection')
        return missing

    def _validate_partial_weekly_lesson(self, lesson, index, selected_by_code, available_minutes):
        if not isinstance(lesson, dict):
            raise ValueError(f'Lesson {index + 1} must be an object.')
        self._validate_weekly_generated_text(lesson, path=f'Lesson {index + 1}')
        self._weekly_text(lesson.get('title'), f'Lesson {index + 1} title', max_length=160)
        self._weekly_text(lesson.get('focus'), f'Lesson {index + 1} focus', max_length=500)
        codes = lesson.get('indicator_codes')
        if (
            not isinstance(codes, list)
            or not codes
            or any(not isinstance(code, str) or code not in selected_by_code for code in codes)
        ):
            raise ValueError(f'Lesson {index + 1} must name only selected indicators.')
        self._weekly_list(
            lesson.get('teaching_learning_materials'),
            f'Lesson {index + 1} teaching and learning materials',
            minimum=1,
            maximum=12,
        )
        try:
            normalize_lesson_performance_indicators(
                lesson.get('performance_indicators'),
                maximum=4,
            )
        except ValueError as exc:
            raise ValueError(
                f'Lesson {index + 1} has an invalid performance indicator: {exc}'
            ) from exc
        missing = self._weekly_missing_phases(lesson, index)
        if not missing:
            self._normalise_weekly_lesson(lesson, index, selected_by_code, available_minutes)
            complete_lesson = dict(lesson)
            complete_lesson.pop('missing_phases', None)
            return complete_lesson
        return {**lesson, 'missing_phases': missing}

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

        try:
            term = self._weekly_text(
                request.data.get('term', ''), 'term', required=False, max_length=80,
            )
            class_stream = self._weekly_text(
                request.data.get('class_stream', ''), 'class_stream',
                required=False, max_length=80,
            )
            date_range = self._weekly_date_range(request.data.get('date_range'))
        except ValueError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        lesson_count_mode = request.data.get('lesson_count_mode', 'ai_decide')
        if lesson_count_mode not in {'ai_decide', 'teacher_selected'}:
            return Response(
                {'error': "lesson_count_mode must be 'ai_decide' or 'teacher_selected'."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        requested_lesson_count = None
        if lesson_count_mode == 'teacher_selected':
            raw_lesson_count = request.data.get('lesson_count')
            if isinstance(raw_lesson_count, bool) or not str(raw_lesson_count or '').isdigit():
                return Response(
                    {'error': 'lesson_count must be a whole number from 1 to 5.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            requested_lesson_count = int(raw_lesson_count)
            if not 1 <= requested_lesson_count <= MAX_WEEKLY_LESSONS:
                return Response(
                    {'error': f'lesson_count must be between 1 and {MAX_WEEKLY_LESSONS}.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        try:
            supplied_days = request.data.get('teaching_days', [])
            supplied_days = [] if supplied_days is None else supplied_days
            requested_teaching_days = self._weekly_list(
                supplied_days,
                'teaching_days',
                maximum=5,
                max_item_length=12,
            )
        except ValueError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        valid_weekdays = ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday')
        if any(day not in valid_weekdays for day in requested_teaching_days):
            return Response(
                {'error': 'teaching_days may contain only Monday through Friday.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if len(set(requested_teaching_days)) != len(requested_teaching_days):
            return Response(
                {'error': 'teaching_days must not contain duplicate weekdays.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        requested_teaching_days = [
            day for day in valid_weekdays if day in requested_teaching_days
        ]
        if (
            lesson_count_mode == 'teacher_selected'
            and requested_teaching_days
            and len(requested_teaching_days) != requested_lesson_count
        ):
            return Response(
                {'error': 'When teaching_days are supplied, their count must match lesson_count.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        expected_lesson_count = requested_lesson_count
        if expected_lesson_count is None and requested_teaching_days:
            expected_lesson_count = len(requested_teaching_days)
        lesson_count_instruction = (
            f'Create exactly {expected_lesson_count} lessons.'
            if expected_lesson_count is not None
            else f'Return between 1 and {MAX_WEEKLY_LESSONS} lessons.'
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
                'nb_alerts': item.nb_alerts or [],
                'projects': item.projects or [],
            })
        context_json = json.dumps(contexts, ensure_ascii=False)
        selected_indicators_json = json.dumps(
            [
                {'code': item.code, 'description': item.description}
                for item in indicators
            ],
            ensure_ascii=False,
        )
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

        approved_indicators_by_code = {}
        raw_indicators_by_code = request.data.get(
            'approved_performance_indicators_by_code',
        )
        if isinstance(raw_indicators_by_code, dict):
            for code, values in raw_indicators_by_code.items():
                if code not in codes or not isinstance(values, list) or not values:
                    continue
                try:
                    approved_indicators_by_code[code] = (
                        normalize_lesson_performance_indicators(
                            values, minimum=1, maximum=5,
                        )
                    )
                except ValueError as exc:
                    return Response(
                        {'error': f'Invalid approved performance indicators for {code}: {exc}'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

        raw_approved_indicators = request.data.get(
            'approved_performance_indicators',
            [],
        )
        if not isinstance(raw_approved_indicators, list):
            raw_approved_indicators = []
        approved_indicators = []
        if (
            len(codes) == 1
            and codes[0] not in approved_indicators_by_code
            and raw_approved_indicators
        ):
            try:
                approved_indicators = normalize_lesson_performance_indicators(
                    raw_approved_indicators, minimum=1, maximum=5,
                )
            except ValueError as exc:
                return Response(
                    {'error': f'Invalid approved performance indicators: {exc}'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            approved_indicators_by_code[codes[0]] = approved_indicators
        elif approved_indicators_by_code:
            approved_indicators = [
                outcome
                for code in codes
                for outcome in approved_indicators_by_code.get(code, [])
            ]
        teacher_indicators_context = json.dumps(
            approved_indicators_by_code, ensure_ascii=False,
        )
        poetry_source_context = has_poetry_source_context(
            contexts,
            approved_indicators_by_code,
            approved_indicators,
            teacher_notes,
        )
        try:
            teacher_source_material = normalize_teacher_source_material(
                request.data.get('teacher_source_material'),
                poetry_context=poetry_source_context,
            )
        except ValueError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        teacher_source_directive = build_teacher_source_directive(
            teacher_source_material,
        )

        step = request.data.get('weekly_plan_step')
        if isinstance(step, str) and step in {'outline', 'lesson', 'phase'}:
            outline = None
            if step in {'lesson', 'phase'}:
                try:
                    raw_outline = request.data.get('weekly_outline')
                    self._apply_approved_weekly_indicators_to_outline(
                        raw_outline, approved_indicators_by_code,
                    )
                    outline = self._validate_weekly_outline(
                        raw_outline, codes,
                        expected_count=expected_lesson_count,
                        indicator_descriptions={
                            code: by_code[code].description for code in codes
                        },
                        approved_performance_indicators_by_code=approved_indicators_by_code,
                    )
                    lesson_index = int(request.data.get('lesson_index'))
                except (TypeError, ValueError) as exc:
                    return Response(
                        {'error': f'Invalid weekly lesson request: {exc}'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                if not 0 <= lesson_index < len(outline['lessons']):
                    return Response(
                        {'error': 'The requested lesson is not in the weekly outline.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                if step == 'phase':
                    phase_name = request.data.get('phase_name')
                    if phase_name not in {
                        'phase_1_starter',
                        'phase_2_main_activities',
                        'phase_3_reflection',
                    }:
                        return Response(
                            {'error': 'The requested lesson phase is not supported.'},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                    current_lesson = request.data.get('weekly_lesson')
                    try:
                        if set(current_lesson.get('indicator_codes', [])) != set(
                            outline['lessons'][lesson_index]['indicator_codes']
                        ):
                            raise ValueError('The lesson does not match its approved indicator assignment.')
                        missing_phases = self._weekly_missing_phases(current_lesson, lesson_index)
                        if phase_name not in missing_phases:
                            raise ValueError('The requested phase is not missing.')
                    except (AttributeError, TypeError, ValueError) as exc:
                        return Response(
                            {'error': f'Invalid weekly phase retry request: {exc}'},
                            status=status.HTTP_400_BAD_REQUEST,
                        )

            if step == 'outline':
                step_system = render_prompt(
                    'weekly_plan/outline/instructions.txt',
                    {
                        'SUBJECT_NAME': subject.name,
                        'LEVEL_NAME': level.name,
                        'SUB_STRAND_NAME': sub_strand.name,
                        'OFFICIAL_CURRICULUM_CONTEXT': context_json,
                        'SELECTED_INDICATORS': selected_indicators_json,
                        'TEACHER_APPROVED_PERFORMANCE_INDICATORS': teacher_indicators_context,
                        'LESSON_COUNT_INSTRUCTION': lesson_count_instruction,
                        'DURATION_MINUTES': duration_minutes,
                        'SUBJECT_PEDAGOGY_GUIDANCE': build_pedagogy_directive(subject.name),
                    },
                )
                step_system = f'{step_system}\n\n{teacher_source_directive}'
                weekly_context = [
                    f'Term: {term}' if term else '',
                    f'Class/stream: {class_stream}' if class_stream else '',
                    f'Date range: {date_range["start"]} to {date_range["end"]}' if date_range else '',
                    f'Teaching days: {", ".join(requested_teaching_days)}' if requested_teaching_days else '',
                ]
                step_prompt = render_prompt(
                    'weekly_plan/outline/request.txt',
                    {
                        'WEEK_NUMBER': week_number,
                        'WEEKLY_CONTEXT': '; '.join((item for item in weekly_context if item)),
                        'DURATION_MINUTES': duration_minutes,
                        'CLASS_SIZE': class_size,
                        'TEACHER_GUIDANCE': teacher_notes or 'None provided.',
                        'SELECTED_INDICATORS': selected_indicators_json,
                    },
                )
                result, error_response = self._weekly_ai_step(
                    prompt=step_prompt,
                    system_message=step_system,
                    indicator_code=primary_indicator.code,
                )
                if error_response:
                    return error_response
                generated, provider = result
                self._apply_approved_weekly_indicators_to_outline(
                    generated, approved_indicators_by_code,
                )
                try:
                    clean_outline = self._validate_weekly_outline(
                        generated, codes, expected_count=expected_lesson_count,
                        indicator_descriptions={
                            code: by_code[code].description for code in codes
                        },
                        repair_generated_verbs=True,
                        approved_performance_indicators_by_code=approved_indicators_by_code,
                    )
                except ValueError as exc:
                    missing_codes = self._missing_weekly_outline_codes(generated, codes)
                    if not missing_codes or not str(exc).startswith(
                        'The outline did not assign every selected indicator ('
                    ):
                        return Response(
                            {'error': f'The generated weekly outline was incomplete: {exc} Retry the outline step.'},
                            status=status.HTTP_502_BAD_GATEWAY,
                        )

                    repair_system = render_prompt(
                        'weekly_plan/outline/repair_instructions.txt',
                        {
                            'SELECTED_INDICATORS': selected_indicators_json,
                            'MISSING_INDICATOR_CODES': json.dumps(missing_codes),
                            'TEACHER_APPROVED_PERFORMANCE_INDICATORS': teacher_indicators_context,
                            'EXPECTED_LESSON_COUNT': (
                                expected_lesson_count if expected_lesson_count is not None
                                else len(generated.get('lessons', []))
                            ),
                        },
                    )
                    repair_system = f'{repair_system}\n\n{teacher_source_directive}'
                    repair_prompt = render_prompt(
                        'weekly_plan/outline/repair_request.txt',
                        {
                            'ORIGINAL_OUTLINE': json.dumps(generated, ensure_ascii=False),
                            'SELECTED_INDICATORS': selected_indicators_json,
                            'MISSING_INDICATOR_CODES': json.dumps(missing_codes),
                        },
                    )
                    repaired_result, repair_error = self._weekly_ai_step(
                        prompt=repair_prompt,
                        system_message=repair_system,
                        indicator_code=primary_indicator.code,
                    )
                    if repair_error:
                        return Response(
                            {
                                'error': (
                                    'The weekly outline omitted selected indicator(s) '
                                    f'{", ".join(missing_codes)}, and automatic repair failed. '
                                    'Retry the outline step.'
                                ),
                                'missing_indicator_codes': missing_codes,
                            },
                            status=status.HTTP_502_BAD_GATEWAY,
                        )
                    repaired_outline, provider = repaired_result
                    self._apply_approved_weekly_indicators_to_outline(
                        repaired_outline, approved_indicators_by_code,
                    )
                    try:
                        clean_outline = self._validate_weekly_outline(
                            repaired_outline, codes,
                            expected_count=expected_lesson_count,
                            indicator_descriptions={
                                code: by_code[code].description for code in codes
                            },
                            approved_performance_indicators_by_code=approved_indicators_by_code,
                        )
                    except ValueError as repair_exc:
                        return Response(
                            {
                                'error': (
                                    'Automatic repair returned an invalid weekly outline: '
                                    f'{repair_exc} '
                                    'Retry the outline step.'
                                ),
                                'missing_indicator_codes': self._missing_weekly_outline_codes(
                                    repaired_outline, codes,
                                ),
                            },
                            status=status.HTTP_502_BAD_GATEWAY,
                        )

                try:
                    for index, outline_lesson in enumerate(clean_outline['lessons']):
                        outline_lesson['official_indicators'] = [
                            {
                                'code': code,
                                'description': by_code[code].description,
                            }
                            for code in outline_lesson['indicator_codes']
                        ]
                        if requested_teaching_days:
                            outline_lesson['weekday'] = requested_teaching_days[index]
                except ValueError as exc:
                    return Response(
                        {'error': f'The generated weekly outline was incomplete: {exc} Retry the outline step.'},
                        status=status.HTTP_502_BAD_GATEWAY,
                    )
                return Response({
                    'weekly_plan': True,
                    'weekly_plan_step': 'outline',
                    'weekly_outline': clean_outline,
                    '_provider': provider,
                })

            selected_lesson = outline['lessons'][lesson_index]
            lesson_contexts = [
                context for context in contexts
                if context['indicator_code'] in selected_lesson['indicator_codes']
            ]
            if step == 'phase':
                phase_name = request.data['phase_name']
                phase_instructions = {
                    'phase_1_starter': (
                        'Return phase_1_starter with duration_minutes, teacher_activities, '
                        'and learner_activities.'
                    ),
                    'phase_2_main_activities': (
                        'Return phase_2_main_activities (one to five complete activities), '
                        'detailed_student_notes, and class_exercises (at least two).'
                    ),
                    'phase_3_reflection': (
                        'Return phase_3_reflection with duration_minutes, summary_plenary, '
                        'at least two formative_assessment_questions, and homework_or_project.'
                    ),
                }[phase_name]
                phase_system = render_prompt(
                    'weekly_plan/phase_retry/instructions.txt',
                    {
                        'PHASE_NAME': phase_name,
                        'SUBJECT_NAME': subject.name,
                        'LEVEL_NAME': level.name,
                        'SUB_STRAND_NAME': sub_strand.name,
                        'LESSON_CURRICULUM_CONTEXT': json.dumps(lesson_contexts, ensure_ascii=False),
                        'APPROVED_LESSON_OUTLINE': json.dumps(selected_lesson, ensure_ascii=False),
                        'CURRENT_LESSON_CONTENT': json.dumps(request.data['weekly_lesson'], ensure_ascii=False),
                        'DURATION_MINUTES': duration_minutes,
                        'REQUESTED_PHASE_JSON_SHAPE': json.dumps({
                            'phase': {
                                phase_name: (
                                    {
                                        'phase_2_main_activities': [{
                                            'title': 'A complete main activity title',
                                            'duration_minutes': 20,
                                            'teacher_activities': '1. State the first teacher action. 2. Demonstrate the next action.',
                                            'learner_activities': '1. Learners complete the first task. 2. Learners share their work.',
                                            'core_competencies_applied': ['Communication and collaboration'],
                                        }],
                                        'detailed_student_notes': {
                                            'title': 'Key concepts and vocabulary',
                                            'sections': [{
                                                'heading': 'Key ideas',
                                                'kind': 'bullets',
                                                'points': ['Complete learner-facing point.'],
                                            }],
                                        },
                                        'class_exercises': [
                                            'Complete, answerable learner-facing exercise one.',
                                            'Complete, answerable learner-facing exercise two.',
                                        ],
                                    } if phase_name == 'phase_2_main_activities' else {'...': 'phase content'}
                                )
                            }
                        }, ensure_ascii=False),
                        'SUBJECT_PEDAGOGY_GUIDANCE': build_pedagogy_directive(subject.name),
                    },
                )
                phase_system = f'{phase_system}\n\n{teacher_source_directive}'
                phase_prompt = render_prompt(
                    'weekly_plan/phase_retry/request.txt',
                    {
                        'LESSON_NUMBER': lesson_index + 1,
                        'TOTAL_LESSONS': len(outline['lessons']),
                        'WEEK_NUMBER': week_number,
                        'CLASS_SIZE': class_size,
                        'TEACHER_GUIDANCE': teacher_notes or 'None provided.',
                        'PHASE_NAME': phase_name,
                        'PHASE_REQUIREMENTS': phase_instructions,
                    },
                )
                phase_keys = {
                    'phase_1_starter': {'phase_1_starter'},
                    'phase_2_main_activities': {
                        'phase_2_main_activities',
                        'detailed_student_notes',
                        'class_exercises',
                    },
                    'phase_3_reflection': {'phase_3_reflection'},
                }[phase_name]
                validation_error = None
                provider = None
                phase_data = None
                for attempt in range(2):
                    result, error_response = self._weekly_ai_step(
                        prompt=phase_prompt,
                        system_message=phase_system,
                        indicator_code=primary_indicator.code,
                    )
                    if error_response:
                        return error_response
                    generated, provider = result
                    phase_data = self._normalize_phase_retry_payload(generated, phase_name)
                    if not phase_data or not phase_keys.issubset(phase_data):
                        validation_error = 'The AI returned an incomplete phase.'
                        continue
                    try:
                        updated_lesson = dict(request.data['weekly_lesson'])
                        current_phases = updated_lesson.get('phases')
                        updated_phases = dict(current_phases) if isinstance(current_phases, dict) else {}
                        updated_phases.update({
                            key: phase_data[key]
                            for key in phase_keys
                            if key in phase_data
                        })
                        updated_lesson['phases'] = updated_phases
                        updated_lesson = self._validate_partial_weekly_lesson(
                            updated_lesson, lesson_index, by_code, int(duration_minutes),
                        )
                        remaining_phases = updated_lesson.get('missing_phases', [])
                        if phase_name in remaining_phases:
                            raise ValueError('The returned phase did not pass validation.')
                        validation_error = None
                        break
                    except (TypeError, ValueError) as exc:
                        validation_error = str(exc)
                        logger.warning(
                            'Lesson %s %s AI output failed validation on attempt %s: %s',
                            lesson_index + 1, phase_name, attempt + 1, exc,
                        )

                if validation_error or not phase_data:
                    logger.warning(
                        'Lesson %s %s remained invalid after automatic repair; diagnostic: %s',
                        lesson_index + 1, phase_name, validation_error,
                    )
                    return Response(
                        {
                            'error': 'The lesson could not be completed. Please try generating this phase again.',
                            'error_code': 'ai_output_invalid',
                            'retryable': True,
                        },
                        status=status.HTTP_502_BAD_GATEWAY,
                    )
                return Response({
                    'weekly_plan': True,
                    'weekly_plan_step': 'phase',
                    'lesson_index': lesson_index,
                    'phase_name': phase_name,
                    'lesson': updated_lesson,
                    '_provider': provider,
                })

            step_system = render_prompt(
                'weekly_plan/lesson/instructions.txt',
                {
                    'SUBJECT_NAME': subject.name,
                    'LEVEL_NAME': level.name,
                    'SUB_STRAND_NAME': sub_strand.name,
                    'LESSON_CURRICULUM_CONTEXT': json.dumps(lesson_contexts, ensure_ascii=False),
                    'APPROVED_LESSON_OUTLINE': json.dumps(selected_lesson, ensure_ascii=False),
                    'DURATION_MINUTES': duration_minutes,
                    'SUBJECT_PEDAGOGY_GUIDANCE': build_pedagogy_directive(subject.name),
                },
            )
            step_system = f'{step_system}\n\n{teacher_source_directive}'
            step_prompt = render_prompt(
                'weekly_plan/lesson/request_schema.txt',
                {
                    'LESSON_NUMBER': lesson_index + 1,
                    'TOTAL_LESSONS': len(outline['lessons']),
                    'WEEK_NUMBER': week_number,
                    'CLASS_SIZE': class_size,
                    'TEACHER_GUIDANCE': teacher_notes or 'None provided.',
                    'DURATION_MINUTES': duration_minutes,
                    'SELECTED_INDICATOR_CODES': json.dumps(selected_lesson['indicator_codes']),
                },
            )
            result, error_response = self._weekly_ai_step(
                prompt=step_prompt,
                system_message=step_system,
                indicator_code=primary_indicator.code,
            )
            if error_response:
                return error_response
            generated, provider = result
            lesson = generated.get('lesson')
            if lesson is None and {
                'title', 'focus', 'indicator_codes',
            }.issubset(generated):
                lesson = generated
            if not isinstance(lesson, dict):
                return Response(
                    {'error': f'Lesson {lesson_index + 1} was not returned. Retry this lesson.'},
                    status=status.HTTP_502_BAD_GATEWAY,
                )
            lesson['performance_indicators'] = selected_lesson['performance_indicators']
            try:
                normalised = self._validate_partial_weekly_lesson(
                    lesson, lesson_index, by_code, int(duration_minutes),
                )
            except ValueError as exc:
                return Response(
                    {'error': f'Lesson {lesson_index + 1} was incomplete: {exc} Retry this lesson.'},
                    status=status.HTTP_502_BAD_GATEWAY,
                )
            if set(normalised['indicator_codes']) != set(selected_lesson['indicator_codes']):
                return Response(
                    {'error': f'Lesson {lesson_index + 1} did not match the approved indicator assignment. Retry this lesson.'},
                    status=status.HTTP_502_BAD_GATEWAY,
                )
            lesson = normalised
            lesson['title'] = selected_lesson['title']
            lesson['focus'] = selected_lesson['focus']
            lesson['performance_indicators'] = selected_lesson['performance_indicators']
            return Response({
                'weekly_plan': True,
                'weekly_plan_step': 'lesson',
                'lesson_index': lesson_index,
                'lesson': lesson,
                '_provider': provider,
            })

        if step == 'finalize':
            try:
                raw_outline = request.data.get('weekly_outline')
                self._apply_approved_weekly_indicators_to_outline(
                    raw_outline, approved_indicators_by_code,
                )
                outline = self._validate_weekly_outline(
                    raw_outline, codes,
                    expected_count=expected_lesson_count,
                    indicator_descriptions={
                        code: by_code[code].description for code in codes
                    },
                    approved_performance_indicators_by_code=approved_indicators_by_code,
                )
                for index, outline_lesson in enumerate(outline['lessons']):
                    if requested_teaching_days:
                        outline_lesson['weekday'] = requested_teaching_days[index]
                raw_lessons = request.data.get('weekly_lessons')
                if not isinstance(raw_lessons, list) or len(raw_lessons) != len(outline['lessons']):
                    raise ValueError('Every outlined lesson must be completed before finalizing.')
                teaching_days = [
                    self._normalise_weekly_lesson(
                        lesson, index, by_code, int(duration_minutes),
                    )
                    for index, lesson in enumerate(raw_lessons)
                ]
                for index, lesson in enumerate(teaching_days):
                    if set(lesson['indicator_codes']) != set(outline['lessons'][index]['indicator_codes']):
                        raise ValueError(f'Lesson {index + 1} does not match its approved indicator assignment.')
                    if (
                        raw_lessons[index].get('title') != outline['lessons'][index]['title']
                        or raw_lessons[index].get('focus') != outline['lessons'][index]['focus']
                        or raw_lessons[index].get('performance_indicators')
                        != outline['lessons'][index]['performance_indicators']
                    ):
                        raise ValueError(f'Lesson {index + 1} does not match the approved outline.')
                    if requested_teaching_days:
                        lesson['weekday'] = requested_teaching_days[index]
                generated = {'title': outline['title'], 'lessons': raw_lessons}
                provider = 'multi-step'
            except (TypeError, ValueError) as exc:
                return Response(
                    {'error': f'The weekly plan cannot be finalized: {exc}'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        elif step not in (None, '', 'complete'):
            return Response(
                {'error': "weekly_plan_step must be 'outline', 'lesson', 'phase', or 'finalize'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        system_prompt = render_prompt(
            'weekly_plan/complete/instructions.txt',
            {
                'SUBJECT_NAME': subject.name,
                'LEVEL_NAME': level.name,
                'SUB_STRAND_NAME': sub_strand.name,
                'OFFICIAL_CURRICULUM_CONTEXT': json.dumps(contexts, ensure_ascii=False),
                'TEACHER_APPROVED_PERFORMANCE_INDICATORS': teacher_indicators_context,
                'LESSON_COUNT_INSTRUCTION': lesson_count_instruction,
                'DURATION_MINUTES': duration_minutes,
                'SUBJECT_PEDAGOGY_GUIDANCE': build_pedagogy_directive(subject.name),
            },
        )
        system_prompt = f'{system_prompt}\n\n{teacher_source_directive}'
        user_prompt = render_prompt(
            'weekly_plan/complete/request_schema.txt',
            {
                'WEEK_NUMBER': week_number,
                'DURATION_MINUTES': duration_minutes,
                'CLASS_SIZE': class_size,
                'TEACHER_GUIDANCE': teacher_notes or 'None provided.',
                'TEACHER_APPROVED_PERFORMANCE_INDICATORS': teacher_indicators_context,
            },
        )

        if step != 'finalize':
            if not WEEKLY_GENERATION_LOCK.acquire(blocking=False):
                response = Response(
                    {
                        'error': 'A weekly lesson plan is already being generated. Please retry shortly.',
                        'retryable': True,
                        'retry_after_seconds': WEEKLY_STEP_BUDGET_SECONDS,
                    },
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
                response['Retry-After'] = str(WEEKLY_STEP_BUDGET_SECONDS)
                return response
            try:
                generated, error_msg, provider = self._weekly_ai_generate(
                    prompt=user_prompt,
                    system_message=system_prompt,
                    temperature=0.2,
                    budget_seconds=WEEKLY_STEP_BUDGET_SECONDS,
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
                rate_limit_response = ai_rate_limit_response(error_msg)
                if rate_limit_response is not None:
                    return rate_limit_response
                return Response(
                    {'error': 'The AI service could not generate this weekly plan. Please try again.'},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )

        try:
            self._validate_weekly_generated_text(generated, path='Weekly plan')
        except ValueError as exc:
            logger.warning('Rejected weekly lesson-plan text for %s: %s', primary_indicator.code, exc)
            return Response(
                {'error': f'The generated weekly plan failed a text safety check: {exc} Please retry.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        raw_lessons = generated.get('lessons')
        if not isinstance(raw_lessons, list) or not 1 <= len(raw_lessons) <= MAX_WEEKLY_LESSONS:
            return Response(
                {'error': f'The generated plan must contain between 1 and {MAX_WEEKLY_LESSONS} complete lessons. Please retry.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        for lesson in raw_lessons:
            self._apply_approved_weekly_indicators(
                lesson, approved_indicators_by_code,
            )
        if expected_lesson_count is not None and len(raw_lessons) != expected_lesson_count:
            return Response(
                {'error': f'The generated weekly plan must contain exactly {expected_lesson_count} lessons. Please retry.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        try:
            teaching_days = [
                self._normalise_weekly_lesson(
                    lesson, index, by_code, int(duration_minutes),
                )
                for index, lesson in enumerate(raw_lessons)
            ]
            if requested_teaching_days:
                for index, lesson in enumerate(teaching_days):
                    lesson['weekday'] = requested_teaching_days[index]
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
        teacher_name = ''
        school_name = ''
        if request.user.is_authenticated:
            teacher_name = request.user.get_full_name().strip() or request.user.get_username()
            school = getattr(request.user, 'school', None)
            school_name = getattr(school, 'name', '') if school else ''
        metadata = {
            'subject': subject.name,
            'level': level.name,
            'teacher_name': teacher_name,
            'school_name': school_name,
            'term': term,
            'class_stream': class_stream,
            'date_range': date_range,
            'teaching_days': requested_teaching_days,
            'lesson_count_mode': lesson_count_mode,
            'requested_lesson_count': requested_lesson_count,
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
                    'nb_alerts': item.nb_alerts or [],
                    'projects': item.projects or [],
                }
                for item in indicators
            ],
            'core_competencies': normalise_nacca_core_competencies(list(dict.fromkeys(
                competency
                for item in indicators
                for competency in (item.core_competencies or [])
            ))),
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
        plan = enforce_nacca_core_competencies({
            'doc_type': GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN,
            'artifact_type': 'weekly_lesson_plan',
            'weekly_plan': True,
            'weekly_plan_status': 'complete',
            'curriculum_metadata': metadata,
            'lesson_overview': {
                'subject': subject.name,
                'level': level.name,
                'term': term,
                'class_stream': class_stream,
                'date_range': date_range,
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
        })
        plan['_teacher_source_material'] = teacher_source_material
        apply_teacher_source_material_to_plan(plan, teacher_source_material)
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

        kwargs['provider_override'] = AIService.PROVIDER_OPENROUTER
        return AIService.generate_chat_json(*args, **kwargs)
