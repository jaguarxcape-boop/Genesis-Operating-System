const visualReference = /\b(?:the\s+)?(?:figure|diagram|shape|image|picture|chart|graph|table|map|illustration|number line|venn diagram|triangle|cylinder|cone|cuboid|prism|circle|sector)\s+(?:below|above|shown|provided|illustrated)\b|\b(?:following|shown|given)\s+(?:figure|diagram|shape|image|picture|chart|graph|table|map|illustration|number line|venn diagram|triangle|cylinder|cone|cuboid|prism|circle|sector)\b|\b(?:look at|refer to|study|using|use)\s+the\s+(?:figure|diagram|shape|image|picture|chart|graph|table|map|illustration|number line|venn diagram|triangle|cylinder|cone|cuboid|prism|circle|sector)\b/i;

const text = (value, max = 80) => typeof value === 'string' && value.trim().length > 0
  && value.length <= max && !Array.from(value).some((char) => char.charCodeAt(0) < 32);
const cellText = (value, max = 80) => typeof value === 'string'
  && value.length <= max && !Array.from(value).some((char) => char.charCodeAt(0) < 32);
const optionalText = (value, max = 80) => value == null || text(value, max);
const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const number = (value, min, max) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const isPlainObject = (val) => Boolean(val) && typeof val === 'object' && !Array.isArray(val);

const VENN_2_REGIONS = new Set(['a_only', 'ab', 'b_only', 'outside']);
const VENN_3_REGIONS = new Set(['a_only', 'b_only', 'c_only', 'ab', 'ac', 'bc', 'abc', 'outside']);
const TRIANGLE_VARIANTS = new Set(['right', 'isosceles', 'equilateral', 'scalene']);
const TRIANGLE_VERTICES = new Set(['A', 'B', 'C']);
const TRIANGLE_SIDES = new Set(['AB', 'BC', 'AC']);
const MENSURATION_SHAPES = new Set([
  'rectangle', 'square', 'parallelogram', 'trapezium', 'circle', 'sector',
  'cube', 'cuboid', 'cylinder', 'cone', 'triangular_prism', 'sphere',
]);
const ANGLE_VARIANTS = new Set(['straight_line', 'around_point', 'parallel_transversal', 'intersecting']);
const FUNCTION_X_UNITS = new Set(['degrees', 'radians', 'number']);
const FUNCTION_CURVE_KINDS = new Set(['sin', 'cos', 'tan', 'quadratic', 'linear', 'cubic', 'reciprocal', 'exp']);
const SHADED_GRID_MODES = new Set(['grid', 'fraction_bars']);
const NUMBER_LINE_SHADINGS = new Set(['left', 'right', 'between']);
const NUMBER_LINE_POINT_STYLES = new Set(['open', 'closed']);
const INEQ_OPS = new Set(['<=', '<', '>=', '>']);
const BAR_CHART_ORIENTATIONS = new Set(['vertical', 'horizontal']);

function isValidVennDiagram(visual) {
  const { sets, labels, regions, shaded } = visual;
  if ((sets !== 2 && sets !== 3) || !Array.isArray(labels) || labels.length !== sets) return false;
  if (!labels.every((label) => text(label, 24))) return false;
  if (!optionalText(visual.universal_label, 16) || !optionalText(visual.title, 80)) return false;
  if (!isPlainObject(regions) || Object.keys(regions).length === 0) return false;
  const allowed = sets === 2 ? VENN_2_REGIONS : VENN_3_REGIONS;
  for (const [key, val] of Object.entries(regions)) {
    if (!allowed.has(key)) return false;
    if (typeof val === 'number') {
      if (!integer(val, 0, 100000)) return false;
    } else if (!text(val, 24)) {
      return false;
    }
  }
  if (shaded != null && (!Array.isArray(shaded) || !shaded.every((item) => allowed.has(item)))) return false;
  return true;
}

function isValidInequality(ineq) {
  return isPlainObject(ineq)
    && number(ineq.a, -1000, 1000) && number(ineq.b, -1000, 1000)
    && (ineq.a !== 0 || ineq.b !== 0)
    && INEQ_OPS.has(ineq.op)
    && number(ineq.c, -1000000, 1000000);
}

