"""
Audits and repairs B1-B9 NaCCA curriculum codes across JSON corpus files,
content files, and Postgres curriculum/history tables (excluding SHS and
early-grade).

Usage:
  python manage.py repair_curriculum_codes --dry-run
  python manage.py repair_curriculum_codes --apply
  python manage.py repair_curriculum_codes --apply --apply-db
"""

import json
import re
from pathlib import Path

from django.core.management.base import BaseCommand
from django.db import transaction

from lessons.curriculum_cache import bump_curriculum_version
from lessons.models import (
    CurriculumContentStandard,
    CurriculumIndicator,
    CurriculumStrand,
    CurriculumSubStrand,
    PublicPlanGeneration,
)

try:
    from ai_coach_questions.models import PublicQuestionGeneration
except ImportError:  # pragma: no cover - optional app guard
    PublicQuestionGeneration = None

DEFAULT_CORPUS_DIR = (
    Path(__file__).resolve().parent.parent.parent / 'data' / 'curriculum'
)

LEVEL_TO_B_CODE = {
    'Basic 1': 'B1',
    'Basic 2': 'B2',
    'Basic 3': 'B3',
    'Basic 4': 'B4',
    'Basic 5': 'B5',
    'Basic 6': 'B6',
    'Basic 7': 'B7',
    'Basic 8': 'B8',
    'Basic 9': 'B9',
    'JHS 1': 'B7',
    'JHS 2': 'B8',
    'JHS 3': 'B9',
    'JHS1 (B7)': 'B7',
    'JHS2 (B8)': 'B8',
    'JHS3 (B9)': 'B9',
}

STRAND_RE = re.compile(r'^B[1-9]\.\d+$')
SUB_STRAND_RE = re.compile(r'^B[1-9]\.\d+\.\d+$')
CS_RE = re.compile(r'^B[1-9]\.\d+\.\d+\.\d+$')
INDICATOR_RE = re.compile(r'^B[1-9]\.\d+\.\d+\.\d+\.\d+$')

# Verified against official NaCCA PDFs in lessons/data/pdfs/
EXACT_CODE_OVERRIDES = {
    ('JHS 1', 'Computing', 'indicator', 'B7.2.1.1.4.5'): 'B7.2.1.1.5',
    ('JHS 1', 'Computing', 'indicator', 'B7.2.1.1.4.6'): 'B7.2.1.1.6',
    ('JHS 1', 'Social Studies', 'indicator', 'B7.1.2.1'): 'B7.1.1.2.1',
    ('JHS 3', 'English Language', 'indicator', 'B9.5.1.14'): 'B9.5.1.1.4',
    ('JHS 3', 'Career Technology', 'indicator', 'B9.2.4.1.2'): 'B9.2.4.2.1',
    ('JHS 1', 'English Language', 'indicator', 'B7.4.2.2.5'): 'B7.4.2.3.1',
    ('JHS 2', 'English Language', 'indicator', 'B8.3.1.5.2'): 'B8.3.1.2.1',
    ('JHS 3', 'Religious and Moral Education', 'indicator', 'B9.6.4.1.3'): 'B9.6.1.1.3',
    ('JHS 2', 'Social Studies', 'indicator', 'B8.3.1.1.2'): 'B8.3.2.1.2',
    ('JHS 3', 'Social Studies', 'indicator', 'B9.6.1.1.4'): 'B9.6.2.1.4',
    ('Basic 1', 'English Language', 'indicator', 'B1.1.3.1.1'): 'B1.1.4.1.1',
}


def normalize_b_code(raw_code, expected_b, kind, subject='', level='', parent_code=''):
    """Normalizes a B1-B9 curriculum code to its canonical NaCCA format."""
    code = str(raw_code or '').strip()
    if not code:
        return code

    override = EXACT_CODE_OVERRIDES.get((level, subject, kind, code))
    if override:
        return override

    # Strip trailing dots (e.g., B1.1.4.6. -> B1.1.4.6)
    code = code.rstrip('.')

    # Remove JHS alias slash: B7/JHS1 1.1.1 -> B7.1.1.1
    code = re.sub(r'^(B[1-9])\s*/\s*JHS\s*[1-3]\s*[.\s]*', r'\1.', code, flags=re.IGNORECASE)

    # Space after B<n>: B1 1.1 -> B1.1.1
    code = re.sub(r'^(B[1-9])\s+', r'\1.', code, flags=re.IGNORECASE)

    # Normalize internal accidental spaces around dots: "B7.4.2. 2.5" -> "B7.4.2.2.5"
    code = re.sub(r'\s*\.\s*', '.', code)

    # Missing B prefix when leading digit matches expected level (e.g., 9.1.2.1.2 -> B9.1.2.1.2)
    b_digit = expected_b[1:]
    if re.match(rf'^{b_digit}\.\d+\.\d+', code) and kind in ('content_standard', 'indicator'):
        code = f'B{code}'
    elif not code.upper().startswith('B') and re.match(r'^\d+(\.\d+)*$', code):
        code = f'{expected_b}.{code}'

    # Ensure uppercase B
    if code.lower().startswith('b') and len(code) > 1 and code[1].isdigit():
        code = 'B' + code[1:]

    # Enforce indicator parent prefix if mismatch remains
    if kind == 'indicator' and parent_code and CS_RE.fullmatch(parent_code):
        if not code.startswith(parent_code + '.'):
            last_seg = code.split('.')[-1]
            if last_seg.isdigit():
                code = f'{parent_code}.{last_seg}'

    return code


