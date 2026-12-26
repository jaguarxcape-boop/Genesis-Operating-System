import json
import shutil
import tempfile
from io import StringIO
from pathlib import Path
from unittest.mock import patch

from django.core.management import call_command
from django.test import SimpleTestCase, TestCase

from lessons.models import (
    CurriculumContentStandard,
    CurriculumIndicator,
    CurriculumLevel,
    CurriculumStrand,
    CurriculumSubject,
    CurriculumSubjectOffering,
    CurriculumSubStrand,
)
from lessons.references import build_apa_curriculum_reference, format_apa_pages
from lessons.views.constants import (
    NACCA_CORE_COMPETENCIES,
    normalise_nacca_core_competencies,
    resolve_lesson_core_competencies,
)


class CoreCompetencyNormalizationTests(SimpleTestCase):
    def test_normalises_bare_and_coded_and_ocr_drifted_competencies(self):
        raw = [
            'Critical Thinking and Problem Solving (CP)',
            'CC 7.3: Speak clearly and audibly',
            'CC7.4: Participate in group discussions',
            'CG 5.4: Appreciate Ghanaian culture',
            'DL.5.3: Use digital tools safely',
            'DL: Digital citizenship',
            'PL5.3: Show responsibility in group tasks',
            'C15.4: Create simple posters',
            'CP 6.1: Identify patterns',
            'Empathy and Kindness',
            'Time Management',
        ]
        result = normalise_nacca_core_competencies(raw)
        self.assertEqual(
            result,
            [
                'Critical Thinking and Problem Solving (CP)',
                'Communication and Collaboration (CC)',
                'Cultural Identity and Global Citizenship (CG)',
                'Digital Literacy (DL)',
                'Personal Development and Leadership (PL)',
                'Creativity and Innovation (CI)',
            ],
        )
        for item in result:
            self.assertIn(item, NACCA_CORE_COMPETENCIES)

    def test_rejects_invented_competencies(self):
        self.assertEqual(
            normalise_nacca_core_competencies(['Empathy', 'Financial Literacy', 'Teamwork']),
            [],
        )

    def test_resolve_preserves_ai_choices_and_falls_back_non_empty(self):
        # AI choice preserved even when DB is empty
        picked = resolve_lesson_core_competencies(
            ai_lesson_competencies=['Cultural Identity and Global Citizenship (CG)'],
            phase2_steps=[{'core_competencies_applied': ['CC 7.3: Discuss ideas']}],
            db_indicator_competencies=[],
            subject_name='Ghanaian Language',
        )
        self.assertEqual(
            picked,
            [
                'Cultural Identity and Global Citizenship (CG)',
                'Communication and Collaboration (CC)',
            ],
        )

        # Deterministic allowlist-only fallback when AI, Phase 2, and DB are all empty
        fallback = resolve_lesson_core_competencies(
            ai_lesson_competencies=[],
            phase2_steps=[{'core_competencies_applied': ['Invented Skill']}],
            db_indicator_competencies=[],
            subject_name='Ghanaian Language',
        )
        self.assertTrue(fallback)
        for item in fallback:
            self.assertIn(item, NACCA_CORE_COMPETENCIES)
        self.assertIn('Communication and Collaboration (CC)', fallback)

    def test_resolve_caps_at_max_items_and_uses_only_allowlist(self):
        resolved = resolve_lesson_core_competencies(
            ai_lesson_competencies=list(NACCA_CORE_COMPETENCIES),
            subject_name='Science',
            max_items=3,
        )
        self.assertEqual(len(resolved), 3)
        for item in resolved:
            self.assertIn(item, NACCA_CORE_COMPETENCIES)


