"""Tests for Ghanaian Language dialect routing, BGL orthography QA, and review gating."""

from unittest.mock import MagicMock, patch

from django.test import SimpleTestCase, override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from .ghanaian_language import (
    build_dialect_prompt_block,
    is_ghanaian_language_subject,
    normalize_dialect,
    validate_ghanaian_language_question,
)
from .services import QuestionApprovalService
from .validators import WAECValidationService


class GhanaianLanguageHelperTests(SimpleTestCase):
    def test_is_ghanaian_language_subject_positive_and_negative(self):
        positives = [
            'Ghanaian Language',
            'Ghanaian Languages',
            'Ghanaian Language and Culture',
            'Twi',
            'Asante Twi',
            'Akuapem Twi',
            'Fante',
            'Mfantse',
            'Ewe',
            'Eʋegbe',
            'Ga',
            'Ghanaian Language (Asante Twi)',
        ]
        for subject in positives:
            with self.subTest(positive=subject):
                self.assertTrue(is_ghanaian_language_subject(subject))

        negatives = [
            'Geography',
            'Organic Chemistry',
            'English Language',
            'Mathematics',
            'Integrated Science',
            'French',
            '',
            None,
        ]
        for subject in negatives:
            with self.subTest(negative=subject):
                self.assertFalse(is_ghanaian_language_subject(subject))

    def test_normalize_dialect_aliases_and_inference(self):
        self.assertEqual(normalize_dialect('Asante Twi'), 'asante_twi')
        self.assertEqual(normalize_dialect('akuapem-twi'), 'akuapem_twi')
        self.assertEqual(normalize_dialect('Mfantse'), 'fante')
        self.assertEqual(normalize_dialect('Eʋegbe'), 'ewe')
        self.assertEqual(normalize_dialect('', 'Asante Twi'), 'asante_twi')
        self.assertEqual(normalize_dialect('', 'Ewe'), 'ewe')
        self.assertEqual(normalize_dialect('', 'Ga'), 'ga')
        self.assertIsNone(normalize_dialect('', 'Ghanaian Language'))
        self.assertIsNone(normalize_dialect('', 'Twi'))

    def test_build_dialect_prompt_block_mentions_bgl_and_dialect(self):
        twi_block = build_dialect_prompt_block('asante_twi', 'Ghanaian Language')
        self.assertIn('Asante Twi', twi_block)
        self.assertIn('ɛ/Ɛ', twi_block)
        self.assertIn('ɔ/Ɔ', twi_block)
        self.assertIn('proverbs', twi_block.lower())

        ewe_block = build_dialect_prompt_block('ewe', 'Ewe')
        self.assertIn('Ewe', ewe_block)
        for char in ('ɖ', 'ɛ', 'ƒ', 'ɣ', 'ŋ', 'ɔ', 'ʋ'):
            self.assertIn(char, ewe_block)

    def test_validate_clean_asante_twi_passes(self):
        result = validate_ghanaian_language_question(
            'Sɛ Kofi kɔ sukuu anɔpa a, dɛn na ɔyɛ kan?',
            {
                'A': 'Ɔsiesie n’atadeɛ',
                'B': 'Ɔdi ne dwuma',
                'C': 'Ɔkɔ gyaeɛ mu',
                'D': 'Ɔkyea ne kyerɛkyerɛni',
            },
            dialect='asante_twi',
            subject='Ghanaian Language',
        )
        self.assertEqual(result.status, 'ok')
        self.assertEqual(result.warnings, [])
        self.assertIn('ɛ', result.detected_bgl_chars)
        self.assertIn('ɔ', result.detected_bgl_chars)
        self.assertFalse(result.has_ascii_substitution)

    def test_validate_clean_ewe_passes(self):
        result = validate_ghanaian_language_question(
            'Ne Kofi yi sukuu ŋdi la, nu kae wòwɔna gbã?',
            {
                'A': 'Edoa gbe na nufiala',
                'B': 'Eƒoa bɔl le xɔa me',
                'C': 'Eɖua nu le kplɔ̃a dzi',
                'D': 'Eʋua agbalẽa eye wòxlẽa',
            },
            dialect='ewe',
            subject='Ewe',
        )
        self.assertEqual(result.status, 'ok')
        self.assertEqual(result.warnings, [])
        for char in ('ɖ', 'ƒ', 'ŋ', 'ɔ', 'ʋ'):
            self.assertIn(char, result.detected_bgl_chars)

    def test_validate_detects_ascii_three_substitution(self):
        result = validate_ghanaian_language_question(
            'S3 wo kɔ sukuu anɔpa a, d3n na woy3?',
            {'A': 'Mekɔ fie', 'B': 'Mekyea', 'C': 'Medidi', 'D': 'Meda'},
            dialect='asante_twi',
            subject='Asante Twi',
        )
        self.assertEqual(result.status, 'warning')
        self.assertTrue(result.has_ascii_substitution)
        self.assertTrue(any("'3'" in warning for warning in result.warnings))

    def test_validate_ignores_class_code_and_numeric_units(self):
        result = validate_ghanaian_language_question(
            'Wɔ B3 adesua mu no, Kofi twaa kwansin 3km anɔpa yi. Dɛn na ɛkyerɛ?',
            {'A': 'Ɔyɛ adwumayɛfoɔ', 'B': 'Ɔnam ntɛm', 'C': 'Ɔda fie', 'D': 'Ɔkɔ sukuu'},
            dialect='asante_twi',
            subject='Asante Twi',
        )
        self.assertFalse(result.has_ascii_substitution)

    def test_validate_warns_when_bgl_chars_missing_in_twi_text(self):
        result = validate_ghanaian_language_question(
            'Se Kofi ko sukuu anopa a, den na oye kan wɔ adesua dan mu?',
            {'A': 'Okyea ne kyerɛ', 'B': 'Odi dwuma', 'C': 'Okɔ fie', 'D': 'Oda ntɛm'},
            dialect='asante_twi',
            subject='Asante Twi',
        )
        # Verify the genuinely BGL-free case:
        result_no_bgl = validate_ghanaian_language_question(
            'Se Kofi ko sukuu anopa a, den na oye kan wo adesua dan mu?',
            {'A': 'Okyea ne kyerekyereni', 'B': 'Odi ne dwuma no', 'C': 'Oko ne fie ntɛm'.replace('ɛ', 'e'), 'D': 'Oda wɔ dan mu'.replace('ɔ', 'o')},
            dialect='asante_twi',
            subject='Asante Twi',
        )
        self.assertEqual(result.status, 'ok')
        self.assertEqual(result_no_bgl.status, 'warning')
        self.assertTrue(any('BGL orthography' in w for w in result_no_bgl.warnings))

    def test_english_medium_culture_question_does_not_false_positive_bgl(self):
        result = validate_ghanaian_language_question(
            'Which of the following best describes how a naming ceremony is called in Akan culture?',
            {
                'A': 'It is used to welcome a newborn child into the family',
                'B': 'It is held at the end of the farming season for harvest',
                'C': 'It is called during the installation of a new chief',
                'D': 'It is used for celebrating the independence of the town',
            },
            dialect='asante_twi',
            subject='Ghanaian Language',
        )
        self.assertEqual(result.warnings, [])

    def test_validate_detects_fante_bleed_in_asante_twi(self):
        result = validate_ghanaian_language_question(
            'Mma no nyim dɛ hɔn kyerɛkyerɛni bɛba sukuu nnɛ.',
            {'A': 'Wɔpɛ sukuu', 'B': 'Wɔkɔ fie', 'C': 'Wɔda', 'D': 'Wɔdidi'},
            dialect='asante_twi',
            subject='Ghanaian Language',
        )
        self.assertEqual(result.status, 'warning')
        self.assertTrue(any('Fante' in warning for warning in result.warnings))


