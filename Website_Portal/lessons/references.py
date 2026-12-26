"""APA 7th Edition citation formatter for official NaCCA Ghana curricula."""

import re

DEFAULT_AUTHOR = 'National Council for Curriculum and Assessment (NaCCA)'
DEFAULT_PUBLISHER = 'Ministry of Education, Ghana'

# Subjects NaCCA published specifically for Basic 4-6 rather than Basic 1-6.
_UPPER_PRIMARY_ONLY_SUBJECTS = frozenset({
    'computing',
    'ict',
    'french',
})

_PAGE_TOKEN_RE = re.compile(r'(\d+)\s*(?:[-\u2013\u2014]\s*(\d+))?')


def _strip_em_dashes(text):
    return str(text or '').replace('\u2014', '-')


def _normalise_title_text(title):
    cleaned = re.sub(r'\s+', ' ', _strip_em_dashes(title)).strip().rstrip('.')
    return cleaned


def _infer_nacca_publication(subject_name, level_name, offering=None):
    subject = str(subject_name or '').strip() or 'Curriculum'
    subject_lower = subject.lower()
    level = str(level_name or '').strip()
    level_lower = level.lower()

    author = DEFAULT_AUTHOR
    publisher = DEFAULT_PUBLISHER
    year = ''
    title = ''

    if offering is not None:
        source_title = _normalise_title_text(getattr(offering, 'source_title', ''))
        source_publisher = _normalise_title_text(getattr(offering, 'source_publisher', ''))
        source_year = getattr(offering, 'source_year', None)
        if source_title:
            title = source_title
        if source_publisher:
            publisher = source_publisher
        if source_year:
            year = str(source_year)

    if not year or not title:
        if re.search(r'\b(?:kg|kindergarten)\b', level_lower):
            year = year or '2019'
            title = title or 'Kindergarten curriculum for KG1\u2013KG2'
        elif re.search(r'\b(?:jhs|junior high|b7|b8|b9|basic\s*[789])\b', level_lower):
            year = year or '2020'
            title = title or f'{subject} curriculum for B7\u2013B10 (Common Core Programme)'
        elif re.search(r'\b(?:shs|senior high|ss)\b', level_lower):
            year = year or '2023'
            title = title or f'{subject} curriculum for secondary education (SHS 1\u20133)'
        elif any(token in subject_lower for token in _UPPER_PRIMARY_ONLY_SUBJECTS):
            year = year or '2019'
            title = title or f'{subject} curriculum for primary schools (Basic 4\u20136)'
        else:
            year = year or '2019'
            title = title or f'{subject} curriculum for primary schools (Basic 1\u20136)'

    return {
        'author': _strip_em_dashes(author),
        'year': _strip_em_dashes(year),
        'title': _normalise_title_text(title),
        'publisher': _strip_em_dashes(publisher),
    }


def format_apa_pages(page_values):
    """Collapse indicator ``source_page`` strings into APA 7th ``p.`` / ``pp.`` format.

    Returns ``''`` when no valid page numbers exist so callers omit the page cleanly.
    """
    if isinstance(page_values, (str, int)):
        page_values = [page_values]
    if not page_values:
        return ''

    numbers = set()
    for raw in page_values:
        text = str(raw or '').strip()
        if not text:
            continue
        for match in _PAGE_TOKEN_RE.finditer(text):
            start = int(match.group(1))
            end = int(match.group(2)) if match.group(2) else start
            if start <= 0:
                continue
            if end < start:
                start, end = end, start
            # Guard against absurdly wide OCR garbage ranges.
            if end - start > 50:
                numbers.add(start)
                numbers.add(end)
            else:
                numbers.update(range(start, end + 1))

    if not numbers:
        return ''

    sorted_pages = sorted(numbers)
    ranges = []
    run_start = run_end = sorted_pages[0]
    for num in sorted_pages[1:]:
        if num == run_end + 1:
            run_end = num
        else:
            ranges.append((run_start, run_end))
            run_start = run_end = num
    ranges.append((run_start, run_end))

    if len(sorted_pages) == 1:
        return f'p. {sorted_pages[0]}'

    parts = [
        f'{start}\u2013{end}' if start != end else str(start)
        for start, end in ranges
    ]
    return f"pp. {', '.join(parts)}"


def _extract_indicator_page(indicator):
    if isinstance(indicator, dict):
        return indicator.get('source_page') or indicator.get('page') or ''
    return getattr(indicator, 'source_page', '') or ''


def build_apa_curriculum_reference(
    subject_name,
    level_name,
    indicators=None,
    *,
    offering=None,
    language_variant='',
):
    """Build structured + formatted APA 7th Edition reference for a NaCCA curriculum.

    Omits the page number cleanly when no indicator carries a verified ``source_page``.
    Never emits an em dash (U+2014).
    """
    pub = _infer_nacca_publication(subject_name, level_name, offering=offering)
    level_label = _strip_em_dashes(str(level_name or '').strip() or 'Basic')

    raw_pages = [_extract_indicator_page(ind) for ind in (indicators or [])]
    pages = format_apa_pages(raw_pages)
    parenthetical = f'{level_label}, {pages}' if pages else level_label

    formatted = (
        f"{pub['author']}. ({pub['year']}). {pub['title']} "
        f"({parenthetical}). {pub['publisher']}."
    )
    formatted = _strip_em_dashes(formatted)

    return {
        'author': pub['author'],
        'year': pub['year'],
        'title': pub['title'],
        'level_label': level_label,
        'pages': pages,
        'parenthetical': parenthetical,
        'publisher': pub['publisher'],
        'formatted': formatted,
    }
