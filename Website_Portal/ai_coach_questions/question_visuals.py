"""Validation for learner and mathematics question visuals; never execute provider-supplied markup."""

import re
from fractions import Fraction


VISUAL_REFERENCE = re.compile(
    r'\b(?:the\s+)?(?:figure|diagram|shape|image|picture|chart|graph|table|map|illustration|number line|venn diagram|triangle|cylinder|cone|cuboid|prism|circle|sector)\s+(?:below|above|shown|provided|illustrated)\b|'
    r'\b(?:following|shown|given)\s+(?:figure|diagram|shape|image|picture|chart|graph|table|map|illustration|number line|venn diagram|triangle|cylinder|cone|cuboid|prism|circle|sector)\b|'
    r'\b(?:look at|refer to|study|using|use)\s+the\s+(?:figure|diagram|shape|image|picture|chart|graph|table|map|illustration|number line|venn diagram|triangle|cylinder|cone|cuboid|prism|circle|sector)\b',
    re.IGNORECASE,
)

_VENN_2_REGIONS = frozenset({'a_only', 'ab', 'b_only', 'outside'})
_VENN_3_REGIONS = frozenset({'a_only', 'b_only', 'c_only', 'ab', 'ac', 'bc', 'abc', 'outside'})
_TRIANGLE_VARIANTS = frozenset({'right', 'isosceles', 'equilateral', 'scalene'})
_TRIANGLE_VERTICES = frozenset({'A', 'B', 'C'})
_TRIANGLE_SIDES = frozenset({'AB', 'BC', 'AC'})
_MENSURATION_SHAPES = frozenset({
    'rectangle', 'square', 'parallelogram', 'trapezium', 'circle', 'sector',
    'cube', 'cuboid', 'cylinder', 'cone', 'triangular_prism', 'sphere',
})
_ANGLE_VARIANTS = frozenset({'straight_line', 'around_point', 'parallel_transversal', 'intersecting'})


def _text(value, maximum=80):
    return isinstance(value, str) and bool(value.strip()) and len(value) <= maximum and not any(
        ord(char) < 32 for char in value
    )


def _optional_text(value, maximum=80):
    return value is None or _text(value, maximum)


def _integer(value, low, high):
    return isinstance(value, int) and not isinstance(value, bool) and low <= value <= high


def _number(value, low, high):
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and low <= value <= high
    )


def _valid_venn_diagram(visual):
    sets = visual.get('sets')
    labels = visual.get('labels')
    regions = visual.get('regions')
    if sets not in (2, 3) or not isinstance(labels, list) or len(labels) != sets:
        return False
    if not all(_text(label, 24) for label in labels):
        return False
    if not _optional_text(visual.get('universal_label'), 16) or not _optional_text(visual.get('title'), 80):
        return False
    allowed_regions = _VENN_2_REGIONS if sets == 2 else _VENN_3_REGIONS
    if not isinstance(regions, dict) or not regions:
        return False
    for key, val in regions.items():
        if key not in allowed_regions:
            return False
        if isinstance(val, int) and not isinstance(val, bool):
            if not (0 <= val <= 100000):
                return False
        elif not _text(val, 24):
            return False
    shaded = visual.get('shaded')
    if shaded is not None:
        if not isinstance(shaded, list) or not all(item in allowed_regions for item in shaded):
            return False
    return True


