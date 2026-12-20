import io
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase

from .models import PublicQuestionGeneration


def _make_jpeg_bytes(size=(40, 40)):
    buf = io.BytesIO()
    Image.new('RGB', size, color=(20, 120, 220)).save(buf, format='JPEG')
    return buf.getvalue()


@override_settings(PUBLIC_AI_LESSON_PLAN_THROTTLING_ENABLED=False)
class MaterialUploadQuestionGeneratorTests(APITestCase):
    EXTRACT_URL = reverse('ai_coach_questions:public-source-material-extract')
    GENERATE_URL = reverse('ai_coach_questions:public-generate')

    @patch('lessons.document_source._extract_pdf')
    def test_extract_allows_multiple_pdfs_within_10mb_total(self, mock_extract_pdf):
        mock_extract_pdf.side_effect = [
            'Page 1\nPhotosynthesis uses sunlight.',
            'Page 1\nChlorophyll absorbs light.',
            'Page 1\nGlucose is produced.',
        ]
        files = [
            SimpleUploadedFile(f'notes_{idx}.pdf', b'%PDF-1.4 sample', content_type='application/pdf')
            for idx in range(3)
        ]

        response = self.client.post(self.EXTRACT_URL, {'files': files}, format='multipart')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data['files']), 3)
        self.assertIn('Photosynthesis uses sunlight.', response.data['content'])
        self.assertIn('Glucose is produced.', response.data['content'])

    def test_extract_rejects_pdfs_exceeding_10mb_total(self):
        big_chunk = b'%PDF-1.4 ' + (b'x' * (6 * 1024 * 1024))
        files = [
            SimpleUploadedFile('part1.pdf', big_chunk, content_type='application/pdf'),
            SimpleUploadedFile('part2.pdf', big_chunk, content_type='application/pdf'),
        ]

        response = self.client.post(self.EXTRACT_URL, {'files': files}, format='multipart')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('10 MB total', response.data['error'])

    def test_extract_rejects_image_over_2mb(self):
        oversized_img = SimpleUploadedFile(
            'photo.jpg',
            b'\xff\xd8\xff' + (b'0' * (2 * 1024 * 1024 + 100)),
            content_type='image/jpeg',
        )
        response = self.client.post(self.EXTRACT_URL, {'files': [oversized_img]}, format='multipart')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['files'], [])
        self.assertEqual(response.data['sources'][0]['status'], 'failed')
        self.assertIn('2 MB limit', response.data['sources'][0]['error'])

    @patch('portal.services.ai_service.AIService.extract_lesson_source_image_json')
    def test_extract_accepts_valid_image(self, mock_vision):
        mock_vision.return_value = ({'text': 'Evaporation turns liquid into vapour.'}, None, 'openrouter')
        img = SimpleUploadedFile('page1.jpg', _make_jpeg_bytes(), content_type='image/jpeg')

        response = self.client.post(self.EXTRACT_URL, {'files': [img]}, format='multipart')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['files'], ['page1.jpg'])
        self.assertIn('Evaporation turns liquid into vapour.', response.data['content'])

    @patch('portal.services.ai_service.AIService.generate_chat_json')
    def test_generate_from_source_material_applies_safeguards_and_validation(self, mock_chat):
        mock_chat.return_value = (
            {
                'questions': [
                    {
                        'question_text': 'During an experiment on plants, which gas is absorbed by green leaves to make food in sunlight?',
                        'options': {
                            'A': 'Oxygen gas from the air',
                            'B': 'Carbon dioxide from the air',
                            'C': 'Nitrogen gas from the soil',
                            'D': 'Hydrogen gas from water',
                        },
                        'correct_answer': 'B',
                        'explanation': 'Green leaves absorb carbon dioxide during photosynthesis to produce glucose.',
                        'difficulty': 'core',
                        'bloom_level': 3,
                        'source_reference': 'notes.pdf, Page 1',
                    }
                ]
            },
            None,
            'openrouter',
        )

        payload = {
            'source_material': {
                'content': 'Photosynthesis is the process by which green plants use sunlight, water, and carbon dioxide to produce glucose and oxygen.',
                'files': ['notes.pdf'],
                'subject': 'Science',
                'level': 'Basic 5',
                'focus_note': 'Focus on raw materials of photosynthesis',
            },
            'quantity': 1,
            'bloom_levels': [3],
            'difficulty_level': 'core',
            'question_format': 'multiple_choice',
        }

        response = self.client.post(self.GENERATE_URL, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['source_type'], 'uploaded_material')
        self.assertEqual(len(response.data['questions']), 1)
        self.assertIn('quality_score', response.data['questions'][0])
        self.assertEqual(response.data['questions'][0]['source_reference'], 'notes.pdf, Page 1')

        # Verify prompt preserves WAEC safeguards, difficulty rules, and untrusted source framing
        call_kwargs = mock_chat.call_args.kwargs
        self.assertIn('CRITICAL STANDARDS', call_kwargs['system_message'])
        self.assertIn('<SOURCE_MATERIAL>', call_kwargs['prompt'])
        self.assertIn('DIFFICULTY RUBRIC', call_kwargs['prompt'])
        self.assertIn('Focus on raw materials of photosynthesis', call_kwargs['prompt'])

        record = PublicQuestionGeneration.objects.get(pk=response.data['generation_id'])
        self.assertEqual(record.source_type, PublicQuestionGeneration.SOURCE_TYPE_UPLOADED_MATERIAL)
        self.assertEqual(record.subject, 'Science')
        self.assertEqual(record.level, 'Basic 5')

    def test_generate_from_source_material_rejects_subjective_format(self):
        payload = {
            'source_material': {
                'content': 'Fractions represent parts of a whole.',
                'files': ['math.pdf'],
                'subject': 'Mathematics',
                'level': 'Basic 4',
            },
            'quantity': 5,
            'bloom_levels': [3],
            'difficulty_level': 'core',
            'question_format': 'subjective',
        }
        response = self.client.post(self.GENERATE_URL, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
