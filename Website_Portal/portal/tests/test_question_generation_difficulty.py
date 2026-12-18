import unittest
from unittest.mock import patch

from portal.services.ai_service import AIService, QUESTION_SUBJECT_MODULES


class QuestionGenerationDifficultyTests(unittest.TestCase):
    def setUp(self):
        self.question = {
            'question_text': 'Ama has 4 oranges and buys 3 more. How many oranges does she have now?',
            'options': {'A': '5', 'B': '6', 'C': '7', 'D': '8'},
            'correct_answer': 'C',
            'explanation': 'Adding the 3 new oranges to the 4 gives 7 oranges.',
            'difficulty': 'foundation',
        }
        self.context = {
            'subject': {'name': 'Mathematics'},
            'level': {'name': 'Basic 3'},
            'indicator': {'code': 'B3.1', 'description': 'Add whole numbers'},
            'config': {'bloom_level': 3, 'difficulty_level': 'foundation'},
        }

    @patch('portal.services.ai_service.AIService.generate_chat_json')
    def test_selected_difficulty_and_math_guidance_reach_prompt(self, generate):
        generate.return_value = ({'questions': [self.question]}, None, 'test')

        questions, error, _ = AIService.generate_waec_questions(
            self.context, quantity=1,
        )

        self.assertIsNone(error)
        self.assertEqual(len(questions), 1)
        prompt = generate.call_args.kwargs['prompt']
        self.assertIn('DIFFICULTY RUBRIC', prompt)
        self.assertIn('MATHEMATICS MODULE', prompt)
        self.assertIn('difficulty field must be exactly "foundation"', prompt)

    @patch('portal.services.ai_service.AIService.generate_chat_json')
    def test_learner_visual_guidance_and_payload_survive_generation(self, generate):
        visual = {'version': 1, 'type': 'shaded_grid', 'rows': 2, 'columns': 2, 'shaded': 2}
        generate.return_value = ({'questions': [{**self.question, 'visual': visual}]}, None, 'test')
        context = {**self.context, 'config': {**self.context['config'], 'learner_practice': True, 'learner_visuals': True}}
        questions, error, _ = AIService.generate_waec_questions(context, quantity=1)
        self.assertIsNone(error)
        self.assertEqual(questions[0]['visual'], visual)
        self.assertIn('"type":"shaded_grid"', generate.call_args.kwargs['prompt'])
        self.assertIn('optional visual field', generate.call_args.kwargs['system_message'])

    @patch('portal.services.ai_service.AIService.generate_chat_json')
    def test_difficulty_mismatch_is_rejected(self, generate):
        generate.return_value = (
            {'questions': [{**self.question, 'difficulty': 'core'}]}, None, 'test'
        )

        questions, error, _ = AIService.generate_waec_questions(
            self.context, quantity=1,
        )

        self.assertEqual(questions, [])
        self.assertIn('No valid questions', error)

    @patch('portal.services.ai_service.AIService.generate_chat_json')
    def test_incomplete_batch_is_returned_for_api_feedback(self, generate):
        generate.return_value = ({'questions': [self.question]}, None, 'test')

        questions, error, _ = AIService.generate_waec_questions(
            self.context, quantity=2,
        )

        self.assertEqual(questions, [self.question])
        self.assertIsNone(error)

    @patch('portal.services.ai_service.AIService.generate_chat_json')
    def test_over_complete_batch_is_returned_for_api_trimming(self, generate):
        generate.return_value = ({'questions': [self.question, self.question]}, None, 'test')

        questions, error, _ = AIService.generate_waec_questions(self.context, quantity=1)

        self.assertEqual(len(questions), 2)
        self.assertIsNone(error)

    @patch('portal.services.ai_service.AIService.generate_chat_json')
    def test_non_math_subject_gets_shared_rubric_without_math_rules(self, generate):
        generate.return_value = ({'questions': [self.question]}, None, 'test')
        context = {**self.context, 'subject': {'name': 'Science'}}

        AIService.generate_waec_questions(context, quantity=1)

        prompt = generate.call_args.kwargs['prompt']
        self.assertIn('DIFFICULTY RUBRIC', prompt)
        self.assertIn('SCIENTIFIC REASONING MODULE', prompt)
        self.assertNotIn('MATHEMATICS MODULE', prompt)

    def test_multi_indicator_validation_requires_selected_indicator_id(self):
        self.assertFalse(AIService._validate_waec_question(
            self.question,
            expected_difficulty='foundation',
            expected_indicator_ids={'12', '13'},
        ))
        self.assertTrue(AIService._validate_waec_question(
            {**self.question, 'indicator_id': 12},
            expected_difficulty='foundation',
            expected_indicator_ids={'12', '13'},
        ))

    def test_question_can_cover_multiple_selected_indicators(self):
        self.assertTrue(AIService._validate_waec_question(
            {**self.question, 'indicator_ids': [12, 13]},
            expected_difficulty='foundation',
            expected_indicator_ids={'12', '13'},
        ))

    def test_subject_module_map_covers_curriculum_subjects(self):
        expected = {
            'Mathematics': 'mathematics',
            'English Language': 'language_reading',
            'Science': 'scientific_reasoning',
            'Social Studies': 'social_values',
            'History': 'social_values',
            'Religious and Moral Education': 'social_values',
            'Computing': 'practical_applied',
            'Creative Arts': 'practical_applied',
            'Career Technology': 'practical_applied',
        }
        for subject, module in expected.items():
            with self.subTest(subject=subject):
                self.assertEqual(
                    QUESTION_SUBJECT_MODULES.get(subject.casefold()),
                    module,
                )
        self.assertEqual(
            QUESTION_SUBJECT_MODULES.get('early childhood education', 'general'),
            'general',
        )