def _valid_coordinate_graph(visual):
    x_min, x_max = visual.get('x_min'), visual.get('x_max')
    y_min, y_max = visual.get('y_min'), visual.get('y_max')
    step = visual.get('step', 1)
    if (not _integer(x_min, -20, 20) or not _integer(x_max, -20, 20)
            or not _integer(y_min, -20, 20) or not _integer(y_max, -20, 20)
            or x_min >= x_max or y_min >= y_max
            or (x_max - x_min) > 20 or (y_max - y_min) > 20
            or not _integer(step, 1, 5)):
        return False
    if not _optional_text(visual.get('title'), 80):
        return False
    points = visual.get('points', [])
    lines = visual.get('lines', [])
    if not isinstance(points, list) or len(points) > 8:
        return False
    if not isinstance(lines, list) or len(lines) > 4:
        return False
    if not points and not lines:
        return False
    for pt in points:
        if (not isinstance(pt, dict) or not _number(pt.get('x'), x_min, x_max)
                or not _number(pt.get('y'), y_min, y_max)
                or not _optional_text(pt.get('label'), 20)):
            return False
    for line in lines:
        if (not isinstance(line, dict)
                or not _number(line.get('x1'), x_min, x_max)
                or not _number(line.get('y1'), y_min, y_max)
                or not _number(line.get('x2'), x_min, x_max)
                or not _number(line.get('y2'), y_min, y_max)
                or (line.get('x1') == line.get('x2') and line.get('y1') == line.get('y2'))
                or not _optional_text(line.get('label'), 24)):
            return False
        if line.get('dashed') is not None and not isinstance(line.get('dashed'), bool):
            return False
    if visual.get('show_slope_triangle') is not None and not isinstance(visual.get('show_slope_triangle'), bool):
        return False
    if len(lines) == 1 and len(points) >= 2 and visual.get('show_slope_triangle'):
        ln = lines[0]
        dx = ln['x2'] - ln['x1']
        dy = ln['y2'] - ln['y1']
        for pt in points:
            if dx == 0:
                if abs(pt['x'] - ln['x1']) > 1e-6:
                    return False
            else:
                expected_y = ln['y1'] + dy * (pt['x'] - ln['x1']) / dx
                if abs(pt['y'] - expected_y) > 1e-6:
                    return False
    return True


def _valid_triangle_diagram(visual):
    variant = visual.get('variant')
    if variant not in _TRIANGLE_VARIANTS:
        return False
    right_at = visual.get('right_angle_at')
    if right_at is not None and right_at not in _TRIANGLE_VERTICES:
        return False
    for key, allowed in (('vertices', _TRIANGLE_VERTICES), ('angles', _TRIANGLE_VERTICES), ('sides', _TRIANGLE_SIDES)):
        mapping = visual.get(key)
        if mapping is not None:
            if not isinstance(mapping, dict):
                return False
            for k, v in mapping.items():
                if k not in allowed or not _text(v, 24):
                    return False
    if not _optional_text(visual.get('height_label'), 24):
        return False
    return bool(visual.get('sides') or visual.get('angles'))


def _valid_mensuration_shape(visual):
    shape = visual.get('shape')
    dims = visual.get('dimensions')
    if shape not in _MENSURATION_SHAPES or not isinstance(dims, dict) or not (1 <= len(dims) <= 6):
        return False
    for k, v in dims.items():
        if not _text(k, 24) or not _text(v, 24):
            return False
    if visual.get('shaded') is not None and not isinstance(visual.get('shaded'), bool):
        return False
    return True


def _valid_angle_diagram(visual):
    variant = visual.get('variant')
    angles = visual.get('angles')
    if variant not in _ANGLE_VARIANTS or not isinstance(angles, list):
        return False
    if not (2 <= len(angles) <= 8):
        return False
    if not all(_text(angle, 24) for angle in angles):
        return False
    if variant == 'intersecting' and len(angles) == 4:
        def _deg(val):
            m = re.fullmatch(r'\s*(\d+(?:\.\d+)?)\s*°?\s*', val)
            return float(m.group(1)) if m else None
        for i, j in ((0, 2), (1, 3)):
            a, b = _deg(angles[i]), _deg(angles[j])
            if a is not None and b is not None and abs(a - b) > 1e-6:
                return False
    return True


