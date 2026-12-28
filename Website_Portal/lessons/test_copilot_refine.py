from unittest.mock import patch

from django.core.cache import cache
from django.test import SimpleTestCase, override_settings
from rest_framework.test import APIRequestFactory

from lessons.views.copilot import AILessonCopilotView


@override_settings(CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}})
class RefineStudyNotesCopilotTests(SimpleTestCase):
    def setUp(self):
        cache.clear()
        self.factory = APIRequestFactory()
        self.view = AILessonCopilotView.as_view()
        self.url = '/api/lessons/copilot/'
        self.sample_notes = {
            'topic': 'The Solar System',
            'introduction': 'The Solar System is made up of the Sun and objects orbiting it.',
            'sections': [
                {'heading': 'The Sun', 'points': ['The Sun is a star at the center.']},
            ],
            'key_words': [{'term': 'Orbit', 'meaning': 'The path one object takes around another.'}],
            'examples': ['Earth orbits the Sun once every year.'],
            'activity': 'Draw the Sun and four inner planets.',
            'summary': 'The Sun holds the Solar System together.',
            'review_questions': ['What is at the center of the Solar System?'],
        }
        self.sample_meta = {
            'subject': 'Science',
            'level': 'Basic 5',
            'indicator_code': 'B5.3.2.1.1',
            'indicator_description': 'Identify the components of the solar system.',
        }

    def _post(self, payload):
        request = self.factory.post(self.url, payload, format='json')
        return self.view(request)

    @patch('lessons.views.copilot.AIService.generate_chat_json')
    def test_anonymous_whole_note_refinement_merges_omitted_keys(self, mock_gen):
        mock_gen.return_value = (
            {
                'reply': 'Shortened the notes for easy chalkboard copying.',
                'study_notes': {
                    'topic': 'The Solar System',
                    'introduction': 'The Sun and everything orbiting it.',
                },
            },
            None,
            'openrouter',
        )

        resp = self._post({
            'action': 'refine_study_notes',
            'instruction': 'Shorten for chalkboard copying.',
            'study_notes': self.sample_notes,
            'curriculum_metadata': self.sample_meta,
        })

        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertTrue(resp.data['success'])
        self.assertEqual(resp.data['mode'], 'full')
        self.assertEqual(resp.data['reply'], 'Shortened the notes for easy chalkboard copying.')
        self.assertEqual(resp.data['study_notes']['introduction'], 'The Sun and everything orbiting it.')
        # Omitted keys from existing study_notes are preserved.
        self.assertEqual(resp.data['study_notes']['summary'], self.sample_notes['summary'])
        self.assertEqual(resp.data['study_notes']['key_words'], self.sample_notes['key_words'])

    @patch('lessons.views.copilot.AIService.generate_chat_json')
    def test_anonymous_section_refinement_returns_section_payload(self, mock_gen):
        mock_gen.return_value = (
            {
                'reply': 'Simplified this section for Basic 5 learners.',
                'section': {
                    'heading': 'The Sun',
                    'points': ['The Sun is a big bright star.', 'It gives us light and heat.'],
                },
            },
            None,
            'openrouter',
        )

        resp = self._post({
            'action': 'refine_study_notes',
            'instruction': 'Simplify the language.',
            'section_index': 0,
            'section': self.sample_notes['sections'][0],
            'curriculum_metadata': self.sample_meta,
        })

        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertTrue(resp.data['success'])
        self.assertEqual(resp.data['mode'], 'section')
        self.assertEqual(resp.data['section_index'], 0)
        self.assertEqual(len(resp.data['section']['points']), 2)

    def test_missing_instruction_or_payload_returns_400(self):
        resp_no_instruction = self._post({
            'action': 'refine_study_notes',
            'instruction': '   ',
            'study_notes': self.sample_notes,
        })
        self.assertEqual(resp_no_instruction.status_code, 400)

        resp_no_target = self._post({
            'action': 'refine_study_notes',
            'instruction': 'Make it shorter.',
        })
        self.assertEqual(resp_no_target.status_code, 400)

    @patch('lessons.views.copilot.AIService.generate_chat_json')
    def test_ai_failure_returns_503_with_friendly_detail(self, mock_gen):
        mock_gen.return_value = (None, 'upstream error', None)

        resp = self._post({
            'action': 'refine_study_notes',
            'instruction': 'Add a Ghanaian market example.',
            'study_notes': self.sample_notes,
            'curriculum_metadata': self.sample_meta,
        })

        self.assertEqual(resp.status_code, 503)
        self.assertFalse(resp.data['success'])
        self.assertIn('detail', resp.data)

    @patch('lessons.views.copilot.AIService.generate_chat_json')
    def test_anonymous_generate_notes_quiz_succeeds(self, mock_gen):
        mock_gen.return_value = (
            {
                'reply': 'Created 3 quick questions from your finalized notes.',
                'questions': [
                    {'question': 'What is at the center of the Solar System?', 'answer': 'The Sun.'},
                    {'question': 'What is an orbit?', 'answer': 'The path one object takes around another.'},
                    {'question': 'Why is the Sun important?', 'answer': 'It gives heat and light.'},
                ],
            },
            None,
            'openrouter',
        )

        resp = self._post({
            'action': 'generate_notes_quiz',
            'question_count': 3,
            'study_notes': self.sample_notes,
            'curriculum_metadata': self.sample_meta,
        })

        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertTrue(resp.data['success'])
        self.assertEqual(len(resp.data['questions']), 3)
        self.assertEqual(
            resp.data['review_questions'][0],
            'What is at the center of the Solar System? (Answer: The Sun.)',
        )
        self.assertIn('Created 3 quick questions', resp.data['reply'])

    def test_generate_notes_quiz_missing_notes_returns_400(self):
        resp = self._post({
            'action': 'generate_notes_quiz',
            'question_count': 5,
        })
        self.assertEqual(resp.status_code, 400)

    @patch('lessons.views.copilot.AIService.generate_chat_json')
    def test_generate_notes_quiz_ai_failure_returns_503(self, mock_gen):
        mock_gen.return_value = (None, 'upstream error', None)
        resp = self._post({
            'action': 'generate_notes_quiz',
            'question_count': 5,
            'study_notes': self.sample_notes,
            'curriculum_metadata': self.sample_meta,
        })
        self.assertEqual(resp.status_code, 503)
        self.assertFalse(resp.data['success'])
        self.assertIn('detail', resp.data)