class GhanaianLanguageValidationAndApprovalTests(SimpleTestCase):
    def test_waec_validator_skips_flesch_and_caps_approval_status(self):
        res = WAECValidationService.validate_question({
            'question_text': 'Sɛ Kofi kɔ sukuu anɔpa a, dɛn na ɔbɛyɛ kan wɔ ne dan mu?',
            'options': {
                'A': 'Ɔkyea ne kyerɛkyerɛni',
                'B': 'Ɔsiesie ne nwoma ahorow',
                'C': 'Ɔkɔ agorɔ wɔ abɔnten',
                'D': 'Ɔkɔ fie ntɛm ara',
            },
            'correct_answer': 'A',
            'explanation': 'Kofi greets his teacher politely upon arriving at school in the morning.',
            'bloom_level': 3,
            'subject': 'Ghanaian Language',
            'language_dialect': 'asante_twi',
        })
        self.assertFalse(any('Flesch' in issue for issue in res['issues']))
        self.assertNotEqual(res['approval_status'], 'approved')

    def test_waec_validator_penalizes_ascii_three_substitution(self):
        clean = WAECValidationService.validate_question({
            'question_text': 'Sɛ Kofi kɔ sukuu anɔpa a, dɛn na ɔyɛ kan wɔ sukuu mu?',
            'options': {
                'A': 'Ɔkyea kyerɛkyerɛni',
                'B': 'Ɔsiesie nwoma no',
                'C': 'Ɔkɔ agorɔ wɔ dan',
                'D': 'Ɔkɔ fie ntɛm ara',
            },
            'correct_answer': 'A',
            'explanation': 'Proper BGL orthography uses the open e character throughout.',
            'bloom_level': 3,
            'subject': 'Asante Twi',
            'language_dialect': 'asante_twi',
        })
        hacked = WAECValidationService.validate_question({
            'question_text': 'S3 Kofi kɔ sukuu anɔpa a, d3n na ɔy3 kan wɔ sukuu mu?',
            'options': {
                'A': 'Ɔkyea kyerɛkyerɛni',
                'B': 'Ɔsiesie nwoma no',
                'C': 'Ɔkɔ agorɔ wɔ dan',
                'D': 'Ɔkɔ fie ntɛm ara',
            },
            'correct_answer': 'A',
            'explanation': 'ASCII 3 should be flagged as an orthography warning.',
            'bloom_level': 3,
            'subject': 'Asante Twi',
            'language_dialect': 'asante_twi',
        })
        self.assertLess(hacked['breakdown']['subject'], clean['breakdown']['subject'])
        self.assertTrue(any("'3'" in w for w in hacked['warnings']))

    def test_approval_service_caps_ghanaian_language_at_warnings(self):
        question = MagicMock()
        question.quality_score = 95
        question.indicator.content_standard.sub_strand.strand.subject.name = 'Asante Twi'
        result = QuestionApprovalService.auto_approve_question(question)
        self.assertIs(result, question)
        self.assertEqual(question.approval_status, 'approved_with_warnings')
        question.save.assert_called_once()


