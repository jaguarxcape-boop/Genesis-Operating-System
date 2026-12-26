import { LABELED_DIAGRAM_TEMPLATE_PINS } from './labeledDiagramTemplates.js';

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
const CIRCUIT_TOPOLOGIES = new Set(['series', 'parallel']);
const CIRCUIT_COMPONENT_KINDS = new Set([
  'cell', 'battery', 'bulb', 'resistor', 'switch_open', 'switch_closed',
  'diode', 'led', 'capacitor', 'inductor', 'ammeter', 'voltmeter', 'unknown',
]);
const CIRCUIT_DIRECTIONS = new Set(['forward', 'reverse']);
const FORCE_VARIANTS = new Set(['block_forces', 'lever', 'magnet', 'pressure', 'spring']);
const FORCE_DIRECTIONS = new Set(['left', 'right', 'up', 'down']);
const MAGNET_POLES = new Set(['N', 'S', '?', '']);
const MAGNET_INTERACTIONS = new Set(['attract', 'repel', 'neutral']);
const SPRING_MODES = new Set(['stretch', 'compress']);
const SOLAR_VARIANTS = new Set(['orbits', 'day_night']);
const SOLAR_SIDES = new Set(['day', 'night']);
const OPTICS_VARIANTS = new Set(['rectilinear', 'pinhole_camera', 'shadow', 'eclipse', 'refraction']);
const SHADOW_SOURCE_SIZES = new Set(['point', 'extended']);
const ECLIPSE_TYPES = new Set(['solar', 'lunar']);
const FOOD_VARIANTS = new Set(['pyramid', 'food_web']);
const ATOM_VARIANTS = new Set(['single_atom', 'bond_pair']);
const BOND_TYPES = new Set(['ionic', 'covalent']);
const MATTER_STATES = new Set(['solid', 'liquid', 'gas']);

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

function isValidCycleDiagram(visual) {
  if (!optionalText(visual.title, 80) || !optionalText(visual.center_label, 40)) return false;
  const { stages } = visual;
  if (!Array.isArray(stages) || stages.length < 3 || stages.length > 6) return false;
  return stages.every((s) => isPlainObject(s) && text(s.label, 40) && optionalText(s.arrow_label, 28));
}

function isValidCircuitComponent(comp) {
  if (!isPlainObject(comp) || !CIRCUIT_COMPONENT_KINDS.has(comp.kind)) return false;
  if (!optionalText(comp.label, 24)) return false;
  if (comp.direction != null && !CIRCUIT_DIRECTIONS.has(comp.direction)) return false;
  return true;
}

function isValidCircuitDiagram(visual) {
  if (!optionalText(visual.title, 80) || !optionalText(visual.voltage, 20)) return false;
  if (visual.show_current_arrow != null && typeof visual.show_current_arrow !== 'boolean') return false;
  if (!CIRCUIT_TOPOLOGIES.has(visual.topology)) return false;
  if (visual.topology === 'series') {
    return Array.isArray(visual.components) && visual.components.length >= 2 && visual.components.length <= 6
      && visual.components.every(isValidCircuitComponent);
  }
  if (!Array.isArray(visual.branches) || visual.branches.length < 2 || visual.branches.length > 3) return false;
  if (!visual.branches.every((b) => Array.isArray(b) && b.length >= 1 && b.length <= 3 && b.every(isValidCircuitComponent))) return false;
  if (visual.main_components != null && (!Array.isArray(visual.main_components) || visual.main_components.length > 3 || !visual.main_components.every(isValidCircuitComponent))) {
    return false;
  }
  return true;
}