def _valid_pie_chart(visual):
    slices = visual.get('slices')
    if not _text(visual.get('title'), 80) or not isinstance(slices, list) or not (2 <= len(slices) <= 8):
        return False
    for s in slices:
        if (not isinstance(s, dict) or not _text(s.get('label'), 32)
                or not _number(s.get('value'), 0.0001, 1000000)
                or not _optional_text(s.get('display'), 20)):
            return False
    return len({s['label'].strip().casefold() for s in slices}) == len(slices)


def _valid_line_graph(visual):
    points = visual.get('points')
    if (not _text(visual.get('title'), 80) or not _text(visual.get('x_label'), 40)
            or not _text(visual.get('y_label'), 40)
            or not isinstance(points, list) or not (2 <= len(points) <= 10)):
        return False
    for pt in points:
        if not isinstance(pt, dict):
            return False
        x_val = pt.get('x')
        if not (_text(str(x_val), 20) if isinstance(x_val, (int, float)) and not isinstance(x_val, bool) else _text(x_val, 20)):
            return False
        if not _number(pt.get('y'), -100000, 100000):
            return False
    return True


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
    if kind == 'venn_diagram':
        return _valid_venn_diagram(visual)
    if kind == 'coordinate_graph':
        return _valid_coordinate_graph(visual)
    if kind == 'triangle_diagram':
        return _valid_triangle_diagram(visual)
    if kind == 'mensuration_shape':
        return _valid_mensuration_shape(visual)
    if kind == 'angle_diagram':
        return _valid_angle_diagram(visual)
    if kind == 'pie_chart':
        return _valid_pie_chart(visual)
    if kind == 'line_graph':
        return _valid_line_graph(visual)
    return False


def _fraction(value):
    value = value.strip().strip('$').strip()
    match = re.fullmatch(r'\\(?:dfrac|tfrac|frac)\s*\{\s*(\d+)\s*\}\s*\{\s*(\d+)\s*\}|(\d+)\s*/\s*(\d+)', value)
    if not match:
        return None
    numerator, denominator = (match.group(1), match.group(2)) if match.group(1) else (match.group(3), match.group(4))
    return Fraction(int(numerator), int(denominator)) if int(denominator) else None


def _norm_math_text(value):
    if not isinstance(value, str):
        return ''
    text = value.strip().strip('$').strip()
    text = re.sub(r'\\text\{([^}]*)\}', r'\1', text)
    text = text.replace('\\circ', '°').replace('^°', '°').replace(' ', '').casefold()
    return text


def sanitize_question_visual(question):
    """Strip answer-leaking labels from a question's visual in-place (returns updated copy)."""
    visual = question.get('visual')
    if not isinstance(visual, dict):
        return question
    ans_key = question.get('correct_answer', '')
    ans_raw = (question.get('options') or {}).get(ans_key, '')
    ans_norm = _norm_math_text(ans_raw)
    if not ans_norm:
        return question

    kind = visual.get('type')
    if kind == 'coordinate_graph':
        new_lines = []
        changed = False
        for ln in visual.get('lines') or []:
            lbl = ln.get('label')
            lbl_norm = _norm_math_text(lbl)
            if lbl_norm and (lbl_norm == ans_norm or ans_norm in lbl_norm or lbl_norm in ans_norm):
                ln = {k: v for k, v in ln.items() if k != 'label'}
                changed = True
            new_lines.append(ln)

        new_points = []
        for pt in visual.get('points') or []:
            lbl = pt.get('label')
            lbl_norm = _norm_math_text(lbl)
            if lbl_norm and ans_norm in lbl_norm and len(ans_norm) >= 3:
                cleaned = re.sub(r'\(\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*\)', '', lbl).strip()
                pt = {**pt, 'label': cleaned or 'P'}
                changed = True
            new_points.append(pt)

        if changed:
            sanitized_visual = {**visual, 'lines': new_lines, 'points': new_points}
            return {**question, 'visual': sanitized_visual, 'answer_visual': visual}

    return question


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
