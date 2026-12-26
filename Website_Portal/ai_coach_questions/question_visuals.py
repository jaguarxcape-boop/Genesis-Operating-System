"""Validation for learner and mathematics question visuals; never execute provider-supplied markup."""

import re
from fractions import Fraction

from .labeled_diagram_registry import LABELED_DIAGRAM_TEMPLATES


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
_FUNCTION_CURVE_KINDS = frozenset({'sin', 'cos', 'tan', 'quadratic', 'linear', 'cubic', 'reciprocal', 'exp'})
_SHADED_GRID_MODES = frozenset({'grid', 'fraction_bars'})
_NUMBER_LINE_SHADINGS = frozenset({'left', 'right', 'between'})
_NUMBER_LINE_POINT_STYLES = frozenset({'open', 'closed'})
_INEQ_OPS = frozenset({'<=', '<', '>=', '>'})
_BAR_CHART_ORIENTATIONS = frozenset({'vertical', 'horizontal'})
_EMOJI_PICTOGRAPH_RE = re.compile(r'[\U0001F300-\U0001FAFF]')
_CIRCUIT_TOPOLOGIES = frozenset({'series', 'parallel'})
_CIRCUIT_COMPONENT_KINDS = frozenset({
    'cell', 'battery', 'bulb', 'resistor', 'switch_open', 'switch_closed',
    'diode', 'led', 'capacitor', 'inductor', 'ammeter', 'voltmeter', 'unknown',
})
_CIRCUIT_KIND_ALIASES = {
    'lamp': 'bulb',
    'light_bulb': 'bulb',
    'switch': 'switch_closed',
    'open_switch': 'switch_open',
    'closed_switch': 'switch_closed',
    'power_supply': 'battery',
    'dry_cell': 'cell',
    'mystery': 'unknown',
}
_CIRCUIT_DIRECTIONS = frozenset({'forward', 'reverse'})
_FORCE_VARIANTS = frozenset({'block_forces', 'lever', 'magnet', 'pressure', 'spring'})
_FORCE_DIRECTIONS = frozenset({'left', 'right', 'up', 'down'})
_MAGNET_POLES = frozenset({'N', 'S', '?', ''})
_MAGNET_INTERACTIONS = frozenset({'attract', 'repel', 'neutral'})
_SPRING_MODES = frozenset({'stretch', 'compress'})
_SOLAR_VARIANTS = frozenset({'orbits', 'day_night'})
_SOLAR_SIDES = frozenset({'day', 'night'})
_OPTICS_VARIANTS = frozenset({'rectilinear', 'pinhole_camera', 'shadow', 'eclipse', 'refraction'})
_SHADOW_SOURCE_SIZES = frozenset({'point', 'extended'})
_ECLIPSE_TYPES = frozenset({'solar', 'lunar'})
_FOOD_VARIANTS = frozenset({'pyramid', 'food_web'})
_ATOM_VARIANTS = frozenset({'single_atom', 'bond_pair'})
_BOND_TYPES = frozenset({'ionic', 'covalent'})
_MATTER_STATES = frozenset({'solid', 'liquid', 'gas'})
SUPPORTED_VISUAL_TYPES = frozenset({
    'venn_diagram', 'coordinate_graph', 'triangle_diagram', 'mensuration_shape',
    'angle_diagram', 'pie_chart', 'line_graph', 'function_graph', 'shaded_grid',
    'table', 'bar_chart', 'number_line', 'sequence',
    'cycle_diagram', 'circuit_diagram', 'force_diagram', 'solar_system_diagram',
    'optics_ray_diagram', 'food_web_pyramid', 'atom_bohr_diagram', 'particle_model',
    'labeled_diagram',
})


def _text(value, maximum=80):
    return isinstance(value, str) and bool(value.strip()) and len(value) <= maximum and not any(
        ord(char) < 32 for char in value
    )


