from django.test import SimpleTestCase

from lessons.pedagogy import (
    build_ghanaian_language_phase_reminder,
    build_ghanaian_language_variant_directive,
    find_english_leaks_in_phases,
    normalize_ghanaian_language_variant,
)
from lessons.prompting import render_prompt
from lessons.views.ai_plan import _ghanaian_language_ai_call_kwargs
from lessons.views.guards import PlanGuardsMixin
from lessons.views.weekly import build_subject_guidance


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
        from portal.services.ai_service import AIService
        call_kwargs = _ghanaian_language_ai_call_kwargs('Ghanaian Language')

        self.assertEqual(call_kwargs['provider_override'], 'openrouter')
        models = call_kwargs['model_overrides']['openrouter']
        self.assertEqual(
            models,
            AIService.get_provider_config()['ghanaian_language_openrouter_models'],
        )
        self.assertEqual(models[0], 'google/gemini-3.1-flash-lite')

    def test_other_subject_does_not_override_provider(self):
        call_kwargs = _ghanaian_language_ai_call_kwargs('Science')

        self.assertEqual(call_kwargs, {})

    def test_full_phase_mandate_enforces_all_three_phases_and_overrides_glosses(self):
        directive = build_ghanaian_language_variant_directive(
            'Ghanaian Language',
            'Asante Twi',
            require_phases_in_target_language=True,
        )

        self.assertIn('PHASE 1, PHASE 2, AND PHASE 3 FULL-LANGUAGE MANDATE', directive)
        self.assertIn('100% in authentic Asante Twi', directive)
        self.assertIn('STRICTLY OVERRIDES', directive)
        self.assertIn('phase_1_starter', directive)
        self.assertIn('phase_2_main_activities', directive)
        self.assertIn('detailed_student_notes', directive)
        self.assertIn('class_exercises', directive)
        self.assertIn('phase_3_reflection', directive)
        self.assertIn('formative_assessment_questions', directive)
        self.assertIn('homework_or_project', directive)
        self.assertIn('ɛ/Ɛ, ɔ/Ɔ', directive)

    def test_phase_reminder_is_scoped_to_ghanaian_language_with_variant(self):
        reminder = build_ghanaian_language_phase_reminder(
            'Ghanaian Language',
            'Akuapem Twi',
        )
        self.assertIn('100% AKUAPEM TWI', reminder)
        self.assertIn('ZERO English prose', reminder)
        self.assertEqual(
            build_ghanaian_language_phase_reminder('Ghanaian Language', ''),
            '',
        )
        self.assertEqual(
            build_ghanaian_language_phase_reminder('Science', 'Asante Twi'),
            '',
        )

    def test_variant_normalization_supports_multiple_ghanaian_languages(self):
        self.assertEqual(normalize_ghanaian_language_variant('Asante Twi'), 'Asante Twi')
        self.assertEqual(normalize_ghanaian_language_variant('Fante Twi'), 'Fante')
        self.assertEqual(normalize_ghanaian_language_variant('eʋegbe'), 'Ewe')
        self.assertEqual(normalize_ghanaian_language_variant('Ga'), 'Ga')
        self.assertIsNone(normalize_ghanaian_language_variant(''))


