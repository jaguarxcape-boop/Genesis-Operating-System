from django.test import SimpleTestCase

from lessons.views.ai_plan import _ghanaian_language_ai_call_kwargs
from lessons.pedagogy import build_ghanaian_language_variant_directive


class GhanaianLanguageVariantDirectiveTests(SimpleTestCase):
    def test_asante_twi_variant_is_explicit(self):
        directive = build_ghanaian_language_variant_directive(
            'Ghanaian Language',
            'Asante Twi',
        )

        self.assertIn('authentic Asante Twi', directive)
        self.assertIn('Do not silently mix', directive)

    def test_akuapem_twi_variant_is_explicit(self):
        directive = build_ghanaian_language_variant_directive(
            'Ghanaian Language',
            'Akuapem Twi',
        )

        self.assertIn('authentic Akuapem Twi', directive)

    def test_fante_variant_is_normalized(self):
        directive = build_ghanaian_language_variant_directive(
            'Ghanaian Language',
            'Fante Twi',
        )

        self.assertIn('authentic Fante', directive)

    def test_missing_variant_blocks_silent_dialect_substitution(self):
        directive = build_ghanaian_language_variant_directive(
            'Ghanaian Language',
            '',
        )

        self.assertIn('did not select a language variety', directive)

    def test_variant_is_not_added_to_other_subjects(self):
        directive = build_ghanaian_language_variant_directive(
            'Science',
            'Asante Twi',
        )

        self.assertEqual(directive, '')

    def test_ghanaian_language_generation_pins_openrouter_gemini(self):
        call_kwargs = _ghanaian_language_ai_call_kwargs('Ghanaian Language')

        self.assertEqual(call_kwargs['provider_override'], 'openrouter')
        self.assertEqual(
            call_kwargs['model_overrides']['openrouter'],
            'google/gemini-3.1-flash-lite',
        )

    def test_other_subject_does_not_override_provider(self):
        call_kwargs = _ghanaian_language_ai_call_kwargs('Science')

        self.assertEqual(call_kwargs, {})
