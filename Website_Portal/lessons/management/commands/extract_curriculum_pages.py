"""Extract printed page numbers for NaCCA curriculum indicators from official PDFs.

Usage examples (run from Website_Portal/):
    ../.env/bin/python manage.py extract_curriculum_pages \\
        --pdf ../PortalFrontEnd/src/pages/Learn/MATHS-UPPER-PRIMARY-B4-B6.pdf \\
        --curriculum lessons/data/curriculum/upper-primary/mathematics/basic-4.curriculum.json

    ../.env/bin/python manage.py extract_curriculum_pages \\
        --pdf-dir /path/to/nacca-pdfs --write --seed
"""

from collections import Counter
import json
from pathlib import Path
import re

from django.core.management.base import BaseCommand, CommandError
from pypdf import PdfReader

from lessons.curriculum_cache import bump_curriculum_version
from lessons.models import CurriculumIndicator

DEFAULT_CORPUS_DIR = (
    Path(__file__).resolve().parent.parent.parent / 'data' / 'curriculum'
)

_NUMERIC_LINE_RE = re.compile(r'^(?:page\s*)?(\d{1,4})$', re.IGNORECASE)
_HEADER_FOOTER_PAGE_RE = re.compile(
    r'(?:^|\s)(\d{1,4})\s*$|^\s*(\d{1,4})(?:\s|$)',
)


def _detect_printed_page_number(text):
    """Return an integer printed page number if header/footer contains a clear Arabic number."""
    lines = [line.strip() for line in (text or '').splitlines() if line.strip()]
    if not lines:
        return None
    candidates = lines[:3] + lines[-3:]
    for line in reversed(candidates):
        if len(line) > 20:
            continue
        exact = _NUMERIC_LINE_RE.match(line)
        if exact:
            num = int(exact.group(1))
            if 1 <= num <= 1200:
                return num
    # Fallback: short footer line with trailing/leading page digit (e.g. "NaCCA 14")
    for line in reversed(lines[-2:] + lines[:2]):
        if len(line) > 48:
            continue
        if re.search(r'[A-Z]\d+\.\d+\.\d+', line):
            continue
        match = _HEADER_FOOTER_PAGE_RE.search(line)
        if match:
            raw = match.group(1) or match.group(2)
            num = int(raw)
            if 1 <= num <= 1200:
                return num
    return None


def _build_code_pattern(code):
    parts = [re.escape(part) for part in str(code or '').strip().split('.')]
    if not parts:
        return None
    joined = r'\s*\.\s*'.join(parts)
    return re.compile(rf'(?<![A-Za-z0-9]){joined}(?![\d])', re.IGNORECASE)


def _format_page_span(pages):
    unique_pages = sorted({int(p) for p in pages if int(p) > 0})
    if not unique_pages:
        return ''
    if len(unique_pages) == 1:
        return str(unique_pages[0])
    # If matched pages span a short contiguous window, report the range.
    if unique_pages[-1] - unique_pages[0] <= 3:
        return f'{unique_pages[0]}-{unique_pages[-1]}'
    # Otherwise pick the first two clustered body occurrences (most often exact section start).
    return f'{unique_pages[0]}-{unique_pages[0] + 1}' if unique_pages[1] == unique_pages[0] + 1 else str(unique_pages[0])