class GhanaianLanguagePhaseLeakTests(SimpleTestCase):
    def _authentic_twi_phases(self):
        return {
            'phase_1_starter': {
                'duration': '10 mins',
                'teacher_activities': (
                    'Ɔkyerɛkyerɛfo no kyea asuafo no wɔ Twi mu na obisa wɔn '
                    'nkyea a wɔde di dwuma anɔpa, awia ne anwummere.'
                ),
                'learner_activities': (
                    'Asuafo no bua ɔkyerɛkyerɛfo no nkyea na wɔbɔ nkyea '
                    'ahorow a wonim din.'
                ),
            },
            'phase_2_main_activities': [
                {
                    'step': 'Step 1',
                    'title': 'Nkyea ahorow a wɔde di dwuma da biara',
                    'duration': '35 mins',
                    'teacher_activities': (
                        'Ɔkyerɛkyerɛfo no kyerɛkyerɛ maakye, maaha ne maadwo '
                        'ase na ɔde nhwɛso kyerɛ asuafo no sɛnea wɔkasa.'
                    ),
                    'learner_activities': (
                        'Asuafo no bom yɛ dwumadi na wɔkyea wɔn ho wɔn ho '
                        'sɛnea bere no te.'
                    ),
                    'core_competencies_applied': [
                        'Communication and Collaboration (CC)',
                    ],
                },
            ],
            'detailed_student_notes': {
                'title': 'Nkyea ne nkyerɛmu',
                'sections': [
                    {
                        'heading': 'Anɔpa ne awia nkyea',
                        'points': [
                            'Maakye yɛ anɔpa nkyea a wɔde kyea obi anɔpa.',
                            'Maaha yɛ awia nkyea a wɔde kyea obi awia.',
                        ],
                    },
                ],
            },
            'class_exercises': [
                'Kyerɛw nkyea a wobɛka sɛ wohyia wo maame anɔpa wɔ wo nwoma mu.',
                'Fa asɛmfua maakye ne maadwo hyehyɛ kasamu abien a ɛyɛ pɛpɛɛpɛ.',
            ],
            'phase_3_reflection': {
                'duration': '15 mins',
                'summary_plenary': (
                    'Ɔkyerɛkyerɛfo ne asuafo no bɔ nea wɔasua fa nkyea ho no '
                    'twa na wɔma asuafo no di agorɔ tiawa.'
                ),
                'formative_assessment_questions': [
                    'Dɛn ne nkyea a wode bɛkyea ɔpanin bi wɔ anwummere?',
                    'Kyerɛ nsonsonoe a ɛda maakye ne maaha ntam.',
                ],
                'homework_or_project': [
                    'Kyea afiepɔw mufo baasa wɔ fie na kyerɛw mmuae a wɔmae no wɔ wo nwoma mu.',
                ],
            },
        }

    def test_authentic_twi_phases_have_no_leaks(self):
        leaks = find_english_leaks_in_phases(
            self._authentic_twi_phases(),
            'Ghanaian Language',
            'Asante Twi',
        )
        self.assertEqual(leaks, [])

    def test_detects_english_leaks_across_all_three_phases(self):
        phases = self._authentic_twi_phases()
        phases['phase_1_starter']['teacher_activities'] = (
            'The teacher greets learners in class and asks them what they remember '
            'from the previous lesson.'
        )
        phases['phase_2_main_activities'][0]['learner_activities'] = (
            'Learners work in pairs to write sentences using the vocabulary words '
            'on the board.'
        )
        phases['phase_3_reflection']['summary_plenary'] = (
            'The teacher guides learners to review the main ideas from today and '
            'answer the reflection questions.'
        )

        leaks = find_english_leaks_in_phases(
            phases, 'Ghanaian Language', 'Asante Twi',
        )
        self.assertEqual(
            leaks,
            ['phase_1_starter', 'phase_2_main_activities', 'phase_3_reflection'],
        )

    def test_detects_mixed_english_framing_with_twi_keywords(self):
        phases = self._authentic_twi_phases()
        phases['phase_1_starter']['teacher_activities'] = (
            'The teacher asks learners to say Maakye and explain their meaning.'
        )

        leaks = find_english_leaks_in_phases(
            phases, 'Ghanaian Language', 'Asante Twi',
        )
        self.assertIn('phase_1_starter', leaks)

    def test_detects_english_inside_exercises_and_board_notes(self):
        phases = self._authentic_twi_phases()
        phases['class_exercises'] = [
            'Write three complete sentences in your notebook using the vocabulary from today.',
            'Discuss the meaning of each greeting with your partner before answering.',
        ]

        leaks = find_english_leaks_in_phases(
            phases, 'Ghanaian Language', 'Asante Twi',
        )
        self.assertEqual(leaks, ['phase_2_main_activities'])

    def test_non_ghanaian_language_subject_skips_leak_detection(self):
        phases = self._authentic_twi_phases()
        phases['phase_1_starter']['teacher_activities'] = (
            'The teacher greets learners and reviews the previous science lesson.'
        )
        self.assertEqual(
            find_english_leaks_in_phases(phases, 'Science', 'Asante Twi'),
            [],
        )

    def test_repair_skips_ai_call_when_phases_are_already_authentic_twi(self):
        calls = []

        def fake_ai(**kwargs):
            calls.append(kwargs)
            return {}, None, 'mock'

        guard = PlanGuardsMixin()
        phases = self._authentic_twi_phases()
        repaired, remaining = guard._repair_ghanaian_language_phases(
            phases,
            subject_name='Ghanaian Language',
            language_variant='Asante Twi',
            ai_caller=fake_ai,
        )
        self.assertEqual(calls, [])
        self.assertEqual(remaining, [])
        self.assertEqual(repaired, phases)

    def test_repair_rewrites_leaking_phase_and_preserves_durations_and_competencies(self):
        leaking_phases = self._authentic_twi_phases()
        leaking_phases['phase_1_starter']['teacher_activities'] = (
            'The teacher greets the learners and asks them to share what they know '
            'from the previous lesson.'
        )
        leaking_phases['phase_2_main_activities'][0]['title'] = (
            'Introduce the vocabulary words and explain their meaning to the class'
        )

        authentic_twi = self._authentic_twi_phases()
        calls = []

        def fake_ai(**kwargs):
            calls.append(kwargs)
            return {'phases': authentic_twi}, None, 'mock'

        guard = PlanGuardsMixin()
        repaired, remaining = guard._repair_ghanaian_language_phases(
            leaking_phases,
            subject_name='Ghanaian Language',
            language_variant='Asante Twi',
            ai_caller=fake_ai,
        )

        self.assertEqual(len(calls), 1)
        self.assertIn('phase_1_starter', calls[0]['system_message'])
        self.assertIn('phase_2_main_activities', calls[0]['system_message'])
        self.assertEqual(remaining, [])
        self.assertEqual(repaired['phase_1_starter']['duration'], '10 mins')
        self.assertEqual(
            repaired['phase_2_main_activities'][0]['core_competencies_applied'],
            ['Communication and Collaboration (CC)'],
        )
        self.assertEqual(
            repaired['phase_1_starter']['teacher_activities'],
            authentic_twi['phase_1_starter']['teacher_activities'],
        )

    def test_guard_uses_localized_homework_fallback_for_twi_and_fante(self):
        plan = {
            'phases': {
                'phase_1_starter': {'duration': '10 mins'},
                'phase_2_main_activities': [{'duration': '35 mins'}],
                'phase_3_reflection': {
                    'duration': '15 mins',
                    'formative_assessment_questions': ['Q1?', 'Q2?'],
                    'homework_or_project': [],
                },
                'class_exercises': ['E1', 'E2'],
            },
        }
        PlanGuardsMixin._guard_assessment_and_pacing(
            plan, 60, language_variant='Asante Twi',
        )
        hw = plan['phases']['phase_3_reflection']['homework_or_project'][0]
        self.assertIn('Kyerɛw', hw)
        self.assertNotIn('exercise book', hw.lower())

    def test_weekly_subject_guidance_and_prompts_include_phase_language_rule(self):
        guidance = build_subject_guidance(
            'Ghanaian Language',
            'Asante Twi',
            require_phases_in_target_language=True,
        )
        self.assertIn('PHASE 1, PHASE 2, AND PHASE 3 FULL-LANGUAGE MANDATE', guidance)

        reminder = build_ghanaian_language_phase_reminder(
            'Ghanaian Language',
            'Asante Twi',
        )
        rendered_weekly_lesson = render_prompt(
            'weekly_plan/lesson/request_schema.txt',
            {
                'LESSON_NUMBER': 1,
                'TOTAL_LESSONS': 2,
                'WEEK_NUMBER': 1,
                'CLASS_SIZE': 35,
                'TEACHER_GUIDANCE': 'None',
                'DURATION_MINUTES': 60,
                'SELECTED_INDICATOR_CODES': '["B7.1.1.1.1"]',
                'PHASE_LANGUAGE_REQUIREMENT': reminder,
            },
        )
        self.assertIn('100% ASANTE TWI', rendered_weekly_lesson)

        rendered_phase_retry = render_prompt(
            'weekly_plan/phase_retry/request.txt',
            {
                'LESSON_NUMBER': 1,
                'TOTAL_LESSONS': 2,
                'WEEK_NUMBER': 1,
                'CLASS_SIZE': 35,
                'TEACHER_GUIDANCE': 'None',
                'PHASE_NAME': 'phase_2_main_activities',
                'PHASE_REQUIREMENTS': 'Return phase_2_main_activities.',
                'PHASE_LANGUAGE_REQUIREMENT': reminder,
            },
        )
        self.assertIn('100% ASANTE TWI', rendered_phase_retry)

        rendered_coverage = render_prompt(
            'exemplar_coverage/request_schema.txt',
            {
                'SUBJECT_NAME': 'Ghanaian Language',
                'LANGUAGE_VARIANT': 'Asante Twi',
                'LEVEL_NAME': 'Basic 7',
                'INDICATOR_CODE': 'B7.1.1.1.1',
                'INDICATOR_DESCRIPTION': 'Use appropriate greetings.',
                'WEEK_NUMBER': 1,
                'PERIOD_MINUTES': 60,
                'TOTAL_MINUTES': 60,
                'CLASS_SIZE': 35,
                'TEACHER_GUIDANCE': 'None',
                'COUNT': 1,
                'LISTING': '  E1. Greet elders.',
                'APPROVED_PERFORMANCE_INDICATOR': 'Use greetings.',
                'PHASE_LANGUAGE_REQUIREMENT': reminder,
            },
        )
        self.assertIn('Language Variant: Asante Twi', rendered_coverage)
        self.assertIn('100% ASANTE TWI', rendered_coverage)