function isValidForceDiagram(visual) {
  if (!optionalText(visual.title, 80) || !FORCE_VARIANTS.has(visual.variant)) return false;
  if (visual.variant === 'block_forces') {
    if (!optionalText(visual.object_label, 28) || !optionalText(visual.surface_label, 32)) return false;
    if (!Array.isArray(visual.forces) || visual.forces.length < 1 || visual.forces.length > 4) return false;
    return visual.forces.every((f) => isPlainObject(f) && FORCE_DIRECTIONS.has(f.direction) && text(f.label, 32)
      && (f.magnitude == null || number(f.magnitude, 0.01, 100000)));
  }
  if (visual.variant === 'lever') {
    return (visual.lever_class === 1 || visual.lever_class === 2 || visual.lever_class === 3)
      && optionalText(visual.fulcrum_label, 20) && text(visual.load_label, 28) && text(visual.effort_label, 28)
      && optionalText(visual.load_arm, 16) && optionalText(visual.effort_arm, 16);
  }
  if (visual.variant === 'magnet') {
    const { left_poles: lp, right_poles: rp, interaction = 'neutral' } = visual;
    if (interaction != null && !MAGNET_INTERACTIONS.has(interaction)) return false;
    return Array.isArray(lp) && lp.length === 2 && lp.every((p) => typeof p === 'string' && MAGNET_POLES.has(p))
      && Array.isArray(rp) && rp.length === 2 && rp.every((p) => typeof p === 'string' && MAGNET_POLES.has(p));
  }
  if (visual.variant === 'pressure') {
    if (!Array.isArray(visual.blocks) || visual.blocks.length < 1 || visual.blocks.length > 2) return false;
    return visual.blocks.every((b) => isPlainObject(b) && text(b.label, 24) && text(b.force, 20) && text(b.area, 20)
      && (b.width_ratio == null || number(b.width_ratio, 0.25, 1.0)));
  }
  if (visual.variant === 'spring') {
    return SPRING_MODES.has(visual.mode) && optionalText(visual.object_label, 28) && optionalText(visual.force_label, 28);
  }
  return false;
}

function isValidSolarSystemDiagram(visual) {
  if (!optionalText(visual.title, 80) || !SOLAR_VARIANTS.has(visual.variant)) return false;
  if (visual.variant === 'orbits') {
    if (!optionalText(visual.sun_label, 20)) return false;
    if (!Array.isArray(visual.planets) || visual.planets.length < 2 || visual.planets.length > 8) return false;
    return visual.planets.every((p) => isPlainObject(p) && text(p.name, 24)
      && (p.orbit == null || integer(p.orbit, 1, 8))
      && (p.highlight == null || typeof p.highlight === 'boolean')
      && (p.ring == null || typeof p.ring === 'boolean')
      && (p.moon == null || typeof p.moon === 'boolean'));
  }
  if (!optionalText(visual.sun_label, 20) || !optionalText(visual.earth_label, 20)) return false;
  if (visual.points != null) {
    if (!Array.isArray(visual.points) || visual.points.length > 4) return false;
    return visual.points.every((pt) => isPlainObject(pt) && text(pt.label, 16) && SOLAR_SIDES.has(pt.side));
  }
  return true;
}

function isValidOpticsRayDiagram(visual) {
  if (!optionalText(visual.title, 80) || !OPTICS_VARIANTS.has(visual.variant)) return false;
  if (visual.variant === 'rectilinear') {
    if (visual.aligned != null && typeof visual.aligned !== 'boolean') return false;
    if (visual.cards != null && !integer(visual.cards, 2, 4)) return false;
    if (!optionalText(visual.source_label, 24) || !optionalText(visual.eye_label, 24)) return false;
    if (visual.card_labels != null) {
      if (!Array.isArray(visual.card_labels) || visual.card_labels.length < 2 || visual.card_labels.length > 4
        || !visual.card_labels.every((c) => text(c, 16))) return false;
    }
    return true;
  }
  if (visual.variant === 'pinhole_camera') {
    return ['object_label', 'image_label', 'pinhole_label', 'screen_label'].every((k) => optionalText(visual[k], 24));
  }
  if (visual.variant === 'shadow') {
    if (visual.source_size != null && !SHADOW_SOURCE_SIZES.has(visual.source_size)) return false;
    return ['source_label', 'object_label', 'umbra_label', 'penumbra_label'].every((k) => optionalText(visual[k], 24));
  }
  if (visual.variant === 'eclipse') {
    return ECLIPSE_TYPES.has(visual.eclipse_type)
      && optionalText(visual.sun_label, 20) && optionalText(visual.middle_label, 20)
      && optionalText(visual.far_label, 20) && optionalText(visual.shadow_label, 24);
  }
  return text(visual.medium_1, 24) && text(visual.medium_2, 24)
    && number(visual.angle_i, 10, 80) && number(visual.angle_r, 10, 80)
    && optionalText(visual.angle_i_label, 16) && optionalText(visual.angle_r_label, 16)
    && optionalText(visual.normal_label, 20);
}