class ApaReferenceFormatterTests(SimpleTestCase):
    def test_format_apa_pages_variants(self):
        self.assertEqual(format_apa_pages(['14']), 'p. 14')
        self.assertEqual(format_apa_pages(['14-15']), 'pp. 14\u201315')
        self.assertEqual(format_apa_pages(['14', '15']), 'pp. 14\u201315')
        self.assertEqual(format_apa_pages(['14', '18']), 'pp. 14, 18')
        self.assertEqual(format_apa_pages(['14\u201315', '16', '20']), 'pp. 14\u201316, 20')
        self.assertEqual(format_apa_pages(['', None]), '')

    def test_jhs_reference_with_page_and_without_page(self):
        with_page = build_apa_curriculum_reference(
            'Ghanaian Language',
            'JHS 1',
            [{'code': 'B7.3.1.1.1', 'source_page': '14'}],
        )
        self.assertEqual(with_page['year'], '2020')
        self.assertEqual(with_page['pages'], 'p. 14')
        self.assertEqual(
            with_page['formatted'],
            'National Council for Curriculum and Assessment (NaCCA). (2020). '
            'Ghanaian Language curriculum for B7\u2013B10 (Common Core Programme) (JHS 1, p. 14). '
            'Ministry of Education, Ghana.',
        )
        self.assertNotIn('\u2014', with_page['formatted'])

        without_page = build_apa_curriculum_reference(
            'Ghanaian Language',
            'JHS 1',
            [{'code': 'B7.3.1.1.1', 'source_page': ''}],
        )
        self.assertEqual(without_page['pages'], '')
        self.assertEqual(
            without_page['formatted'],
            'National Council for Curriculum and Assessment (NaCCA). (2020). '
            'Ghanaian Language curriculum for B7\u2013B10 (Common Core Programme) (JHS 1). '
            'Ministry of Education, Ghana.',
        )
        self.assertNotIn('p.', without_page['parenthetical'])
        self.assertNotIn('\u2014', without_page['formatted'])

    def test_primary_and_shs_and_kg_references(self):
        kg = build_apa_curriculum_reference('Numeracy', 'KG 1', [])
        self.assertEqual(kg['year'], '2019')
        self.assertIn('Kindergarten curriculum for KG1\u2013KG2', kg['title'])

        computing = build_apa_curriculum_reference('Computing', 'Basic 5', [{'source_page': '22-23'}])
        self.assertEqual(computing['year'], '2019')
        self.assertIn('Basic 4\u20136', computing['title'])
        self.assertEqual(computing['pages'], 'pp. 22\u201323')

        shs = build_apa_curriculum_reference('Core Mathematics', 'SHS 1', [])
        self.assertEqual(shs['year'], '2023')
        self.assertIn('SHS 1\u20133', shs['title'])


