"""Validation for learner question visuals; never execute provider-supplied markup."""

import re
from fractions import Fraction


VISUAL_REFERENCE = re.compile(
    r'\b(?:the\s+)?(?:figure|diagram|shape|image|picture|chart|graph|table|map|illustration|number line)'
    r'\s+(?:below|above|shown|provided|illustrated)\b|'
    r'\b(?:following|shown|given)\s+(?:figure|diagram|shape|image|picture|chart|graph|table|map|illustration|number line)\b|'
    r'\b(?:look at|refer to|study|using|use)\s+the\s+(?:figure|diagram|shape|image|picture|chart|graph|table|map|illustration|number line)\b',
    re.IGNORECASE,
)


def _text(value, maximum=80):
    return isinstance(value, str) and bool(value.strip()) and len(value) <= maximum and not any(
        ord(char) < 32 for char in value
    )


def _integer(value, low, high):
    return isinstance(value, int) and not isinstance(value, bool) and low <= value <= high


def valid_visual(visual):
    if not isinstance(visual, dict) or visual.get('version') != 1 or isinstance(visual.get('version'), bool):
        return False
    kind = visual.get('type')
    if kind == 'shaded_grid':
        rows, columns, shaded = visual.get('rows'), visual.get('columns'), visual.get('shaded')
        return (_integer(rows, 1, 8) and _integer(columns, 1, 8)
                and _integer(shaded, 0, rows * columns))
    if kind == 'table':
        headers, rows = visual.get('headers'), visual.get('rows')
        return (isinstance(headers, list) and 1 <= len(headers) <= 5
                and all(_text(item) for item in headers)
                and isinstance(rows, list) and 1 <= len(rows) <= 8
                and all(isinstance(row, list) and len(row) == len(headers)
                        and all(_text(cell) for cell in row) for row in rows))
    if kind == 'bar_chart':
        bars = visual.get('bars')
        return (_text(visual.get('title')) and _text(visual.get('value_label'))
                and isinstance(bars, list) and 1 <= len(bars) <= 8
                and all(isinstance(bar, dict) and _text(bar.get('label'))
                        and _integer(bar.get('value'), 0, 1000) for bar in bars)
                and len({bar['label'].strip().casefold() for bar in bars}) == len(bars))
    if kind == 'sequence':
        steps = visual.get('steps')
        return (isinstance(steps, list) and 2 <= len(steps) <= 6
                and all(_text(step) for step in steps))
    if kind == 'number_line':
        start, end, step = visual.get('start'), visual.get('end'), visual.get('step')
        points = visual.get('points')
        if (not _integer(start, -1000, 1000) or not _integer(end, -1000, 1000)
                or not _integer(step, 1, 2000) or end <= start or (end - start) % step
                or (end - start) // step > 10 or not isinstance(points, list) or len(points) > 6):
            return False
        if not all(isinstance(point, dict) and _text(point.get('label'), 16)
                   and _integer(point.get('value'), start, end)
                   and (point['value'] - start) % step == 0 for point in points):
            return False
        return (len({point['value'] for point in points}) == len(points)
                and len({point['label'].strip().casefold() for point in points}) == len(points))
    return False


def _fraction(value):
    value = value.strip().strip('$').strip()
    match = re.fullmatch(r'\\(?:dfrac|tfrac|frac)\s*\{\s*(\d+)\s*\}\s*\{\s*(\d+)\s*\}|(\d+)\s*/\s*(\d+)', value)
    if not match:
        return None
    numerator, denominator = (match.group(1), match.group(2)) if match.group(1) else (match.group(3), match.group(4))
    return Fraction(int(numerator), int(denominator)) if int(denominator) else None


def usable_question_visual(question, enabled):
    visual = question.get('visual')
    if visual is not None and (not enabled or not valid_visual(visual)):
        return False
    if VISUAL_REFERENCE.search(question.get('question_text', '')) and visual is None:
        return False
    if (visual and visual['type'] == 'shaded_grid'
            and re.search(r'\bfraction\b', question['question_text'], re.IGNORECASE)
            and re.search(r'\bshaded\b', question['question_text'], re.IGNORECASE)):
        answer = _fraction(question['options'].get(question['correct_answer'], ''))
        total = visual['rows'] * visual['columns']
        unshaded = re.search(r'\b(?:not|un)\s*shaded\b', question['question_text'], re.IGNORECASE)
        if answer != Fraction(total - visual['shaded'] if unshaded else visual['shaded'], total):
            return False
    return True