def _extract_pdf_pages(pdf_path, manual_offset=None):
    """Read PDF pages and return (list of {pdf_index, printed_page, text, is_toc}, offset_used)."""
    reader = PdfReader(str(pdf_path))
    raw_pages = []
    offsets = []

    for pdf_index, page in enumerate(reader.pages, start=1):
        try:
            text = page.extract_text() or ''
        except Exception:
            text = ''
        detected = _detect_printed_page_number(text)
        if detected is not None:
            diff = pdf_index - detected
            if -5 <= diff <= 60:
                offsets.append(diff)
        raw_pages.append({
            'pdf_index': pdf_index,
            'detected_page': detected,
            'text': text,
        })

    if manual_offset is not None:
        inferred_offset = manual_offset
    elif offsets:
        inferred_offset = Counter(offsets).most_common(1)[0][0]
    else:
        inferred_offset = 0

    pages = []
    for item in raw_pages:
        printed = item['pdf_index'] - inferred_offset
        if manual_offset is None and item['detected_page'] is not None:
            if abs((item['pdf_index'] - item['detected_page']) - inferred_offset) <= 1:
                printed = item['detected_page']
        text_lower = item['text'].lower()
        distinct_codes = len(set(re.findall(r'\bB\d+\.\d+\.\d+\.\d+\.\d+\b', item['text'], re.IGNORECASE)))
        is_toc = (
            'table of contents' in text_lower
            or 'scope and sequence' in text_lower
            or ('........' in item['text'] and printed <= 15)
            or distinct_codes >= 18
        )
        pages.append({
            'pdf_index': item['pdf_index'],
            'printed_page': max(1, printed),
            'text': item['text'],
            'is_toc': is_toc,
        })

    return pages, inferred_offset


def _iter_indicators(data):
    for strand in data.get('strands') or []:
        for sub_strand in strand.get('sub_strands') or []:
            for cs in sub_strand.get('content_standards') or []:
                for ind in cs.get('indicators') or []:
                    if isinstance(ind, dict) and ind.get('code'):
                        yield ind


def _match_curriculum_against_pdf(data, pages):
    """Return ({code: page_str}, unmatched_codes, total_codes)."""
    indicators = list(_iter_indicators(data))
    body_pages = [p for p in pages if not p['is_toc']] or pages
    matches = {}
    unmatched = []

    for ind in indicators:
        code = str(ind.get('code') or '').strip()
        pattern = _build_code_pattern(code)
        if pattern is None:
            unmatched.append(code)
            continue
        hit_pages = [p['printed_page'] for p in body_pages if pattern.search(p['text'])]
        if not hit_pages:
            # Fallback to all pages including front matter/tables if absent in body scan.
            hit_pages = [p['printed_page'] for p in pages if pattern.search(p['text'])]
        if hit_pages:
            matches[code] = _format_page_span(hit_pages)
        else:
            unmatched.append(code)

    return matches, unmatched, len(indicators)


