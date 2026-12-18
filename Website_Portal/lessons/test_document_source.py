import zipfile
from io import BytesIO
from types import SimpleNamespace
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase
from PIL import Image
from pypdf import PdfWriter
from pypdf.generic import (
    DecodedStreamObject,
    DictionaryObject,
    NameObject,
    NumberObject,
)
from rest_framework.test import APIRequestFactory, force_authenticate
from rest_framework.throttling import AnonRateThrottle
from portal.api.throttles import VisionExtractionThrottle

from .document_source import (
    MAX_EXTRACTED_SOURCE_CONTENT_LENGTH,
    SourceExtractionError,
    extract_uploaded_source_files,
)
from .views.source_extraction import (
    LessonSourceMaterialExtractionView,
    PublicLessonSourceMaterialExtractionView,
)


def _docx_bytes(text, embedded_image=None):
    buffer = BytesIO()
    xml = (
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        '<w:body><w:p><w:r><w:t>'
        f'{text}'
        '</w:t></w:r></w:p></w:body></w:document>'
    )
    with zipfile.ZipFile(buffer, 'w') as archive:
        archive.writestr('word/document.xml', xml)
        if embedded_image:
            archive.writestr('word/media/image1.jpg', embedded_image)
    return buffer.getvalue()


def _pdf_bytes(text, embedded_image=None):
    writer = PdfWriter()
    page = writer.add_blank_page(width=300, height=200)
    font = writer._add_object(DictionaryObject({
        NameObject('/Type'): NameObject('/Font'),
        NameObject('/Subtype'): NameObject('/Type1'),
        NameObject('/BaseFont'): NameObject('/Helvetica'),
    }))
    resources = DictionaryObject({
        NameObject('/Font'): DictionaryObject({NameObject('/F1'): font}),
    })
    if embedded_image:
        image = DecodedStreamObject()
        image.set_data(embedded_image)
        image.update({
            NameObject('/Type'): NameObject('/XObject'),
            NameObject('/Subtype'): NameObject('/Image'),
            NameObject('/Width'): NumberObject(12),
            NameObject('/Height'): NumberObject(12),
            NameObject('/ColorSpace'): NameObject('/DeviceRGB'),
            NameObject('/BitsPerComponent'): NumberObject(8),
            NameObject('/Filter'): NameObject('/DCTDecode'),
        })
        resources[NameObject('/XObject')] = DictionaryObject({
            NameObject('/Im1'): writer._add_object(image),
        })
    page[NameObject('/Resources')] = resources
    contents = DecodedStreamObject()
    page_commands = f'BT /F1 12 Tf 10 100 Td ({text}) Tj ET'
    if embedded_image:
        page_commands += ' q 12 0 0 12 10 10 cm /Im1 Do Q'
    contents.set_data(page_commands.encode())
    page[NameObject('/Contents')] = writer._add_object(contents)
    buffer = BytesIO()
    writer.write(buffer)
    return buffer.getvalue()


def _jpeg_bytes():
    image = Image.new('RGB', (12, 12), color='white')
    buffer = BytesIO()
    image.save(buffer, format='JPEG')
    return buffer.getvalue()