function isValidCoordinateGraph(visual) {
  const { x_min: xMin, x_max: xMax, y_min: yMin, y_max: yMax, step = 1 } = visual;
  if (!integer(xMin, -100000, 100000) || !integer(xMax, -100000, 100000) || !integer(yMin, -100000, 100000) || !integer(yMax, -100000, 100000)
    || xMin >= xMax || yMin >= yMax || !number(step, 0.25, 25000)) {
    return false;
  }
  if (!optionalText(visual.title, 80) || !optionalText(visual.x_label, 36) || !optionalText(visual.y_label, 36)) return false;
  const points = visual.points ?? [];
  const lines = visual.lines ?? [];
  const inequalities = visual.inequalities;
  const shadedPolygon = visual.shaded_polygon;
  if (!Array.isArray(points) || points.length > 20 || !Array.isArray(lines) || lines.length > 4) return false;
  if (inequalities != null && (!Array.isArray(inequalities) || inequalities.length < 1 || inequalities.length > 5 || !inequalities.every(isValidInequality))) {
    return false;
  }
  if (shadedPolygon != null && (!Array.isArray(shadedPolygon) || shadedPolygon.length < 3 || shadedPolygon.length > 8
    || !shadedPolygon.every((p) => isPlainObject(p) && number(p.x, xMin, xMax) && number(p.y, yMin, yMax)))) {
    return false;
  }
  if (points.length === 0 && lines.length === 0 && !inequalities && !shadedPolygon) return false;
  for (const pt of points) {
    if (!isPlainObject(pt) || !number(pt.x, xMin, xMax) || !number(pt.y, yMin, yMax) || !optionalText(pt.label, 20)) {
      return false;
    }
  }
  for (const line of lines) {
    if (!isPlainObject(line) || !number(line.x1, xMin, xMax) || !number(line.y1, yMin, yMax)
      || !number(line.x2, xMin, xMax) || !number(line.y2, yMin, yMax)
      || (line.x1 === line.x2 && line.y1 === line.y2) || !optionalText(line.label, 24)) {
      return false;
    }
    if (line.dashed != null && typeof line.dashed !== 'boolean') return false;
  }
  if (visual.show_slope_triangle != null && typeof visual.show_slope_triangle !== 'boolean') return false;
  return true;
}

function isValidTriangleSubspec(spec, isSecond = false) {
  if (!isPlainObject(spec)) return false;
  if (isSecond) {
    if (spec.variant != null && !TRIANGLE_VARIANTS.has(spec.variant)) return false;
    if (spec.scale != null && !number(spec.scale, 0.45, 2.0)) return false;
  } else if (!TRIANGLE_VARIANTS.has(spec.variant)) {
    return false;
  }
  if (spec.right_angle_at != null && !TRIANGLE_VERTICES.has(spec.right_angle_at)) return false;
  if (spec.show_vertices != null && typeof spec.show_vertices !== 'boolean') return false;
  for (const [key, allowed] of [['vertices', TRIANGLE_VERTICES], ['angles', TRIANGLE_VERTICES], ['sides', TRIANGLE_SIDES]]) {
    const mapping = spec[key];
    if (mapping != null) {
      if (!isPlainObject(mapping)) return false;
      for (const [k, v] of Object.entries(mapping)) {
        if (!allowed.has(k) || !text(v, 24)) return false;
      }
    }
  }
  if (!optionalText(spec.height_label, 24)) return false;
  return true;
}

function isValidTriangleDiagram(visual) {
  if (!isValidTriangleSubspec(visual, false)) return false;
  if (visual.second_triangle != null && !isValidTriangleSubspec(visual.second_triangle, true)) {
    return false;
  }
  return true;
}

function isValidMensurationShape(visual) {
  if (!MENSURATION_SHAPES.has(visual.shape)) return false;
  const dims = visual.dimensions == null ? {} : visual.dimensions;
  if (!isPlainObject(dims)) return false;
  const entries = Object.entries(dims);
  if (entries.length > 6) return false;
  if (!entries.every(([k, v]) => text(k, 24) && text(v, 24))) return false;
  if (visual.shaded != null && typeof visual.shaded !== 'boolean') return false;
  return true;
}

const ANGLE_VARIANT_MAX = {
  straight_line: 3,
  around_point: 5,
  intersecting: 4,
  parallel_transversal: 4,
};

function isValidAngleDiagram(visual) {
  const maxAngles = ANGLE_VARIANT_MAX[visual.variant] ?? 8;
  return ANGLE_VARIANTS.has(visual.variant) && Array.isArray(visual.angles)
    && visual.angles.length >= 2 && visual.angles.length <= maxAngles
    && visual.angles.every((angle) => text(angle, 24));
}

