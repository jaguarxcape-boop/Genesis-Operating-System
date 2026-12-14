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