class DocumentSourceExtractionTests(SimpleTestCase):
    def test_extracts_docx_and_pdf_text(self):
        result = extract_uploaded_source_files([
            SimpleUploadedFile('notes.docx', _docx_bytes('DOCX lesson text')),
            SimpleUploadedFile('handout.pdf', _pdf_bytes('PDF lesson text')),
        ])

        self.assertIn('DOCX lesson text', result['content'])
        self.assertIn('PDF lesson text', result['content'])
        self.assertEqual(result['files'], ['notes.docx', 'handout.pdf'])
        self.assertEqual(result['total_characters'], len(result['content']))

    @patch('lessons.document_source.AIService.extract_lesson_source_image_json')
    def test_extracts_uploaded_image_text_through_openrouter_gemini(self, extract_image):
        extract_image.return_value = (
            {'text': 'A diagram showing plant growth.'},
            None,
            'openrouter',
        )

        result = extract_uploaded_source_files([
            SimpleUploadedFile('worksheet.jpg', _jpeg_bytes()),
        ])

        self.assertIn('A diagram showing plant growth.', result['content'])
        extract_image.assert_called_once()

    @patch('lessons.document_source.AIService.extract_lesson_source_image_json')
    def test_failed_image_is_recorded_and_later_images_continue(self, extract_image):
        extract_image.side_effect = [
            (None, 'provider unavailable', 'openrouter'),
            ({'text': 'Second image text'}, None, 'openrouter'),
        ]

        result = extract_uploaded_source_files([
            SimpleUploadedFile('first.jpg', _jpeg_bytes()),
            SimpleUploadedFile('second.jpg', _jpeg_bytes()),
        ])

        self.assertIn('Second image text', result['content'])
        self.assertNotIn('first.jpg', result['content'])
        self.assertEqual(result['files'], ['second.jpg'])
        self.assertEqual(
            [(source['index'], source['status']) for source in result['sources']],
            [(0, 'failed'), (1, 'success')],
        )
        self.assertTrue(result['sources'][0]['error'])

    @patch('lessons.document_source.AIService.extract_lesson_source_image_json')
    def test_all_failed_images_return_retryable_preview_results(self, extract_image):
        extract_image.return_value = (None, 'provider unavailable', 'openrouter')

        result = extract_uploaded_source_files([
            SimpleUploadedFile('worksheet.jpg', _jpeg_bytes()),
        ])

        self.assertEqual(result['content'], '')
        self.assertEqual(result['total_characters'], 0)
        self.assertEqual(result['sources'][0]['status'], 'failed')
        self.assertEqual(result['sources'][0]['filename'], 'worksheet.jpg')

    @patch('lessons.document_source.AIService.extract_lesson_source_image_json')
    def test_document_embedded_images_are_not_sent_to_vision(self, extract_image):
        result = extract_uploaded_source_files([
            SimpleUploadedFile(
                'handout.pdf',
                _pdf_bytes('PDF text', embedded_image=_jpeg_bytes()),
            ),
            SimpleUploadedFile(
                'notes.docx',
                _docx_bytes('DOCX text', embedded_image=_jpeg_bytes()),
            ),
        ])

        self.assertIn('PDF text', result['content'])
        self.assertIn('DOCX text', result['content'])
        extract_image.assert_not_called()

    def test_rejects_unsupported_and_overlong_sources_explicitly(self):
        with self.assertRaisesRegex(SourceExtractionError, 'not a supported file'):
            extract_uploaded_source_files([
                SimpleUploadedFile('notes.txt', b'not supported'),
            ])

        long_text = 'x' * MAX_EXTRACTED_SOURCE_CONTENT_LENGTH
        with self.assertRaisesRegex(SourceExtractionError, 'longer than'):
            extract_uploaded_source_files([
                SimpleUploadedFile('notes.docx', _docx_bytes(long_text)),
            ])

    def test_accepts_content_at_the_extraction_character_limit(self):
        prefix = '[large.docx]\n'
        source_text = 'x' * (MAX_EXTRACTED_SOURCE_CONTENT_LENGTH - len(prefix))
        result = extract_uploaded_source_files([
            SimpleUploadedFile('large.docx', _docx_bytes(source_text)),
        ])

        self.assertEqual(
            result['total_characters'],
            MAX_EXTRACTED_SOURCE_CONTENT_LENGTH,
        )

    def test_accepts_two_files_and_rejects_a_third(self):
        files = [
            SimpleUploadedFile('one.docx', _docx_bytes('First source')),
            SimpleUploadedFile('two.docx', _docx_bytes('Second source')),
        ]
        result = extract_uploaded_source_files(files)

        self.assertIn('First source', result['content'])
        self.assertIn('Second source', result['content'])
        with self.assertRaisesRegex(SourceExtractionError, 'no more than 2 PDF or DOCX'):
            extract_uploaded_source_files(files + [
                SimpleUploadedFile('three.docx', _docx_bytes('Third source')),
            ])

    @patch('lessons.document_source.AIService.extract_lesson_source_image_json')
    def test_accepts_ten_images_and_two_documents(self, extract_image):
        extract_image.return_value = ({'text': 'Image source text'}, None, 'openrouter')
        files = [
            SimpleUploadedFile('one.docx', _docx_bytes('First document')),
            SimpleUploadedFile('two.pdf', _pdf_bytes('Second document')),
            *[
                SimpleUploadedFile(f'image-{index}.jpg', _jpeg_bytes())
                for index in range(10)
            ],
        ]

        result = extract_uploaded_source_files(files)

        self.assertEqual(len(result['files']), 12)
        self.assertEqual(extract_image.call_count, 10)

    def test_rejects_more_than_ten_image_files_before_vision_calls(self):
        files = [
            SimpleUploadedFile(f'image-{index}.jpg', _jpeg_bytes())
            for index in range(11)
        ]
        with self.assertRaisesRegex(SourceExtractionError, 'no more than 10 JPG or PNG'):
            extract_uploaded_source_files(files)


class DocumentSourceExtractionEndpointTests(SimpleTestCase):
    def setUp(self):
        self.factory = APIRequestFactory()

    def test_staff_extraction_requires_authentication(self):
        request = self.factory.post('/lessons/source-material/extract/', {}, format='multipart')
        response = LessonSourceMaterialExtractionView.as_view()(request)

        self.assertEqual(response.status_code, 401)

    def test_authenticated_staff_can_extract_document_uploads(self):
        request = self.factory.post(
            '/lessons/source-material/extract/',
            {'files': SimpleUploadedFile('notes.docx', _docx_bytes('Teacher source text'))},
            format='multipart',
        )
        force_authenticate(request, user=SimpleNamespace(is_authenticated=True, pk=7))
        with patch.object(VisionExtractionThrottle, 'allow_request', return_value=True):
            response = LessonSourceMaterialExtractionView.as_view()(request)

        self.assertEqual(response.status_code, 200)
        self.assertIn('Teacher source text', response.data['content'])

    @patch('lessons.document_source.AIService.extract_lesson_source_image_json')
    def test_authenticated_staff_receives_partial_image_failures(self, extract_image):
        extract_image.return_value = (None, 'provider unavailable', 'openrouter')
        request = self.factory.post(
            '/lessons/source-material/extract/',
            {'files': SimpleUploadedFile('worksheet.jpg', _jpeg_bytes())},
            format='multipart',
        )
        force_authenticate(request, user=SimpleNamespace(is_authenticated=True, pk=7))
        with patch.object(VisionExtractionThrottle, 'allow_request', return_value=True):
            response = LessonSourceMaterialExtractionView.as_view()(request)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['content'], '')
        self.assertEqual(response.data['sources'][0]['status'], 'failed')

    def test_public_extraction_accepts_document_uploads(self):
        request = self.factory.post(
            '/lessons/public/source-material/extract/',
            {'files': SimpleUploadedFile('notes.docx', _docx_bytes('Teacher source text'))},
            format='multipart',
        )
        with (
            patch.object(AnonRateThrottle, 'allow_request', return_value=True),
            patch.object(VisionExtractionThrottle, 'allow_request', return_value=True),
        ):
            response = PublicLessonSourceMaterialExtractionView.as_view()(request)

        self.assertEqual(response.status_code, 200)
        self.assertIn('Teacher source text', response.data['content'])