class Command(BaseCommand):
    help = (
        'Scan official NaCCA curriculum PDFs, detect printed page numbers for each '
        'indicator code, and optionally write source_page back into *.curriculum.json '
        'and CurriculumIndicator rows.'
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--pdf',
            action='append',
            default=[],
            help='Path to an official NaCCA PDF (may be repeated).',
        )
        parser.add_argument(
            '--pdf-dir',
            default='',
            help='Directory containing NaCCA PDFs to scan and auto-match against the corpus.',
        )
        parser.add_argument(
            '--curriculum',
            action='append',
            default=[],
            help='Path to a target *.curriculum.json file (may be repeated).',
        )
        parser.add_argument(
            '--page-offset',
            type=int,
            default=None,
            help='Manual override for (pdf_page_index - printed_page_number).',
        )
        parser.add_argument(
            '--write',
            action='store_true',
            help='Persist matched source_page values into *.curriculum.json files (default is dry-run).',
        )
        parser.add_argument(
            '--seed',
            action='store_true',
            help='Also update matching CurriculumIndicator.source_page rows in the database (requires --write).',
        )
        parser.add_argument(
            '--min-match-ratio',
            type=float,
            default=0.25,
            help='Minimum fraction of indicators matched when auto-pairing PDFs from --pdf-dir (default 0.25).',
        )

    def handle(self, *args, **options):
        pdf_paths = [Path(p).resolve() for p in options['pdf']]
        pdf_dir = str(options['pdf_dir'] or '').strip()
        if pdf_dir:
            dir_path = Path(pdf_dir).resolve()
            if not dir_path.is_dir():
                raise CommandError(f'--pdf-dir does not exist or is not a directory: {dir_path}')
            pdf_paths.extend(sorted(dir_path.glob('*.pdf')))

        if not pdf_paths:
            raise CommandError('Supply at least one --pdf or --pdf-dir.')

        for path in pdf_paths:
            if not path.is_file():
                raise CommandError(f'PDF not found: {path}')

        explicit_curricula = [Path(p).resolve() for p in options['curriculum']]
        if explicit_curricula:
            for path in explicit_curricula:
                if not path.is_file():
                    raise CommandError(f'Curriculum JSON not found: {path}')
            curriculum_paths = explicit_curricula
        else:
            curriculum_paths = sorted(DEFAULT_CORPUS_DIR.rglob('*.curriculum.json'))

        if not curriculum_paths:
            raise CommandError('No *.curriculum.json files found to match.')

        do_write = bool(options['write'])
        do_seed = bool(options['seed'])
        if do_seed and not do_write:
            raise CommandError('--seed requires --write.')

        manual_offset = options['page_offset']
        min_ratio = float(options['min_match_ratio'])

        parsed_pdfs = []
        for pdf_path in pdf_paths:
            pages, offset = _extract_pdf_pages(pdf_path, manual_offset=manual_offset)
            self.stdout.write(
                f'Scanned {pdf_path.name}: {len(pages)} PDF pages (detected offset={offset})'
            )
            parsed_pdfs.append((pdf_path, pages))

        total_updated_json = 0
        total_updated_db = 0

        for curriculum_path in curriculum_paths:
            with open(curriculum_path, 'r', encoding='utf-8') as handle:
                data = json.load(handle)

            best_pdf = None
            best_matches = {}
            best_unmatched = []
            best_total = 0

            for pdf_path, pages in parsed_pdfs:
                matches, unmatched, total = _match_curriculum_against_pdf(data, pages)
                if len(matches) > len(best_matches):
                    best_pdf = pdf_path
                    best_matches = matches
                    best_unmatched = unmatched
                    best_total = total

            if best_total == 0:
                continue

            ratio = len(best_matches) / best_total
            if not explicit_curricula and ratio < min_ratio:
                continue

            mode_label = 'WRITE' if do_write else 'DRY-RUN'
            pdf_label = best_pdf.name if best_pdf else 'none'
            self.stdout.write(
                f'[{mode_label}] {curriculum_path.name} <- {pdf_label}: '
                f'matched {len(best_matches)}/{best_total} ({ratio:.0%})'
            )
            if best_matches:
                samples = list(best_matches.items())[:8]
                sample_str = ', '.join(f'{code}: p.{page}' for code, page in samples)
                self.stdout.write(f'  Sample: {sample_str}')
            if best_unmatched:
                preview = ', '.join(best_unmatched[:10])
                more = f' (+{len(best_unmatched) - 10} more)' if len(best_unmatched) > 10 else ''
                self.stdout.write(f'  Unmatched ({len(best_unmatched)}): {preview}{more}')

            if do_write and best_matches:
                changed = False
                for ind in _iter_indicators(data):
                    code = str(ind.get('code') or '').strip()
                    if code in best_matches and ind.get('source_page') != best_matches[code]:
                        ind['source_page'] = best_matches[code]
                        changed = True
                        total_updated_json += 1
                if changed:
                    with open(curriculum_path, 'w', encoding='utf-8') as handle:
                        json.dump(data, handle, indent=2, ensure_ascii=False)
                        handle.write('\n')

                if do_seed:
                    level_name = str(data.get('level') or '').strip()
                    subject_name = str(data.get('subject') or '').strip()
                    for code, page in best_matches.items():
                        updated = CurriculumIndicator.objects.filter(
                            code=code,
                            content_standard__sub_strand__strand__subject__name__iexact=subject_name,
                            content_standard__sub_strand__strand__level__name__iexact=level_name,
                        ).update(source_page=page)
                        total_updated_db += updated

        if do_write:
            if do_seed and total_updated_db:
                bump_curriculum_version()
            self.stdout.write(
                self.style.SUCCESS(
                    f'Done: updated {total_updated_json} JSON indicator entries'
                    + (f' and {total_updated_db} DB rows.' if do_seed else '. Run seed_curriculum to sync DB.')
                )
            )
        else:
            self.stdout.write('Dry-run complete. Re-run with --write to save source_page values.')
