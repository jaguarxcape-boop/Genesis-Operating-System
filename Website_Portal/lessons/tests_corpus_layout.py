"""
Regression coverage for the grouped curriculum corpus.

The corpus is grouped department -> subject -> level on disk; the seeder must
still resolve aliases, validate placement, and keep the flat legacy inbox
working during the migration.
"""

import json
import tempfile
from pathlib import Path
from unittest.mock import patch

from django.test import TestCase

from lessons.management.commands.seed_curriculum import (
    canonical_programme,
    canonical_level_name,
    canonical_subject_name,
    catalog_level_departments,
    redirect_legacy_path,
    validate_set_placement,
)


def _write(path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload), encoding='utf-8')
    return path


class CatalogHelperTests(TestCase):
    def test_missing_programme_does_not_match_catalog_entry(self):
        catalog = {
            'programmes': {
                'general-arts': {'name': 'General Arts'},
                'science': {'name': 'Science'},
            },
        }
        self.assertEqual(canonical_programme(None, catalog), (None, None))
        self.assertEqual(
            canonical_programme('Science', catalog),
            ('science', catalog['programmes']['science']),
        )

    def test_subject_aliases_and_slugs_resolve(self):
        catalog = {
            'subjects': {
                'science': {'name': 'Science', 'code': 'SCI', 'aliases': ['Integrated Science']},
            },
            'departments': {
                'upper-primary': {'code': 'UPPER_PRIMARY', 'levels': ['Basic 5']},
            },
        }
        self.assertEqual(canonical_subject_name('Integrated Science', catalog), 'Science')
        self.assertEqual(canonical_subject_name('science', catalog), 'Science')
        self.assertEqual(canonical_subject_name('SCI', catalog), 'Science')
        self.assertEqual(catalog_level_departments(catalog).get('basic 5'), 'UPPER_PRIMARY')

    def test_placement_accepts_matching_grouped_file(self):
        catalog = {
            'subjects': {'science': {'name': 'Science'}},
            'departments': {'upper-primary': {'code': 'UPPER_PRIMARY', 'levels': ['Basic 5']}},
        }
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            taxonomy = root / 'upper-primary' / 'science' / 'basic-5.curriculum.json'
            taxonomy.parent.mkdir(parents=True)
            taxonomy.touch()
            slug, warnings = validate_set_placement(taxonomy, 'Basic 5', 'Science', root, catalog)
            self.assertEqual(slug, 'upper-primary')
            self.assertEqual(warnings, [])

    def test_placement_rejects_level_in_wrong_department(self):
        catalog = {
            'subjects': {'science': {'name': 'Science'}},
            'departments': {
                'upper-primary': {'code': 'UPPER_PRIMARY', 'levels': ['Basic 5']},
                'jhs': {'code': 'JHS', 'levels': ['JHS 1']},
            },
        }
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            taxonomy = root / 'jhs' / 'science' / 'basic-5.curriculum.json'
            taxonomy.parent.mkdir(parents=True)
            taxonomy.touch()
            with self.assertRaisesMessage(Exception, 'belongs to'):
                validate_set_placement(taxonomy, 'Basic 5', 'Science', root, catalog)

    def test_legacy_flat_basename_redirects_after_move(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            grouped = root / 'upper-primary' / 'science' / 'basic-5.curriculum.json'
            _write(grouped, {'subject': 'Science', 'level': 'Basic 5'})
            stale = root / 'B5_science.curriculum.json'
            self.assertEqual(redirect_legacy_path(stale, root), grouped)

    def test_auto_discovery_prefers_grouped_files_and_applies_filters(self):
        from django.core.management import call_command
        from io import StringIO

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            _write(root / 'upper-primary' / 'science' / 'basic-5.curriculum.json', {
                'subject': 'Science', 'level': 'Basic 5', 'strands': [],
            })
            _write(root / 'jhs' / 'science' / 'jhs-1.curriculum.json', {
                'subject': 'Science', 'level': 'JHS 1', 'strands': [],
            })
            catalog = {
                'departments': {
                    'upper-primary': {'code': 'UPPER_PRIMARY', 'levels': ['Basic 5']},
                    'jhs': {'code': 'JHS', 'levels': ['JHS 1']},
                },
                'subjects': {'science': {'name': 'Science'}},
            }
            _write(root / 'catalog.json', catalog)
            auto_dir = root / 'auto'
            auto_dir.mkdir()

            with patch('lessons.management.commands.seed_curriculum.DEFAULT_CORPUS_DIR', root), \
                    patch('lessons.management.commands.seed_curriculum.DEFAULT_AUTO_DIR', auto_dir), \
                    patch('lessons.management.commands.seed_curriculum.Command._report_coverage'):
                out = StringIO()
                call_command(
                    'seed_curriculum', auto=True, auto_dir=str(auto_dir),
                    department='UPPER_PRIMARY', dry_run=True, stdout=out,
                )
                self.assertIn('UPPER_PRIMARY', out.getvalue())
                self.assertNotIn('JHS 1', out.getvalue())

    def test_auto_discovery_dedupes_moved_legacy_twins(self):
        from django.core.management import call_command
        from io import StringIO

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            _write(root / 'upper-primary' / 'science' / 'basic-5.curriculum.json', {
                'subject': 'Science', 'level': 'Basic 5', 'strands': [],
            })
            _write(root / 'auto' / 'B5_science.curriculum.json', {
                'subject': 'Science', 'level': 'Basic 5', 'strands': [],
            })
            _write(root / 'catalog.json', {
                'departments': {
                    'upper-primary': {'code': 'UPPER_PRIMARY', 'levels': ['Basic 5']},
                },
                'subjects': {'science': {'name': 'Science'}},
            })
            auto_dir = root / 'auto'

            with patch('lessons.management.commands.seed_curriculum.DEFAULT_CORPUS_DIR', root), \
                    patch('lessons.management.commands.seed_curriculum.DEFAULT_AUTO_DIR', auto_dir), \
                    patch('lessons.management.commands.seed_curriculum.Command._report_coverage'):
                out = StringIO()
                call_command(
                    'seed_curriculum', auto=True, auto_dir=str(auto_dir),
                    dry_run=True, stdout=out,
                )
                self.assertEqual(out.getvalue().count('UPPER_PRIMARY / Science / Basic 5'), 1)

    def test_index_lists_every_grouped_taxonomy_file(self):
        import json as json_module

        corpus = Path(__file__).resolve().parent / 'data' / 'curriculum'
        index = json_module.loads((corpus / 'index.json').read_text(encoding='utf-8'))
        catalog = json_module.loads((corpus / 'catalog.json').read_text(encoding='utf-8'))
        entries = {(entry['department'], entry['subject'], entry['level']) for entry in index['sets']}

        on_disk = sorted(corpus.rglob('*.curriculum.json'))
        self.assertGreaterEqual(len(on_disk), 19)
        aliased = {'Basic 7', 'Basic 8', 'Basic 9', 'JHS1 (B7)', 'JHS2 (B8)', 'JHS3 (B9)'}
        for taxonomy in on_disk:
            payload = json_module.loads(taxonomy.read_text(encoding='utf-8'))
            raw_level = str(payload.get('level') or '').strip()
            level = canonical_level_name(raw_level, catalog)
            subject = canonical_subject_name(payload.get('subject'), catalog)
            department = catalog_level_departments(catalog).get(level.lower())
            self.assertIn(
                (department, subject, level), entries,
                msg=f'{taxonomy.name} ({raw_level!r}) is on disk but missing from index.json',
            )
            self.assertNotIn(
                raw_level, aliased,
                msg=f'{taxonomy.name} level {raw_level!r} should be canonical {level!r} in index.json',
            )

    def test_level_aliases_collapse_basic_to_jhs(self):
        catalog = {
            'departments': {'jhs': {'code': 'JHS', 'levels': ['JHS 1', 'JHS 2', 'JHS 3']}},
            'level_aliases': {
                'Basic 7': 'JHS 1',
                'JHS1 (B7)': 'JHS 1',
                'BASIC YEAR 9': 'JHS 3',
            },
        }
        self.assertEqual(canonical_level_name('Basic 7', catalog), 'JHS 1')
        self.assertEqual(canonical_level_name('JHS1 (B7)', catalog), 'JHS 1')
        self.assertEqual(canonical_level_name('BASIC YEAR 9', catalog), 'JHS 3')
        self.assertEqual(canonical_level_name('Basic 5', catalog), 'Basic 5')
        self.assertEqual(catalog_level_departments(catalog).get('basic 7'), 'JHS')
        self.assertEqual(catalog_level_departments(catalog).get('jhs1 (b7)'), 'JHS')

    def test_auto_discovery_accepts_folder_slug_filter(self):
        from django.core.management import call_command
        from io import StringIO

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            _write(root / 'upper-primary' / 'science' / 'basic-5.curriculum.json', {
                'subject': 'Science', 'level': 'Basic 5', 'strands': [],
            })
            _write(root / 'catalog.json', {
                'departments': {
                    'upper-primary': {'code': 'UPPER_PRIMARY', 'levels': ['Basic 5']},
                },
                'subjects': {'science': {'name': 'Science'}},
            })
            auto_dir = root / 'auto'
            auto_dir.mkdir()

            with patch('lessons.management.commands.seed_curriculum.DEFAULT_CORPUS_DIR', root), \
                    patch('lessons.management.commands.seed_curriculum.DEFAULT_AUTO_DIR', auto_dir), \
                    patch('lessons.management.commands.seed_curriculum.Command._report_coverage'):
                out = StringIO()
                call_command(
                    'seed_curriculum', auto=True, auto_dir=str(auto_dir),
                    department='upper-primary', dry_run=True, stdout=out,
                )
                self.assertIn('UPPER_PRIMARY', out.getvalue())


class MultiProgrammeElectiveTests(TestCase):
    def test_all_eight_official_ges_programmes_and_aliases_resolve(self):
        from lessons.management.commands.seed_curriculum import DEFAULT_CATALOG, _load_catalog

        catalog = _load_catalog(DEFAULT_CATALOG)
        expected = {
            'general-arts': 'General Arts',
            'visual-arts': 'Visual Arts',
            'science': 'General Science',
            'business': 'Business',
            'home-economics': 'Home Economics',
            'agricultural-science': 'Agriculture',
            'technical': 'Applied Technology',
            'stem': 'STEM Pathway',
        }
        for slug, alias in expected.items():
            resolved_slug, entry = canonical_programme(alias, catalog)
            self.assertEqual(resolved_slug, slug)
            self.assertIsNotNone(entry)

    def test_seed_multi_programme_elective_creates_one_shared_offering(self):
        from lessons.management.commands.seed_curriculum import Command
        from lessons.models import (
            CurriculumIndicator,
            CurriculumStrand,
            CurriculumSubjectOffering,
        )

        payload = {
            'subject': 'Additional Mathematics',
            'subject_code': 'ADD-MATH',
            'level': 'SHS 1',
            'level_code': 'SHS1',
            'subject_type': 'elective',
            'programmes': [
                'science',
                'business',
                'general-arts',
                'agricultural-science',
                'technical',
                'stem',
            ],
            'curriculum_framework': 'NaCCA 2023',
            'strands': [
                {
                    'code': '1.1',
                    'name': 'Modelling with Algebra',
                    'sub_strands': [
                        {
                            'code': '1.1.1',
                            'name': 'Number and Algebraic Patterns',
                            'content_standards': [
                                {
                                    'code': '1.1.1.CS.1',
                                    'description': 'Test standard.',
                                    'indicators': [
                                        {
                                            'code': '1.1.1.LI.1',
                                            'description': 'Test indicator.',
                                        },
                                    ],
                                },
                            ],
                        },
                    ],
                },
            ],
        }
        cmd = Command()
        cmd._seed_taxonomy(payload, dry_run=False)

        offerings = CurriculumSubjectOffering.objects.filter(
            subject__name='Additional Mathematics',
            level__name='SHS 1',
        )
        self.assertEqual(offerings.count(), 1)
        offering = offerings.get()
        self.assertIsNone(offering.programme)
        self.assertEqual(offering.programmes.count(), 6)
        self.assertEqual(CurriculumStrand.objects.filter(offering=offering).count(), 1)
        self.assertEqual(
            CurriculumIndicator.objects.filter(
                content_standard__sub_strand__strand__offering=offering,
            ).count(),
            1,
        )

    def test_seed_rejects_core_with_programmes_and_elective_without(self):
        from django.core.management.base import CommandError
        from lessons.management.commands.seed_curriculum import Command

        cmd = Command()
        with self.assertRaisesMessage(CommandError, 'core subject offering must apply to all programmes'):
            cmd._seed_taxonomy({
                'subject': 'Mathematics',
                'level': 'SHS 1',
                'subject_type': 'core',
                'programmes': ['science'],
                'strands': [],
            })
        with self.assertRaisesMessage(CommandError, 'elective subject offering must declare at least one programme'):
            cmd._seed_taxonomy({
                'subject': 'Physics',
                'level': 'SHS 1',
                'subject_type': 'elective',
                'strands': [],
            })

    def test_catalog_tree_and_search_index_expose_multi_programme_electives(self):
        from django.core.cache import cache
        from rest_framework.test import APIClient
        from lessons.management.commands.seed_curriculum import Command

        cache.clear()
        cmd = Command()
        cmd._seed_taxonomy({
            'subject': 'Additional Mathematics',
            'subject_code': 'ADD-MATH',
            'level': 'SHS 1',
            'level_code': 'SHS1',
            'subject_type': 'elective',
            'programmes': ['science', 'business', 'stem'],
            'curriculum_framework': 'NaCCA 2023',
            'strands': [
                {
                    'code': '1.1',
                    'name': 'Modelling with Algebra',
                    'sub_strands': [
                        {
                            'code': '1.1.1',
                            'name': 'Patterns',
                            'content_standards': [
                                {
                                    'code': '1.1.1.CS.1',
                                    'description': 'CS desc',
                                    'indicators': [
                                        {'code': '1.1.1.LI.1', 'description': 'LI desc'},
                                    ],
                                },
                            ],
                        },
                    ],
                },
            ],
        })

        client = APIClient()
        # Linked programme returns tree
        for prog in ('Business', 'STEM', 'Science'):
            res = client.get('/api/lessons/tree/', {
                'subject': 'Additional Mathematics',
                'level': 'SHS 1',
                'programme': prog,
            })
            self.assertEqual(res.status_code, 200)
            self.assertEqual(res.data['meta']['indicators_count'], 1)
            self.assertEqual(len(res.data['offerings']), 1)
            self.assertIsNone(res.data['offerings'][0]['programme'])
            self.assertCountEqual(
                res.data['offerings'][0]['programmes'],
                ['Science', 'Business', 'STEM'],
            )

        # Unlinked programme returns empty strands
        res_unlinked = client.get('/api/lessons/tree/', {
            'subject': 'Additional Mathematics',
            'level': 'SHS 1',
            'programme': 'Visual Arts',
        })
        self.assertEqual(res_unlinked.status_code, 200)
        self.assertEqual(res_unlinked.data['meta']['indicators_count'], 0)

        # Catalog endpoint lists programmes array and backwards-compatible programme=None
        cat = client.get('/api/lessons/catalog/')
        self.assertEqual(cat.status_code, 200)
        matches = [
            p for p in cat.data['pairs']
            if p['subject'] == 'Additional Mathematics' and p['level'] == 'SHS 1'
        ]
        self.assertEqual(len(matches), 1)
        self.assertIsNone(matches[0]['programme'])
        self.assertCountEqual(matches[0]['programmes'], ['Science', 'Business', 'STEM'])

        # Search index endpoint includes programmes list
        idx = client.get('/api/lessons/search-index/')
        self.assertEqual(idx.status_code, 200)
        payload = idx.json()
        ind_matches = [
            row for row in payload['indicators']
            if row['subject'] == 'Additional Mathematics' and row['code'] == '1.1.1.LI.1'
        ]
        self.assertEqual(len(ind_matches), 1)
        self.assertIsNone(ind_matches[0]['programme'])
        self.assertCountEqual(ind_matches[0]['programmes'], ['Science', 'Business', 'STEM'])


class SHSPromptEnrichmentTests(TestCase):
    def test_shs_level_profiles_use_exam_mode_and_60_minutes(self):
        from lessons.curriculum import NOTES_MODE_EXAM, get_profile

        for lvl in ('SHS 1', 'SHS 2', 'SHS 3'):
            profile = get_profile(lvl)
            self.assertEqual(profile['notes_mode'], NOTES_MODE_EXAM)
            self.assertEqual(profile['period_minutes'], 60)
            self.assertEqual(profile['language_policy'], 'english')

    def test_format_shs_curriculum_enrichment_empty_for_basic_and_rich_for_shs(self):
        from types import SimpleNamespace
        from lessons.curriculum import format_shs_curriculum_enrichment

        basic_indicator = SimpleNamespace(
            assessment={},
            content_standard=SimpleNamespace(
                sub_strand=SimpleNamespace(
                    learning_outcomes=[],
                    teaching_resources=[],
                    instructional_context={},
                    strand=SimpleNamespace(offering=None),
                ),
            ),
        )
        self.assertEqual(format_shs_curriculum_enrichment(basic_indicator), '')

        shs_indicator = SimpleNamespace(
            assessment={
                'code': '1.1.1.AS.1',
                'primary_depth_of_knowledge': ['Level 2 Skills of conceptual understanding'],
                'tasks': [
                    {'dok_level': 'Level 2 Skills of conceptual understanding', 'prompt': 'Evaluate 3 * -2.'},
                ],
            },
            content_standard=SimpleNamespace(
                sub_strand=SimpleNamespace(
                    learning_outcomes=[
                        {'code': '1.1.1.LO.1', 'description': 'Solve problems involving binary operations.'},
                    ],
                    teaching_resources=['GeoGebra', 'Graph sheets'],
                    instructional_context={'approach': 'Use collaborative problem-based learning.'},
                    strand=SimpleNamespace(
                        offering=SimpleNamespace(
                            curriculum_context={
                                'goal': 'Develop critical thinkers proficient in modelling.',
                                'assessment': {'approach': 'Aligned with SEAG and Webb DoK.'},
                            },
                        ),
                    ),
                ),
            ),
        )
        text = format_shs_curriculum_enrichment(shs_indicator)
        self.assertIn('Official Learning Outcomes:', text)
        self.assertIn('1.1.1.LO.1: Solve problems involving binary operations.', text)
        self.assertIn('Official Teaching & Learning Resources: GeoGebra, Graph sheets', text)
        self.assertIn('Instructional Approach: Use collaborative problem-based learning.', text)
        self.assertIn('Target Depth of Knowledge (DoK): Level 2 Skills of conceptual understanding', text)
        self.assertIn('Official NaCCA Sample Assessment Tasks:', text)
        self.assertIn('Evaluate 3 * -2.', text)
        self.assertIn('Curriculum Goal: Develop critical thinkers proficient in modelling.', text)
        self.assertIn('Assessment Framework: Aligned with SEAG and Webb DoK.', text)
