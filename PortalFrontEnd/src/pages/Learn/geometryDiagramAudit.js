/**
 * Teacher-audited classification of Mathematics Geometry & Measurement indicators
 * (Basic 1-6, JHS 1-3, SHS 1-3 Mathematics and Additional Mathematics) that do NOT
 * typically need a diagram when setting questions.
 *
 * Key format:
 *   `${level}::${subject}::${standardCode}::${indicatorCode}`
 * For Basic 1-JHS 3 indicators whose indicator codes are unique within (level, subject),
 * a secondary lookup by `${level}::${subject}::${indicatorCode}` is also supported.
 */

export const NO_DIAGRAM_NEEDED_MAP = Object.freeze({
  // Basic 1 — Mathematics (1 of 4)
  'Basic 1::Mathematics::B1.3.3.1::B1.3.3.1.1':
    'Comparative size/mass words (smaller, longer, heavier) using everyday objects; tested in text.',

  // Basic 2 — Mathematics (6 of 9)
  'Basic 2::Mathematics::B2.3.2.1::B2.3.2.1.1':
    'Conservation of length regardless of orientation/placement; conceptual word scenario.',
  'Basic 2::Mathematics::B2.3.3.1::B2.3.3.1.1':
    'Measuring with non-standard units (hand spans, cups, footsteps); conceptual text.',
  'Basic 2::Mathematics::B2.3.3.1::B2.3.3.1.2':
    'Comparing three or more everyday items; word problem.',
  'Basic 2::Mathematics::B2.3.3.2::B2.3.3.2.1':
    'Why standard units of length are needed; conceptual text.',
  'Basic 2::Mathematics::B2.3.3.3::B2.3.3.3.1':
    'Reading calendar facts (days in a week, months in a year); text/arithmetic.',
  'Basic 2::Mathematics::B2.3.3.3::B2.3.3.3.2':
    'Arbitrary units and hours for event duration; text/word problem.',

  // Basic 3 — Mathematics (8 of 13)
  'Basic 3::Mathematics::B3.3.3.1::B3.3.3.1.1':
    'Unit conversion between metres and centimetres (1 m = 100 cm); numerical.',
  'Basic 3::Mathematics::B3.3.3.1::B3.3.3.1.2':
    'Selecting everyday referents for metre and centimetre; conceptual text.',
  'Basic 3::Mathematics::B3.3.3.1::B3.3.3.1.3':
    'Choosing referents and ruler/tape to estimate & verify lengths; practical/text.',
  'Basic 3::Mathematics::B3.3.3.2::B3.3.3.2.1':
    'Unit conversions (kg/g and L/mL); pure arithmetic.',
  'Basic 3::Mathematics::B3.3.3.2::B3.3.3.2.2':
    'Mass/volume referents and pan balance/measuring cans; text.',
  'Basic 3::Mathematics::B3.3.3.3::B3.3.3.3.1':
    'Arbitrary units to measure time for simple events; text.',
  'Basic 3::Mathematics::B3.3.3.3::B3.3.3.3.2':
    'Reading/ordering calendar dates and counting days/weeks/months/years; text.',
  'Basic 3::Mathematics::B3.3.3.3::B3.3.3.3.3':
    'Time conversions (seconds/minute, minutes/hour, days/month); arithmetic/word problem.',

  // Basic 4 — Mathematics (3 of 10)
  'Basic 4::Mathematics::B4.3.3.3::B4.3.3.3.1':
    'Digital/clock time reading and converting between time units; arithmetic/text.',
  'Basic 4::Mathematics::B4.3.3.3::B4.3.3.3.2':
    'Measuring duration of everyday tasks and date formats; word problem.',
  'Basic 4::Mathematics::B4.3.3.3::B4.3.3.3.3':
    'Organizing calendar dates and events on timelines; text/ordering.',

  // Basic 5 — Mathematics (6 of 14)
  'Basic 5::Mathematics::B5.3.1.1::B5.3.1.1.2':
    'Hands-on paper-folding investigation of square/rectangle properties; conceptual text.',
  'Basic 5::Mathematics::B5.3.2.2::B5.3.2.2.1':
    'Selecting everyday referents for cm³ and m³; conceptual text.',
  'Basic 5::Mathematics::B5.3.2.2::B5.3.2.2.3':
    'Finding different box dimensions with the same volume (factor triplets); numerical.',
  'Basic 5::Mathematics::B5.3.2.2::B5.3.2.2.4':
    'Capacity vs. volume relationship and litre/cm³ conversion; text/arithmetic.',
  'Basic 5::Mathematics::B5.3.3.3::B5.3.3.3.1':
    'Identifying real-life environmental examples of angles; conceptual text.',
  'Basic 5::Mathematics::B5.3.4.1::B5.3.4.1.1':
    'Cardinal directions (N, S, E, W) position/turns in space; word problem.',

  // Basic 6 — Mathematics (0 of 4) — all 4 benefit from diagrams.

  // JHS 1 — Mathematics (12 of 24)
  'JHS 1::Mathematics::B7.3.1.2::B7.3.1.2.1':
    'Compass construction of perpendicular line segment; procedural steps in MCQ.',
  'JHS 1::Mathematics::B7.3.1.2::B7.3.1.2.2':
    'Compass construction of perpendicular bisector; procedural steps in MCQ.',
  'JHS 1::Mathematics::B7.3.1.2::B7.3.1.2.3':
    'Copying and bisecting angles with compass; procedural steps in MCQ.',
  'JHS 1::Mathematics::B7.3.1.2::B7.3.1.2.4':
    'Compass construction of 90° (and 45°); procedural steps in MCQ.',
  'JHS 1::Mathematics::B7.3.1.2::B7.3.1.2.5':
    'Compass construction of 60° and 30°; procedural steps in MCQ.',
  'JHS 1::Mathematics::B7.3.1.2::B7.3.1.2.6':
    'Compass construction of 15° and 75°; procedural steps in MCQ.',
  'JHS 1::Mathematics::B7.3.1.2::B7.3.1.2.7':
    'Environmental examples of perpendicular lines and bisectors; verbal/text.',
  'JHS 1::Mathematics::B7.3.2.3::B7.3.2.3.2':
    'Back-bearing calculation rule (±180°); direct arithmetic.',
  'JHS 1::Mathematics::B7.3.2.3::B7.3.2.3.3':
    'Distinguishing scalar vs. vector quantities; conceptual text.',
  'JHS 1::Mathematics::B7.3.2.3::B7.3.2.3.4':
    'Column vector form (x, y), magnitude & direction; algebraic.',
  'JHS 1::Mathematics::B7.3.2.3::B7.3.2.3.5':
    'Converting between column form and magnitude–bearing (k, θ); algebraic.',
  'JHS 1::Mathematics::B7.3.3.1::B7.3.3.1.1':
    'Identifying real-life shapes with reflectional/fold symmetry; text.',

  // JHS 2 — Mathematics (6 of 15)
  'JHS 2::Mathematics::B8.3.1.2::B8.3.1.2.1':
    'Compass construction/bisection of 120°, 105°, 135°, 150°; procedural text.',
  'JHS 2::Mathematics::B8.3.1.2::B8.3.1.2.2':
    'Triangle construction conditions/steps; procedural text.',
  'JHS 2::Mathematics::B8.3.1.2::B8.3.1.2.3':
    'Standard geometric loci definitions/conditions; classic text/BECE MCQ.',
  'JHS 2::Mathematics::B8.3.2.2::B8.3.2.2.1':
    'Component vector addition, subtraction & scalar multiplication; pure algebra.',
  'JHS 2::Mathematics::B8.3.2.2::B8.3.2.2.2':
    'Vector equality using components; pure algebra.',
  'JHS 2::Mathematics::B8.3.3.1::B8.3.3.1.1':
    'Identifying real-life situations involving rotation; conceptual text.',

  // JHS 3 — Mathematics (7 of 13)
  'JHS 3::Mathematics::B9.3.1.1::B9.3.1.1.1':
    'Polygon angle-sum formula (n − 2) × 180° and missing-angle algebra.',
  'JHS 3::Mathematics::B9.3.1.2::B9.3.1.2.1':
    'Construction steps for inscribed/circumscribed circles; procedural text.',
  'JHS 3::Mathematics::B9.3.1.2::B9.3.1.2.2':
    'Construction steps for parallelograms/squares/rhombuses; procedural text.',
  'JHS 3::Mathematics::B9.3.2.1::B9.3.2.1.4':
    'Expressing Cartesian points as position vectors; algebraic notation.',
  'JHS 3::Mathematics::B9.3.2.2::B9.3.2.2.1':
    'Parallel (u = kv) and perpendicular column vectors; pure algebra.',
  'JHS 3::Mathematics::B9.3.3.1::B9.3.3.1.1':
    'Everyday real-life examples of enlargement; conceptual text.',
  'JHS 3::Mathematics::B9.3.3.1::B9.3.3.1.2':
    'Enlargement concepts & real-life situations; text/scale-factor math.',

  // SHS 1 — Mathematics (5 of 14)
  'SHS 1::Mathematics::1.3.1.CS.1::1.3.1.LI.5':
    'Quadrilateral properties & polygon interior/exterior angle-sum formulas; algebraic/text.',
  'SHS 1::Mathematics::1.3.2.CS.1::1.3.2.LI.1':
    'Vector definition (magnitude & direction) and real-world applications; conceptual text.',
  'SHS 1::Mathematics::1.3.2.CS.2::1.3.2.LI.2':
    'Exact trig values for 30°, 45°, 60° & calculator values up to 360°; numerical.',
  'SHS 1::Mathematics::1.3.2.CS.2::1.3.2.LI.3':
    'Primary trig ratios for angles 0°–360° in standard position (quadrant rules); algebraic.',
  'SHS 1::Mathematics::1.3.2.CS.3::1.3.2.LI.1':
    'SI vs. imperial area referents and unit conversions; numerical/word problem.',

  // SHS 2 — Mathematics (6 of 12)
  'SHS 2::Mathematics::2.3.2.CS.1::2.3.2.LI.1':
    'Addition, subtraction & scalar multiplication of vectors in Cartesian form; algebra.',
  'SHS 2::Mathematics::2.3.2.CS.1::2.3.2.LI.2':
    'Commutative, associative & distributive properties of vector operations; algebraic/conceptual.',
  'SHS 2::Mathematics::2.3.2.CS.1::2.3.2.LI.3':
    'Vector arithmetic problems & real-world applications; algebraic/word problem.',
  'SHS 2::Mathematics::2.3.2.CS.2::2.3.2.LI.1':
    'Inverse trig ratios (explicitly "graphs excluded") & real-world applications; numerical/text.',
  'SHS 2::Mathematics::2.3.2.CS.3::2.3.2.LI.1':
    'SI and imperial units in surface area measurements; unit conversion/numerical.',
  'SHS 2::Mathematics::2.3.2.CS.3::2.3.2.LI.2':
    'SI and imperial units in volume & capacity measurements; unit conversion/numerical.',

  // SHS 3 — Mathematics (3 of 9)
  'SHS 3::Mathematics::3.3.1.CS.2::3.3.1.LI.1':
    'Recalling compass construction steps for 75°, 105°, 135°, 150°; procedural text.',
  'SHS 3::Mathematics::3.3.1.CS.2::3.3.1.LI.2':
    'Constructing triangles/quadrilaterals under given conditions; procedural text.',
  'SHS 3::Mathematics::3.3.1.CS.2::3.3.1.LI.3':
    'Constructing/identifying a particular locus for a given condition; text/MCQ.',

  // SHS 1 — Additional Mathematics (10 of 15)
  'SHS 1::Additional Mathematics::1.2.1.CS.1::1.2.1.LI.1':
    'Parallel, perpendicular & midpoint properties of lines; coordinate algebra.',
  'SHS 1::Additional Mathematics::1.2.1.CS.1::1.2.1.LI.2':
    'Midpoint formula from two points; pure algebra.',
  'SHS 1::Additional Mathematics::1.2.1.CS.1::1.2.1.LI.3':
    'Dividing a line segment internally/externally in a given ratio (section formula); algebra.',
  'SHS 1::Additional Mathematics::1.2.1.CS.1::1.2.1.LI.4':
    'Gradient formula & equations of a straight line; coordinate algebra.',
  'SHS 1::Additional Mathematics::1.2.1.CS.1::1.2.1.LI.5':
    'Algebraic manipulations for parallel, perpendicular & perpendicular bisector equations; algebra.',
  'SHS 1::Additional Mathematics::1.2.1.CS.1::1.2.1.LI.6':
    'Perpendicular distance from a point to a line formula; coordinate algebra.',
  'SHS 1::Additional Mathematics::1.2.1.CS.1::1.2.1.LI.8':
    'Acute angle between two intersecting lines via gradient/tangent formula; algebra.',
  'SHS 1::Additional Mathematics::1.2.1.CS.2::1.2.1.LI.1':
    'Forms of vectors & finding unit vectors; vector algebra.',
  'SHS 1::Additional Mathematics::1.2.1.CS.2::1.2.1.LI.2':
    'Placeholder indicator (1.2.1.AS.2); no diagram prompt.',
  'SHS 1::Additional Mathematics::1.2.2.CS.1::1.2.2.LI.4':
    'Trig values of quadrantal angles (0°, 90°, 180°, 270°, 360°); exact recall.',

  // SHS 2 — Additional Mathematics (9 of 10)
  'SHS 2::Additional Mathematics::2.2.1.CS.1::2.2.1.LI.1':
    'Equation of a circle and extracting centre/radius; coordinate algebra.',
  'SHS 2::Additional Mathematics::2.2.1.CS.1::2.2.1.LI.2':
    'Placeholder indicator (2.2.1.AS.2); no diagram prompt.',
  'SHS 2::Additional Mathematics::2.2.1.CS.1::2.2.1.LI.3':
    'Equations of a circle, tangent, and normal; coordinate algebra.',
  'SHS 2::Additional Mathematics::2.2.1.CS.1::2.2.1.LI.4':
    'Algebraic relations of loci under given conditions; coordinate algebra.',
  'SHS 2::Additional Mathematics::2.2.1.CS.2::1.2.1.LI.1':
    'Position vector division (internal/external ratio); vector algebra.',
  'SHS 2::Additional Mathematics::2.2.1.CS.2::2.2.1.LI.2':
    'Scalar (dot) product and angle between two vectors; vector algebra.',
  'SHS 2::Additional Mathematics::2.2.1.CS.2::2.2.1.LI.3':
    'Vector derivations of sine/cosine rules and polygon area formulas; algebra.',
  'SHS 2::Additional Mathematics::2.2.2.CS.1::2.2.2.LI.1':
    'Compound, multiple, and half-angle trig identities; pure algebra.',
  'SHS 2::Additional Mathematics::2.2.2.CS.1::2.2.2.LI.3':
    'Solving trigonometric equations algebraically; pure algebra.',

  // SHS 3 — Additional Mathematics (9 of 15)
  'SHS 3::Additional Mathematics::3.2.1.CS.1::3.2.1.L1.4':
    'Describing a given locus as a parabola; algebraic/conceptual.',
  'SHS 3::Additional Mathematics::3.2.1.CS.1::3.2.1.L1.5':
    'Distance formula to derive general equation of a parabola; pure algebra.',
  'SHS 3::Additional Mathematics::3.2.1.CS.1::3.2.1.L1.6':
    'Deducing directrix and focus from parabolic equation and vice versa; algebra.',
  'SHS 3::Additional Mathematics::3.2.1.CS.1::3.2.1.L1.7':
    'Orientation of a parabola from its algebraic equation; text/algebra.',
  'SHS 3::Additional Mathematics::3.2.1.CS.1::3.2.1.L1.9':
    'Relating equations of lines to derivatives of functions; calculus/algebra.',
  'SHS 3::Additional Mathematics::3.2.1.CS.1::3.2.1.L1.10':
    'Equations of tangent and normal to a parabola; calculus/algebra.',
  'SHS 3::Additional Mathematics::3.2.1.CS.1::3.2.1.L1.11':
    'Point of intersection of a line and a parabola; simultaneous equations.',
  'SHS 3::Additional Mathematics::3.2.2.CS.2::3.2.2.L1.1':
    'Reviewing compound-angle identities; pure algebra.',
  'SHS 3::Additional Mathematics::3.2.2.CS.2::3.2.2.L1.2':
    'Harmonic identities and algebraic max/min of trig functions; pure algebra.',
});

