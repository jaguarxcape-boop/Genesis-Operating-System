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
_FUNCTION_X_UNITS = frozenset({'degrees', 'radians', 'number'})
_FUNCTION_CURVE_KINDS = frozenset({'sin', 'cos', 'tan', 'quadratic', 'linear'})
_SHADED_GRID_MODES = frozenset({'grid', 'fraction_bars'})
SUPPORTED_VISUAL_TYPES = frozenset({
    'venn_diagram', 'coordinate_graph', 'triangle_diagram', 'mensuration_shape',
    'angle_diagram', 'pie_chart', 'line_graph', 'function_graph', 'shaded_grid',
    'table', 'bar_chart', 'number_line', 'sequence',
})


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


def _valid_triangle_subspec(spec, is_second=False):
    if not isinstance(spec, dict):
        return False
    variant = spec.get('variant')
    if is_second:
        if variant is not None and variant not in _TRIANGLE_VARIANTS:
            return False
        scale = spec.get('scale')
        if scale is not None and not _number(scale, 0.45, 2.0):
            return False
    else:
        if variant not in _TRIANGLE_VARIANTS:
            return False
    right_at = spec.get('right_angle_at')
    if right_at is not None and right_at not in _TRIANGLE_VERTICES:
        return False
    show_vertices = spec.get('show_vertices')
    if show_vertices is not None and not isinstance(show_vertices, bool):
        return False
    for key, allowed in (('vertices', _TRIANGLE_VERTICES), ('angles', _TRIANGLE_VERTICES), ('sides', _TRIANGLE_SIDES)):
        mapping = spec.get(key)
        if mapping is not None:
            if not isinstance(mapping, dict):
                return False
            for k, v in mapping.items():
                if k not in allowed or not _text(v, 24):
                    return False
    if not _optional_text(spec.get('height_label'), 24):
        return False
    return True


def _valid_triangle_diagram(visual):
    if not _valid_triangle_subspec(visual, is_second=False):
        return False
    second = visual.get('second_triangle')
    if second is not None and not _valid_triangle_subspec(second, is_second=True):
        return False
    return True


def _valid_mensuration_shape(visual):
    shape = visual.get('shape')
    dims = visual.get('dimensions')
    if dims is None:
        dims = {}
    if shape not in _MENSURATION_SHAPES or not isinstance(dims, dict) or len(dims) > 6:
        return False
    for k, v in dims.items():
        if not _text(k, 24) or not _text(v, 24):
            return False
    if visual.get('shaded') is not None and not isinstance(visual.get('shaded'), bool):
        return False
    return True


_ANGLE_VARIANT_MAX = {
    'straight_line': 3,
    'around_point': 5,
    'intersecting': 4,
    'parallel_transversal': 4,
}


def _valid_angle_diagram(visual):
    variant = visual.get('variant')
    angles = visual.get('angles')
    if variant not in _ANGLE_VARIANTS or not isinstance(angles, list):
        return False
    max_angles = _ANGLE_VARIANT_MAX.get(variant, 8)
    if not (2 <= len(angles) <= max_angles):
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


def _valid_function_graph(visual):
    x_unit = visual.get('x_unit', 'number')
    if x_unit not in _FUNCTION_X_UNITS:
        return False
    x_limit = 720 if x_unit == 'degrees' else 100
    x_min, x_max, x_step = visual.get('x_min'), visual.get('x_max'), visual.get('x_step')
    y_min, y_max, y_step = visual.get('y_min'), visual.get('y_max'), visual.get('y_step')
    if (not _number(x_min, -x_limit, x_limit) or not _number(x_max, -x_limit, x_limit)
            or x_min >= x_max or not _number(x_step, 0.0001, x_limit * 2)
            or (x_max - x_min) / x_step > 16.01):
        return False
    if (not _number(y_min, -100, 100) or not _number(y_max, -100, 100)
            or y_min >= y_max or not _number(y_step, 0.0001, 200)
            or (y_max - y_min) / y_step > 12.01):
        return False
    if (not _optional_text(visual.get('title'), 80)
            or not _optional_text(visual.get('x_label'), 24)
            or not _optional_text(visual.get('y_label'), 24)):
        return False
    if visual.get('show_asymptotes') is not None and not isinstance(visual.get('show_asymptotes'), bool):
        return False
    curves = visual.get('curves')
    if not isinstance(curves, list) or not (1 <= len(curves) <= 3):
        return False
    for curve in curves:
        if not isinstance(curve, dict) or curve.get('kind') not in _FUNCTION_CURVE_KINDS:
            return False
        if (not _number(curve.get('a', 1), -50, 50)
                or not _number(curve.get('b', 1), -50, 50)
                or not _number(curve.get('c', 0), -720, 720)
                or not _number(curve.get('d', 0), -100, 100)):
            return False
        if not _optional_text(curve.get('label'), 32):
            return False
        if curve.get('dashed') is not None and not isinstance(curve.get('dashed'), bool):
            return False
    asymptotes = visual.get('asymptotes')
    if asymptotes is not None:
        if not isinstance(asymptotes, list) or len(asymptotes) > 8:
            return False
        if not all(_number(val, x_min, x_max) for val in asymptotes):
            return False
    points = visual.get('points')
    if points is not None:
        if not isinstance(points, list) or len(points) > 8:
            return False
        for pt in points:
            if (not isinstance(pt, dict)
                    or not _number(pt.get('x'), x_min, x_max)
                    or not _number(pt.get('y'), y_min, y_max)
                    or not _optional_text(pt.get('label'), 24)):
                return False
    return True


def _valid_shaded_grid(visual):
    rows, columns = visual.get('rows'), visual.get('columns')
    if not _integer(rows, 1, 10) or not _integer(columns, 1, 10):
        return False
    mode = visual.get('mode')
    if mode is not None and mode not in _SHADED_GRID_MODES:
        return False
    shaded_per_row = visual.get('shaded_per_row')
    shaded = visual.get('shaded')
    if shaded_per_row is not None:
        if (not isinstance(shaded_per_row, list) or len(shaded_per_row) != rows
                or not all(_integer(v, 0, columns) for v in shaded_per_row)):
            return False
        if shaded is not None:
            if not isinstance(shaded, int) or isinstance(shaded, bool) or shaded != sum(shaded_per_row):
                return False
        return True
    return _integer(shaded, 0, rows * columns)


def valid_visual(visual):
    if not isinstance(visual, dict) or visual.get('version') != 1 or isinstance(visual.get('version'), bool):
        return False
    kind = visual.get('type')
    if kind == 'shaded_grid':
        return _valid_shaded_grid(visual)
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
    if kind == 'function_graph':
        return _valid_function_graph(visual)
    return False


def _fraction(value):
    if not isinstance(value, str):
        return None
    value = value.strip().strip('$').strip()
    mixed_match = re.fullmatch(
        r'(\d+)\s*(?:\\(?:dfrac|tfrac|frac)\s*\{\s*(\d+)\s*\}\s*\{\s*(\d+)\s*\}|\s+(\d+)\s*/\s*(\d+))',
        value,
    )
    if mixed_match:
        whole = int(mixed_match.group(1))
        numerator = int(mixed_match.group(2) or mixed_match.group(4))
        denominator = int(mixed_match.group(3) or mixed_match.group(5))
        return Fraction(whole * denominator + numerator, denominator) if denominator else None
    match = re.fullmatch(r'\\(?:dfrac|tfrac|frac)\s*\{\s*(\d+)\s*\}\s*\{\s*(\d+)\s*\}|(\d+)\s*/\s*(\d+)', value)
    if match:
        numerator, denominator = (match.group(1), match.group(2)) if match.group(1) else (match.group(3), match.group(4))
        return Fraction(int(numerator), int(denominator)) if int(denominator) else None
    int_match = re.fullmatch(r'(\d+)', value)
    if int_match:
        return Fraction(int(int_match.group(1)), 1)
    return None


def _norm_math_text(value):
    if not isinstance(value, str):
        return ''
    text = value.strip().strip('$').strip()
    text = re.sub(r'\\text\{([^}]*)\}', r'\1', text)
    text = text.replace('\\circ', '°').replace('^°', '°')
    for cmd, sym in (
        ('\\theta', 'θ'), ('\\pi', 'π'), ('\\sin', 'sin'),
        ('\\cos', 'cos'), ('\\tan', 'tan'), ('\\times', '×'),
        ('\\div', '÷'), ('\\sqrt', '√'), ('\\', ''),
    ):
        text = text.replace(cmd, sym)
    text = text.replace(' ', '').casefold()
    return text


