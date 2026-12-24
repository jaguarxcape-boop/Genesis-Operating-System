import unittest
from unittest.mock import patch

from portal.services.ai_service import (
    AIService,
    QUESTION_SUBJECT_MODULES,
    _resolve_class_band,
)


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
            'Ghanaian Language': 'ghanaian_language',
            'Asante Twi': 'ghanaian_language',
            'Ewe': 'ghanaian_language',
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

    @patch('portal.services.ai_service.AIService.generate_chat_json')
    def test_ghanaian_language_uses_dedicated_module_and_multilingual_routing(self, generate):
        twi_question = {
            'question_text': 'Sɛ Kofi kɔ sukuu anɔpa a, dɛn na ɔyɛ kan?',
            'options': {
                'A': 'Ɔkyea kyerɛkyerɛni',
                'B': 'Ɔdi dwuma no',
                'C': 'Ɔkɔ fie ntɛm',
                'D': 'Ɔda wɔ dan mu',
            },
            'correct_answer': 'A',
            'explanation': 'Kofi greets his teacher politely.',
            'difficulty': 'foundation',
        }
        generate.return_value = ({'questions': [twi_question]}, None, 'gemini')
        context = {
            'subject': {'name': 'Asante Twi'},
            'level': {'name': 'Basic 4'},
            'indicator': {'code': 'B4.1', 'description': 'Greetings and politeness'},
            'config': {'bloom_level': 3, 'difficulty_level': 'foundation', 'language_dialect': 'asante_twi'},
        }

        questions, error, provider = AIService.generate_waec_questions(context, quantity=1)

        self.assertIsNone(error)
        self.assertEqual(provider, 'gemini')
        self.assertEqual(len(questions), 1)
        kwargs = generate.call_args.kwargs
        self.assertIn('GHANAIAN LANGUAGE MODULE', kwargs['prompt'])
        self.assertIn('Asante Twi', kwargs['prompt'])
        self.assertIn('ɛ/Ɛ', kwargs['prompt'])
        self.assertEqual(kwargs['provider_order_override'], ['gemini', 'openrouter'])
        self.assertEqual(kwargs['model_overrides']['gemini'], AIService.DEFAULT_GHANAIAN_LANGUAGE_GEMINI_MODEL)
        self.assertEqual(
            kwargs['model_overrides']['openrouter'],
            list(AIService.DEFAULT_GHANAIAN_LANGUAGE_OPENROUTER_MODELS),
        )

    def test_subject_module_map_covers_shs_subjects(self):
        expected = {
            'Additional Mathematics': 'mathematics',
            'Elective Mathematics': 'mathematics',
            'Physics': 'scientific_reasoning',
            'Chemistry': 'scientific_reasoning',
            'Biology': 'scientific_reasoning',
            'Agricultural Science': 'scientific_reasoning',
            'Economics': 'social_values',
            'Geography': 'social_values',
            'Financial Accounting': 'practical_applied',
            'Business Management': 'practical_applied',
            'ICT': 'practical_applied',
        }
        for subject, module in expected.items():
            with self.subTest(subject=subject):
                self.assertEqual(
                    QUESTION_SUBJECT_MODULES.get(subject.casefold()),
                    module,
                )

    @patch('portal.services.ai_service.AIService.generate_chat_json')
    def test_shs_enriched_fields_and_audience_reach_question_prompt(self, generate):
        shs_question = {
            'question_text': 'Given a * b = 2a + b - 2ab, find the value of 3 * (-2).',
            'options': {'A': '16', 'B': '12', 'C': '-8', 'D': '8'},
            'correct_answer': 'A',
            'explanation': 'Substitute a=3 and b=-2 to get 6 - 2 + 12 = 16.',
            'difficulty': 'core',
        }
        generate.return_value = ({'questions': [shs_question]}, None, 'test')
        shs_context = {
            'subject': {'name': 'Additional Mathematics'},
            'level': {'name': 'SHS 1'},
            'content_standard': {'code': '1.1.1.CS.1', 'description': 'Binary operations and sets.'},
            'sub_strand': {
                'code': '1.1.1',
                'name': 'Number and Algebraic Patterns',
                'learning_outcomes': [
                    {'code': '1.1.1.LO.1', 'description': 'Solve problems involving binary operations.'},
                ],
                'teaching_resources': ['GeoGebra', 'Scientific calculator'],
            },
            'indicator': {
                'code': '1.1.1.LI.1',
                'description': 'Explain binary operations and apply them.',
                'nb_alerts': ['Check closure before testing commutativity.'],
                'assessment': {
                    'primary_depth_of_knowledge': ['Level 2 Skills of conceptual understanding'],
                    'tasks': [
                        {'dok_level': 'Level 1 Recall', 'prompt': 'Define a binary operation on R.'},
                    ],
                },
            },
            'config': {'bloom_level': 3, 'difficulty_level': 'core'},
        }

        questions, error, _ = AIService.generate_waec_questions(shs_context, quantity=1)

        self.assertIsNone(error)
        self.assertEqual(len(questions), 1)
        kwargs = generate.call_args.kwargs
        self.assertIn('Senior High School (SHS / WASSCE) learners', kwargs['system_message'])
        self.assertIn('MATHEMATICS MODULE', kwargs['prompt'])
        self.assertIn('Learning Outcomes:', kwargs['prompt'])
        self.assertIn('Teaching & Learning Resources: GeoGebra, Scientific calculator', kwargs['prompt'])
        self.assertIn('Curriculum Alerts (NB): Check closure before testing commutativity.', kwargs['prompt'])
        self.assertIn('Target Depth of Knowledge (DoK): Level 2 Skills of conceptual understanding', kwargs['prompt'])
        self.assertIn('Official NaCCA Reference Tasks:', kwargs['prompt'])
        self.assertIn('Define a binary operation on R.', kwargs['prompt'])

    @patch('portal.services.ai_service.AIService.generate_chat_json')
    def test_basic_prompt_omits_empty_shs_labels(self, generate):
        generate.return_value = ({'questions': [self.question]}, None, 'test')

        AIService.generate_waec_questions(self.context, quantity=1)

        kwargs = generate.call_args.kwargs
        self.assertIn('Ghanaian Basic School learners', kwargs['system_message'])
        self.assertNotIn('Learning Outcomes:', kwargs['prompt'])
        self.assertNotIn('Teaching & Learning Resources:', kwargs['prompt'])
        self.assertNotIn('Curriculum Alerts (NB):', kwargs['prompt'])
        self.assertNotIn('Target Depth of Knowledge (DoK):', kwargs['prompt'])
        self.assertNotIn('Official NaCCA Reference Tasks:', kwargs['prompt'])

    def test_resolve_class_band_mappings(self):
        expected = {
            'KG': 'kg',
            'KG 1': 'kg',
            'KG 2': 'kg',
            'Kindergarten 1': 'kg',
            'Basic 1': 'lower_primary',
            'Primary 2': 'lower_primary',
            'Class 3': 'lower_primary',
            'B3': 'lower_primary',
            'Basic 4': 'upper_primary',
            'Primary 5': 'upper_primary',
            'B6': 'upper_primary',
            'Basic 7': 'jhs',
            'B8': 'jhs',
            'JHS 1': 'jhs',
            'JHS 3': 'jhs',
            'Basic 9': 'jhs',
            'SHS 1': None,
            'SHS 3': None,
            'Basic 10': None,
            '': None,
            'Unknown Level': None,
        }
        for level_name, band in expected.items():
            with self.subTest(level_name=level_name):
                self.assertEqual(_resolve_class_band(level_name), band)

    @patch('portal.services.ai_service.AIService.generate_chat_json')
    def test_class_band_profile_injection_and_shs_omission(self, generate):
        generate.return_value = ({'questions': [self.question]}, None, 'test')
        cases = [
            ('KG 2', 'KG BAND'),
            ('Basic 2', 'LOWER PRIMARY BAND'),
            ('Basic 5', 'UPPER PRIMARY BAND'),
            ('JHS 2', 'JHS BAND'),
        ]
        for level_name, marker in cases:
            with self.subTest(level_name=level_name):
                ctx = {**self.context, 'level': {'name': level_name}}
                AIService.generate_waec_questions(ctx, quantity=1)
                self.assertIn(marker, generate.call_args.kwargs['prompt'])

        shs_ctx = {**self.context, 'level': {'name': 'SHS 1'}}
        AIService.generate_waec_questions(shs_ctx, quantity=1)
        shs_prompt = generate.call_args.kwargs['prompt']
        for marker in (
            'KG BAND',
            'LOWER PRIMARY BAND',
            'UPPER PRIMARY BAND',
            'JHS BAND',
        ):
            self.assertNotIn(marker, shs_prompt)

    def test_new_nacca_subject_aliases(self):
        expected = {
            'Our World Our People': 'social_values',
            'OWOP': 'social_values',
            'Numeracy': 'mathematics',
            'Language & Literacy': 'language_reading',
            'Literacy': 'language_reading',
        }
        for subject, module in expected.items():
            with self.subTest(subject=subject):
                self.assertEqual(
                    QUESTION_SUBJECT_MODULES.get(subject.casefold()),
                    module,
                )

    @patch('portal.services.ai_service.AIService.generate_chat_json')
    def test_linter_rejects_duplicate_and_filler_options(self, generate):
        dup_q = {
            **self.question,
            'options': {'A': '7', 'B': '7', 'C': '6', 'D': '8'},
        }
        filler_q = {
            **self.question,
            'options': {'A': '5', 'B': '6', 'C': '7', 'D': 'None of the above'},
        }
        generate.return_value = ({'questions': [dup_q, filler_q]}, None, 'test')

        questions, error, _ = AIService.generate_waec_questions(
            self.context, quantity=2,
        )

        self.assertEqual(questions, [])
        self.assertIn('No valid questions', error)