// Build a safe fallback map keyed by (level, subject, indicatorCode) ONLY when
// that triple appears uniquely in NO_DIAGRAM_NEEDED_MAP (protects Basic 1-JHS 3
// against minor content-standard code quirks like B2.3.3.1.1 under B2.3.2).
const UNIQUE_CODE_FALLBACK = (() => {
  const counts = new Map();
  const values = new Map();
  for (const [fullKey, reason] of Object.entries(NO_DIAGRAM_NEEDED_MAP)) {
    const [level, subject, , code] = fullKey.split('::');
    const shortKey = `${level}::${subject}::${code}`;
    counts.set(shortKey, (counts.get(shortKey) || 0) + 1);
    values.set(shortKey, reason);
  }
  const unique = new Map();
  for (const [shortKey, count] of counts.entries()) {
    if (count === 1) unique.set(shortKey, values.get(shortKey));
  }
  return unique;
})();

export function getGeometryDiagramAudit(indicator) {
  if (!indicator) {
    return { needsDiagram: true, label: 'Diagram', reason: '' };
  }
  const level = String(indicator.level || '').trim();
  const subject = String(indicator.subject || '').trim();
  const standardCode = String(indicator.standard || '').trim();
  const code = String(indicator.code || '').trim();

  const exactKey = `${level}::${subject}::${standardCode}::${code}`;
  if (Object.prototype.hasOwnProperty.call(NO_DIAGRAM_NEEDED_MAP, exactKey)) {
    return {
      needsDiagram: false,
      label: 'No diagram needed',
      reason: NO_DIAGRAM_NEEDED_MAP[exactKey],
    };
  }

  // Only use the code-only fallback for non-SHS (Basic 1-JHS 3) codes, because
  // SHS LI codes repeat across different Content Standards.
  if (!/^SHS\b/i.test(level)) {
    const shortKey = `${level}::${subject}::${code}`;
    if (UNIQUE_CODE_FALLBACK.has(shortKey)) {
      return {
        needsDiagram: false,
        label: 'No diagram needed',
        reason: UNIQUE_CODE_FALLBACK.get(shortKey),
      };
    }
  }

  return { needsDiagram: true, label: 'Diagram', reason: '' };
}