def _normalize_triangle_spec(spec):
    if not isinstance(spec, dict):
        return spec
    cleaned = dict(spec)
    vertices = cleaned.get('vertices')
    vertex_to_slot = {}
    if isinstance(vertices, dict):
        for slot, lbl in vertices.items():
            if slot in _TRIANGLE_VERTICES and isinstance(lbl, str) and lbl.strip():
                vertex_to_slot[lbl.strip().upper()] = slot
    for slot in _TRIANGLE_VERTICES:
        vertex_to_slot.setdefault(slot, slot)

    right_at = cleaned.get('right_angle_at')
    if isinstance(right_at, str) and right_at not in _TRIANGLE_VERTICES:
        mapped = vertex_to_slot.get(right_at.strip().upper())
        if mapped:
            cleaned['right_angle_at'] = mapped

    sides = cleaned.get('sides')
    if isinstance(sides, dict):
        new_sides = {}
        for k, v in sides.items():
            norm_v = str(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else v
            norm_k = k
            if isinstance(k, str) and k not in _TRIANGLE_SIDES and len(k.strip()) == 2:
                pair = k.strip().upper()
                s1 = vertex_to_slot.get(pair[0])
                s2 = vertex_to_slot.get(pair[1])
                if s1 and s2 and s1 != s2:
                    cand = ''.join(sorted((s1, s2)))
                    if cand in _TRIANGLE_SIDES:
                        norm_k = cand
            new_sides[norm_k] = norm_v
        cleaned['sides'] = new_sides

    angles = cleaned.get('angles')
    if isinstance(angles, dict):
        new_angles = {}
        for k, v in angles.items():
            norm_v = f'{v}°' if isinstance(v, (int, float)) and not isinstance(v, bool) else v
            norm_k = k
            if isinstance(k, str) and k not in _TRIANGLE_VERTICES:
                mapped = vertex_to_slot.get(k.strip().upper())
                if mapped:
                    norm_k = mapped
            new_angles[norm_k] = norm_v
        cleaned['angles'] = new_angles

    return cleaned


def normalize_question_visual(visual):
    """Apply safe, lossless normalization to harmless LLM formatting slips before validation."""
    if not isinstance(visual, dict) or visual.get('type') not in SUPPORTED_VISUAL_TYPES:
        return visual
    cleaned = dict(visual)
    if 'version' not in cleaned or cleaned['version'] is None:
        cleaned['version'] = 1
    kind = cleaned['type']
    if kind == 'mensuration_shape':
        dims = cleaned.get('dimensions')
        if dims is None:
            cleaned['dimensions'] = {}
        elif isinstance(dims, dict):
            cleaned['dimensions'] = {
                k: (str(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else v)
                for k, v in dims.items()
            }
    elif kind == 'angle_diagram' and isinstance(cleaned.get('angles'), list):
        cleaned['angles'] = [
            (f'{v}°' if isinstance(v, (int, float)) and not isinstance(v, bool) else v)
            for v in cleaned['angles']
        ]
    elif kind == 'triangle_diagram':
        cleaned = _normalize_triangle_spec(cleaned)
        if isinstance(cleaned.get('second_triangle'), dict):
            cleaned['second_triangle'] = _normalize_triangle_spec(cleaned['second_triangle'])
    elif kind == 'shaded_grid':
        per_row = cleaned.get('shaded_per_row')
        if (isinstance(per_row, list)
                and all(isinstance(v, int) and not isinstance(v, bool) for v in per_row)):
            if cleaned.get('mode') is None:
                cleaned['mode'] = 'fraction_bars'
            if cleaned.get('shaded') is None:
                cleaned['shaded'] = sum(per_row)
    return cleaned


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

    if kind == 'function_graph':
        changed = False
        new_visual = dict(visual)
        title_norm = _norm_math_text(visual.get('title'))
        if title_norm and (title_norm == ans_norm or (len(ans_norm) >= 3 and ans_norm in title_norm)):
            new_visual.pop('title', None)
            changed = True
        new_curves = []
        for curve in visual.get('curves') or []:
            lbl_norm = _norm_math_text(curve.get('label'))
            if lbl_norm and (lbl_norm == ans_norm or (len(ans_norm) >= 3 and ans_norm in lbl_norm)):
                curve = {k: v for k, v in curve.items() if k != 'label'}
                changed = True
            new_curves.append(curve)
        new_points = []
        for pt in visual.get('points') or []:
            if isinstance(pt, dict) and 'label' in pt:
                pt_lbl_norm = _norm_math_text(pt.get('label'))
                if pt_lbl_norm and len(ans_norm) >= 2 and ans_norm in pt_lbl_norm:
                    pt = {k: v for k, v in pt.items() if k != 'label'}
                    changed = True
            new_points.append(pt)
        if changed:
            new_visual['curves'] = new_curves
            if 'points' in visual:
                new_visual['points'] = new_points
            return {**question, 'visual': new_visual, 'answer_visual': visual}

    if kind == 'number_line':
        changed = False
        new_points = []
        ans_num_m = re.fullmatch(r'\$?\s*(-?\d+(?:\.\d+)?)\s*\$?', ans_raw.strip())
        ans_num = ans_num_m.group(1) if ans_num_m else None
        for pt in visual.get('points') or []:
            if isinstance(pt, dict) and isinstance(pt.get('label'), str) and ans_num is not None:
                lbl = pt['label']
                stripped = re.sub(
                    rf'\(\s*{re.escape(ans_num)}\s*\)',
                    '',
                    lbl,
                ).strip()
                if stripped != lbl and stripped:
                    pt = {**pt, 'label': stripped}
                    changed = True
            new_points.append(pt)
        if changed:
            return {
                **question,
                'visual': {**visual, 'points': new_points},
                'answer_visual': visual,
            }

    return question


_COHERENCE_CHECK_VISUAL_TYPES = frozenset({
    'triangle_diagram',
    'angle_diagram',
    'mensuration_shape',
    'pie_chart',
    'venn_diagram',
    'table',
})

_TRIANGLE_NAME_RE = re.compile(r'(?:\btriangles?\b|△|\\triangle)\s*\$?([A-Z]{3})\$?')

_ASK_UNKNOWN_VAR_RE = re.compile(
    r'(?i)\b(?:find|calculate|determine|solve\s+for|what\s+is)\s+'
    r'(?:the\s+(?:missing\s+|unknown\s+)?(?:value|size|length|measure)\s+(?:of\s+)?)?(?:angle\s+)?'
    r'(?P<latex>\$)?\\?(?P<var>theta|[a-z])(?P<end_latex>\$)?'
    r'(?P<deg>\s*°|\s*\^\\circ|\s*\^\{\\circ\})?'
    r'(?=\s*[?.,;!]|\s*$|\s+in\b)'
)

_PURE_DEG_RE = re.compile(r'^\s*(\d+(?:\.\d+)?)\s*°\s*$')
_PURE_PCT_RE = re.compile(r'^\s*(\d+(?:\.\d+)?)\s*%\s*$')
_PURE_INT_RE = re.compile(r'^\s*(\d+)\s*$')
_SHAPE_SYNONYMS = {
    'rectangular prism': 'cuboid',
    'triangular prism': 'triangular_prism',
    'trapezoid': 'trapezium',
}
_STEM_SHAPE_RE = re.compile(
    r'\b(?:the|this|shown|below)\s+'
    r'(rectangle|square|parallelogram|trapezium|trapezoid|circle|sector|'
    r'cube|cuboid|rectangular\s+prism|cylinder|cone|triangular\s+prism|sphere)\b',
    re.IGNORECASE,
)


def _parse_pure_number(pattern, val):
    if not isinstance(val, str):
        return None
    m = pattern.fullmatch(val)
    return float(m.group(1)) if m else None


def _collect_visual_label_strings(visual):
    """Collect all text/label strings attached to a visual for coherence cross-checking."""
    strings = []
    kind = visual.get('type')
    if kind == 'triangle_diagram':
        for spec in (visual, visual.get('second_triangle')):
            if not isinstance(spec, dict):
                continue
            for key in ('sides', 'angles'):
                mapping = spec.get(key)
                if isinstance(mapping, dict):
                    strings.extend(str(v) for v in mapping.values() if isinstance(v, str))
            if isinstance(spec.get('height_label'), str):
                strings.append(spec['height_label'])
    elif kind == 'angle_diagram':
        for val in (visual.get('angles') or []):
            if isinstance(val, str):
                strings.append(val)
    elif kind == 'mensuration_shape':
        dims = visual.get('dimensions')
        if isinstance(dims, dict):
            strings.extend(str(v) for v in dims.values() if isinstance(v, str))
    elif kind == 'pie_chart':
        for sl in (visual.get('slices') or []):
            if isinstance(sl, dict):
                for key in ('display', 'label'):
                    if isinstance(sl.get(key), str):
                        strings.append(sl[key])
    elif kind == 'venn_diagram':
        regions = visual.get('regions')
        if isinstance(regions, dict):
            strings.extend(str(v) for v in regions.values() if v is not None)
    elif kind == 'table':
        for h in (visual.get('headers') or []):
            if isinstance(h, str):
                strings.append(h)
        for row in (visual.get('rows') or []):
            if isinstance(row, list):
                strings.extend(str(c) for c in row if c is not None)
    return strings


def _contains_var_token(text, var, strict_math=False):
    if not text:
        return False
    if var == 'θ':
        return bool(re.search(r'θ|\\theta\b', text, re.IGNORECASE))
    if strict_math:
        # Avoid matching ordinary English words "a" / "I" outside math context.
        for m in re.finditer(r'\$([^$]+)\$', text):
            if re.search(rf'(?<![a-zA-Z]){re.escape(var)}(?![a-zA-Z])', m.group(1), re.IGNORECASE):
                return True
        return bool(re.search(rf'(?:\d\s*{re.escape(var)}|{re.escape(var)}\s*[=°+\-*/^])', text, re.IGNORECASE))
    return bool(re.search(rf'(?<![a-zA-Z]){re.escape(var)}(?![a-zA-Z])', text, re.IGNORECASE))


def _label_matches_letter(label, letter):
    if not isinstance(label, str) or not label.strip():
        return False
    clean = label.strip()
    return clean.upper() == letter or bool(re.match(rf'^{re.escape(letter)}(?:\s*\(|[^A-Za-z]|$)', clean))


def _coherence_triangle_diagram(question, visual, q_text, errors):
    # Check 1: Question names two triangles (e.g. ABC and DEF) but visual only draws one.
    if not isinstance(visual.get('second_triangle'), dict):
        named_triangles = list(dict.fromkeys(_TRIANGLE_NAME_RE.findall(q_text)))
        if len(named_triangles) >= 2:
            second_name = named_triangles[1]
            second_pairs = [
                f'{second_name[0]}{second_name[1]}',
                f'{second_name[1]}{second_name[0]}',
                f'{second_name[1]}{second_name[2]}',
                f'{second_name[2]}{second_name[1]}',
                f'{second_name[0]}{second_name[2]}',
                f'{second_name[2]}{second_name[0]}',
            ]
            pair_re = '|'.join(second_pairs)
            stated_in_text = bool(
                re.search(r'\b(?:scale\s+factor|ratio)\b', q_text, re.IGNORECASE)
                or re.search(rf'\b(?:{pair_re})\s*=\s*\$?(?:\d|[a-zA-Z])', q_text)
            )
            if not stated_in_text:
                errors.append('missing_second_triangle_in_visual')

    # Check 2: Missing measurements for calculation questions.
    asks_calc = bool(re.search(r'(?i)\b(?:perimeter|area|hypotenuse|pythagor\w*)\b', q_text))
    stem_has_len = bool(re.search(r'(?i)\d+\s*(?:cm|m|mm|km|units?)\b', q_text))
    if asks_calc and not stem_has_len:
        side_count = 0
        has_height = False
        for spec in (visual, visual.get('second_triangle')):
            if not isinstance(spec, dict):
                continue
            sides = spec.get('sides')
            if isinstance(sides, dict):
                side_count += sum(1 for v in sides.values() if isinstance(v, str) and v.strip())
            if isinstance(spec.get('height_label'), str) and spec['height_label'].strip():
                has_height = True
        if re.search(r'(?i)\b(?:hypotenuse|pythagor\w*)\b', q_text):
            if side_count < 2:
                errors.append('missing_measurements_for_calculation')
        elif side_count == 0 and not has_height:
            errors.append('missing_measurements_for_calculation')

    # Check 3: Impossible interior angle sums on primary / second triangle.
    for spec in (visual, visual.get('second_triangle')):
        if not isinstance(spec, dict):
            continue
        angles = spec.get('angles')
        if not isinstance(angles, dict):
            continue
        nums = [
            v for v in (_parse_pure_number(_PURE_DEG_RE, raw) for raw in angles.values())
            if v is not None
        ]
        if len(nums) >= 2:
            if len(nums) == 3 and abs(sum(nums) - 180.0) > 0.5:
                errors.append('triangle_angle_sum_impossible')
            elif len(nums) < 3 and sum(nums) >= 180.0:
                errors.append('triangle_angle_sum_impossible')


def _coherence_mensuration_shape(question, visual, q_text, errors):
    shape = visual.get('shape')
    named = []
    for match in _STEM_SHAPE_RE.finditer(q_text):
        # Skip phrases like "rectangular face" or "square base".
        after = q_text[match.end():match.end() + 12]
        if re.match(r'\s+(?:base|face|faces|top|bottom|end|ends|cross-?section)\b', after, re.IGNORECASE):
            continue
        raw = re.sub(r'\s+', ' ', match.group(1).strip().casefold())
        canon = _SHAPE_SYNONYMS.get(raw, raw)
        if canon not in named:
            named.append(canon)
    if named and shape not in named:
        errors.append(f'shape_mismatch_with_question: visual={shape!r} vs stem={named!r}')

    asks_calc = bool(re.search(r'(?i)\b(?:surface\s+area|area|volume|perimeter|circumference)\b', q_text))
    stem_has_dim = bool(re.search(r'(?i)\d+\s*(?:cm|m|mm|km|units?|°)\b', q_text))
    dims = visual.get('dimensions') or {}
    if asks_calc and not stem_has_dim and len(dims) == 0:
        errors.append('missing_dimensions_for_calculation')


def _coherence_angle_diagram(question, visual, q_text, errors):
    variant = visual.get('variant')
    angles = visual.get('angles') or []
    nums = []
    unknown_count = 0
    for raw in angles:
        parsed = _parse_pure_number(_PURE_DEG_RE, raw)
        if parsed is not None:
            nums.append(parsed)
        else:
            unknown_count += 1
    if variant == 'straight_line' and nums:
        if (unknown_count > 0 and sum(nums) >= 180.0) or (unknown_count == 0 and abs(sum(nums) - 180.0) > 0.5):
            errors.append('angle_sum_impossible: straight_line')
    elif variant == 'around_point' and nums:
        if (unknown_count > 0 and sum(nums) >= 360.0) or (unknown_count == 0 and abs(sum(nums) - 360.0) > 0.5):
            errors.append('angle_sum_impossible: around_point')
    elif variant == 'intersecting' and len(angles) == 4:
        parsed_list = [_parse_pure_number(_PURE_DEG_RE, raw) for raw in angles]
        for i, j in ((0, 1), (1, 2), (2, 3), (3, 0)):
            a, b = parsed_list[i], parsed_list[j]
            if a is not None and b is not None and abs(a + b - 180.0) > 0.5:
                errors.append('angle_sum_impossible: intersecting_adjacent')
                break


def _coherence_pie_chart(question, visual, q_text, errors):
    slices = visual.get('slices') or []
    deg_vals, pct_vals = [], []
    has_missing_or_unknown = False
    for sl in slices:
        if not isinstance(sl, dict):
            continue
        disp = sl.get('display')
        if disp is None or not str(disp).strip():
            has_missing_or_unknown = True
            continue
        d = _parse_pure_number(_PURE_DEG_RE, disp)
        p = _parse_pure_number(_PURE_PCT_RE, disp)
        if d is not None:
            deg_vals.append(d)
        elif p is not None:
            pct_vals.append(p)
        else:
            has_missing_or_unknown = True

    if deg_vals:
        deg_sum = sum(deg_vals)
        if deg_sum > 360.5:
            errors.append('pie_chart_degree_total_mismatch')
        elif not has_missing_or_unknown and abs(deg_sum - 360.0) > 1.0:
            errors.append('pie_chart_degree_total_mismatch')
        elif has_missing_or_unknown and deg_sum >= 360.0:
            errors.append('pie_chart_degree_total_mismatch')

    if pct_vals:
        pct_sum = sum(pct_vals)
        if pct_sum > 100.5:
            errors.append('pie_chart_percent_total_mismatch')
        elif not has_missing_or_unknown and abs(pct_sum - 100.0) > 1.0:
            errors.append('pie_chart_percent_total_mismatch')
        elif has_missing_or_unknown and pct_sum >= 100.0:
            errors.append('pie_chart_percent_total_mismatch')


def _coherence_venn_diagram(question, visual, q_text, errors):
    if re.search(r'(?i)\bshaded\s+(?:region|part|area|portion)\b', q_text):
        if not (visual.get('shaded') or []):
            errors.append('venn_missing_shaded_regions')

    m_total = re.search(r'(?i)\b(?:total\s+of|class\s+of|group\s+of|survey\s+of|among)\s+(\d+)\b', q_text)
    if m_total:
        stated_total = int(m_total.group(1))
        regions = visual.get('regions') or {}
        region_sum = 0
        for val in regions.values():
            if isinstance(val, int) and not isinstance(val, bool):
                region_sum += val
            elif isinstance(val, str):
                parsed = _parse_pure_number(_PURE_INT_RE, val)
                if parsed is not None:
                    region_sum += int(parsed)
        if region_sum > stated_total:
            errors.append('venn_region_sum_exceeds_total')


def _coherence_coordinate_graph(question, visual, q_text, errors):
    lines = visual.get('lines') or []
    points = visual.get('points') or []
    if re.search(r'(?i)\b(?:gradient|slope|equation\s+of\s+the\s+line|y-intercept|x-intercept)\b', q_text):
        if not lines:
            errors.append('missing_line_in_coordinate_graph')
    if re.search(r'(?i)\b(?:point\s+of\s+intersection|where\s+the\s+two\s+lines\s+intersect)\b', q_text):
        if len(lines) < 2:
            errors.append('missing_second_line_for_intersection')
    if re.search(r'(?i)\bco-?ordinates?\b', q_text):
        for letter in dict.fromkeys(re.findall(r'\bpoint\s+\$?([A-Z])\$?\b', q_text)):
            if not any(_label_matches_letter(pt.get('label'), letter) for pt in points if isinstance(pt, dict)):
                errors.append(f'missing_named_point_in_graph: {letter}')


def _coherence_function_graph(question, visual, q_text, errors):
    curves = visual.get('curves') or []
    curve_kinds = {c.get('kind') for c in curves if isinstance(c, dict)}
    if re.search(r'\\sin\b|\bsin\s*(?:\(|θ|\\theta|x)', q_text, re.IGNORECASE) and 'sin' not in curve_kinds:
        errors.append('function_graph_curve_mismatch: expected sin')
    if re.search(r'\\cos\b|\bcos\s*(?:\(|θ|\\theta|x)', q_text, re.IGNORECASE) and 'cos' not in curve_kinds:
        errors.append('function_graph_curve_mismatch: expected cos')
    if re.search(r'\\tan\b|\btan\s*(?:\(|θ|\\theta|x)', q_text, re.IGNORECASE) and 'tan' not in curve_kinds:
        errors.append('function_graph_curve_mismatch: expected tan')
    if re.search(r'(?i)\b(?:parabola|quadratic)\b', q_text) and 'quadratic' not in curve_kinds:
        errors.append('function_graph_curve_mismatch: expected quadratic')
    if re.search(r'(?i)\basymptote', q_text):
        if visual.get('show_asymptotes') is False and not (visual.get('asymptotes') or []):
            errors.append('function_graph_asymptotes_hidden')
    if re.search(r'(?i)\b(?:two\s+curves|two\s+graphs|intersection\s+of\s+the\s+graphs)\b', q_text):
        if len(curves) < 2:
            errors.append('function_graph_missing_second_curve')


def _coherence_bar_chart(question, visual, q_text, errors):
    bars = visual.get('bars') or []
    if len(bars) < 2 and re.search(
        r'(?i)\b(?:most|least|highest|lowest|greatest|fewest|compare|difference|more\s+than|fewer\s+than)\b',
        q_text,
    ):
        errors.append('bar_chart_too_few_bars')
    vals = [b.get('value') for b in bars if isinstance(b, dict) and isinstance(b.get('value'), (int, float))]
    if len(vals) >= 2:
        if re.search(r'(?i)\bwhich\s+(?:\w+\s+){1,3}(?:has|had|is|was|received|sold|scored)\s+the\s+(?:highest|most|greatest|largest)\b', q_text):
            if vals.count(max(vals)) > 1:
                errors.append('bar_chart_tied_extremum: max')
        if re.search(r'(?i)\bwhich\s+(?:\w+\s+){1,3}(?:has|had|is|was|received|sold|scored)\s+the\s+(?:lowest|least|fewest|smallest)\b', q_text):
            if vals.count(min(vals)) > 1:
                errors.append('bar_chart_tied_extremum: min')


def _coherence_line_graph(question, visual, q_text, errors):
    points = visual.get('points') or []
    ys = [pt.get('y') for pt in points if isinstance(pt, dict) and isinstance(pt.get('y'), (int, float))]
    if len(ys) >= 2:
        if len(set(ys)) == 1 and re.search(
            r'(?i)\b(?:highest|lowest|maximum|minimum|greatest\s+increase|greatest\s+decrease)\b',
            q_text,
        ):
            errors.append('line_graph_flat_extremum')
        else:
            if re.search(r'(?i)\bat\s+which\s+\w+\s+(?:was|is)\s+the\s+[\w\s]{0,20}\b(?:highest|maximum)\b', q_text):
                if ys.count(max(ys)) > 1:
                    errors.append('line_graph_tied_extremum: max')
            if re.search(r'(?i)\bat\s+which\s+\w+\s+(?:was|is)\s+the\s+[\w\s]{0,20}\b(?:lowest|minimum)\b', q_text):
                if ys.count(min(ys)) > 1:
                    errors.append('line_graph_tied_extremum: min')


def _coherence_number_line(question, visual, q_text, errors):
    points = visual.get('points') or []
    if not points and re.search(r'(?i)\b(?:point|letter|marked|arrow|labelled|labeled)\b', q_text):
        errors.append('number_line_missing_points')
        return
    for letter in dict.fromkeys(re.findall(r'\b(?:point|letter)\s+\$?([A-Z])\$?\b', q_text)):
        if not any(_label_matches_letter(pt.get('label'), letter) for pt in points if isinstance(pt, dict)):
            errors.append(f'missing_named_point_in_number_line: {letter}')


_EACH_BAR_WHOLE_RE = re.compile(
    r'(?i)\b(?:each\s+(?:bar|strip|row|rectangle|model)\b[^.?!]{0,40}\b(?:1|one)\s+whole|'
    r'(?:fraction|part)\s+of\s+(?:a|one)\s+whole\s+(?:bar|strip)|'
    r'(?:bar|strip)\s+is\s+divided\s+into\s+\d+\s+equal\s+parts[^.?!]{0,80}\b(?:such\s+)?(?:bars|strips))\b'
)
_ALL_BARS_RE = re.compile(r'(?i)\b(?:all\s+(?:the\s+)?(?:bars|strips)|entire\s+(?:diagram|figure|grid))\b')


def _shaded_grid_params(visual):
    rows = visual.get('rows')
    cols = visual.get('columns')
    shaded_per_row = visual.get('shaded_per_row')
    is_fraction_bars = visual.get('mode') == 'fraction_bars' or isinstance(shaded_per_row, list)
    if isinstance(shaded_per_row, list):
        if not all(isinstance(v, int) and not isinstance(v, bool) for v in shaded_per_row):
            return None
        shaded_count = sum(shaded_per_row)
    else:
        shaded_count = visual.get('shaded')
    if (not isinstance(rows, int) or isinstance(rows, bool)
            or not isinstance(cols, int) or isinstance(cols, bool)
            or not isinstance(shaded_count, int) or isinstance(shaded_count, bool)
            or rows * cols <= 0):
        return None
    return rows, cols, shaded_count, is_fraction_bars


def _coherence_shaded_grid(question, visual, q_text, errors):
    options = question.get('options') or {}
    ans_raw = options.get(question.get('correct_answer', ''), '')
    if not isinstance(ans_raw, str) or not ans_raw.strip():
        return
    params = _shaded_grid_params(visual)
    if params is None:
        return
    rows, cols, shaded_count, is_fraction_bars = params
    total = rows * cols
    is_unshaded = bool(re.search(r'\b(?:not|un)\s*shaded\b', q_text, re.IGNORECASE))
    target_count = (total - shaded_count) if is_unshaded else shaded_count
    has_shaded_word = bool(re.search(r'\bshaded\b', q_text, re.IGNORECASE))

    if not is_fraction_bars and _EACH_BAR_WHOLE_RE.search(q_text) and rows > 1:
        errors.append('shaded_grid_needs_fraction_bars_mode')
        return

    if is_fraction_bars:
        asks_all_bars = bool(_ALL_BARS_RE.search(q_text))
        expected_bar_frac = Fraction(target_count, cols)
        expected_total_frac = Fraction(target_count, total)
        denom_unit = total if asks_all_bars else cols
        if has_shaded_word and re.search(r'\bfraction\b', q_text, re.IGNORECASE):
            ans_frac = _fraction(ans_raw)
            if ans_frac is not None:
                valid_match = (ans_frac == expected_bar_frac) or (asks_all_bars and ans_frac == expected_total_frac)
                if not valid_match:
                    errors.append('shaded_grid_answer_mismatch: fraction')
        elif has_shaded_word and re.search(r'(?i)\bpercent(?:age)?\b|%', q_text):
            m = re.fullmatch(r'\s*\$?\s*(\d+(?:\.\d+)?)\s*(?:\\?%)\s*\$?\s*', ans_raw)
            if m:
                expected_pct = (target_count / denom_unit) * 100.0
                if abs(float(m.group(1)) - expected_pct) > 0.2:
                    errors.append('shaded_grid_answer_mismatch: percent')
        elif has_shaded_word and re.search(r'(?i)\bdecimal\b', q_text):
            m = re.fullmatch(r'\s*\$?\s*(\d+(?:\.\d+)?)\s*\$?\s*', ans_raw)
            if m:
                expected_dec = target_count / denom_unit
                if abs(float(m.group(1)) - expected_dec) > 0.005:
                    errors.append('shaded_grid_answer_mismatch: decimal')
        return

    expected_frac = Fraction(target_count, total)
    if has_shaded_word and re.search(r'\bfraction\b', q_text, re.IGNORECASE):
        ans_frac = _fraction(ans_raw)
        if ans_frac is not None and ans_frac != expected_frac:
            errors.append('shaded_grid_answer_mismatch: fraction')
    elif has_shaded_word and re.search(r'(?i)\bpercent(?:age)?\b|%', q_text):
        m = re.fullmatch(r'\s*\$?\s*(\d+(?:\.\d+)?)\s*(?:\\?%)\s*\$?\s*', ans_raw)
        if m:
            expected_pct = (target_count / total) * 100.0
            if abs(float(m.group(1)) - expected_pct) > 0.2:
                errors.append('shaded_grid_answer_mismatch: percent')
    elif has_shaded_word and re.search(r'(?i)\bdecimal\b', q_text):
        m = re.fullmatch(r'\s*\$?\s*(\d+(?:\.\d+)?)\s*\$?\s*', ans_raw)
        if m:
            expected_dec = target_count / total
            if abs(float(m.group(1)) - expected_dec) > 0.005:
                errors.append('shaded_grid_answer_mismatch: decimal')


def _coherence_sequence(question, visual, q_text, errors):
    steps = visual.get('steps') or []
    if re.search(r'(?i)\bthe\s+missing\s+(?:term|number|step|value)\b', q_text):
        has_placeholder = any(
            isinstance(s, str) and (
                '?' in s or '_' in s or re.fullmatch(r'\s*[a-zA-Z]\s*', s)
            )
            for s in steps
        )
        if not has_placeholder:
            errors.append('sequence_missing_placeholder')


_COHERENCE_DISPATCH = {
    'triangle_diagram': _coherence_triangle_diagram,
    'mensuration_shape': _coherence_mensuration_shape,
    'angle_diagram': _coherence_angle_diagram,
    'pie_chart': _coherence_pie_chart,
    'venn_diagram': _coherence_venn_diagram,
    'coordinate_graph': _coherence_coordinate_graph,
    'function_graph': _coherence_function_graph,
    'bar_chart': _coherence_bar_chart,
    'line_graph': _coherence_line_graph,
    'number_line': _coherence_number_line,
    'shaded_grid': _coherence_shaded_grid,
    'sequence': _coherence_sequence,
}


def diagnose_question_visual_coherence(question):
    """Cross-check question_text/options against visual across all 13 diagram types."""
    if not isinstance(question, dict):
        return []
    visual = question.get('visual')
    q_text = question.get('question_text')
    if not isinstance(visual, dict) or not isinstance(q_text, str) or not q_text.strip():
        return []

    errors = []
    kind = visual.get('type')

    handler = _COHERENCE_DISPATCH.get(kind)
    if handler is not None:
        handler(question, visual, q_text, errors)

    # Generic unknown-variable check (triangle, angle, mensuration, pie, venn, table).
    if kind in _COHERENCE_CHECK_VISUAL_TYPES:
        visual_strings = _collect_visual_label_strings(visual)
        seen_vars = set()
        for match in _ASK_UNKNOWN_VAR_RE.finditer(q_text):
            raw_var = match.group('var')
            is_theta = raw_var.casefold() == 'theta'
            var = 'θ' if is_theta else raw_var
            has_math_marker = bool(match.group('latex') or match.group('end_latex') or match.group('deg'))
            if var.casefold() in ('a', 'i') and not has_math_marker:
                continue
            if var.casefold() in seen_vars:
                continue
            seen_vars.add(var.casefold())

            if any(_contains_var_token(s, var, strict_math=False) for s in visual_strings):
                continue
            rest_of_text = q_text[:match.start()] + q_text[match.end():]
            if _contains_var_token(rest_of_text, var, strict_math=(var.casefold() in ('a', 'i'))):
                continue
            errors.append(f'missing_unknown_in_visual: {var}')

    return errors


def usable_question_visual(question, enabled):
    visual = question.get('visual')
    if visual is not None and (not enabled or not valid_visual(visual)):
        return False
    if VISUAL_REFERENCE.search(question.get('question_text', '')) and visual is None:
        return False
    if visual is not None and diagnose_question_visual_coherence(question):
        return False
    if (visual and visual['type'] == 'shaded_grid'
            and re.search(r'\bfraction\b', question['question_text'], re.IGNORECASE)
            and re.search(r'\bshaded\b', question['question_text'], re.IGNORECASE)):
        params = _shaded_grid_params(visual)
        if params is None:
            return False
        rows, cols, shaded_count, is_fraction_bars = params
        q_text = question['question_text']
        answer = _fraction(question['options'].get(question['correct_answer'], ''))
        if answer is None:
            return False
        total = rows * cols
        unshaded = bool(re.search(r'\b(?:not|un)\s*shaded\b', q_text, re.IGNORECASE))
        target_count = (total - shaded_count) if unshaded else shaded_count
        if is_fraction_bars:
            asks_all_bars = bool(_ALL_BARS_RE.search(q_text))
            expected_bar_frac = Fraction(target_count, cols)
            expected_total_frac = Fraction(target_count, total)
            if answer != expected_bar_frac and not (asks_all_bars and answer == expected_total_frac):
                return False
        else:
            if answer != Fraction(target_count, total):
                return False
    return True


def _diagnose_venn_diagram(visual, errors):
    sets = visual.get('sets')
    labels = visual.get('labels')
    regions = visual.get('regions')
    if sets not in (2, 3):
        errors.append(f'invalid_sets: got {sets!r} (expected 2 or 3)')
    if not isinstance(labels, list) or (sets in (2, 3) and len(labels) != sets):
        errors.append(f'invalid_labels_length: got {labels!r}')
    elif not all(_text(label, 24) for label in labels):
        errors.append('invalid_label_value: each label must be non-empty str <= 24 chars')
    if not _optional_text(visual.get('universal_label'), 16):
        errors.append('invalid_universal_label: must be non-empty str <= 16 chars')
    if not _optional_text(visual.get('title'), 80):
        errors.append('invalid_title: must be non-empty str <= 80 chars')
    if sets in (2, 3):
        allowed_regions = _VENN_2_REGIONS if sets == 2 else _VENN_3_REGIONS
        if not isinstance(regions, dict) or not regions:
            errors.append('regions_missing_or_empty')
        else:
            for key, val in regions.items():
                if key not in allowed_regions:
                    errors.append(f'unsupported_region_key: {key!r}')
                elif isinstance(val, int) and not isinstance(val, bool):
                    if not (0 <= val <= 100000):
                        errors.append(f'region_value_out_of_range: {key}={val!r}')
                elif not _text(val, 24):
                    errors.append(f'invalid_region_value: {key}={val!r}')
        shaded = visual.get('shaded')
        if shaded is not None:
            if not isinstance(shaded, list):
                errors.append('shaded_not_list')
            else:
                for item in shaded:
                    if item not in allowed_regions:
                        errors.append(f'unsupported_shaded_region: {item!r}')


def _diagnose_coordinate_graph(visual, errors):
    x_min, x_max = visual.get('x_min'), visual.get('x_max')
    y_min, y_max = visual.get('y_min'), visual.get('y_max')
    step = visual.get('step', 1)
    bounds_ok = True
    for name, val in (('x_min', x_min), ('x_max', x_max), ('y_min', y_min), ('y_max', y_max)):
        if not _integer(val, -20, 20):
            errors.append(f'invalid_bound_{name}: got {val!r} (expected int in [-20, 20])')
            bounds_ok = False
    if bounds_ok:
        if x_min >= x_max:
            errors.append(f'invalid_x_range: x_min={x_min} >= x_max={x_max}')
            bounds_ok = False
        elif (x_max - x_min) > 20:
            errors.append(f'x_span_exceeds_20: {x_max - x_min}')
        if y_min >= y_max:
            errors.append(f'invalid_y_range: y_min={y_min} >= y_max={y_max}')
            bounds_ok = False
        elif (y_max - y_min) > 20:
            errors.append(f'y_span_exceeds_20: {y_max - y_min}')
    if not _integer(step, 1, 5):
        errors.append(f'invalid_step: got {step!r} (expected int in [1, 5])')
    if not _optional_text(visual.get('title'), 80):
        errors.append('invalid_title: must be non-empty str <= 80 chars')
    points = visual.get('points', [])
    lines = visual.get('lines', [])
    if not isinstance(points, list) or len(points) > 8:
        errors.append('invalid_points_list: expected list with <= 8 points')
        points = []
    if not isinstance(lines, list) or len(lines) > 4:
        errors.append('invalid_lines_list: expected list with <= 4 lines')
        lines = []
    if not points and not lines:
        errors.append('coordinate_graph_empty: requires at least one point or line')
    if bounds_ok:
        for i, pt in enumerate(points):
            if not isinstance(pt, dict):
                errors.append(f'point_{i}_not_object')
                continue
            if not _number(pt.get('x'), x_min, x_max) or not _number(pt.get('y'), y_min, y_max):
                errors.append(f'point_{i}_out_of_bounds: ({pt.get("x")!r}, {pt.get("y")!r})')
            if not _optional_text(pt.get('label'), 20):
                errors.append(f'point_{i}_invalid_label: {pt.get("label")!r}')
        for i, line in enumerate(lines):
            if not isinstance(line, dict):
                errors.append(f'line_{i}_not_object')
                continue
            if (not _number(line.get('x1'), x_min, x_max)
                    or not _number(line.get('y1'), y_min, y_max)
                    or not _number(line.get('x2'), x_min, x_max)
                    or not _number(line.get('y2'), y_min, y_max)):
                errors.append(f'line_{i}_out_of_bounds')
            elif line.get('x1') == line.get('x2') and line.get('y1') == line.get('y2'):
                errors.append(f'line_{i}_zero_length')
            if not _optional_text(line.get('label'), 24):
                errors.append(f'line_{i}_invalid_label: {line.get("label")!r}')
            if line.get('dashed') is not None and not isinstance(line.get('dashed'), bool):
                errors.append(f'line_{i}_dashed_not_bool')
    if visual.get('show_slope_triangle') is not None and not isinstance(visual.get('show_slope_triangle'), bool):
        errors.append('show_slope_triangle_not_bool')
    if (bounds_ok and len(lines) == 1 and len(points) >= 2
            and visual.get('show_slope_triangle') and isinstance(lines[0], dict)):
        ln = lines[0]
        if all(isinstance(ln.get(k), (int, float)) and not isinstance(ln.get(k), bool) for k in ('x1', 'y1', 'x2', 'y2')):
            dx = ln['x2'] - ln['x1']
            dy = ln['y2'] - ln['y1']
            for i, pt in enumerate(points):
                if not isinstance(pt, dict) or not isinstance(pt.get('x'), (int, float)) or not isinstance(pt.get('y'), (int, float)):
                    continue
                if dx == 0:
                    if abs(pt['x'] - ln['x1']) > 1e-6:
                        errors.append(f'slope_triangle_point_{i}_not_collinear')
                else:
                    expected_y = ln['y1'] + dy * (pt['x'] - ln['x1']) / dx
                    if abs(pt['y'] - expected_y) > 1e-6:
                        errors.append(f'slope_triangle_point_{i}_not_collinear')


def _diagnose_triangle_subspec(spec, errors, prefix=''):
    if not isinstance(spec, dict):
        errors.append(f'{prefix}not_object')
        return
    variant = spec.get('variant')
    if prefix:
        if variant is not None and variant not in _TRIANGLE_VARIANTS:
            errors.append(f'{prefix}unsupported_triangle_variant: {variant!r}')
        scale = spec.get('scale')
        if scale is not None and not _number(scale, 0.45, 2.0):
            errors.append(f'{prefix}invalid_scale: got {scale!r} (expected number in [0.45, 2.0])')
    else:
        if variant not in _TRIANGLE_VARIANTS:
            errors.append(f'unsupported_triangle_variant: {variant!r}')
    right_at = spec.get('right_angle_at')
    if right_at is not None and right_at not in _TRIANGLE_VERTICES:
        errors.append(f'{prefix}invalid_right_angle_at: {right_at!r}')
    show_vertices = spec.get('show_vertices')
    if show_vertices is not None and not isinstance(show_vertices, bool):
        errors.append(f'{prefix}invalid_show_vertices: got {show_vertices!r} (expected bool)')
    for key, allowed in (('vertices', _TRIANGLE_VERTICES), ('angles', _TRIANGLE_VERTICES), ('sides', _TRIANGLE_SIDES)):
        mapping = spec.get(key)
        if mapping is not None:
            if not isinstance(mapping, dict):
                errors.append(f'{prefix}invalid_{key}_not_object')
                continue
            for k, v in mapping.items():
                if k not in allowed:
                    errors.append(f'{prefix}invalid_{key}_key: {k!r}')
                if not _text(v, 24):
                    errors.append(f'{prefix}invalid_{key}_value: {k!r}={v!r} (must be non-empty str <= 24 chars)')
    if not _optional_text(spec.get('height_label'), 24):
        errors.append(f'{prefix}invalid_height_label: must be non-empty str <= 24 chars')


def _diagnose_triangle_diagram(visual, errors):
    _diagnose_triangle_subspec(visual, errors, prefix='')
    second = visual.get('second_triangle')
    if second is not None:
        _diagnose_triangle_subspec(second, errors, prefix='second_triangle_')


def _diagnose_mensuration_shape(visual, errors):
    shape = visual.get('shape')
    dims = visual.get('dimensions')
    if shape not in _MENSURATION_SHAPES:
        errors.append(f'unsupported_shape: {shape!r}')
    if dims is None:
        dims = {}
    if not isinstance(dims, dict):
        errors.append(f'dimensions_not_object: got {type(dims).__name__}')
    elif len(dims) > 6:
        errors.append(f'too_many_dimensions: got {len(dims)} (max 6)')
    else:
        for k, v in dims.items():
            if not _text(k, 24) or not _text(v, 24):
                errors.append(f'invalid_dimension_entry: {k!r}={v!r} (must be non-empty str <= 24 chars)')
    if visual.get('shaded') is not None and not isinstance(visual.get('shaded'), bool):
        errors.append(f'invalid_shaded_flag: got {visual.get("shaded")!r} (expected bool)')


def _diagnose_angle_diagram(visual, errors):
    variant = visual.get('variant')
    angles = visual.get('angles')
    if variant not in _ANGLE_VARIANTS:
        errors.append(f'unsupported_angle_variant: {variant!r}')
    if not isinstance(angles, list):
        errors.append(f'angles_not_list: got {type(angles).__name__}')
        return
    max_angles = _ANGLE_VARIANT_MAX.get(variant, 8)
    if len(angles) < 2:
        errors.append(f'invalid_angles_count: got {len(angles)} (expected 2..{max_angles})')
    elif len(angles) > max_angles:
        errors.append(f'angle_diagram_overflow: {variant} allows at most {max_angles}, got {len(angles)}')
    for i, angle in enumerate(angles):
        if not _text(angle, 24):
            errors.append(f'invalid_angle_entry_{i}: {angle!r} (must be non-empty str <= 24 chars)')
    if variant == 'intersecting' and len(angles) == 4 and all(isinstance(a, str) for a in angles):
        def _deg(val):
            m = re.fullmatch(r'\s*(\d+(?:\.\d+)?)\s*°?\s*', val)
            return float(m.group(1)) if m else None
        for i, j in ((0, 2), (1, 3)):
            a, b = _deg(angles[i]), _deg(angles[j])
            if a is not None and b is not None and abs(a - b) > 1e-6:
                errors.append(f'intersecting_opposite_angles_mismatch: angles[{i}]={angles[i]!r} != angles[{j}]={angles[j]!r}')


def _diagnose_pie_chart(visual, errors):
    slices = visual.get('slices')
    if not _text(visual.get('title'), 80):
        errors.append('invalid_title: must be non-empty str <= 80 chars')
    if not isinstance(slices, list) or not (2 <= len(slices) <= 8):
        errors.append(f'invalid_slices_count: got {len(slices) if isinstance(slices, list) else type(slices).__name__} (expected 2..8)')
        return
    labels = []
    for i, s in enumerate(slices):
        if not isinstance(s, dict):
            errors.append(f'slice_{i}_not_object')
            continue
        if not _text(s.get('label'), 32):
            errors.append(f'slice_{i}_invalid_label: {s.get("label")!r}')
        else:
            labels.append(s['label'].strip().casefold())
        if not _number(s.get('value'), 0.0001, 1000000):
            errors.append(f'slice_{i}_invalid_value: {s.get("value")!r}')
        if not _optional_text(s.get('display'), 20):
            errors.append(f'slice_{i}_invalid_display: {s.get("display")!r}')
    if len(set(labels)) != len(labels):
        errors.append('duplicate_slice_labels')


def _diagnose_line_graph(visual, errors):
    points = visual.get('points')
    if not _text(visual.get('title'), 80):
        errors.append('invalid_title: must be non-empty str <= 80 chars')
    if not _text(visual.get('x_label'), 40):
        errors.append('invalid_x_label: must be non-empty str <= 40 chars')
    if not _text(visual.get('y_label'), 40):
        errors.append('invalid_y_label: must be non-empty str <= 40 chars')
    if not isinstance(points, list) or not (2 <= len(points) <= 10):
        errors.append(f'invalid_points_count: got {len(points) if isinstance(points, list) else type(points).__name__} (expected 2..10)')
        return
    for i, pt in enumerate(points):
        if not isinstance(pt, dict):
            errors.append(f'point_{i}_not_object')
            continue
        x_val = pt.get('x')
        x_ok = _text(str(x_val), 20) if isinstance(x_val, (int, float)) and not isinstance(x_val, bool) else _text(x_val, 20)
        if not x_ok:
            errors.append(f'point_{i}_invalid_x: {x_val!r}')
        if not _number(pt.get('y'), -100000, 100000):
            errors.append(f'point_{i}_invalid_y: {pt.get("y")!r}')


def _diagnose_function_graph(visual, errors):
    x_unit = visual.get('x_unit', 'number')
    if x_unit not in _FUNCTION_X_UNITS:
        errors.append(f'invalid_x_unit: got {x_unit!r} (expected degrees, radians, or number)')
        x_limit = 720
    else:
        x_limit = 720 if x_unit == 'degrees' else 100
    x_min, x_max, x_step = visual.get('x_min'), visual.get('x_max'), visual.get('x_step')
    y_min, y_max, y_step = visual.get('y_min'), visual.get('y_max'), visual.get('y_step')
    x_ok = True
    if not _number(x_min, -x_limit, x_limit):
        errors.append(f'invalid_x_min: got {x_min!r} (expected in [{-x_limit}, {x_limit}])')
        x_ok = False
    if not _number(x_max, -x_limit, x_limit):
        errors.append(f'invalid_x_max: got {x_max!r} (expected in [{-x_limit}, {x_limit}])')
        x_ok = False
    if x_ok and x_min >= x_max:
        errors.append(f'invalid_x_range: x_min={x_min} >= x_max={x_max}')
        x_ok = False
    if not _number(x_step, 0.0001, x_limit * 2):
        errors.append(f'invalid_x_step: got {x_step!r}')
    elif x_ok and (x_max - x_min) / x_step > 16.01:
        errors.append(f'too_many_x_ticks: {(x_max - x_min) / x_step:.1f} intervals (max 16)')
    y_ok = True
    if not _number(y_min, -100, 100):
        errors.append(f'invalid_y_min: got {y_min!r} (expected in [-100, 100])')
        y_ok = False
    if not _number(y_max, -100, 100):
        errors.append(f'invalid_y_max: got {y_max!r} (expected in [-100, 100])')
        y_ok = False
    if y_ok and y_min >= y_max:
        errors.append(f'invalid_y_range: y_min={y_min} >= y_max={y_max}')
        y_ok = False
    if not _number(y_step, 0.0001, 200):
        errors.append(f'invalid_y_step: got {y_step!r}')
    elif y_ok and (y_max - y_min) / y_step > 12.01:
        errors.append(f'too_many_y_ticks: {(y_max - y_min) / y_step:.1f} intervals (max 12)')
    if not _optional_text(visual.get('title'), 80):
        errors.append('invalid_title: must be non-empty str <= 80 chars')
    if not _optional_text(visual.get('x_label'), 24):
        errors.append('invalid_x_label: must be non-empty str <= 24 chars')
    if not _optional_text(visual.get('y_label'), 24):
        errors.append('invalid_y_label: must be non-empty str <= 24 chars')
    if visual.get('show_asymptotes') is not None and not isinstance(visual.get('show_asymptotes'), bool):
        errors.append('show_asymptotes_not_bool')
    curves = visual.get('curves')
    if not isinstance(curves, list) or not (1 <= len(curves) <= 3):
        errors.append('invalid_curves: expected list of 1..3 curve objects')
    else:
        for i, curve in enumerate(curves):
            if not isinstance(curve, dict):
                errors.append(f'curve_{i}_not_object')
                continue
            if curve.get('kind') not in _FUNCTION_CURVE_KINDS:
                errors.append(f"curve_{i}_unsupported_kind: {curve.get('kind')!r}")
            for coef, lim in (('a', 50), ('b', 50), ('c', 720), ('d', 100)):
                if coef in curve and not _number(curve.get(coef), -lim, lim):
                    errors.append(f'curve_{i}_invalid_{coef}: {curve.get(coef)!r}')
            if not _optional_text(curve.get('label'), 32):
                errors.append(f"curve_{i}_invalid_label: {curve.get('label')!r}")
            if curve.get('dashed') is not None and not isinstance(curve.get('dashed'), bool):
                errors.append(f'curve_{i}_dashed_not_bool')
    asymptotes = visual.get('asymptotes')
    if asymptotes is not None:
        if not isinstance(asymptotes, list) or len(asymptotes) > 8:
            errors.append('invalid_asymptotes: expected list of <= 8 numbers')
        elif x_ok:
            for i, val in enumerate(asymptotes):
                if not _number(val, x_min, x_max):
                    errors.append(f'asymptote_{i}_out_of_bounds: {val!r}')
    points = visual.get('points')
    if points is not None:
        if not isinstance(points, list) or len(points) > 8:
            errors.append('invalid_points_list: expected list of <= 8 points')
        elif x_ok and y_ok:
            for i, pt in enumerate(points):
                if not isinstance(pt, dict):
                    errors.append(f'point_{i}_not_object')
                    continue
                if not _number(pt.get('x'), x_min, x_max) or not _number(pt.get('y'), y_min, y_max):
                    errors.append(f"point_{i}_out_of_bounds: ({pt.get('x')!r}, {pt.get('y')!r})")
                if not _optional_text(pt.get('label'), 24):
                    errors.append(f"point_{i}_invalid_label: {pt.get('label')!r}")


def diagnose_visual(visual):
    """Validate a visual and return (is_valid, error_reasons) without mutating valid_visual()."""
    if visual is None:
        return False, ['visual_missing']
    if not isinstance(visual, dict):
        return False, [f'visual_not_object: got {type(visual).__name__}']
    if valid_visual(visual):
        return True, []

    errors = []
    version = visual.get('version')
    if version != 1 or isinstance(version, bool):
        errors.append(f'invalid_or_missing_version: got {version!r} (expected 1)')

    kind = visual.get('type')
    if kind not in SUPPORTED_VISUAL_TYPES:
        errors.append(f'unsupported_visual_type: {kind!r}')
        return False, errors

    if kind == 'shaded_grid':
        rows, columns = visual.get('rows'), visual.get('columns')
        mode = visual.get('mode')
        shaded_per_row = visual.get('shaded_per_row')
        shaded = visual.get('shaded')
        rows_ok = _integer(rows, 1, 10)
        cols_ok = _integer(columns, 1, 10)
        if not rows_ok:
            errors.append(f'invalid_rows: got {rows!r} (expected int 1..10)')
        if not cols_ok:
            errors.append(f'invalid_columns: got {columns!r} (expected int 1..10)')
        if mode is not None and mode not in _SHADED_GRID_MODES:
            errors.append(f'invalid_mode: got {mode!r} (expected grid or fraction_bars)')
        if shaded_per_row is not None:
            if (not isinstance(shaded_per_row, list)
                    or (rows_ok and len(shaded_per_row) != rows)
                    or (cols_ok and not all(_integer(v, 0, columns) for v in shaded_per_row))):
                errors.append(f'invalid_shaded_per_row: got {shaded_per_row!r}')
            elif shaded is not None and (not isinstance(shaded, int) or isinstance(shaded, bool) or shaded != sum(shaded_per_row)):
                errors.append(f'shaded_per_row_sum_mismatch: shaded={shaded!r} != sum={sum(shaded_per_row)}')
        elif rows_ok and cols_ok and not _integer(shaded, 0, rows * columns):
            errors.append(f'invalid_shaded: got {shaded!r} (expected int 0..{rows * columns})')
    elif kind == 'table':
        headers, rows = visual.get('headers'), visual.get('rows')
        if not isinstance(headers, list) or not (1 <= len(headers) <= 5) or not all(_text(item) for item in headers):
            errors.append('invalid_headers: expected 1..5 non-empty strings')
        if not isinstance(rows, list) or not (1 <= len(rows) <= 8):
            errors.append('invalid_rows: expected 1..8 row lists')
        elif isinstance(headers, list) and headers:
            for i, row in enumerate(rows):
                if not isinstance(row, list) or len(row) != len(headers) or not all(_text(cell) for cell in row):
                    errors.append(f'invalid_table_row_{i}')
    elif kind == 'bar_chart':
        bars = visual.get('bars')
        if not _text(visual.get('title')):
            errors.append('invalid_title')
        if not _text(visual.get('value_label')):
            errors.append('invalid_value_label')
        if not isinstance(bars, list) or not (1 <= len(bars) <= 8):
            errors.append('invalid_bars_count: expected 1..8')
        else:
            labels = []
            for i, bar in enumerate(bars):
                if not isinstance(bar, dict) or not _text(bar.get('label')) or not _integer(bar.get('value'), 0, 1000):
                    errors.append(f'invalid_bar_{i}: {bar!r}')
                else:
                    labels.append(bar['label'].strip().casefold())
            if len(set(labels)) != len(labels):
                errors.append('duplicate_bar_labels')
    elif kind == 'sequence':
        steps = visual.get('steps')
        if not isinstance(steps, list) or not (2 <= len(steps) <= 6) or not all(_text(step) for step in steps):
            errors.append('invalid_steps: expected 2..6 non-empty strings')
    elif kind == 'number_line':
        start, end, step = visual.get('start'), visual.get('end'), visual.get('step')
        points = visual.get('points')
        if not _integer(start, -1000, 1000) or not _integer(end, -1000, 1000):
            errors.append(f'invalid_bounds: start={start!r}, end={end!r}')
        elif end <= start:
            errors.append(f'invalid_bounds: end={end} <= start={start}')
        if not _integer(step, 1, 2000):
            errors.append(f'invalid_step: got {step!r}')
        elif _integer(start, -1000, 1000) and _integer(end, -1000, 1000) and end > start:
            if (end - start) % step:
                errors.append('step_does_not_divide_range')
            elif (end - start) // step > 10:
                errors.append(f'too_many_ticks: {(end - start) // step + 1} (max 11)')
        if not isinstance(points, list) or len(points) > 6:
            errors.append('invalid_points_list: expected list with <= 6 points')
        elif _integer(start, -1000, 1000) and _integer(end, -1000, 1000) and _integer(step, 1, 2000):
            values, labels = [], []
            for i, pt in enumerate(points):
                if (not isinstance(pt, dict) or not _text(pt.get('label'), 16)
                        or not _integer(pt.get('value'), start, end)
                        or (pt['value'] - start) % step != 0):
                    errors.append(f'invalid_number_line_point_{i}: {pt!r}')
                else:
                    values.append(pt['value'])
                    labels.append(pt['label'].strip().casefold())
            if len(set(values)) != len(values):
                errors.append('duplicate_number_line_point_values')
            if len(set(labels)) != len(labels):
                errors.append('duplicate_number_line_point_labels')
    elif kind == 'venn_diagram':
        _diagnose_venn_diagram(visual, errors)
    elif kind == 'coordinate_graph':
        _diagnose_coordinate_graph(visual, errors)
    elif kind == 'triangle_diagram':
        _diagnose_triangle_diagram(visual, errors)
    elif kind == 'mensuration_shape':
        _diagnose_mensuration_shape(visual, errors)
    elif kind == 'angle_diagram':
        _diagnose_angle_diagram(visual, errors)
    elif kind == 'pie_chart':
        _diagnose_pie_chart(visual, errors)
    elif kind == 'line_graph':
        _diagnose_line_graph(visual, errors)
    elif kind == 'function_graph':
        _diagnose_function_graph(visual, errors)

    if not errors:
        errors.append('failed_valid_visual_check')
    return False, errors


_MEASUREMENT_LABEL_SIGNAL_RE = re.compile(
    r'\b(?:perimeter|area|surface\s+area|volume|capacity|circumference|arc\s+length|sector|mensuration|pythagor\w*|trigonometr\w*|sine|cosine|tangent|hypotenuse|slant\s+height|altitude)\b|'
    r'\b(?:measure|measuring|measurements?|lengths?|widths?|breadths?|heights?|radi(?:us|i)|diameters?|cm|mm|km|metres?|meters?|kilometres?|square\s+units?|cubic|calculat\w*|comput\w*|find\s+the\s+value|solve\s+for|unknown\s+(?:side|angle|length|value))\b|'
    r'\b(?:angles?|degrees?|parallel|transversal|bearings?|co-?ordinates?|gradients?|slopes?|equations?|graphs?|plot(?:ting)?|venn|sets?|intersection|union|pie\s+charts?|bar\s+charts?|line\s+graphs?|histograms?|tables?|frequency|data|mean|median|mode|number\s+lines?|fractions?|decimals?|percentages?|ratios?|scales?|proportions?|congruen\w*|similar\w*)\b|'
    r'\b(?:label(?:led|ed|ling|ing)?|name\s+the\s+vertic\w*|vertex\s+labels?)\b',
    re.IGNORECASE,
)

_CONCEPTUAL_SHAPE_SIGNAL_RE = re.compile(
    r'\b(?:2-?d|3-?d|two-dimensional|three-dimensional|shapes?|solids?|polygons?|quadrilaterals?|faces?|edges?|vert(?:ex|ices)|corners?|curved\s+surfaces?|flat\s+faces?|identif\w*|recogni[sz]\w*|classif\w*|sort(?:ing)?|describ\w*|compar\w*|properties|attributes|features|symmetr\w*|nets?|types?\s+of\s+triangles?)\b',
    re.IGNORECASE,
)

_DATA_REQUIRED_VISUAL_TYPES = frozenset({
    'angle_diagram', 'coordinate_graph', 'venn_diagram', 'pie_chart',
    'line_graph', 'function_graph', 'bar_chart', 'table', 'number_line',
})

_LOWER_PRIMARY_LEVEL_RE = re.compile(r'^\s*(?:basic|primary|class|b)\s*[1-3]\b', re.IGNORECASE)
_GEOMETRY_MEASUREMENT_STRAND_RE = re.compile(r'\bgeometry\b', re.IGNORECASE)
_TWO_D_SHAPES_RE = re.compile(r'\b(?:2-?d|two-dimensional|plane\s+shapes?|flat\s+shapes?)\b', re.IGNORECASE)


def _unique_matches(pattern, text, limit=6):
    seen = set()
    results = []
    for match in pattern.finditer(text):
        token = match.group(0).strip().casefold()
        if token and token not in seen:
            seen.add(token)
            results.append(token)
            if len(results) >= limit:
                break
    return results


def determine_visual_labeling_policy(
    indicator_texts,
    class_level='',
    diagram_type='any',
    strand_name='',
    sub_strand_name='',
):
    """Determine whether diagrams should carry measurements/labels or be rendered clean/unlabeled."""
    parts = [str(item).strip() for item in (indicator_texts or []) if isinstance(item, str) and item.strip()]
    combined = ' '.join(parts)

    # Explicit rule: Basic 1, 2, 3 Geometry & Measurement (2D shapes) must always remain unlabeled.
    is_lower_primary = bool(_LOWER_PRIMARY_LEVEL_RE.search(str(class_level or '')))
    is_geom_strand = (
        not str(strand_name or '').strip()
        or bool(_GEOMETRY_MEASUREMENT_STRAND_RE.search(str(strand_name or '')))
    )
    shape_scope_text = f'{sub_strand_name} {combined}'
    is_2d_shapes = bool(_TWO_D_SHAPES_RE.search(shape_scope_text))
    if is_lower_primary and is_geom_strand and is_2d_shapes:
        level_label = str(class_level).strip()
        return {
            'mode': 'unlabeled',
            'allow_measurements': False,
            'allow_labels': False,
            'rule': 'lower_primary_2d_shapes_unlabeled',
            'reason': (
                f'Explicit rule for {level_label} Geometry & Measurement (2D shapes): '
                'diagrams must remain strictly unlabeled with no measurements or letter labels.'
            ),
            'matched_signals': [level_label.casefold(), 'geometry_and_measurement', '2d_shapes'],
        }

    measurement_matches = _unique_matches(_MEASUREMENT_LABEL_SIGNAL_RE, combined)
    conceptual_matches = _unique_matches(_CONCEPTUAL_SHAPE_SIGNAL_RE, combined)

    if measurement_matches:
        return {
            'mode': 'measurements',
            'allow_measurements': True,
            'allow_labels': True,
            'reason': f"Indicator calls for measurements or labeled values ({', '.join(measurement_matches)}).",
            'matched_signals': measurement_matches,
        }
    if diagram_type in _DATA_REQUIRED_VISUAL_TYPES:
        return {
            'mode': 'measurements',
            'allow_measurements': True,
            'allow_labels': True,
            'reason': f"Selected diagram type '{diagram_type}' requires labeled data/values.",
            'matched_signals': [diagram_type],
        }
    if conceptual_matches:
        return {
            'mode': 'unlabeled',
            'allow_measurements': False,
            'allow_labels': False,
            'reason': (
                f"Indicator focuses on shape recognition/properties without measurements "
                f"({', '.join(conceptual_matches)}); measurements and labels are explicitly denied."
            ),
            'matched_signals': conceptual_matches,
        }
    return {
        'mode': 'unlabeled',
        'allow_measurements': False,
        'allow_labels': False,
        'reason': (
            'Indicator does not explicitly call for measurements or labels; '
            'measurements and labels are explicitly denied.'
        ),
        'matched_signals': [],
    }


def enforce_visual_labeling_policy(visual, policy):
    """Strip measurements/labels from shape diagrams when the policy denies them."""
    if not isinstance(visual, dict) or not isinstance(policy, dict) or policy.get('allow_measurements', True):
        return visual, False

    kind = visual.get('type')
    if kind == 'mensuration_shape':
        dims = visual.get('dimensions')
        if dims:
            return {**visual, 'dimensions': {}}, True
        if 'dimensions' not in visual:
            return {**visual, 'dimensions': {}}, False
        return visual, False

    if kind == 'triangle_diagram':
        extra_keys = ('sides', 'angles', 'vertices', 'height_label')
        has_extra = (
            any(bool(visual.get(k)) for k in extra_keys)
            or visual.get('show_vertices') is not False
        )
        second = visual.get('second_triangle')
        second_has_extra = isinstance(second, dict) and (
            any(bool(second.get(k)) for k in extra_keys)
            or second.get('show_vertices') is not False
        )
        if has_extra or second_has_extra:
            cleaned = {k: v for k, v in visual.items() if k not in extra_keys}
            cleaned['show_vertices'] = False
            if isinstance(second, dict):
                cleaned_second = {k: v for k, v in second.items() if k not in extra_keys}
                cleaned_second['show_vertices'] = False
                cleaned['second_triangle'] = cleaned_second
            return cleaned, True
        return visual, False

    return visual, False