function isValidPieChart(visual) {
  const { title, slices } = visual;
  if (!text(title, 80) || !Array.isArray(slices) || slices.length < 2 || slices.length > 8) return false;
  if (!slices.every((s) => isPlainObject(s) && text(s.label, 32) && number(s.value, 0.0001, 1000000) && optionalText(s.display, 20))) {
    return false;
  }
  return new Set(slices.map((s) => s.label.trim().toLowerCase())).size === slices.length;
}

function isValidLineGraph(visual) {
  const { title, x_label: xLabel, y_label: yLabel, points } = visual;
  if (!text(title, 80) || !text(xLabel, 40) || !text(yLabel, 40) || !Array.isArray(points) || points.length < 2 || points.length > 12) {
    return false;
  }
  return points.every((pt) => isPlainObject(pt)
    && (typeof pt.x === 'number' ? Number.isFinite(pt.x) && text(String(pt.x), 20) : text(pt.x, 20))
    && number(pt.y, -100000, 100000));
}

function isValidFunctionGraph(visual) {
  const xUnit = visual.x_unit ?? 'number';
  if (!FUNCTION_X_UNITS.has(xUnit)) return false;
  const xLimit = xUnit === 'degrees' ? 720 : 1000;
  const { x_min: xMin, x_max: xMax, x_step: xStep, y_min: yMin, y_max: yMax, y_step: yStep } = visual;
  if (!number(xMin, -xLimit, xLimit) || !number(xMax, -xLimit, xLimit) || xMin >= xMax
    || !number(xStep, 0.0001, xLimit * 2) || (xMax - xMin) / xStep > 16.01) {
    return false;
  }
  if (!number(yMin, -10000, 10000) || !number(yMax, -10000, 10000) || yMin >= yMax
    || !number(yStep, 0.0001, 20000) || (yMax - yMin) / yStep > 12.01) {
    return false;
  }
  if (!optionalText(visual.title, 80) || !optionalText(visual.x_label, 24) || !optionalText(visual.y_label, 24)) {
    return false;
  }
  if (visual.show_asymptotes != null && typeof visual.show_asymptotes !== 'boolean') return false;
  if (!Array.isArray(visual.curves) || visual.curves.length < 1 || visual.curves.length > 3) return false;
  for (const curve of visual.curves) {
    if (!isPlainObject(curve) || !FUNCTION_CURVE_KINDS.has(curve.kind)) return false;
    if (!number(curve.a ?? 1, -1000, 1000) || !number(curve.b ?? 1, -1000, 1000)
      || !number(curve.c ?? 0, -10000, 10000) || !number(curve.d ?? 0, -10000, 10000)) {
      return false;
    }
    if (curve.kind === 'reciprocal' && (curve.b ?? 1) === 0) return false;
    if (!optionalText(curve.label, 32)) return false;
    if (curve.dashed != null && typeof curve.dashed !== 'boolean') return false;
  }
  if (visual.asymptotes != null) {
    if (!Array.isArray(visual.asymptotes) || visual.asymptotes.length > 8) return false;
    if (!visual.asymptotes.every((val) => number(val, xMin, xMax))) return false;
  }
  if (visual.points != null) {
    if (!Array.isArray(visual.points) || visual.points.length > 8) return false;
    for (const pt of visual.points) {
      if (!isPlainObject(pt) || !number(pt.x, xMin, xMax) || !number(pt.y, yMin, yMax)
        || !optionalText(pt.label, 24)) {
        return false;
      }
      if (pt.style != null && !NUMBER_LINE_POINT_STYLES.has(pt.style)) return false;
    }
  }
  return true;
}

function isValidBarChart(visual) {
  if (!text(visual.title, 80) || !text(visual.value_label, 80)) return false;
  if (visual.orientation != null && !BAR_CHART_ORIENTATIONS.has(visual.orientation)) return false;
  if (visual.legend != null) {
    if (!Array.isArray(visual.legend) || visual.legend.length < 1 || visual.legend.length > 4
      || !visual.legend.every((item) => text(item, 32))) {
      return false;
    }
  }
  if (!Array.isArray(visual.bars)) return false;
  const hasGroup = visual.bars.some((bar) => isPlainObject(bar) && bar.group != null);
  if (hasGroup) {
    if (visual.bars.length < 2 || visual.bars.length > 16) return false;
    const seenPairs = new Set();
    const groups = new Set();
    for (const bar of visual.bars) {
      if (!isPlainObject(bar) || !text(bar.label, 40) || !number(bar.value, 0, 100000) || !text(bar.group, 32)) {
        return false;
      }
      const gKey = bar.group.trim().toLowerCase();
      const lKey = bar.label.trim().toLowerCase();
      groups.add(gKey);
      seenPairs.add(`${lKey}\0${gKey}`);
    }
    return groups.size >= 1 && groups.size <= 4 && seenPairs.size === visual.bars.length;
  }
  if (visual.bars.length < 1 || visual.bars.length > 10) return false;
  return visual.bars.every((bar) => isPlainObject(bar) && text(bar.label, 40) && number(bar.value, 0, 100000))
    && new Set(visual.bars.map((bar) => bar.label.trim().toLowerCase())).size === visual.bars.length;
}