class ReferenceAndWeeklyIntegrationTests(TestCase):
    def test_weekly_normalise_preserves_ai_competencies_and_attaches_apa_reference(self):
        from lessons.views.weekly import WeeklyPlanMixin

        subject = CurriculumSubject.objects.create(name='Ghanaian Language')
        level = CurriculumLevel.objects.create(name='JHS 1')
        offering = CurriculumSubjectOffering.objects.create(
            subject=subject,
            level=level,
            subject_type=CurriculumSubjectOffering.CORE,
            framework='NaCCA 2020 CCP',
        )
        strand = CurriculumStrand.objects.create(
            subject=subject, level=level, offering=offering, code='B7.3', name='Reading',
        )
        sub_strand = CurriculumSubStrand.objects.create(
            strand=strand, code='B7.3.1', name='Comprehension',
        )
        cs = CurriculumContentStandard.objects.create(
            sub_strand=sub_strand, code='B7.3.1.1', description='Read and understand passages',
        )
        ind = CurriculumIndicator.objects.create(
            content_standard=cs,
            code='B7.3.1.1.1',
            description='Identify main ideas',
            core_competencies=[],
            source_page='41',
        )

        mixin = WeeklyPlanMixin()
        raw_lesson = {
            'title': 'Akenkan ne ntease',
            'focus': 'Akenkan adwene titiriw',
            'indicator_codes': ['B7.3.1.1.1'],
            'planned_duration_minutes': 60,
            'core_competencies': ['Cultural Identity and Global Citizenship (CG)'],
            'performance_indicators': ['Learners can identify main ideas in a short passage.'],
            'indicator_coverage': [{
                'indicator_code': 'B7.3.1.1.1',
                'performance_indicator': 'Learners can identify main ideas in a short passage.',
                'teaching_activity_index': 1,
                'assessment_type': 'class_exercise',
                'assessment_index': 1,
                'assessment_evidence': 'Read the paragraph and write two main ideas.',
            }],
            'teaching_learning_materials': ['Reading passage'],
            'phases': {
                'phase_1_starter': {
                    'duration_minutes': 10,
                    'teacher_activities': 'Ask learners about stories they know.',
                    'learner_activities': 'Learners share brief examples.',
                },
                'phase_2_main_activities': [{
                    'title': 'Guided reading',
                    'duration_minutes': 35,
                    'teacher_activities': 'Guide learners through the paragraph.',
                    'learner_activities': 'Learners underline key sentences.',
                    'core_competencies_applied': ['CC 7.3: Discuss ideas clearly'],
                }],
                'detailed_student_notes': {
                    'title': 'Akenkan adwene titiriw',
                    'sections': [
                        {'heading': 'Main idea', 'points': ['The main idea states what a passage is mostly about.']},
                    ],
                },
                'class_exercises': [
                    'Read the paragraph and write two main ideas.',
                    'Write one sentence explaining what the passage teaches.',
                ],
                'phase_3_reflection': {
                    'duration_minutes': 15,
                    'summary_plenary': 'Summarize the main ideas together.',
                    'formative_assessment_questions': [
                        'What is the main idea of paragraph one?',
                        'Which sentence supports your answer?',
                    ],
                    'homework_or_project': [
                        'Read a short story at home and write its main idea in your exercise book.',
                    ],
                },
            },
        }
        normalised = mixin._normalise_weekly_lesson(
            raw_lesson,
            0,
            {'B7.3.1.1.1': ind},
            60,
            subject_name='Ghanaian Language',
            level_name='JHS 1',
            offering=offering,
        )
        self.assertEqual(
            normalised['core_competencies'],
            [
                'Cultural Identity and Global Citizenship (CG)',
                'Communication and Collaboration (CC)',
            ],
        )
        self.assertIn('(JHS 1, p. 41)', normalised['reference'])
        self.assertEqual(normalised['reference_apa']['pages'], 'p. 41')
        self.assertEqual(normalised['official_indicators'][0]['source_page'], '41')

    def test_extract_curriculum_pages_dry_run_and_write_on_temp_copy(self):
        workspace_root = Path(__file__).resolve().parent.parent.parent
        pdf_path = workspace_root / 'PortalFrontEnd' / 'src' / 'pages' / 'Learn' / 'MATHS-UPPER-PRIMARY-B4-B6.pdf'
        src_json = Path(__file__).resolve().parent / 'data' / 'curriculum' / 'upper-primary' / 'mathematics' / 'basic-4.curriculum.json'
        if not pdf_path.is_file() or not src_json.is_file():
            self.skipTest('Workspace PDF or curriculum JSON missing')

        with tempfile.TemporaryDirectory() as tmp_dir:
            tmp_json = Path(tmp_dir) / 'basic-4.curriculum.json'
            shutil.copy2(src_json, tmp_json)

            out = StringIO()
            call_command(
                'extract_curriculum_pages',
                '--pdf', str(pdf_path),
                '--curriculum', str(tmp_json),
                stdout=out,
            )
            output_text = out.getvalue()
            self.assertIn('DRY-RUN', output_text)
            self.assertIn('matched', output_text)

            # Dry-run should not mutate file
            with open(tmp_json, 'r', encoding='utf-8') as handle:
                dry_data = json.load(handle)
            dry_pages = [
                ind.get('source_page')
                for s in dry_data.get('strands', [])
                for ss in s.get('sub_strands', [])
                for cs in ss.get('content_standards', [])
                for ind in cs.get('indicators', [])
                if ind.get('source_page')
            ]
            self.assertEqual(dry_pages, [])

            # Write mode updates temp copy
            out_write = StringIO()
            call_command(
                'extract_curriculum_pages',
                '--pdf', str(pdf_path),
                '--curriculum', str(tmp_json),
                '--write',
                stdout=out_write,
            )
            self.assertIn('WRITE', out_write.getvalue())
            with open(tmp_json, 'r', encoding='utf-8') as handle:
                written_data = json.load(handle)
            written_pages = [
                ind.get('source_page')
                for s in written_data.get('strands', [])
                for ss in s.get('sub_strands', [])
                for cs in ss.get('content_standards', [])
                for ind in cs.get('indicators', [])
                if ind.get('source_page')
            ]
            self.assertGreater(len(written_pages), 0)
