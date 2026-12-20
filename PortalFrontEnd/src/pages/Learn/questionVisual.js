const visualReference = /\b(?:the\s+)?(?:figure|diagram|shape|image|picture|chart|graph|table|map|illustration|number line|venn diagram|triangle|cylinder|cone|cuboid|prism|circle|sector)\s+(?:below|above|shown|provided|illustrated)\b|\b(?:following|shown|given)\s+(?:figure|diagram|shape|image|picture|chart|graph|table|map|illustration|number line|venn diagram|triangle|cylinder|cone|cuboid|prism|circle|sector)\b|\b(?:look at|refer to|study|using|use)\s+the\s+(?:figure|diagram|shape|image|picture|chart|graph|table|map|illustration|number line|venn diagram|triangle|cylinder|cone|cuboid|prism|circle|sector)\b/i;

const text = (value, max = 80) => typeof value === 'string' && value.trim().length > 0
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

function isValidCoordinateGraph(visual) {
  const { x_min: xMin, x_max: xMax, y_min: yMin, y_max: yMax, step = 1 } = visual;
  if (!integer(xMin, -20, 20) || !integer(xMax, -20, 20) || !integer(yMin, -20, 20) || !integer(yMax, -20, 20)
    || xMin >= xMax || yMin >= yMax || (xMax - xMin) > 20 || (yMax - yMin) > 20 || !integer(step, 1, 5)) {
    return false;
  }
  if (!optionalText(visual.title, 80)) return false;
  const points = visual.points ?? [];
  const lines = visual.lines ?? [];
  if (!Array.isArray(points) || points.length > 8 || !Array.isArray(lines) || lines.length > 4) return false;
  if (points.length === 0 && lines.length === 0) return false;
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

function isValidTriangleDiagram(visual) {
  if (!TRIANGLE_VARIANTS.has(visual.variant)) return false;
  if (visual.right_angle_at != null && !TRIANGLE_VERTICES.has(visual.right_angle_at)) return false;
  for (const [key, allowed] of [['vertices', TRIANGLE_VERTICES], ['angles', TRIANGLE_VERTICES], ['sides', TRIANGLE_SIDES]]) {
    const mapping = visual[key];
    if (mapping != null) {
      if (!isPlainObject(mapping)) return false;
      for (const [k, v] of Object.entries(mapping)) {
        if (!allowed.has(k) || !text(v, 24)) return false;
      }
    }
  }
  if (!optionalText(visual.height_label, 24)) return false;
  return Boolean(visual.sides || visual.angles);
}

function isValidMensurationShape(visual) {
  if (!MENSURATION_SHAPES.has(visual.shape) || !isPlainObject(visual.dimensions)) return false;
  const entries = Object.entries(visual.dimensions);
  if (entries.length < 1 || entries.length > 6) return false;
  if (!entries.every(([k, v]) => text(k, 24) && text(v, 24))) return false;
  if (visual.shaded != null && typeof visual.shaded !== 'boolean') return false;
  return true;
}

function isValidAngleDiagram(visual) {
  return ANGLE_VARIANTS.has(visual.variant) && Array.isArray(visual.angles)
    && visual.angles.length >= 2 && visual.angles.length <= 8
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
  if (!text(title, 80) || !text(xLabel, 40) || !text(yLabel, 40) || !Array.isArray(points) || points.length < 2 || points.length > 10) {
    return false;
  }
  return points.every((pt) => isPlainObject(pt)
    && (typeof pt.x === 'number' ? Number.isFinite(pt.x) && text(String(pt.x), 20) : text(pt.x, 20))
    && number(pt.y, -100000, 100000));
}

export function isValidQuestionVisual(visual) {
  if (!isPlainObject(visual) || visual.version !== 1) return false;
  if (visual.type === 'shaded_grid') {
    return integer(visual.rows, 1, 8) && integer(visual.columns, 1, 8)
      && integer(visual.shaded, 0, visual.rows * visual.columns);
  }
  if (visual.type === 'table') {
    return Array.isArray(visual.headers) && visual.headers.length >= 1 && visual.headers.length <= 5
      && visual.headers.every((h) => text(h)) && Array.isArray(visual.rows) && visual.rows.length >= 1
      && visual.rows.length <= 8 && visual.rows.every((row) => Array.isArray(row)
        && row.length === visual.headers.length && row.every((cell) => text(cell)));
  }
  if (visual.type === 'bar_chart') {
    return text(visual.title) && text(visual.value_label) && Array.isArray(visual.bars)
      && visual.bars.length >= 1 && visual.bars.length <= 8
      && visual.bars.every((bar) => bar && text(bar.label) && integer(bar.value, 0, 1000))
      && new Set(visual.bars.map((bar) => bar.label.trim().toLowerCase())).size === visual.bars.length;
  }
  if (visual.type === 'number_line') {
    const { start, end, step, points } = visual;
    return integer(start, -1000, 1000) && integer(end, -1000, 1000) && end > start
      && integer(step, 1, 2000) && (end - start) % step === 0 && (end - start) / step <= 10
      && Array.isArray(points) && points.length <= 6
      && points.every((point) => point && text(point.label, 16)
        && integer(point.value, start, end) && (point.value - start) % step === 0)
      && new Set(points.map((point) => point.value)).size === points.length
      && new Set(points.map((point) => point.label.trim().toLowerCase())).size === points.length;
  }
  if (visual.type === 'sequence') {
    return Array.isArray(visual.steps) && visual.steps.length >= 2 && visual.steps.length <= 6
      && visual.steps.every((step) => text(step));
  }
  if (visual.type === 'venn_diagram') return isValidVennDiagram(visual);
  if (visual.type === 'coordinate_graph') return isValidCoordinateGraph(visual);
  if (visual.type === 'triangle_diagram') return isValidTriangleDiagram(visual);
  if (visual.type === 'mensuration_shape') return isValidMensurationShape(visual);
  if (visual.type === 'angle_diagram') return isValidAngleDiagram(visual);
  if (visual.type === 'pie_chart') return isValidPieChart(visual);
  if (visual.type === 'line_graph') return isValidLineGraph(visual);
  return false;
}

export function questionVisualUnavailable(question) {
  return question.visual != null
    ? !isValidQuestionVisual(question.visual)
    : visualReference.test(question.question_text);
}