function isValidFoodWebPyramid(visual) {
  if (!optionalText(visual.title, 80) || !FOOD_VARIANTS.has(visual.variant)) return false;
  if (visual.variant === 'pyramid') {
    return Array.isArray(visual.levels) && visual.levels.length >= 3 && visual.levels.length <= 5
      && visual.levels.every((l) => isPlainObject(l) && text(l.organism, 36) && optionalText(l.role, 28) && optionalText(l.value, 24));
  }
  const { nodes, edges } = visual;
  if (!Array.isArray(nodes) || nodes.length < 3 || nodes.length > 8) return false;
  const ids = new Set();
  for (const n of nodes) {
    if (!isPlainObject(n) || !text(n.id, 24) || !text(n.label, 28) || !integer(n.level, 0, 3)) return false;
    if (ids.has(n.id)) return false;
    ids.add(n.id);
  }
  if (!Array.isArray(edges) || edges.length < 2 || edges.length > 12) return false;
  return edges.every((e) => Array.isArray(e) && e.length === 2 && ids.has(e[0]) && ids.has(e[1]) && e[0] !== e[1]);
}

function isValidShells(shells) {
  if (!Array.isArray(shells) || shells.length < 1 || shells.length > 4) return false;
  const caps = [2, 8, 18, 8];
  if (!shells.every((s) => Number.isInteger(s))) return false;
  if (shells[0] < 1) return false;
  let total = 0;
  for (let i = 0; i < shells.length; i += 1) {
    if (shells[i] < 0 || shells[i] > caps[i]) return false;
    total += shells[i];
  }
  return total >= 1 && total <= 30 && shells[shells.length - 1] >= 1;
}

function isValidAtomBohrDiagram(visual) {
  if (!optionalText(visual.title, 80) || !ATOM_VARIANTS.has(visual.variant)) return false;
  if (visual.variant === 'single_atom') {
    if (visual.show_legend != null && typeof visual.show_legend !== 'boolean') return false;
    return text(visual.nucleus_label, 24) && isValidShells(visual.shells) && optionalText(visual.charge, 8);
  }
  if (!BOND_TYPES.has(visual.bond_type) || !Array.isArray(visual.atoms) || visual.atoms.length !== 2) return false;
  if (!visual.atoms.every((a) => isPlainObject(a) && text(a.nucleus_label, 20) && isValidShells(a.shells))) return false;
  if (visual.transfer_count != null && !integer(visual.transfer_count, 1, 3)) return false;
  if (visual.shared_pairs != null && !integer(visual.shared_pairs, 1, 3)) return false;
  return true;
}

function isValidParticleModel(visual) {
  if (!optionalText(visual.title, 80)) return false;
  return Array.isArray(visual.panels) && visual.panels.length >= 1 && visual.panels.length <= 4
    && visual.panels.every((p) => isPlainObject(p) && text(p.label, 28) && MATTER_STATES.has(p.state)
      && (p.show_motion_arrows == null || typeof p.show_motion_arrows === 'boolean'));
}

function isValidLabeledDiagram(visual) {
  const { template, title, labels, highlight } = visual;
  if (typeof template !== 'string' || !Object.prototype.hasOwnProperty.call(LABELED_DIAGRAM_TEMPLATE_PINS, template)) {
    return false;
  }
  if (!optionalText(title, 80)) return false;
  if (!isPlainObject(labels)) return false;
  const entries = Object.entries(labels);
  if (entries.length < 1 || entries.length > 8) return false;
  const allowedPins = new Set(LABELED_DIAGRAM_TEMPLATE_PINS[template]);
  for (const [pin, val] of entries) {
    if (!allowedPins.has(pin) || !text(val, 36)) return false;
  }
  if (highlight != null && (typeof highlight !== 'string' || !Object.prototype.hasOwnProperty.call(labels, highlight))) {
    return false;
  }
  return true;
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
  if (visual.type === 'cycle_diagram') return isValidCycleDiagram(visual);
  if (visual.type === 'circuit_diagram') return isValidCircuitDiagram(visual);
  if (visual.type === 'force_diagram') return isValidForceDiagram(visual);
  if (visual.type === 'solar_system_diagram') return isValidSolarSystemDiagram(visual);
  if (visual.type === 'optics_ray_diagram') return isValidOpticsRayDiagram(visual);
  if (visual.type === 'food_web_pyramid') return isValidFoodWebPyramid(visual);
  if (visual.type === 'atom_bohr_diagram') return isValidAtomBohrDiagram(visual);
  if (visual.type === 'particle_model') return isValidParticleModel(visual);
  if (visual.type === 'labeled_diagram') return isValidLabeledDiagram(visual);
  return false;
}

export function questionVisualUnavailable(question) {
  return question.visual != null
    ? !isValidQuestionVisual(question.visual)
    : visualReference.test(question.question_text);
}
