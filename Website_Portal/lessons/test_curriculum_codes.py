import json
from pathlib import Path

from django.test import SimpleTestCase

from lessons.management.commands.repair_curriculum_codes import (
    DEFAULT_CORPUS_DIR,
    normalize_b_code,
    validate_curriculum_payload,
)


class CurriculumCodeFormatTests(SimpleTestCase):
    def test_all_b1_to_b9_corpus_files_have_canonical_codes(self):
        files = sorted(
            p for p in DEFAULT_CORPUS_DIR.rglob('*.curriculum.json')
            if 'senior-high' not in p.parts and 'early-grade' not in p.parts
        )
        self.assertGreater(len(files), 0)
        failures = []
        for fpath in files:
            data = json.loads(fpath.read_text(encoding='utf-8'))
            errs = validate_curriculum_payload(data)
            if errs:
                failures.append((str(fpath.relative_to(DEFAULT_CORPUS_DIR)), errs))
        self.assertEqual(failures, [], f'Found invalid curriculum codes: {failures}')

    def test_normalize_b_code_repairs_known_patterns(self):
        self.assertEqual(normalize_b_code('B1 1', 'B1', 'strand'), 'B1.1')
        self.assertEqual(normalize_b_code('B7/JHS1 1.1.1', 'B7', 'content_standard'), 'B7.1.1.1')
        self.assertEqual(normalize_b_code('1.2', 'B2', 'sub_strand'), 'B2.1.2')
        self.assertEqual(normalize_b_code('9.1.2.1.2', 'B9', 'indicator', parent_code='B9.1.2.1'), 'B9.1.2.1.2')
        self.assertEqual(normalize_b_code('B1.1.4.6.', 'B1', 'content_standard'), 'B1.1.4.6')