def repair_curriculum_payload(data):
    """
    Repairs codes inside one parsed *.curriculum.json dict in-place.
    Returns (changed: bool, mappings: list[tuple[kind, old, new]]).
    """
    level = str(data.get('level') or '').strip()
    subject = str(data.get('subject') or '').strip()
    expected_b = LEVEL_TO_B_CODE.get(level)
    if not expected_b:
        return False, []

    changed = False
    mappings = []

    for strand in data.get('strands') or []:
        old_s = str(strand.get('code') or '').strip()
        new_s = normalize_b_code(old_s, expected_b, 'strand', subject=subject, level=level)
        if new_s != old_s:
            strand['code'] = new_s
            mappings.append(('strand', old_s, new_s))
            changed = True

        sub_strands = strand.get('sub_strands') or []
        for sub in sub_strands:
            old_ss = str(sub.get('code') or '').strip()
            new_ss = normalize_b_code(old_ss, expected_b, 'sub_strand', subject=subject, level=level, parent_code=new_s)
            if new_ss != old_ss:
                sub['code'] = new_ss
                mappings.append(('sub_strand', old_ss, new_ss))
                changed = True

            # Rescue misplaced Sub-Strand objects nested inside content_standards (e.g., B6.4.15)
            cleaned_cs = []
            for cs in sub.get('content_standards') or []:
                if 'content_standards' in cs and 'indicators' not in cs:
                    sub_strands.append(cs)
                    changed = True
                    mappings.append(('structure', str(cs.get('code') or ''), 'moved_to_sub_strands'))
                    continue
                cleaned_cs.append(cs)
            sub['content_standards'] = cleaned_cs

            for cs in sub.get('content_standards') or []:
                old_cs = str(cs.get('code') or '').strip()
                new_cs = normalize_b_code(old_cs, expected_b, 'content_standard', subject=subject, level=level, parent_code=new_ss)
                if new_cs != old_cs:
                    cs['code'] = new_cs
                    mappings.append(('content_standard', old_cs, new_cs))
                    changed = True

                for ind in cs.get('indicators') or []:
                    old_ind = str(ind.get('code') or '').strip()
                    new_ind = normalize_b_code(old_ind, expected_b, 'indicator', subject=subject, level=level, parent_code=new_cs)
                    if new_ind != old_ind:
                        ind['code'] = new_ind
                        mappings.append(('indicator', old_ind, new_ind))
                        changed = True

    return changed, mappings


def validate_curriculum_payload(data):
    """Returns a list of validation error strings for a B1-B9 curriculum dict."""
    level = str(data.get('level') or '').strip()
    expected_b = LEVEL_TO_B_CODE.get(level)
    if not expected_b:
        return []

    errors = []
    seen_strands = set()
    for strand in data.get('strands') or []:
        sc = str(strand.get('code') or '').strip()
        if not STRAND_RE.fullmatch(sc) or not sc.startswith(expected_b + '.'):
            errors.append(f'Invalid strand code {sc!r} for {level}')
        if sc in seen_strands:
            errors.append(f'Duplicate strand code {sc!r}')
        seen_strands.add(sc)

        seen_subs = set()
        for sub in strand.get('sub_strands') or []:
            ssc = str(sub.get('code') or '').strip()
            if not SUB_STRAND_RE.fullmatch(ssc) or not ssc.startswith(sc + '.'):
                errors.append(f'Invalid sub_strand code {ssc!r} under {sc!r}')
            if ssc in seen_subs:
                errors.append(f'Duplicate sub_strand code {ssc!r} under {sc!r}')
            seen_subs.add(ssc)

            seen_cs = set()
            for cs in sub.get('content_standards') or []:
                csc = str(cs.get('code') or '').strip()
                if not CS_RE.fullmatch(csc) or not csc.startswith(expected_b + '.'):
                    errors.append(f'Invalid content_standard code {csc!r} under {ssc!r}')
                if csc in seen_cs:
                    errors.append(f'Duplicate content_standard code {csc!r} under {ssc!r}')
                seen_cs.add(csc)

                seen_inds = set()
                for ind in cs.get('indicators') or []:
                    ic = str(ind.get('code') or '').strip()
                    if not INDICATOR_RE.fullmatch(ic) or not ic.startswith(csc + '.'):
                        errors.append(f'Invalid indicator code {ic!r} under {csc!r}')
                    if ic in seen_inds:
                        errors.append(f'Duplicate indicator code {ic!r} under {csc!r}')
                    seen_inds.add(ic)
    return errors