export function isValidQuestionVisual(visual) {
  if (!isPlainObject(visual) || visual.version !== 1) return false;
  if (visual.type === 'shaded_grid') {
    const maxCols = visual.rows === 1 ? 30 : 10;
    if (!integer(visual.rows, 1, 10) || !integer(visual.columns, 1, maxCols)) return false;
    if (visual.mode != null && !SHADED_GRID_MODES.has(visual.mode)) return false;
    if (visual.shaded_per_row != null) {
      if (!Array.isArray(visual.shaded_per_row) || visual.shaded_per_row.length !== visual.rows) return false;
      if (!visual.shaded_per_row.every((v) => integer(v, 0, visual.columns))) return false;
      const sum = visual.shaded_per_row.reduce((acc, v) => acc + v, 0);
      if (visual.shaded != null && (!Number.isInteger(visual.shaded) || visual.shaded !== sum)) return false;
      return true;
    }
    return integer(visual.shaded, 0, visual.rows * visual.columns);
  }
  if (visual.type === 'table') {
    return Array.isArray(visual.headers) && visual.headers.length >= 1 && visual.headers.length <= 10
      && visual.headers.every((h) => cellText(h))
      && optionalText(visual.title, 80)
      && optionalText(visual.footnote, 120)
      && Array.isArray(visual.rows) && visual.rows.length >= 1
      && visual.rows.length <= 12 && visual.rows.every((row) => Array.isArray(row)
        && row.length === visual.headers.length && row.every((cell) => cellText(cell)));
  }
  if (visual.type === 'bar_chart') {
    return isValidBarChart(visual);
  }
  if (visual.type === 'number_line') {
    const { start, end, step, points, shading } = visual;
    if (shading != null && !NUMBER_LINE_SHADINGS.has(shading)) return false;
    if (!number(start, -100000, 100000) || !number(end, -100000, 100000) || end <= start
      || !number(step, 1e-4, 200000)) {
      return false;
    }
    const stepsF = (end - start) / step;
    const nSteps = Math.round(stepsF);
    if (nSteps < 1 || nSteps > 12 || Math.abs(stepsF - nSteps) > 0.05) return false;
    if (!Array.isArray(points) || points.length > 6) return false;
    if (shading === 'between' && points.length < 2) return false;
    if ((shading === 'left' || shading === 'right') && points.length < 1) return false;
    const nonEmptyLabels = [];
    for (const point of points) {
      if (!point || typeof point !== 'object') return false;
      if (point.style != null && !NUMBER_LINE_POINT_STYLES.has(point.style)) return false;
      const lblOk = (point.style != null || shading != null) ? cellText(point.label, 20) : text(point.label, 20);
      if (!lblOk || !number(point.value, start - 1e-6, end + 1e-6)) return false;
      if (typeof point.label === 'string' && point.label.trim().length > 0) {
        nonEmptyLabels.push(point.label.trim().toLowerCase());
      }
    }
    return new Set(points.map((point) => Math.round(point.value * 1e6))).size === points.length
      && new Set(nonEmptyLabels).size === nonEmptyLabels.length;
  }
  if (visual.type === 'sequence') {
    return Array.isArray(visual.steps) && visual.steps.length >= 2 && visual.steps.length <= 6
      && visual.steps.every((step) => text(step, 120));
  }
  if (visual.type === 'venn_diagram') return isValidVennDiagram(visual);
  if (visual.type === 'coordinate_graph') return isValidCoordinateGraph(visual);
  if (visual.type === 'triangle_diagram') return isValidTriangleDiagram(visual);
  if (visual.type === 'mensuration_shape') return isValidMensurationShape(visual);
  if (visual.type === 'angle_diagram') return isValidAngleDiagram(visual);
  if (visual.type === 'pie_chart') return isValidPieChart(visual);
  if (visual.type === 'line_graph') return isValidLineGraph(visual);
  if (visual.type === 'function_graph') return isValidFunctionGraph(visual);
  return false;
}

export function questionVisualUnavailable(question) {
  return question.visual != null
    ? !isValidQuestionVisual(question.visual)
    : visualReference.test(question.question_text);
}