def _cell_text(value, maximum=80):
    return isinstance(value, str) and len(value) <= maximum and not any(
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


def _valid_inequality(ineq):
    if not isinstance(ineq, dict):
        return False
    a, b, op, c = ineq.get('a'), ineq.get('b'), ineq.get('op'), ineq.get('c')
    return (
        _number(a, -1000, 1000) and _number(b, -1000, 1000)
        and (a != 0 or b != 0)
        and op in _INEQ_OPS
        and _number(c, -1000000, 1000000)
    )


def _valid_coordinate_graph(visual):
    x_min, x_max = visual.get('x_min'), visual.get('x_max')
    y_min, y_max = visual.get('y_min'), visual.get('y_max')
    step = visual.get('step', 1)
    if (not _integer(x_min, -100000, 100000) or not _integer(x_max, -100000, 100000)
            or not _integer(y_min, -100000, 100000) or not _integer(y_max, -100000, 100000)
            or x_min >= x_max or y_min >= y_max
            or not _number(step, 0.25, 25000)):
        return False
    if (not _optional_text(visual.get('title'), 80)
            or not _optional_text(visual.get('x_label'), 36)
            or not _optional_text(visual.get('y_label'), 36)):
        return False
    points = visual.get('points', [])
    lines = visual.get('lines', [])
    inequalities = visual.get('inequalities')
    shaded_polygon = visual.get('shaded_polygon')
    if not isinstance(points, list) or len(points) > 20:
        return False
    if not isinstance(lines, list) or len(lines) > 4:
        return False
    if inequalities is not None:
        if not isinstance(inequalities, list) or not (1 <= len(inequalities) <= 5) or not all(_valid_inequality(q) for q in inequalities):
            return False
    if shaded_polygon is not None:
        if (not isinstance(shaded_polygon, list) or not (3 <= len(shaded_polygon) <= 8)
                or not all(isinstance(p, dict) and _number(p.get('x'), x_min, x_max) and _number(p.get('y'), y_min, y_max)
                           for p in shaded_polygon)):
            return False
    if not points and not lines and not inequalities and not shaded_polygon:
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
            or not isinstance(points, list) or not (2 <= len(points) <= 12)):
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
    x_limit = 720 if x_unit == 'degrees' else 1000
    x_min, x_max, x_step = visual.get('x_min'), visual.get('x_max'), visual.get('x_step')
    y_min, y_max, y_step = visual.get('y_min'), visual.get('y_max'), visual.get('y_step')
    if (not _number(x_min, -x_limit, x_limit) or not _number(x_max, -x_limit, x_limit)
            or x_min >= x_max or not _number(x_step, 0.0001, x_limit * 2)
            or (x_max - x_min) / x_step > 16.01):
        return False
    if (not _number(y_min, -10000, 10000) or not _number(y_max, -10000, 10000)
            or y_min >= y_max or not _number(y_step, 0.0001, 20000)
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
        if (not _number(curve.get('a', 1), -1000, 1000)
                or not _number(curve.get('b', 1), -1000, 1000)
                or not _number(curve.get('c', 0), -10000, 10000)
                or not _number(curve.get('d', 0), -10000, 10000)):
            return False
        if curve.get('kind') == 'reciprocal' and curve.get('b', 1) == 0:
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
            if pt.get('style') is not None and pt.get('style') not in _NUMBER_LINE_POINT_STYLES:
                return False
    return True


def _valid_shaded_grid(visual):
    rows, columns = visual.get('rows'), visual.get('columns')
    max_cols = 30 if rows == 1 else 10
    if not _integer(rows, 1, 10) or not _integer(columns, 1, max_cols):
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


def _valid_number_line(visual):
    start, end, step = visual.get('start'), visual.get('end'), visual.get('step')
    points = visual.get('points')
    shading = visual.get('shading')
    if shading is not None and shading not in _NUMBER_LINE_SHADINGS:
        return False
    if (not _number(start, -100000, 100000) or not _number(end, -100000, 100000)
            or not _number(step, 1e-4, 200000) or end <= start):
        return False
    steps_f = (end - start) / step
    n_steps = round(steps_f)
    if not (1 <= n_steps <= 12) or abs(steps_f - n_steps) > 0.05:
        return False
    if not isinstance(points, list) or len(points) > 6:
        return False
    if shading == 'between' and len(points) < 2:
        return False
    if shading in ('left', 'right') and len(points) < 1:
        return False
    non_empty_labels = []
    for point in points:
        if not isinstance(point, dict):
            return False
        style = point.get('style')
        if style is not None and style not in _NUMBER_LINE_POINT_STYLES:
            return False
        lbl = point.get('label')
        lbl_ok = _cell_text(lbl, 20) if (style is not None or shading is not None) else _text(lbl, 20)
        if not lbl_ok or not _number(point.get('value'), start - 1e-6, end + 1e-6):
            return False
        if isinstance(lbl, str) and lbl.strip():
            non_empty_labels.append(lbl.strip().casefold())
    return (len({round(float(point['value']), 6) for point in points}) == len(points)
            and len(set(non_empty_labels)) == len(non_empty_labels))


def _valid_bar_chart(visual):
    if not _text(visual.get('title'), 80) or not _text(visual.get('value_label'), 80):
        return False
    orientation = visual.get('orientation')
    if orientation is not None and orientation not in _BAR_CHART_ORIENTATIONS:
        return False
    legend = visual.get('legend')
    if legend is not None:
        if not isinstance(legend, list) or not (1 <= len(legend) <= 4) or not all(_text(item, 32) for item in legend):
            return False
    bars = visual.get('bars')
    if not isinstance(bars, list):
        return False
    has_group = any(isinstance(b, dict) and b.get('group') is not None for b in bars)
    if has_group:
        if not (2 <= len(bars) <= 16):
            return False
        seen_pairs = set()
        groups = set()
        for bar in bars:
            if (not isinstance(bar, dict)
                    or not _text(bar.get('label'), 40)
                    or not _number(bar.get('value'), 0, 100000)
                    or not _text(bar.get('group'), 32)):
                return False
            g_key = bar['group'].strip().casefold()
            l_key = bar['label'].strip().casefold()
            groups.add(g_key)
            seen_pairs.add((l_key, g_key))
        return 1 <= len(groups) <= 4 and len(seen_pairs) == len(bars)
    if not (1 <= len(bars) <= 10):
        return False
    return (
        all(isinstance(bar, dict) and _text(bar.get('label'), 40) and _number(bar.get('value'), 0, 100000) for bar in bars)
        and len({bar['label'].strip().casefold() for bar in bars}) == len(bars)
    )


def _has_emoji(obj):
    if isinstance(obj, str):
        return bool(_EMOJI_PICTOGRAPH_RE.search(obj))
    if isinstance(obj, list):
        return any(_has_emoji(item) for item in obj)
    if isinstance(obj, dict):
        return any(_has_emoji(k) or _has_emoji(v) for k, v in obj.items())
    return False


def _valid_cycle_diagram(visual):
    if not _optional_text(visual.get('title'), 80) or not _optional_text(visual.get('center_label'), 40):
        return False
    stages = visual.get('stages')
    if not isinstance(stages, list) or not (3 <= len(stages) <= 6):
        return False
    for stage in stages:
        if not isinstance(stage, dict) or not _text(stage.get('label'), 40):
            return False
        if not _optional_text(stage.get('arrow_label'), 28):
            return False
    return True


def _valid_circuit_component(comp):
    if not isinstance(comp, dict) or comp.get('kind') not in _CIRCUIT_COMPONENT_KINDS:
        return False
    if not _optional_text(comp.get('label'), 24):
        return False
    direction = comp.get('direction')
    if direction is not None and direction not in _CIRCUIT_DIRECTIONS:
        return False
    return True


def _valid_circuit_diagram(visual):
    if not _optional_text(visual.get('title'), 80) or not _optional_text(visual.get('voltage'), 20):
        return False
    if visual.get('show_current_arrow') is not None and not isinstance(visual.get('show_current_arrow'), bool):
        return False
    topology = visual.get('topology')
    if topology not in _CIRCUIT_TOPOLOGIES:
        return False
    if topology == 'series':
        comps = visual.get('components')
        return isinstance(comps, list) and 2 <= len(comps) <= 6 and all(_valid_circuit_component(c) for c in comps)
    branches = visual.get('branches')
    if not isinstance(branches, list) or not (2 <= len(branches) <= 3):
        return False
    if not all(isinstance(b, list) and 1 <= len(b) <= 3 and all(_valid_circuit_component(c) for c in b) for b in branches):
        return False
    main_comps = visual.get('main_components')
    if main_comps is not None:
        if not isinstance(main_comps, list) or len(main_comps) > 3 or not all(_valid_circuit_component(c) for c in main_comps):
            return False
    return True


def _valid_force_diagram(visual):
    if not _optional_text(visual.get('title'), 80):
        return False
    variant = visual.get('variant')
    if variant not in _FORCE_VARIANTS:
        return False
    if variant == 'block_forces':
        if not _optional_text(visual.get('object_label'), 28) or not _optional_text(visual.get('surface_label'), 32):
            return False
        forces = visual.get('forces')
        if not isinstance(forces, list) or not (1 <= len(forces) <= 4):
            return False
        for f in forces:
            if not isinstance(f, dict) or f.get('direction') not in _FORCE_DIRECTIONS or not _text(f.get('label'), 32):
                return False
            if f.get('magnitude') is not None and not _number(f.get('magnitude'), 0.01, 100000):
                return False
        return True
    if variant == 'lever':
        lever_class = visual.get('lever_class')
        return (
            isinstance(lever_class, int) and not isinstance(lever_class, bool) and lever_class in (1, 2, 3)
            and _optional_text(visual.get('fulcrum_label'), 20)
            and _text(visual.get('load_label'), 28)
            and _text(visual.get('effort_label'), 28)
            and _optional_text(visual.get('load_arm'), 16)
            and _optional_text(visual.get('effort_arm'), 16)
        )
    if variant == 'magnet':
        left_p, right_p = visual.get('left_poles'), visual.get('right_poles')
        interaction = visual.get('interaction', 'neutral')
        if interaction is not None and interaction not in _MAGNET_INTERACTIONS:
            return False
        return (
            isinstance(left_p, list) and len(left_p) == 2 and all(isinstance(p, str) and p in _MAGNET_POLES for p in left_p)
            and isinstance(right_p, list) and len(right_p) == 2 and all(isinstance(p, str) and p in _MAGNET_POLES for p in right_p)
        )
    if variant == 'pressure':
        blocks = visual.get('blocks')
        if not isinstance(blocks, list) or not (1 <= len(blocks) <= 2):
            return False
        for b in blocks:
            if (not isinstance(b, dict) or not _text(b.get('label'), 24)
                    or not _text(b.get('force'), 20) or not _text(b.get('area'), 20)):
                return False
            if b.get('width_ratio') is not None and not _number(b.get('width_ratio'), 0.25, 1.0):
                return False
        return True
    if variant == 'spring':
        return (
            visual.get('mode') in _SPRING_MODES
            and _optional_text(visual.get('object_label'), 28)
            and _optional_text(visual.get('force_label'), 28)
        )
    return False


def _valid_solar_system_diagram(visual):
    if not _optional_text(visual.get('title'), 80):
        return False
    variant = visual.get('variant')
    if variant not in _SOLAR_VARIANTS:
        return False
    if variant == 'orbits':
        if not _optional_text(visual.get('sun_label'), 20):
            return False
        planets = visual.get('planets')
        if not isinstance(planets, list) or not (2 <= len(planets) <= 8):
            return False
        for p in planets:
            if not isinstance(p, dict) or not _text(p.get('name'), 24):
                return False
            if p.get('orbit') is not None and not _integer(p.get('orbit'), 1, 8):
                return False
            for bk in ('highlight', 'ring', 'moon'):
                if p.get(bk) is not None and not isinstance(p.get(bk), bool):
                    return False
        return True
    if variant == 'day_night':
        if not _optional_text(visual.get('sun_label'), 20) or not _optional_text(visual.get('earth_label'), 20):
            return False
        points = visual.get('points')
        if points is not None:
            if not isinstance(points, list) or len(points) > 4:
                return False
            for pt in points:
                if not isinstance(pt, dict) or not _text(pt.get('label'), 16) or pt.get('side') not in _SOLAR_SIDES:
                    return False
        return True
    return False


def _valid_optics_ray_diagram(visual):
    if not _optional_text(visual.get('title'), 80):
        return False
    variant = visual.get('variant')
    if variant not in _OPTICS_VARIANTS:
        return False
    if variant == 'rectilinear':
        if visual.get('aligned') is not None and not isinstance(visual.get('aligned'), bool):
            return False
        if visual.get('cards') is not None and not _integer(visual.get('cards'), 2, 4):
            return False
        if not _optional_text(visual.get('source_label'), 24) or not _optional_text(visual.get('eye_label'), 24):
            return False
        card_labels = visual.get('card_labels')
        if card_labels is not None:
            if not isinstance(card_labels, list) or not (2 <= len(card_labels) <= 4) or not all(_text(c, 16) for c in card_labels):
                return False
        return True
    if variant == 'pinhole_camera':
        return all(_optional_text(visual.get(k), 24) for k in ('object_label', 'image_label', 'pinhole_label', 'screen_label'))
    if variant == 'shadow':
        source_size = visual.get('source_size', 'extended')
        if source_size is not None and source_size not in _SHADOW_SOURCE_SIZES:
            return False
        return all(_optional_text(visual.get(k), 24) for k in ('source_label', 'object_label', 'umbra_label', 'penumbra_label'))
    if variant == 'eclipse':
        return (
            visual.get('eclipse_type') in _ECLIPSE_TYPES
            and _optional_text(visual.get('sun_label'), 20)
            and _optional_text(visual.get('middle_label'), 20)
            and _optional_text(visual.get('far_label'), 20)
            and _optional_text(visual.get('shadow_label'), 24)
        )
    if variant == 'refraction':
        return (
            _text(visual.get('medium_1'), 24)
            and _text(visual.get('medium_2'), 24)
            and _number(visual.get('angle_i'), 10, 80)
            and _number(visual.get('angle_r'), 10, 80)
            and _optional_text(visual.get('angle_i_label'), 16)
            and _optional_text(visual.get('angle_r_label'), 16)
            and _optional_text(visual.get('normal_label'), 20)
        )
    return False


def _valid_food_web_pyramid(visual):
    if not _optional_text(visual.get('title'), 80):
        return False
    variant = visual.get('variant')
    if variant not in _FOOD_VARIANTS:
        return False
    if variant == 'pyramid':
        levels = visual.get('levels')
        if not isinstance(levels, list) or not (3 <= len(levels) <= 5):
            return False
        for lvl in levels:
            if (not isinstance(lvl, dict) or not _text(lvl.get('organism'), 36)
                    or not _optional_text(lvl.get('role'), 28)
                    or not _optional_text(lvl.get('value'), 24)):
                return False
        return True
    if variant == 'food_web':
        nodes, edges = visual.get('nodes'), visual.get('edges')
        if not isinstance(nodes, list) or not (3 <= len(nodes) <= 8):
            return False
        ids = set()
        for n in nodes:
            if (not isinstance(n, dict) or not _text(n.get('id'), 24)
                    or not _text(n.get('label'), 28)
                    or not _integer(n.get('level'), 0, 3)):
                return False
            nid = n['id']
            if nid in ids:
                return False
            ids.add(nid)
        if not isinstance(edges, list) or not (2 <= len(edges) <= 12):
            return False
        for e in edges:
            if (not isinstance(e, list) or len(e) != 2
                    or e[0] not in ids or e[1] not in ids or e[0] == e[1]):
                return False
        return True
    return False


def _valid_shells(shells):
    if not isinstance(shells, list) or not (1 <= len(shells) <= 4):
        return False
    if not all(isinstance(s, int) and not isinstance(s, bool) for s in shells):
        return False
    caps = (2, 8, 18, 8)
    if shells[0] < 1:
        return False
    for idx, val in enumerate(shells):
        if val < 0 or val > caps[idx]:
            return False
    return 1 <= sum(shells) <= 30 and shells[-1] >= 1


def _valid_atom_bohr_diagram(visual):
    if not _optional_text(visual.get('title'), 80):
        return False
    variant = visual.get('variant')
    if variant not in _ATOM_VARIANTS:
        return False
    if variant == 'single_atom':
        if visual.get('show_legend') is not None and not isinstance(visual.get('show_legend'), bool):
            return False
        return (
            _text(visual.get('nucleus_label'), 24)
            and _valid_shells(visual.get('shells'))
            and _optional_text(visual.get('charge'), 8)
        )
    if variant == 'bond_pair':
        bond_type = visual.get('bond_type')
        if bond_type not in _BOND_TYPES:
            return False
        atoms = visual.get('atoms')
        if not isinstance(atoms, list) or len(atoms) != 2:
            return False
        for a in atoms:
            if not isinstance(a, dict) or not _text(a.get('nucleus_label'), 20) or not _valid_shells(a.get('shells')):
                return False
        if visual.get('transfer_count') is not None and not _integer(visual.get('transfer_count'), 1, 3):
            return False
        if visual.get('shared_pairs') is not None and not _integer(visual.get('shared_pairs'), 1, 3):
            return False
        return True
    return False


def _valid_labeled_diagram(visual):
    template = visual.get('template')
    if not isinstance(template, str) or template not in LABELED_DIAGRAM_TEMPLATES:
        return False
    if not _optional_text(visual.get('title'), 80):
        return False
    allowed_pins = LABELED_DIAGRAM_TEMPLATES[template]['pins']
    labels = visual.get('labels')
    if not isinstance(labels, dict) or not (1 <= len(labels) <= 8):
        return False
    for pin, val in labels.items():
        if not isinstance(pin, str) or pin not in allowed_pins or not _text(val, 36):
            return False
    highlight = visual.get('highlight')
    if highlight is not None and (not isinstance(highlight, str) or highlight not in labels):
        return False
    return True


def _valid_particle_model(visual):
    if not _optional_text(visual.get('title'), 80):
        return False
    panels = visual.get('panels')
    if not isinstance(panels, list) or not (1 <= len(panels) <= 4):
        return False
    for p in panels:
        if not isinstance(p, dict) or not _text(p.get('label'), 28) or p.get('state') not in _MATTER_STATES:
            return False
        if p.get('show_motion_arrows') is not None and not isinstance(p.get('show_motion_arrows'), bool):
            return False
    return True


def valid_visual(visual):
    if not isinstance(visual, dict) or visual.get('version') != 1 or isinstance(visual.get('version'), bool):
        return False
    kind = visual.get('type')
    if kind == 'shaded_grid':
        return _valid_shaded_grid(visual)
    if kind == 'table':
        headers, rows = visual.get('headers'), visual.get('rows')
        return (isinstance(headers, list) and 1 <= len(headers) <= 10
                and all(_cell_text(item) for item in headers)
                and _optional_text(visual.get('title'), 80)
                and _optional_text(visual.get('footnote'), 120)
                and isinstance(rows, list) and 1 <= len(rows) <= 12
                and all(isinstance(row, list) and len(row) == len(headers)
                        and all(_cell_text(cell) for cell in row) for row in rows))
    if kind == 'bar_chart':
        return _valid_bar_chart(visual)
    if kind == 'sequence':
        steps = visual.get('steps')
        return (isinstance(steps, list) and 2 <= len(steps) <= 6
                and all(_text(step, 120) for step in steps))
    if kind == 'number_line':
        return _valid_number_line(visual)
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
    if kind == 'cycle_diagram':
        return _valid_cycle_diagram(visual)
    if kind == 'circuit_diagram':
        return _valid_circuit_diagram(visual)
    if kind == 'force_diagram':
        return _valid_force_diagram(visual)
    if kind == 'solar_system_diagram':
        return _valid_solar_system_diagram(visual)
    if kind == 'optics_ray_diagram':
        return _valid_optics_ray_diagram(visual)
    if kind == 'food_web_pyramid':
        return _valid_food_web_pyramid(visual)
    if kind == 'atom_bohr_diagram':
        return _valid_atom_bohr_diagram(visual)
    if kind == 'particle_model':
        return _valid_particle_model(visual)
    if kind == 'labeled_diagram':
        return _valid_labeled_diagram(visual)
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


def _clip_segment_to_box(x1, y1, x2, y2, x_min, x_max, y_min, y_max):
    """Liang-Barsky line segment clipping against axis-aligned box."""
    dx = x2 - x1
    dy = y2 - y1
    p = (-dx, dx, -dy, dy)
    q = (x1 - x_min, x_max - x1, y1 - y_min, y_max - y1)
    u1, u2 = 0.0, 1.0
    for pi, qi in zip(p, q):
        if pi == 0:
            if qi < 0:
                return None
        else:
            t = qi / pi
            if pi < 0:
                if t > u2:
                    return None
                if t > u1:
                    u1 = t
            else:
                if t < u1:
                    return None
                if t < u2:
                    u2 = t
    nx1 = round(x1 + u1 * dx, 4)
    ny1 = round(y1 + u1 * dy, 4)
    nx2 = round(x1 + u2 * dx, 4)
    ny2 = round(y1 + u2 * dy, 4)
    if abs(nx2 - nx1) <= 1e-6 and abs(ny2 - ny1) <= 1e-6:
        return None
    return (
        int(nx1) if float(nx1).is_integer() else nx1,
        int(ny1) if float(ny1).is_integer() else ny1,
        int(nx2) if float(nx2).is_integer() else nx2,
        int(ny2) if float(ny2).is_integer() else ny2,
    )


def _coerce_num(val):
    if isinstance(val, (int, float)) and not isinstance(val, bool):
        return val
    if isinstance(val, str):
        s = val.strip().strip('$').strip()
        frac_match = re.fullmatch(r'(-?\d+)\s*/\s*(\d+)', s)
        if frac_match:
            denom = int(frac_match.group(2))
            if denom != 0:
                fval = int(frac_match.group(1)) / denom
                return int(fval) if fval.is_integer() else round(fval, 6)
        try:
            fval = float(s)
            return int(fval) if fval.is_integer() and '.' not in s else round(fval, 6)
        except ValueError:
            return val
    return val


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
    elif kind == 'venn_diagram':
        regions = cleaned.get('regions')
        if isinstance(regions, dict):
            non_empty = {
                k: v for k, v in regions.items()
                if not (isinstance(v, str) and not v.strip())
            }
            if non_empty:
                cleaned['regions'] = non_empty
    elif kind == 'coordinate_graph':
        for opt_key in ('title', 'x_label', 'y_label'):
            if isinstance(cleaned.get(opt_key), str) and not cleaned[opt_key].strip():
                cleaned.pop(opt_key, None)
        if isinstance(cleaned.get('inequalities'), list) and len(cleaned['inequalities']) > 0:
            cleaned.pop('shaded_polygon', None)
        x_min, x_max = cleaned.get('x_min'), cleaned.get('x_max')
        y_min, y_max = cleaned.get('y_min'), cleaned.get('y_max')
        if (_number(x_min, -100000, 100000) and _number(x_max, -100000, 100000)
                and _number(y_min, -100000, 100000) and _number(y_max, -100000, 100000)
                and x_min < x_max and y_min < y_max
                and isinstance(cleaned.get('lines'), list)):
            new_lines = []
            for ln in cleaned['lines']:
                if (isinstance(ln, dict)
                        and isinstance(ln.get('x1'), (int, float)) and not isinstance(ln.get('x1'), bool)
                        and isinstance(ln.get('y1'), (int, float)) and not isinstance(ln.get('y1'), bool)
                        and isinstance(ln.get('x2'), (int, float)) and not isinstance(ln.get('x2'), bool)
                        and isinstance(ln.get('y2'), (int, float)) and not isinstance(ln.get('y2'), bool)):
                    outside = (
                        ln['x1'] < x_min or ln['x1'] > x_max or ln['x2'] < x_min or ln['x2'] > x_max
                        or ln['y1'] < y_min or ln['y1'] > y_max or ln['y2'] < y_min or ln['y2'] > y_max
                    )
                    if outside:
                        clipped = _clip_segment_to_box(ln['x1'], ln['y1'], ln['x2'], ln['y2'], x_min, x_max, y_min, y_max)
                        if clipped is not None:
                            nx1, ny1, nx2, ny2 = clipped
                            ln = {**ln, 'x1': nx1, 'y1': ny1, 'x2': nx2, 'y2': ny2}
                new_lines.append(ln)
            cleaned['lines'] = new_lines
    elif kind == 'bar_chart':
        if cleaned.get('legend') == []:
            cleaned.pop('legend', None)
        if isinstance(cleaned.get('bars'), list):
            norm_bars = []
            for bar in cleaned['bars']:
                if isinstance(bar, dict):
                    bar = dict(bar)
                    if isinstance(bar.get('group'), str) and not bar['group'].strip():
                        bar.pop('group', None)
                norm_bars.append(bar)
            cleaned['bars'] = norm_bars
    elif kind == 'table':
        for opt_key in ('title', 'footnote'):
            if isinstance(cleaned.get(opt_key), str) and not cleaned[opt_key].strip():
                cleaned.pop(opt_key, None)
        if isinstance(cleaned.get('headers'), list):
            cleaned['headers'] = [
                str(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else v
                for v in cleaned['headers']
            ]
        if isinstance(cleaned.get('rows'), list):
            cleaned['rows'] = [
                [
                    str(c) if isinstance(c, (int, float)) and not isinstance(c, bool) else c
                    for c in row
                ] if isinstance(row, list) else row
                for row in cleaned['rows']
            ]
    elif kind == 'pie_chart':
        if isinstance(cleaned.get('slices'), list):
            norm_slices = []
            unknown_indices = []
            known_sum = 0.0
            has_deg = False
            has_pct = False
            all_other_positive = True
            for idx, sl in enumerate(cleaned['slices']):
                if not isinstance(sl, dict):
                    norm_slices.append(sl)
                    all_other_positive = False
                    continue
                sl = dict(sl)
                if 'value' in sl:
                    sl['value'] = _coerce_num(sl['value'])
                disp = sl.get('display')
                if isinstance(disp, str):
                    ds = disp.strip()
                    if ds.endswith('°'):
                        has_deg = True
                    elif ds.endswith('%'):
                        has_pct = True
                val = sl.get('value')
                if isinstance(val, str) and val.strip():
                    unknown_indices.append(idx)
                elif isinstance(val, (int, float)) and not isinstance(val, bool) and val > 0:
                    known_sum += float(val)
                else:
                    all_other_positive = False
                norm_slices.append(sl)
            if len(unknown_indices) == 1 and all_other_positive:
                ui = unknown_indices[0]
                old_val = norm_slices[ui]['value']
                target_total = None
                if has_deg and 0 < known_sum < 360:
                    target_total = 360.0
                elif has_pct and 0 < known_sum < 100:
                    target_total = 100.0
                if target_total is not None:
                    rem = round(target_total - known_sum, 4)
                    norm_slices[ui]['value'] = int(rem) if rem.is_integer() else rem
                    cur_disp = norm_slices[ui].get('display')
                    if not isinstance(cur_disp, str) or not cur_disp.strip():
                        norm_slices[ui]['display'] = old_val
            cleaned['slices'] = norm_slices
    elif kind == 'function_graph':
        if isinstance(cleaned.get('points'), list):
            norm_fg_pts = []
            for pt in cleaned['points']:
                if isinstance(pt, dict):
                    pt = dict(pt)
                    raw_lbl = pt.get('label')
                    if isinstance(raw_lbl, str):
                        low = raw_lbl.strip().casefold()
                        if low in ('open', 'open circle'):
                            pt['style'] = 'open'
                            pt.pop('label', None)
                        elif not low:
                            pt.pop('label', None)
                norm_fg_pts.append(pt)
            cleaned['points'] = norm_fg_pts
        if isinstance(cleaned.get('curves'), list):
            promoted = []
            for curve in cleaned['curves']:
                if isinstance(curve, dict) and curve.get('kind') == 'quadratic':
                    label_str = str(curve.get('label') or '')
                    d_val = curve.get('d')
                    if re.search(r'x\^3|x³', label_str) or (d_val is not None and d_val != 0):
                        curve = {**curve, 'kind': 'cubic'}
                promoted.append(curve)
            cleaned['curves'] = promoted
        y_min, y_max, y_step = cleaned.get('y_min'), cleaned.get('y_max'), cleaned.get('y_step')
        if (_number(y_min, -10000, 10000) and _number(y_max, -10000, 10000)
                and _number(y_step, 1e-4, 20000) and y_min < y_max and (y_max - y_min) / y_step > 12.0):
            for mult in (2, 2.5, 4, 5, 10, 20):
                cand = y_step * mult
                if (y_max - y_min) / cand <= 12.0:
                    cleaned['y_step'] = int(cand) if float(cand).is_integer() else round(cand, 4)
                    break
        x_unit = cleaned.get('x_unit', 'number')
        x_min, x_max, x_step = cleaned.get('x_min'), cleaned.get('x_max'), cleaned.get('x_step')
        if (x_unit == 'number' and _number(x_min, -1000, 1000) and _number(x_max, -1000, 1000)
                and _number(x_step, 1e-4, 2000) and x_min < x_max and (x_max - x_min) / x_step > 16.0):
            for mult in (2, 2.5, 4, 5, 10, 20):
                cand = x_step * mult
                if (x_max - x_min) / cand <= 16.0:
                    cleaned['x_step'] = int(cand) if float(cand).is_integer() else round(cand, 4)
                    break
    elif kind == 'number_line':
        if isinstance(cleaned.get('shading'), str):
            cleaned['shading'] = cleaned['shading'].strip().casefold()
        for key in ('start', 'end', 'step'):
            if key in cleaned:
                cleaned[key] = _coerce_num(cleaned[key])
        if isinstance(cleaned.get('points'), list):
            norm_pts = []
            for pt in cleaned['points']:
                if isinstance(pt, dict):
                    pt = dict(pt)
                    if 'value' in pt:
                        pt['value'] = _coerce_num(pt['value'])
                    raw_lbl = pt.get('label')
                    if isinstance(raw_lbl, str):
                        low = raw_lbl.strip().casefold()
                        if low in ('open', 'open circle'):
                            pt['style'] = 'open'
                            pt['label'] = ''
                        elif low in ('closed', 'closed circle'):
                            pt['style'] = 'closed'
                            pt['label'] = ''
                norm_pts.append(pt)
            cleaned['points'] = norm_pts
        start = cleaned.get('start')
        end = cleaned.get('end')
        step = cleaned.get('step')
        if (_number(start, -100000, 100000) and _number(end, -100000, 100000)
                and _number(step, 1e-4, 200000) and end > start and round((end - start) / step) > 10):
            for mult in (2, 4, 5, 10, 20):
                cand_step = step * mult
                cand_f = (end - start) / cand_step
                cand_n = round(cand_f)
                if 2 <= cand_n <= 10 and abs(cand_f - cand_n) <= 0.05:
                    cleaned['step'] = cand_step
                    break
    elif kind == 'shaded_grid':
        if (isinstance(cleaned.get('shaded'), list)
                and cleaned.get('shaded_per_row') is None
                and all(isinstance(v, int) and not isinstance(v, bool) for v in cleaned['shaded'])):
            per_row_from_shaded = list(cleaned['shaded'])
            cleaned['shaded_per_row'] = per_row_from_shaded
            cleaned['mode'] = cleaned.get('mode') or 'fraction_bars'
            cleaned['shaded'] = sum(per_row_from_shaded)
        rows = cleaned.get('rows')
        cols = cleaned.get('columns')
        per_row = cleaned.get('shaded_per_row')
        if rows == 1 and cols == 100:
            count = None
            if (isinstance(per_row, list) and len(per_row) == 1
                    and isinstance(per_row[0], int) and not isinstance(per_row[0], bool)):
                count = per_row[0]
            elif isinstance(cleaned.get('shaded'), int) and not isinstance(cleaned.get('shaded'), bool):
                count = cleaned['shaded']
            if count is not None and 0 <= count <= 100:
                cleaned['rows'] = 10
                cleaned['columns'] = 10
                cleaned['shaded'] = count
                cleaned.pop('mode', None)
                cleaned.pop('shaded_per_row', None)
                return cleaned
        if (isinstance(per_row, list)
                and all(isinstance(v, int) and not isinstance(v, bool) for v in per_row)):
            if cleaned.get('mode') is None:
                cleaned['mode'] = 'fraction_bars'
            if cleaned.get('shaded') is None:
                cleaned['shaded'] = sum(per_row)
    elif kind == 'cycle_diagram':
        if isinstance(cleaned.get('stages'), list):
            norm_stages = []
            for st in cleaned['stages']:
                if isinstance(st, str):
                    norm_stages.append({'label': st.strip()})
                elif isinstance(st, dict):
                    item = dict(st)
                    if isinstance(item.get('arrow_label'), str) and not item['arrow_label'].strip():
                        item.pop('arrow_label', None)
                    norm_stages.append(item)
                else:
                    norm_stages.append(st)
            cleaned['stages'] = norm_stages
    elif kind == 'circuit_diagram':
        if not cleaned.get('topology'):
            cleaned['topology'] = 'parallel' if isinstance(cleaned.get('branches'), list) and cleaned['branches'] else 'series'
        elif isinstance(cleaned.get('topology'), str):
            cleaned['topology'] = cleaned['topology'].strip().casefold()
        def _norm_comp_list(lst):
            out = []
            for c in lst:
                if not isinstance(c, dict):
                    out.append(c)
                    continue
                nc = dict(c)
                raw_k = str(nc.get('kind') or '').strip().casefold().replace(' ', '_').replace('-', '_')
                if raw_k == 'wire':
                    continue
                nc['kind'] = _CIRCUIT_KIND_ALIASES.get(raw_k, raw_k)
                if isinstance(nc.get('label'), (int, float)) and not isinstance(nc.get('label'), bool):
                    nc['label'] = str(nc['label'])
                elif isinstance(nc.get('label'), str) and not nc['label'].strip():
                    nc.pop('label', None)
                if isinstance(nc.get('direction'), str):
                    nc['direction'] = nc['direction'].strip().casefold()
                out.append(nc)
            return out
        if isinstance(cleaned.get('components'), list):
            cleaned['components'] = _norm_comp_list(cleaned['components'])
        if isinstance(cleaned.get('main_components'), list):
            cleaned['main_components'] = _norm_comp_list(cleaned['main_components'])
        if isinstance(cleaned.get('branches'), list):
            cleaned['branches'] = [_norm_comp_list(b) if isinstance(b, list) else b for b in cleaned['branches']]
    elif kind == 'force_diagram':
        if isinstance(cleaned.get('variant'), str):
            cleaned['variant'] = cleaned['variant'].strip().casefold()
        v = cleaned.get('variant')
        if v == 'lever' and 'lever_class' in cleaned:
            lc = _coerce_num(cleaned['lever_class'])
            if isinstance(lc, float) and lc.is_integer():
                lc = int(lc)
            cleaned['lever_class'] = lc
        elif v == 'block_forces' and isinstance(cleaned.get('forces'), list):
            norm_f = []
            for f in cleaned['forces']:
                if isinstance(f, dict):
                    nf = dict(f)
                    if isinstance(nf.get('direction'), str):
                        nf['direction'] = nf['direction'].strip().casefold()
                    if 'magnitude' in nf and nf['magnitude'] is not None:
                        nf['magnitude'] = _coerce_num(nf['magnitude'])
                    norm_f.append(nf)
                else:
                    norm_f.append(f)
            cleaned['forces'] = norm_f
        elif v == 'magnet':
            for key in ('left_poles', 'right_poles'):
                if isinstance(cleaned.get(key), list):
                    cleaned[key] = [str(p).strip().upper() if isinstance(p, str) else p for p in cleaned[key]]
            if isinstance(cleaned.get('interaction'), str):
                cleaned['interaction'] = cleaned['interaction'].strip().casefold()
        elif v == 'pressure' and isinstance(cleaned.get('blocks'), list):
            norm_b = []
            for b in cleaned['blocks']:
                if isinstance(b, dict):
                    nb = dict(b)
                    for key in ('force', 'area'):
                        if isinstance(nb.get(key), (int, float)) and not isinstance(nb.get(key), bool):
                            nb[key] = str(nb[key])
                    if 'width_ratio' in nb and nb['width_ratio'] is not None:
                        nb['width_ratio'] = _coerce_num(nb['width_ratio'])
                    norm_b.append(nb)
                else:
                    norm_b.append(b)
            cleaned['blocks'] = norm_b
        elif v == 'spring' and isinstance(cleaned.get('mode'), str):
            cleaned['mode'] = cleaned['mode'].strip().casefold()
    elif kind == 'solar_system_diagram':
        if not cleaned.get('variant'):
            cleaned['variant'] = 'day_night' if cleaned.get('points') is not None and not cleaned.get('planets') else 'orbits'
        elif isinstance(cleaned.get('variant'), str):
            cleaned['variant'] = cleaned['variant'].strip().casefold()
        if isinstance(cleaned.get('planets'), list):
            norm_p = []
            for idx, p in enumerate(cleaned['planets']):
                if isinstance(p, str):
                    np_item = {'name': p.strip(), 'orbit': idx + 1}
                elif isinstance(p, dict):
                    np_item = dict(p)
                    if 'orbit' in np_item and np_item['orbit'] is not None:
                        ov = _coerce_num(np_item['orbit'])
                        if isinstance(ov, float) and ov.is_integer():
                            ov = int(ov)
                        np_item['orbit'] = ov
                else:
                    norm_p.append(p)
                    continue
                if isinstance(np_item.get('name'), str) and np_item['name'].strip().casefold() == 'saturn' and 'ring' not in np_item:
                    np_item['ring'] = True
                norm_p.append(np_item)
            cleaned['planets'] = norm_p
        if isinstance(cleaned.get('points'), list):
            norm_pts = []
            for pt in cleaned['points']:
                if isinstance(pt, dict):
                    npt = dict(pt)
                    if isinstance(npt.get('side'), str):
                        npt['side'] = npt['side'].strip().casefold()
                    norm_pts.append(npt)
                else:
                    norm_pts.append(pt)
            cleaned['points'] = norm_pts
    elif kind == 'optics_ray_diagram':
        if isinstance(cleaned.get('variant'), str):
            cleaned['variant'] = cleaned['variant'].strip().casefold()
        for key in ('angle_i', 'angle_r'):
            if key in cleaned and cleaned[key] is not None:
                cleaned[key] = _coerce_num(cleaned[key])
        if 'cards' in cleaned and cleaned['cards'] is not None:
            cv = _coerce_num(cleaned['cards'])
            if isinstance(cv, float) and cv.is_integer():
                cv = int(cv)
            cleaned['cards'] = cv
        if isinstance(cleaned.get('source_size'), str):
            cleaned['source_size'] = cleaned['source_size'].strip().casefold()
        if isinstance(cleaned.get('eclipse_type'), str):
            cleaned['eclipse_type'] = cleaned['eclipse_type'].strip().casefold()
    elif kind == 'food_web_pyramid':
        if not cleaned.get('variant'):
            cleaned['variant'] = 'food_web' if isinstance(cleaned.get('nodes'), list) else 'pyramid'
        elif isinstance(cleaned.get('variant'), str):
            cleaned['variant'] = cleaned['variant'].strip().casefold()
        if isinstance(cleaned.get('levels'), list):
            norm_lvls = []
            for lvl in cleaned['levels']:
                if isinstance(lvl, dict):
                    nl = dict(lvl)
                    if isinstance(nl.get('value'), (int, float)) and not isinstance(nl.get('value'), bool):
                        nl['value'] = str(nl['value'])
                    norm_lvls.append(nl)
                else:
                    norm_lvls.append(lvl)
            cleaned['levels'] = norm_lvls
        if isinstance(cleaned.get('nodes'), list):
            norm_nodes = []
            for n in cleaned['nodes']:
                if isinstance(n, dict):
                    nn = dict(n)
                    if 'level' in nn:
                        lv = _coerce_num(nn['level'])
                        if isinstance(lv, float) and lv.is_integer():
                            lv = int(lv)
                        nn['level'] = lv
                    norm_nodes.append(nn)
                else:
                    norm_nodes.append(n)
            cleaned['nodes'] = norm_nodes
        if isinstance(cleaned.get('edges'), list):
            norm_edges = []
            for e in cleaned['edges']:
                if isinstance(e, dict):
                    src = e.get('from') if 'from' in e else e.get('source')
                    dst = e.get('to') if 'to' in e else e.get('target')
                    norm_edges.append([src, dst])
                else:
                    norm_edges.append(e)
            cleaned['edges'] = norm_edges
    elif kind == 'atom_bohr_diagram':
        if not cleaned.get('variant'):
            cleaned['variant'] = 'bond_pair' if isinstance(cleaned.get('atoms'), list) else 'single_atom'
        elif isinstance(cleaned.get('variant'), str):
            cleaned['variant'] = cleaned['variant'].strip().casefold()
        if isinstance(cleaned.get('bond_type'), str):
            cleaned['bond_type'] = cleaned['bond_type'].strip().casefold()
        def _norm_atom_dict(ad):
            if not isinstance(ad, dict):
                return ad
            na = dict(ad)
            if not na.get('nucleus_label'):
                p_val, n_val = na.get('protons'), na.get('neutrons')
                if isinstance(p_val, int) and not isinstance(p_val, bool) and isinstance(n_val, int) and not isinstance(n_val, bool):
                    na['nucleus_label'] = f'{p_val}p⁺, {n_val}n⁰'
            if isinstance(na.get('shells'), list):
                ns = []
                for s in na['shells']:
                    sv = _coerce_num(s)
                    if isinstance(sv, float) and sv.is_integer():
                        sv = int(sv)
                    ns.append(sv)
                na['shells'] = ns
            return na
        cleaned = _norm_atom_dict(cleaned) if cleaned.get('variant') == 'single_atom' else cleaned
        if isinstance(cleaned.get('atoms'), list):
            cleaned['atoms'] = [_norm_atom_dict(a) for a in cleaned['atoms']]
    elif kind == 'particle_model':
        if isinstance(cleaned.get('panels'), list):
            norm_panels = []
            for p in cleaned['panels']:
                if isinstance(p, dict):
                    np_dict = dict(p)
                    if isinstance(np_dict.get('state'), str):
                        np_dict['state'] = np_dict['state'].strip().casefold()
                    norm_panels.append(np_dict)
                else:
                    norm_panels.append(p)
            cleaned['panels'] = norm_panels
    elif kind == 'labeled_diagram':
        raw_tpl = cleaned.get('template')
        if isinstance(raw_tpl, str):
            norm_tpl = raw_tpl.strip().casefold().replace(' ', '_').replace('-', '_')
            if ':' in norm_tpl:
                norm_tpl = norm_tpl.split(':', 1)[1].strip()
            cleaned['template'] = norm_tpl
        tpl_meta = LABELED_DIAGRAM_TEMPLATES.get(cleaned.get('template'))
        raw_labels = cleaned.get('labels')
        if isinstance(raw_labels, list):
            mapped = {}
            for entry in raw_labels:
                if isinstance(entry, dict):
                    pin = entry.get('pin') or entry.get('key') or entry.get('id')
                    lbl = entry.get('label') or entry.get('text') or entry.get('name')
                    if isinstance(pin, str) and isinstance(lbl, str):
                        mapped[pin] = lbl
            raw_labels = mapped
        if isinstance(raw_labels, dict):
            norm_labels = {}
            pins_map = tpl_meta['pins'] if tpl_meta else {}
            name_to_pin = {v.casefold(): k for k, v in pins_map.items()}
            for k, v in raw_labels.items():
                if not isinstance(k, str):
                    continue
                ks = k.strip()
                ku = ks.upper()
                if ku in pins_map:
                    target_pin = ku
                elif ks.casefold() in name_to_pin:
                    target_pin = name_to_pin[ks.casefold()]
                else:
                    # Fuzzy substring match against canonical anatomical name
                    kl = ks.casefold()
                    match_pin = next(
                        (p for p, nm in pins_map.items() if kl in nm.casefold() or nm.casefold().split('(')[0].strip() in kl),
                        None,
                    )
                    target_pin = match_pin if match_pin is not None else ks
                norm_labels[target_pin] = v.strip() if isinstance(v, str) else v
            cleaned['labels'] = norm_labels
        hl = cleaned.get('highlight')
        if isinstance(hl, str):
            hlu = hl.strip().upper()
            if isinstance(cleaned.get('labels'), dict) and hlu in cleaned['labels']:
                cleaned['highlight'] = hlu
            else:
                cleaned.pop('highlight', None)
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
    if re.search(r'(?i)(?:\\?(?:sin|cos|tan)\b)', q_text):
        errors.append('use_function_graph_for_trig')
    if re.search(r'(?i)\b(?:shaded\s+region|feasible\s+region|solution\s+region)\b', q_text):
        if not visual.get('inequalities') and not visual.get('shaded_polygon'):
            errors.append('coordinate_graph_missing_shaded_region')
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
    if re.search(r'(?i)\bcubic\b|x\^3|x³', q_text) and 'cubic' not in curve_kinds:
        errors.append('function_graph_curve_mismatch: expected cubic')
    if re.search(r'(?i)(?:\\frac\s*\{\s*\\?sin|sin\s*\(?\s*x\s*\)?\s*/\s*x)', q_text):
        errors.append('function_graph_unsupported_sinc')
    if (re.search(r'(?:\\frac\s*\{\s*-?\d+(?:\.\d+)?\s*\}\s*\{[^}]*x[^}]*\}|\b\d+\s*/\s*\([^)]*x[^)]*\))', q_text)
            and 'reciprocal' not in curve_kinds):
        errors.append('function_graph_curve_mismatch: expected reciprocal')
    if re.search(r'(?i)(?:\be\^\{?[^}\s]*x|\bexp\s*\()', q_text) and 'exp' not in curve_kinds:
        errors.append('function_graph_curve_mismatch: expected exp')
    if re.search(r'(?i)\basymptote', q_text):
        if visual.get('show_asymptotes') is False and not (visual.get('asymptotes') or []):
            errors.append('function_graph_asymptotes_hidden')
    if re.search(r'(?i)\b(?:two\s+curves|two\s+graphs|intersection\s+of\s+the\s+graphs)\b', q_text):
        if len(curves) < 2:
            errors.append('function_graph_missing_second_curve')


def _coherence_bar_chart(question, visual, q_text, errors):
    bars = visual.get('bars') or []
    is_grouped = any(isinstance(b, dict) and b.get('group') for b in bars)
    if len(bars) < 2 and re.search(
        r'(?i)\b(?:most|least|highest|lowest|greatest|fewest|compare|difference|more\s+than|fewer\s+than)\b',
        q_text,
    ):
        errors.append('bar_chart_too_few_bars')
    if is_grouped:
        return
    vals = [b.get('value') for b in bars if isinstance(b, dict) and isinstance(b.get('value'), (int, float))]
    if len(vals) >= 2:
        if re.search(r'(?i)\bwhich\s+(?:\w+\s+){1,3}(?:has|had|is|was|received|sold|scored)\s+the\s+(?:highest|most|greatest|largest)\b', q_text):
            if vals.count(max(vals)) > 1:
                errors.append('bar_chart_tied_extremum: max')
        if re.search(r'(?i)\bwhich\s+(?:\w+\s+){1,3}(?:has|had|is|was|received|sold|scored)\s+the\s+(?:lowest|least|fewest|smallest)\b', q_text):
            if vals.count(min(vals)) > 1:
                errors.append('bar_chart_tied_extremum: min')


def _coherence_table(question, visual, q_text, errors):
    candidates = []
    for h in (visual.get('headers') or []):
        if isinstance(h, str):
            candidates.append(h)
    for row in (visual.get('rows') or []):
        if isinstance(row, list):
            candidates.extend(c for c in row if isinstance(c, str))
    for opt_key in ('title', 'footnote'):
        if isinstance(visual.get(opt_key), str):
            candidates.append(visual[opt_key])
    if any(_EMOJI_PICTOGRAPH_RE.search(s) for s in candidates):
        errors.append('table_contains_emoji')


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
_SINGLE_BAR_OR_EQUIV_RE = re.compile(
    r'(?i)\b(?:first|second|third|fourth|top|bottom|1st|2nd|3rd|4th)\s+(?:bar|strip|row)\b|\bequivalent\b'
)
_TOTAL_BARS_RE = re.compile(r'(?i)\b(?:in\s+total|altogether|combined|total\s+shaded)\b')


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

    if (not is_fraction_bars and _EACH_BAR_WHOLE_RE.search(q_text) and rows > 1
            and not (rows == 10 and cols == 10 and re.search(r'\b100\b', q_text))):
        errors.append('shaded_grid_needs_fraction_bars_mode')
        return

    if is_fraction_bars:
        asks_all_bars = bool(_ALL_BARS_RE.search(q_text))
        expected_bar_frac = Fraction(target_count, cols)
        expected_total_frac = Fraction(target_count, total)
        per_row = visual.get('shaded_per_row')
        allow_single_bar = (
            isinstance(per_row, list)
            and all(isinstance(v, int) and not isinstance(v, bool) for v in per_row)
            and bool(_SINGLE_BAR_OR_EQUIV_RE.search(q_text))
            and not bool(_TOTAL_BARS_RE.search(q_text))
        )
        per_row_fracs = (
            {Fraction((cols - c) if is_unshaded else c, cols) for c in per_row}
            if allow_single_bar else set()
        )
        denom_unit = total if asks_all_bars else cols
        if has_shaded_word and re.search(r'\bfraction\b', q_text, re.IGNORECASE):
            ans_frac = _fraction(ans_raw)
            if ans_frac is not None:
                valid_match = (
                    (ans_frac == expected_bar_frac)
                    or (asks_all_bars and ans_frac == expected_total_frac)
                    or (ans_frac in per_row_fracs)
                )
                if not valid_match:
                    errors.append('shaded_grid_answer_mismatch: fraction')
        elif has_shaded_word and re.search(r'(?i)\bpercent(?:age)?\b|%', q_text):
            m = re.fullmatch(r'\s*\$?\s*(\d+(?:\.\d+)?)\s*(?:\\?%)\s*\$?\s*', ans_raw)
            if m:
                expected_pct = (target_count / denom_unit) * 100.0
                if abs(float(m.group(1)) - expected_pct) > 0.2:
                    errors.append('shaded_grid_answer_mismatch: percent')
        elif has_shaded_word and re.search(r'(?i)\bdecimal\b', q_text):
            if re.search(r'(?i)\b(?:digit|place\s+value|tenths?\s+place|hundredths?\s+place)\b', q_text):
                return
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
        if re.search(r'(?i)\b(?:digit|place\s+value|tenths?\s+place|hundredths?\s+place)\b', q_text):
            return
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
    'table': _coherence_table,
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

    if kind != 'table' and _has_emoji(visual):
        errors.append('visual_contains_emoji')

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
            per_row = visual.get('shaded_per_row')
            allow_single_bar = (
                isinstance(per_row, list)
                and all(isinstance(v, int) and not isinstance(v, bool) for v in per_row)
                and bool(_SINGLE_BAR_OR_EQUIV_RE.search(q_text))
                and not bool(_TOTAL_BARS_RE.search(q_text))
            )
            per_row_fracs = (
                {Fraction((cols - c) if unshaded else c, cols) for c in per_row}
                if allow_single_bar else set()
            )
            if (answer != expected_bar_frac
                    and not (asks_all_bars and answer == expected_total_frac)
                    and answer not in per_row_fracs):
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
        if not _integer(val, -100000, 100000):
            errors.append(f'invalid_bound_{name}: got {val!r} (expected int in [-100000, 100000])')
            bounds_ok = False
    if bounds_ok:
        if x_min >= x_max:
            errors.append(f'invalid_x_range: x_min={x_min} >= x_max={x_max}')
            bounds_ok = False
        if y_min >= y_max:
            errors.append(f'invalid_y_range: y_min={y_min} >= y_max={y_max}')
            bounds_ok = False
    if not _number(step, 0.25, 25000):
        errors.append(f'invalid_step: got {step!r} (expected number in [0.25, 25000])')
    if not _optional_text(visual.get('title'), 80):
        errors.append('invalid_title: must be non-empty str <= 80 chars')
    if not _optional_text(visual.get('x_label'), 36):
        errors.append('invalid_x_label: must be non-empty str <= 36 chars')
    if not _optional_text(visual.get('y_label'), 36):
        errors.append('invalid_y_label: must be non-empty str <= 36 chars')
    points = visual.get('points', [])
    lines = visual.get('lines', [])
    inequalities = visual.get('inequalities')
    shaded_polygon = visual.get('shaded_polygon')
    if not isinstance(points, list) or len(points) > 20:
        errors.append('invalid_points_list: expected list with <= 20 points')
        points = []
    if not isinstance(lines, list) or len(lines) > 4:
        errors.append('invalid_lines_list: expected list with <= 4 lines')
        lines = []
    if inequalities is not None:
        if not isinstance(inequalities, list) or not (1 <= len(inequalities) <= 5):
            errors.append('invalid_inequalities: expected list of 1..5 objects')
        else:
            for i, ineq in enumerate(inequalities):
                if not _valid_inequality(ineq):
                    errors.append(f'invalid_inequality_{i}: {ineq!r}')
    if shaded_polygon is not None:
        if not isinstance(shaded_polygon, list) or not (3 <= len(shaded_polygon) <= 8):
            errors.append('invalid_shaded_polygon: expected list of 3..8 {x,y} vertices')
        elif bounds_ok:
            for i, p in enumerate(shaded_polygon):
                if not isinstance(p, dict) or not _number(p.get('x'), x_min, x_max) or not _number(p.get('y'), y_min, y_max):
                    errors.append(f'shaded_polygon_vertex_{i}_out_of_bounds: {p!r}')
    if not points and not lines and not inequalities and not shaded_polygon:
        errors.append('coordinate_graph_empty: requires at least one point, line, inequality, or shaded_polygon')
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
    if not isinstance(points, list) or not (2 <= len(points) <= 12):
        errors.append(f'invalid_points_count: got {len(points) if isinstance(points, list) else type(points).__name__} (expected 2..12)')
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
        x_limit = 720 if x_unit == 'degrees' else 1000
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
    if not _number(y_min, -10000, 10000):
        errors.append(f'invalid_y_min: got {y_min!r} (expected in [-10000, 10000])')
        y_ok = False
    if not _number(y_max, -10000, 10000):
        errors.append(f'invalid_y_max: got {y_max!r} (expected in [-10000, 10000])')
        y_ok = False
    if y_ok and y_min >= y_max:
        errors.append(f'invalid_y_range: y_min={y_min} >= y_max={y_max}')
        y_ok = False
    if not _number(y_step, 0.0001, 20000):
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
            for coef, lim in (('a', 1000), ('b', 1000), ('c', 10000), ('d', 10000)):
                if coef in curve and not _number(curve.get(coef), -lim, lim):
                    errors.append(f'curve_{i}_invalid_{coef}: {curve.get(coef)!r}')
            if curve.get('kind') == 'reciprocal' and curve.get('b', 1) == 0:
                errors.append(f'curve_{i}_reciprocal_b_zero')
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
                if pt.get('style') is not None and pt.get('style') not in _NUMBER_LINE_POINT_STYLES:
                    errors.append(f"point_{i}_invalid_style: {pt.get('style')!r}")


def _diagnose_bar_chart(visual, errors):
    if not _text(visual.get('title'), 80):
        errors.append('invalid_title')
    if not _text(visual.get('value_label'), 80):
        errors.append('invalid_value_label')
    orientation = visual.get('orientation')
    if orientation is not None and orientation not in _BAR_CHART_ORIENTATIONS:
        errors.append(f'invalid_orientation: {orientation!r}')
    legend = visual.get('legend')
    if legend is not None:
        if not isinstance(legend, list) or not (1 <= len(legend) <= 4) or not all(_text(item, 32) for item in legend):
            errors.append('invalid_legend: expected 1..4 non-empty strings')
    bars = visual.get('bars')
    if not isinstance(bars, list):
        errors.append('invalid_bars_count: expected list')
        return
    has_group = any(isinstance(b, dict) and b.get('group') is not None for b in bars)
    if has_group:
        if not (2 <= len(bars) <= 16):
            errors.append('invalid_bars_count: grouped bar chart expects 2..16')
            return
        pairs, groups = [], set()
        for i, bar in enumerate(bars):
            if (not isinstance(bar, dict)
                    or not _text(bar.get('label'), 40)
                    or not _number(bar.get('value'), 0, 100000)
                    or not _text(bar.get('group'), 32)):
                errors.append(f'invalid_bar_{i}: {bar!r}')
            else:
                g_key = bar['group'].strip().casefold()
                groups.add(g_key)
                pairs.append((bar['label'].strip().casefold(), g_key))
        if not (1 <= len(groups) <= 4):
            errors.append(f'invalid_groups_count: expected 1..4, got {len(groups)}')
        if len(set(pairs)) != len(pairs):
            errors.append('duplicate_bar_labels')
    else:
        if not (1 <= len(bars) <= 10):
            errors.append('invalid_bars_count: expected 1..10')
            return
        labels = []
        for i, bar in enumerate(bars):
            if not isinstance(bar, dict) or not _text(bar.get('label'), 40) or not _number(bar.get('value'), 0, 100000):
                errors.append(f'invalid_bar_{i}: {bar!r}')
            else:
                labels.append(bar['label'].strip().casefold())
        if len(set(labels)) != len(labels):
            errors.append('duplicate_bar_labels')


def _diagnose_cycle_diagram(visual, errors):
    if not _optional_text(visual.get('title'), 80):
        errors.append('invalid_title: must be non-empty str <= 80 chars')
    if not _optional_text(visual.get('center_label'), 40):
        errors.append('invalid_center_label: must be str <= 40 chars')
    stages = visual.get('stages')
    if not isinstance(stages, list) or not (3 <= len(stages) <= 6):
        errors.append('invalid_stages: expected 3..6 stage objects')
        return
    for i, st in enumerate(stages):
        if not isinstance(st, dict) or not _text(st.get('label'), 40):
            errors.append(f'invalid_stage_{i}: label must be 1..40 chars')
        elif not _optional_text(st.get('arrow_label'), 28):
            errors.append(f'invalid_stage_{i}: arrow_label must be <= 28 chars')


def _diagnose_circuit_diagram(visual, errors):
    if not _optional_text(visual.get('title'), 80):
        errors.append('invalid_title: must be non-empty str <= 80 chars')
    topology = visual.get('topology')
    if topology not in _CIRCUIT_TOPOLOGIES:
        errors.append(f'invalid_topology: got {topology!r} (expected series or parallel)')
        return
    if topology == 'series':
        comps = visual.get('components')
        if not isinstance(comps, list) or not (2 <= len(comps) <= 6):
            errors.append('invalid_components: expected 2..6 components for series circuit')
        else:
            for i, c in enumerate(comps):
                if not _valid_circuit_component(c):
                    errors.append(f'invalid_component_{i}: {c!r}')
    else:
        branches = visual.get('branches')
        if not isinstance(branches, list) or not (2 <= len(branches) <= 3):
            errors.append('invalid_branches: expected 2..3 branches for parallel circuit')
        else:
            for bi, b in enumerate(branches):
                if not isinstance(b, list) or not (1 <= len(b) <= 3) or not all(_valid_circuit_component(c) for c in b):
                    errors.append(f'invalid_branch_{bi}: expected 1..3 valid components')
        main_c = visual.get('main_components')
        if main_c is not None and (not isinstance(main_c, list) or len(main_c) > 3 or not all(_valid_circuit_component(c) for c in main_c)):
            errors.append('invalid_main_components: expected 0..3 valid components')


def _diagnose_force_diagram(visual, errors):
    variant = visual.get('variant')
    if variant not in _FORCE_VARIANTS:
        errors.append(f'invalid_variant: got {variant!r} (expected block_forces, lever, magnet, pressure, or spring)')
        return
    if not _valid_force_diagram(visual):
        errors.append(f'invalid_force_diagram_{variant}: check required fields and enums')


def _diagnose_solar_system_diagram(visual, errors):
    variant = visual.get('variant')
    if variant not in _SOLAR_VARIANTS:
        errors.append(f'invalid_variant: got {variant!r} (expected orbits or day_night)')
        return
    if not _valid_solar_system_diagram(visual):
        errors.append(f'invalid_solar_system_{variant}: check planets/points fields')


def _diagnose_optics_ray_diagram(visual, errors):
    variant = visual.get('variant')
    if variant not in _OPTICS_VARIANTS:
        errors.append(f'invalid_variant: got {variant!r} (expected rectilinear, pinhole_camera, shadow, eclipse, or refraction)')
        return
    if not _valid_optics_ray_diagram(visual):
        errors.append(f'invalid_optics_{variant}: check required fields and numeric ranges')


def _diagnose_food_web_pyramid(visual, errors):
    variant = visual.get('variant')
    if variant not in _FOOD_VARIANTS:
        errors.append(f'invalid_variant: got {variant!r} (expected pyramid or food_web)')
        return
    if not _valid_food_web_pyramid(visual):
        errors.append(f'invalid_food_web_pyramid_{variant}: check levels/nodes/edges')


def _diagnose_atom_bohr_diagram(visual, errors):
    variant = visual.get('variant')
    if variant not in _ATOM_VARIANTS:
        errors.append(f'invalid_variant: got {variant!r} (expected single_atom or bond_pair)')
        return
    if not _valid_atom_bohr_diagram(visual):
        errors.append(f'invalid_atom_bohr_{variant}: check nucleus_label and shells (caps 2,8,18,8; total 1..30)')


def _diagnose_labeled_diagram(visual, errors):
    template = visual.get('template')
    if not isinstance(template, str) or template not in LABELED_DIAGRAM_TEMPLATES:
        errors.append(f'invalid_template: got {template!r}')
        return
    if not _optional_text(visual.get('title'), 80):
        errors.append('invalid_title: must be non-empty str <= 80 chars')
    allowed_pins = LABELED_DIAGRAM_TEMPLATES[template]['pins']
    labels = visual.get('labels')
    if not isinstance(labels, dict) or not (1 <= len(labels) <= 8):
        errors.append('invalid_labels: expected dict with 1..8 pin entries')
        return
    for pin, val in labels.items():
        if pin not in allowed_pins:
            errors.append(f'invalid_pin_{pin}: allowed {sorted(allowed_pins)}')
        elif not _text(val, 36):
            errors.append(f'invalid_label_value_{pin}: expected 1..36 chars')
    hl = visual.get('highlight')
    if hl is not None and (not isinstance(hl, str) or hl not in labels):
        errors.append(f'invalid_highlight: {hl!r} must match a key in labels')


def _diagnose_particle_model(visual, errors):
    if not _valid_particle_model(visual):
        errors.append('invalid_particle_model: expected 1..4 panels with label and state (solid, liquid, gas)')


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
        max_cols = 30 if rows == 1 else 10
        rows_ok = _integer(rows, 1, 10)
        cols_ok = _integer(columns, 1, max_cols)
        if not rows_ok:
            errors.append(f'invalid_rows: got {rows!r} (expected int 1..10)')
        if not cols_ok:
            errors.append(f'invalid_columns: got {columns!r} (expected int 1..{max_cols})')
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
        if not isinstance(headers, list) or not (1 <= len(headers) <= 10) or not all(_cell_text(item) for item in headers):
            errors.append('invalid_headers: expected 1..10 strings')
        if not _optional_text(visual.get('title'), 80):
            errors.append('invalid_title: must be non-empty str <= 80 chars')
        if not _optional_text(visual.get('footnote'), 120):
            errors.append('invalid_footnote: must be non-empty str <= 120 chars')
        if not isinstance(rows, list) or not (1 <= len(rows) <= 12):
            errors.append('invalid_rows: expected 1..12 row lists')
        elif isinstance(headers, list) and headers:
            for i, row in enumerate(rows):
                if not isinstance(row, list) or len(row) != len(headers) or not all(_cell_text(cell) for cell in row):
                    errors.append(f'invalid_table_row_{i}')
    elif kind == 'bar_chart':
        _diagnose_bar_chart(visual, errors)
    elif kind == 'sequence':
        steps = visual.get('steps')
        if not isinstance(steps, list) or not (2 <= len(steps) <= 6):
            errors.append('invalid_steps: expected 2..6 non-empty strings')
        elif not all(_text(step, 120) for step in steps):
            errors.append('invalid_steps: each step must be a non-empty string <= 120 chars')
    elif kind == 'number_line':
        start, end, step = visual.get('start'), visual.get('end'), visual.get('step')
        points = visual.get('points')
        shading = visual.get('shading')
        if shading is not None and shading not in _NUMBER_LINE_SHADINGS:
            errors.append(f'invalid_shading: got {shading!r} (expected left, right, or between)')
        bounds_ok = _number(start, -100000, 100000) and _number(end, -100000, 100000)
        if not bounds_ok:
            errors.append(f'invalid_bounds: start={start!r}, end={end!r}')
        elif end <= start:
            errors.append(f'invalid_bounds: end={end} <= start={start}')
            bounds_ok = False
        step_ok = _number(step, 1e-4, 200000)
        if not step_ok:
            errors.append(f'invalid_step: got {step!r}')
        elif bounds_ok:
            steps_f = (end - start) / step
            n_steps = round(steps_f)
            if abs(steps_f - n_steps) > 0.05 or n_steps < 1:
                errors.append('step_does_not_divide_range')
            elif n_steps > 12:
                errors.append(f'too_many_ticks: {n_steps + 1} (max 13)')
        if not isinstance(points, list) or len(points) > 6:
            errors.append('invalid_points_list: expected list with <= 6 points')
        else:
            if shading == 'between' and len(points) < 2:
                errors.append('shading_between_requires_2_points')
            elif shading in ('left', 'right') and len(points) < 1:
                errors.append(f'shading_{shading}_requires_1_point')
            if bounds_ok:
                values, labels = [], []
                for i, pt in enumerate(points):
                    if not isinstance(pt, dict):
                        errors.append(f'invalid_number_line_point_{i}: {pt!r}')
                        continue
                    style = pt.get('style')
                    if style is not None and style not in _NUMBER_LINE_POINT_STYLES:
                        errors.append(f'invalid_number_line_point_style_{i}: {style!r}')
                    lbl = pt.get('label')
                    lbl_ok = _cell_text(lbl, 20) if (style is not None or shading is not None) else _text(lbl, 20)
                    if not lbl_ok or not _number(pt.get('value'), start - 1e-6, end + 1e-6):
                        errors.append(f'invalid_number_line_point_{i}: {pt!r}')
                    else:
                        values.append(round(float(pt['value']), 6))
                        if isinstance(lbl, str) and lbl.strip():
                            labels.append(lbl.strip().casefold())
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
    elif kind == 'cycle_diagram':
        _diagnose_cycle_diagram(visual, errors)
    elif kind == 'circuit_diagram':
        _diagnose_circuit_diagram(visual, errors)
    elif kind == 'force_diagram':
        _diagnose_force_diagram(visual, errors)
    elif kind == 'solar_system_diagram':
        _diagnose_solar_system_diagram(visual, errors)
    elif kind == 'optics_ray_diagram':
        _diagnose_optics_ray_diagram(visual, errors)
    elif kind == 'food_web_pyramid':
        _diagnose_food_web_pyramid(visual, errors)
    elif kind == 'atom_bohr_diagram':
        _diagnose_atom_bohr_diagram(visual, errors)
    elif kind == 'particle_model':
        _diagnose_particle_model(visual, errors)
    elif kind == 'labeled_diagram':
        _diagnose_labeled_diagram(visual, errors)

    if not errors:
        errors.append('failed_valid_visual_check')
    return False, errors


_MEASUREMENT_LABEL_SIGNAL_RE = re.compile(
    r'\b(?:perimeter|area|surface\s+area|volume|capacity|circumference|arc\s+length|sector|mensuration|pythagor\w*|trigonometr\w*|sine|cosine|tangent|hypotenuse|slant\s+height|altitude)\b|'
    r'\b(?:measure|measuring|measurements?|lengths?|widths?|breadths?|heights?|radi(?:us|i)|diameters?|cm|mm|km|metres?|meters?|kilometres?|square\s+units?|cubic|calculat\w*|comput\w*|find\s+the\s+value|solve\s+for|unknown\s+(?:side|angle|length|value))\b|'
    r'\b(?:angles?|degrees?|parallel|transversal|bearings?|co-?ordinates?|gradients?|slopes?|equations?|graphs?|plot(?:ting)?|venn|sets?|intersection|union|pie\s+charts?|bar\s+charts?|line\s+graphs?|histograms?|tables?|frequency|data|mean|median|mode|number\s+lines?|number\s+charts?|number\s+grids?|hundreds?\s+charts?|multiples?|place\s+value|fractions?|decimals?|percentages?|ratios?|scales?|proportions?|congruen\w*|similar\w*)\b|'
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