class Command(BaseCommand):
    help = 'Audits and repairs B1-B9 curriculum codes in JSON corpus files and Postgres.'

    def add_arguments(self, parser):
        parser.add_argument('--apply', action='store_true', help='Write repaired codes to JSON files.')
        parser.add_argument('--apply-db', action='store_true', help='Update existing DB records in-place.')
        parser.add_argument('--dry-run', action='store_true', help='Report planned changes without modifying files or DB.')

    def handle(self, *args, **options):
        apply_files = bool(options.get('apply')) and not bool(options.get('dry_run'))
        apply_db = bool(options.get('apply_db')) and not bool(options.get('dry_run'))

        files = sorted(
            p for p in DEFAULT_CORPUS_DIR.rglob('*.curriculum.json')
            if 'senior-high' not in p.parts and 'early-grade' not in p.parts
        )

        total_mappings = 0
        all_errors = []
        db_updates = []

        for fpath in files:
            data = json.loads(fpath.read_text(encoding='utf-8'))
            level = str(data.get('level') or '').strip()
            subject = str(data.get('subject') or '').strip()
            changed, mappings = repair_curriculum_payload(data)
            errs = validate_curriculum_payload(data)
            if errs:
                all_errors.extend((str(fpath.relative_to(DEFAULT_CORPUS_DIR)), e) for e in errs)
            if mappings:
                total_mappings += len(mappings)
                self.stdout.write(f'{fpath.relative_to(DEFAULT_CORPUS_DIR)}: {len(mappings)} code repairs')
                for kind, old_c, new_c in mappings:
                    if kind != 'structure':
                        db_updates.append((level, subject, kind, old_c, new_c))
                if apply_files:
                    fpath.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
                    content_path = Path(str(fpath).replace('.curriculum.json', '.content.json'))
                    if content_path.exists():
                        self._repair_content_file(content_path, mappings, apply_files)

        if all_errors:
            for rel, err in all_errors:
                self.stderr.write(self.style.ERROR(f'VALIDATION ERROR in {rel}: {err}'))
            raise SystemExit(1)

        if apply_db and db_updates:
            updated_rows = self._apply_db_updates(db_updates)
            self.stdout.write(self.style.SUCCESS(f'Updated {updated_rows} DB rows in-place.'))

        mode = 'APPLIED' if apply_files else 'DRY-RUN'
        self.stdout.write(self.style.SUCCESS(f'[{mode}] Scanned {len(files)} files; {total_mappings} repairs; 0 validation errors.'))

    def _repair_content_file(self, content_path, mappings, apply_files):
        ind_map = {old_c: new_c for kind, old_c, new_c in mappings if kind == 'indicator'}
        if not ind_map:
            return
        cdata = json.loads(content_path.read_text(encoding='utf-8'))
        indicators = cdata.get('indicators')
        if not isinstance(indicators, dict):
            return
        changed = False
        for old_c, new_c in ind_map.items():
            if old_c in indicators and new_c not in indicators:
                indicators[new_c] = indicators.pop(old_c)
                changed = True
        if changed and apply_files:
            content_path.write_text(json.dumps(cdata, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')

    @transaction.atomic
    def _apply_db_updates(self, db_updates):
        count = 0
        indicator_renames = {}
        for level, subject, kind, old_c, new_c in db_updates:
            if kind == 'strand':
                count += CurriculumStrand.objects.filter(level__name=level, subject__name=subject, code=old_c).update(code=new_c)
            elif kind == 'sub_strand':
                count += CurriculumSubStrand.objects.filter(strand__level__name=level, strand__subject__name=subject, code=old_c).update(code=new_c)
            elif kind == 'content_standard':
                count += CurriculumContentStandard.objects.filter(sub_strand__strand__level__name=level, sub_strand__strand__subject__name=subject, code=old_c).update(code=new_c)
            elif kind == 'indicator':
                count += CurriculumIndicator.objects.filter(content_standard__sub_strand__strand__level__name=level, content_standard__sub_strand__strand__subject__name=subject, code=old_c).update(code=new_c)
                indicator_renames[old_c] = new_c

        for old_c, new_c in indicator_renames.items():
            count += PublicPlanGeneration.objects.filter(indicator_code=old_c).update(indicator_code=new_c)
        if PublicQuestionGeneration is not None and indicator_renames:
            for gen in PublicQuestionGeneration.objects.exclude(indicator_codes=[]):
                codes = gen.indicator_codes or []
                updated = [indicator_renames.get(c, c) for c in codes]
                if updated != codes:
                    gen.indicator_codes = updated
                    gen.save(update_fields=['indicator_codes'])
                    count += 1
        if count:
            bump_curriculum_version()
        return count