@override_settings(PUBLIC_AI_LESSON_PLAN_THROTTLING_ENABLED=False)
class GhanaianLanguagePublicApiTests(APITestCase):
    GENERATE_URL = reverse('ai_coach_questions:public-generate')

    @patch('portal.services.ai_service.AIService.generate_waec_questions')
    def test_uploaded_material_passes_dialect_and_surfaces_language_warnings(self, mock_gen):
        mock_gen.return_value = (
            [
                {
                    'question_text': 'S3 wo kɔ sukuu anɔpa a, d3n na ɛsɛ sɛ woyɛ?',
                    'options': {
                        'A': 'Mekyea kyerɛkyerɛni',
                        'B': 'Meda wɔ dan mu',
                        'C': 'Mekɔ fie ntɛm',
                        'D': 'Megoro wɔ abɔnten',
                    },
                    'correct_answer': 'A',
                    'explanation': 'Greeting the teacher shows respect at school.',
                    'difficulty': 'core',
                    'bloom_level': 3,
                }
            ],
            None,
            'gemini',
        )

        payload = {
            'source_material': {
                'content': 'Sɛ Kofi kɔ sukuu anɔpa a, ɔkyea ne kyerɛkyerɛni.',
                'files': ['twi_passage.pdf'],
                'subject': 'Ghanaian Language',
                'level': 'Basic 4',
            },
            'language_dialect': 'asante_twi',
            'quantity': 1,
            'bloom_levels': [3],
            'difficulty_level': 'core',
            'question_format': 'multiple_choice',
        }

        response = self.client.post(self.GENERATE_URL, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['language_review_required'])
        self.assertEqual(response.data['language_dialect'], 'asante_twi')
        passed_context = mock_gen.call_args.kwargs['curriculum_context']
        self.assertEqual(passed_context['config']['language_dialect'], 'asante_twi')
        self.assertEqual(mock_gen.call_args.kwargs['budget_seconds'], 45)
        self.assertTrue(response.data['questions'][0]['language_warnings'])
        self.assertTrue(
            any("'3'" in w for w in response.data['questions'][0]['language_warnings'])
        )
