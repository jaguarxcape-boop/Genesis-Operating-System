import json
import uuid
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from accounts.models import School
from lessons.models import (
    CurriculumContentStandard,
    CurriculumIndicator,
    CurriculumLevel,
    CurriculumStrand,
    CurriculumSubStrand,
    CurriculumSubject,
    PublicPlanGeneration,
)
from lessons.test_lesson_stream_parser import SAMPLE_LESSON_STREAM


def _parse_sse_events(chunks):
    raw = ''.join(
        part.decode('utf-8') if isinstance(part, bytes) else str(part)
        for part in chunks
    )
    events = []
    for frame in raw.split('\n\n'):
        frame = frame.strip()
        if not frame:
            continue
        event_name = 'message'
        data_lines = []
        for line in frame.splitlines():
            if line.startswith('event:'):
                event_name = line[len('event:'):].strip()
            elif line.startswith('data:'):
                data_lines.append(line[len('data:'):].strip())
        if data_lines:
            events.append((event_name, json.loads('\n'.join(data_lines))))
    return events


@override_settings(
    LESSON_PLAN_STREAMING_ENABLED=True,
    PUBLIC_AI_LESSON_PLAN_THROTTLING_ENABLED=False,
)
class StreamLessonPlanViewTests(TestCase):
    def setUp(self):
        self.school = School.objects.create(name='Stream School', subdomain='stream-school')
        self.teacher = get_user_model().objects.create_user(
            username='stream.teacher@stream-school',
            password='test-password',
            school=self.school,
        )
        self.client = APIClient(HTTP_HOST='stream-school.genesisengine.org')
        self.client.force_authenticate(user=self.teacher)

        self.subject = CurriculumSubject.objects.create(name='Science', code='SCI-ST')
        self.level = CurriculumLevel.objects.create(name='JHS 1', code='B7')
        self.strand = CurriculumStrand.objects.create(
            subject=self.subject, level=self.level, code='B7.2', name='Cycles',
        )
        self.sub_strand = CurriculumSubStrand.objects.create(
            strand=self.strand, code='B7.2.2', name='Life Cycle of Organisms',
        )
        self.standard = CurriculumContentStandard.objects.create(
            sub_strand=self.sub_strand,
            code='B7.2.2.1',
            description='Life cycle of the housefly.',
        )
        self.indicator = CurriculumIndicator.objects.create(
            content_standard=self.standard,
            code='B7.2.2.1.1',
            description='Describe the life cycle of the housefly.',
            exemplars=['Observe stages of a housefly.'],
        )
        self.outcome = 'Learners can describe the four stages of the life cycle of the housefly.'
        self.outline = {
            'title': 'Housefly Life Cycle',
            'sequence_rationale': 'One focused 60-minute lesson covers the four stages of the housefly life cycle.',
            'lessons': [{
                'day_number': 1,
                'weekday': 'Monday',
                'title': 'Lesson 1: Housefly Life Cycle',
                'focus': 'Describe the four stages of the housefly life cycle.',
                'indicator_codes': [self.indicator.code],
                'official_indicators': [{'code': self.indicator.code, 'description': self.indicator.description}],
                'performance_indicators': [self.outcome],
                'indicator_coverage': [{
                    'indicator_code': self.indicator.code,
                    'performance_indicator': self.outcome,
                    'teaching_evidence': 'Learners sequence stage cards in groups.',
                    'assessment_evidence': 'Learners list the four stages in order.',
                    'source_evidence': [],
                    'source_note': '',
                }],
            }],
        }
        self.base_payload = {
            'indicator_code': self.indicator.code,
            'subject': self.subject.name,
            'level': self.level.name,
            'weekly_plan': True,
            'indicator_codes': [self.indicator.code],
            'lesson_count_mode': 'teacher_selected',
            'lesson_count': 1,
            'duration_minutes': 60,
            'class_size': 35,
            'approved_performance_indicators_by_code': {self.indicator.code: [self.outcome]},
        }

    def test_stream_lesson_emits_sse_events_headers_and_valid_complete_payload(self):
        chunks = [SAMPLE_LESSON_STREAM[i:i + 40] for i in range(0, len(SAMPLE_LESSON_STREAM), 40)]

        with patch(
            'lessons.views.stream_lesson.AIService.get_provider_config',
            return_value={'openrouter_api_key': 'test-key', 'openrouter_models': ['test-model']},
        ), patch(
            'lessons.views.stream_lesson.AIService.stream_openrouter_text',
            return_value=(iter(chunks), lambda: None),
        ):
            response = self.client.post(
                '/api/lessons/stream-plan/',
                {
                    **self.base_payload,
                    'weekly_plan_step': 'lesson',
                    'weekly_outline': self.outline,
                    'lesson_index': 0,
                },
                format='json',
                HTTP_ACCEPT='text/event-stream',
            )
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response['X-Accel-Buffering'], 'no')
            self.assertEqual(response['Content-Encoding'], 'identity')
            events = _parse_sse_events(list(response.streaming_content))

        event_names = [name for name, _ in events]
        self.assertIn('thinking', event_names)
        self.assertIn('block_start', event_names)
        self.assertIn('delta', event_names)
        self.assertIn('block_end', event_names)
        self.assertEqual(event_names[-1], 'complete')

        complete = events[-1][1]
        self.assertEqual(complete['weekly_plan_step'], 'lesson')
        lesson = complete['lesson']
        self.assertNotIn('missing_phases', lesson)
        self.assertEqual(lesson['planned_duration_minutes'], 60)
        self.assertIn('phase_1_starter', lesson['phases'])
        self.assertIn('phase_2_main_activities', lesson['phases'])
        self.assertIn('phase_3_reflection', lesson['phases'])

    def test_stream_outline_emits_valid_weekly_outline(self):
        outline_stream = (
            '<!-- block:outline_title -->\nHousefly Life Cycle\n'
            '<!-- block:outline_rationale -->\nOne focused 60-minute lesson covers all four stages of the housefly life cycle cleanly.\n'
            '<!-- block:outline_lesson day="1" title="Lesson 1: Housefly Stages" codes="B7.2.2.1.1" -->\n'
            'Focus: Sequence and describe the four stages.\n'
            f'Outcome [PI1] (B7.2.2.1.1): {self.outcome}\n'
            'Practice: Learners sequence flashcards in groups.\n'
            'Assessment: Learners label a four-stage diagram.\n'
        )
        with patch(
            'lessons.views.stream_lesson.AIService.get_provider_config',
            return_value={'openrouter_api_key': 'test-key', 'openrouter_models': ['test-model']},
        ), patch(
            'lessons.views.stream_lesson.AIService.stream_openrouter_text',
            return_value=(iter([outline_stream]), lambda: None),
        ):
            response = self.client.post(
                '/api/lessons/stream-plan/',
                {**self.base_payload, 'weekly_plan_step': 'outline'},
                format='json',
                HTTP_ACCEPT='text/event-stream',
            )
            self.assertEqual(response.status_code, 200)
            events = _parse_sse_events(list(response.streaming_content))

        self.assertEqual(events[-1][0], 'complete')
        outline = events[-1][1]['weekly_outline']
        self.assertEqual(len(outline['lessons']), 1)
        self.assertEqual(outline['lessons'][0]['performance_indicators'], [self.outcome])

    @override_settings(LESSON_PLAN_STREAMING_ENABLED=False)
    def test_feature_flag_disabled_returns_json_503(self):
        response = self.client.post(
            '/api/lessons/stream-plan/',
            {**self.base_payload, 'weekly_plan_step': 'outline'},
            format='json',
            HTTP_ACCEPT='text/event-stream',
        )
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()['code'], 'streaming_disabled')

    def test_invalid_step_returns_json_400_before_stream(self):
        with patch(
            'lessons.views.stream_lesson.AIService.get_provider_config',
            return_value={'openrouter_api_key': 'test-key', 'openrouter_models': ['test-model']},
        ):
            response = self.client.post(
                '/api/lessons/stream-plan/',
                {**self.base_payload, 'weekly_plan_step': 'finalize'},
                format='json',
                HTTP_ACCEPT='text/event-stream',
            )
        self.assertEqual(response.status_code, 400)

    def test_client_abort_closes_upstream_socket_and_marks_public_telemetry(self):
        closed_flag = {'called': False}

        def infinite_chunks():
            yield '<!-- block:starter_teacher duration="10" -->\nStart'
            yield ' more text'
            yield ' even more'

        def close_upstream():
            closed_flag['called'] = True

        anon_client = APIClient()
        visitor_id = str(uuid.uuid4())
        with patch(
            'lessons.views.stream_lesson.AIService.get_provider_config',
            return_value={'openrouter_api_key': 'test-key', 'openrouter_models': ['test-model']},
        ), patch(
            'lessons.views.stream_lesson.AIService.stream_openrouter_text',
            return_value=(infinite_chunks(), close_upstream),
        ):
            response = anon_client.post(
                '/api/lessons/public/stream-plan/',
                {
                    **self.base_payload,
                    'visitor_id': visitor_id,
                    'weekly_plan_step': 'lesson',
                    'weekly_outline': self.outline,
                    'lesson_index': 0,
                },
                format='json',
                HTTP_ACCEPT='text/event-stream',
            )
            self.assertEqual(response.status_code, 200)
            iterator = iter(response.streaming_content)
            next(iterator)  # thinking
            next(iterator)  # first chunk
            response.close()

        self.assertTrue(closed_flag['called'])
        rec = PublicPlanGeneration.objects.get(visitor_id=visitor_id)
        self.assertEqual(rec.status, PublicPlanGeneration.STATUS_FAILED)
        self.assertEqual(rec.http_status, 499)
