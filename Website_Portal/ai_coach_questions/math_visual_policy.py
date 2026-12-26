"""Backend single source of truth for Mathematics indicator visual suitability,
preferred diagram types, narrowed prompt schemas, and labeling directives.
"""

from __future__ import annotations

import math
import re

from lessons.prompting import read_prompt_text

from .labeled_diagram_registry import LABELED_DIAGRAM_TEMPLATES, format_labeled_diagram_pin_guide
from .math_checker import is_math_subject
from .question_visuals import SUPPORTED_VISUAL_TYPES, determine_visual_labeling_policy

SCIENCE_VISUAL_TYPES = frozenset({
    'table', 'sequence', 'bar_chart', 'line_graph', 'pie_chart', 'number_line',
    'cycle_diagram', 'circuit_diagram', 'force_diagram', 'solar_system_diagram',
    'optics_ray_diagram', 'food_web_pyramid', 'atom_bohr_diagram', 'particle_model',
    'labeled_diagram',
})


def is_science_subject(subject_name: str) -> bool:
    """Return True for Science, Integrated Science, Biology, Chemistry, or Physics."""
    lower = str(subject_name or '').strip().casefold()
    return any(tok in lower for tok in ('science', 'biology', 'chemistry', 'physics'))


# Exact mirror of PortalFrontEnd/src/pages/Learn/geometryDiagramAudit.js (91 indicators).
GEOMETRY_NO_DIAGRAM_INDICATORS: dict[tuple[str, str, str, str], str] = {
    # Basic 1 — Mathematics (1 of 4)
    ('Basic 1', 'Mathematics', 'B1.3.3.1', 'B1.3.3.1.1'):
        'Comparative size/mass words (smaller, longer, heavier) using everyday objects; tested in text.',

    # Basic 2 — Mathematics (6 of 9)
    ('Basic 2', 'Mathematics', 'B2.3.2.1', 'B2.3.2.1.1'):
        'Conservation of length regardless of orientation/placement; conceptual word scenario.',
    ('Basic 2', 'Mathematics', 'B2.3.3.1', 'B2.3.3.1.1'):
        'Measuring with non-standard units (hand spans, cups, footsteps); conceptual text.',
    ('Basic 2', 'Mathematics', 'B2.3.3.1', 'B2.3.3.1.2'):
        'Comparing three or more everyday items; word problem.',
    ('Basic 2', 'Mathematics', 'B2.3.3.2', 'B2.3.3.2.1'):
        'Why standard units of length are needed; conceptual text.',
    ('Basic 2', 'Mathematics', 'B2.3.3.3', 'B2.3.3.3.1'):
        'Reading calendar facts (days in a week, months in a year); text/arithmetic.',
    ('Basic 2', 'Mathematics', 'B2.3.3.3', 'B2.3.3.3.2'):
        'Arbitrary units and hours for event duration; text/word problem.',

    # Basic 3 — Mathematics (8 of 13)
    ('Basic 3', 'Mathematics', 'B3.3.3.1', 'B3.3.3.1.1'):
        'Unit conversion between metres and centimetres (1 m = 100 cm); numerical.',
    ('Basic 3', 'Mathematics', 'B3.3.3.1', 'B3.3.3.1.2'):
        'Selecting everyday referents for metre and centimetre; conceptual text.',
    ('Basic 3', 'Mathematics', 'B3.3.3.1', 'B3.3.3.1.3'):
        'Choosing referents and ruler/tape to estimate & verify lengths; practical/text.',
    ('Basic 3', 'Mathematics', 'B3.3.3.2', 'B3.3.3.2.1'):
        'Unit conversions (kg/g and L/mL); pure arithmetic.',
    ('Basic 3', 'Mathematics', 'B3.3.3.2', 'B3.3.3.2.2'):
        'Mass/volume referents and pan balance/measuring cans; text.',
    ('Basic 3', 'Mathematics', 'B3.3.3.3', 'B3.3.3.3.1'):
        'Arbitrary units to measure time for simple events; text.',
    ('Basic 3', 'Mathematics', 'B3.3.3.3', 'B3.3.3.3.2'):
        'Reading/ordering calendar dates and counting days/weeks/months/years; text.',
    ('Basic 3', 'Mathematics', 'B3.3.3.3', 'B3.3.3.3.3'):
        'Time conversions (seconds/minute, minutes/hour, days/month); arithmetic/word problem.',

    # Basic 4 — Mathematics (3 of 10)
    ('Basic 4', 'Mathematics', 'B4.3.3.3', 'B4.3.3.3.1'):
        'Digital/clock time reading and converting between time units; arithmetic/text.',
    ('Basic 4', 'Mathematics', 'B4.3.3.3', 'B4.3.3.3.2'):
        'Measuring duration of everyday tasks and date formats; word problem.',
    ('Basic 4', 'Mathematics', 'B4.3.3.3', 'B4.3.3.3.3'):
        'Organizing calendar dates and events on timelines; text/ordering.',

    # Basic 5 — Mathematics (6 of 14)
    ('Basic 5', 'Mathematics', 'B5.3.1.1', 'B5.3.1.1.2'):
        'Hands-on paper-folding investigation of square/rectangle properties; conceptual text.',
    ('Basic 5', 'Mathematics', 'B5.3.2.2', 'B5.3.2.2.1'):
        'Selecting everyday referents for cm³ and m³; conceptual text.',
    ('Basic 5', 'Mathematics', 'B5.3.2.2', 'B5.3.2.2.3'):
        'Finding different box dimensions with the same volume (factor triplets); numerical.',
    ('Basic 5', 'Mathematics', 'B5.3.2.2', 'B5.3.2.2.4'):
        'Capacity vs. volume relationship and litre/cm³ conversion; text/arithmetic.',
    ('Basic 5', 'Mathematics', 'B5.3.3.3', 'B5.3.3.3.1'):
        'Identifying real-life environmental examples of angles; conceptual text.',
    ('Basic 5', 'Mathematics', 'B5.3.4.1', 'B5.3.4.1.1'):
        'Cardinal directions (N, S, E, W) position/turns in space; word problem.',

    # JHS 1 — Mathematics (12 of 24)
    ('JHS 1', 'Mathematics', 'B7.3.1.2', 'B7.3.1.2.1'):
        'Compass construction of perpendicular line segment; procedural steps in MCQ.',
    ('JHS 1', 'Mathematics', 'B7.3.1.2', 'B7.3.1.2.2'):
        'Compass construction of perpendicular bisector; procedural steps in MCQ.',
    ('JHS 1', 'Mathematics', 'B7.3.1.2', 'B7.3.1.2.3'):
        'Copying and bisecting angles with compass; procedural steps in MCQ.',
    ('JHS 1', 'Mathematics', 'B7.3.1.2', 'B7.3.1.2.4'):
        'Compass construction of 90° (and 45°); procedural steps in MCQ.',
    ('JHS 1', 'Mathematics', 'B7.3.1.2', 'B7.3.1.2.5'):
        'Compass construction of 60° and 30°; procedural steps in MCQ.',
    ('JHS 1', 'Mathematics', 'B7.3.1.2', 'B7.3.1.2.6'):
        'Compass construction of 15° and 75°; procedural steps in MCQ.',
    ('JHS 1', 'Mathematics', 'B7.3.1.2', 'B7.3.1.2.7'):
        'Environmental examples of perpendicular lines and bisectors; verbal/text.',
    ('JHS 1', 'Mathematics', 'B7.3.2.3', 'B7.3.2.3.2'):
        'Back-bearing calculation rule (±180°); direct arithmetic.',
    ('JHS 1', 'Mathematics', 'B7.3.2.3', 'B7.3.2.3.3'):
        'Distinguishing scalar vs. vector quantities; conceptual text.',
    ('JHS 1', 'Mathematics', 'B7.3.2.3', 'B7.3.2.3.4'):
        'Column vector form (x, y), magnitude & direction; algebraic.',
    ('JHS 1', 'Mathematics', 'B7.3.2.3', 'B7.3.2.3.5'):
        'Converting between column form and magnitude–bearing (k, θ); algebraic.',
    ('JHS 1', 'Mathematics', 'B7.3.3.1', 'B7.3.3.1.1'):
        'Identifying real-life shapes with reflectional/fold symmetry; text.',

    # JHS 2 — Mathematics (6 of 15)
    ('JHS 2', 'Mathematics', 'B8.3.1.2', 'B8.3.1.2.1'):
        'Compass construction/bisection of 120°, 105°, 135°, 150°; procedural text.',
    ('JHS 2', 'Mathematics', 'B8.3.1.2', 'B8.3.1.2.2'):
        'Triangle construction conditions/steps; procedural text.',
    ('JHS 2', 'Mathematics', 'B8.3.1.2', 'B8.3.1.2.3'):
        'Standard geometric loci definitions/conditions; classic text/BECE MCQ.',
    ('JHS 2', 'Mathematics', 'B8.3.2.2', 'B8.3.2.2.1'):
        'Component vector addition, subtraction & scalar multiplication; pure algebra.',
    ('JHS 2', 'Mathematics', 'B8.3.2.2', 'B8.3.2.2.2'):
        'Vector equality using components; pure algebra.',
    ('JHS 2', 'Mathematics', 'B8.3.3.1', 'B8.3.3.1.1'):
        'Identifying real-life situations involving rotation; conceptual text.',

    # JHS 3 — Mathematics (7 of 13)
    ('JHS 3', 'Mathematics', 'B9.3.1.1', 'B9.3.1.1.1'):
        'Polygon angle-sum formula (n − 2) × 180° and missing-angle algebra.',
    ('JHS 3', 'Mathematics', 'B9.3.1.2', 'B9.3.1.2.1'):
        'Construction steps for inscribed/circumscribed circles; procedural text.',
    ('JHS 3', 'Mathematics', 'B9.3.1.2', 'B9.3.1.2.2'):
        'Construction steps for parallelograms/squares/rhombuses; procedural text.',
    ('JHS 3', 'Mathematics', 'B9.3.2.1', 'B9.3.2.1.4'):
        'Expressing Cartesian points as position vectors; algebraic notation.',
    ('JHS 3', 'Mathematics', 'B9.3.2.2', 'B9.3.2.2.1'):
        'Parallel (u = kv) and perpendicular column vectors; pure algebra.',
    ('JHS 3', 'Mathematics', 'B9.3.3.1', 'B9.3.3.1.1'):
        'Everyday real-life examples of enlargement; conceptual text.',
    ('JHS 3', 'Mathematics', 'B9.3.3.1', 'B9.3.3.1.2'):
        'Enlargement concepts & real-life situations; text/scale-factor math.',

    # SHS 1 — Mathematics (5 of 14)
    ('SHS 1', 'Mathematics', '1.3.1.CS.1', '1.3.1.LI.5'):
        'Quadrilateral properties & polygon interior/exterior angle-sum formulas; algebraic/text.',
    ('SHS 1', 'Mathematics', '1.3.2.CS.1', '1.3.2.LI.1'):
        'Vector definition (magnitude & direction) and real-world applications; conceptual text.',
    ('SHS 1', 'Mathematics', '1.3.2.CS.2', '1.3.2.LI.2'):
        'Exact trig values for 30°, 45°, 60° & calculator values up to 360°; numerical.',
    ('SHS 1', 'Mathematics', '1.3.2.CS.2', '1.3.2.LI.3'):
        'Primary trig ratios for angles 0°–360° in standard position (quadrant rules); algebraic.',
    ('SHS 1', 'Mathematics', '1.3.2.CS.3', '1.3.2.LI.1'):
        'SI vs. imperial area referents and unit conversions; numerical/word problem.',

    # SHS 2 — Mathematics (6 of 12)
    ('SHS 2', 'Mathematics', '2.3.2.CS.1', '2.3.2.LI.1'):
        'Addition, subtraction & scalar multiplication of vectors in Cartesian form; algebra.',
    ('SHS 2', 'Mathematics', '2.3.2.CS.1', '2.3.2.LI.2'):
        'Commutative, associative & distributive properties of vector operations; algebraic/conceptual.',
    ('SHS 2', 'Mathematics', '2.3.2.CS.1', '2.3.2.LI.3'):
        'Vector arithmetic problems & real-world applications; algebraic/word problem.',
    ('SHS 2', 'Mathematics', '2.3.2.CS.2', '2.3.2.LI.1'):
        'Inverse trig ratios (explicitly "graphs excluded") & real-world applications; numerical/text.',
    ('SHS 2', 'Mathematics', '2.3.2.CS.3', '2.3.2.LI.1'):
        'SI and imperial units in surface area measurements; unit conversion/numerical.',
    ('SHS 2', 'Mathematics', '2.3.2.CS.3', '2.3.2.LI.2'):
        'SI and imperial units in volume & capacity measurements; unit conversion/numerical.',

    # SHS 3 — Mathematics (3 of 9)
    ('SHS 3', 'Mathematics', '3.3.1.CS.2', '3.3.1.LI.1'):
        'Recalling compass construction steps for 75°, 105°, 135°, 150°; procedural text.',
    ('SHS 3', 'Mathematics', '3.3.1.CS.2', '3.3.1.LI.2'):
        'Constructing triangles/quadrilaterals under given conditions; procedural text.',
    ('SHS 3', 'Mathematics', '3.3.1.CS.2', '3.3.1.LI.3'):
        'Constructing/identifying a particular locus for a given condition; text/MCQ.',

    # SHS 1 — Additional Mathematics (10 of 15)
    ('SHS 1', 'Additional Mathematics', '1.2.1.CS.1', '1.2.1.LI.1'):
        'Parallel, perpendicular & midpoint properties of lines; coordinate algebra.',
    ('SHS 1', 'Additional Mathematics', '1.2.1.CS.1', '1.2.1.LI.2'):
        'Midpoint formula from two points; pure algebra.',
    ('SHS 1', 'Additional Mathematics', '1.2.1.CS.1', '1.2.1.LI.3'):
        'Dividing a line segment internally/externally in a given ratio (section formula); algebra.',
    ('SHS 1', 'Additional Mathematics', '1.2.1.CS.1', '1.2.1.LI.4'):
        'Gradient formula & equations of a straight line; coordinate algebra.',
    ('SHS 1', 'Additional Mathematics', '1.2.1.CS.1', '1.2.1.LI.5'):
        'Algebraic manipulations for parallel, perpendicular & perpendicular bisector equations; algebra.',
    ('SHS 1', 'Additional Mathematics', '1.2.1.CS.1', '1.2.1.LI.6'):
        'Perpendicular distance from a point to a line formula; coordinate algebra.',
    ('SHS 1', 'Additional Mathematics', '1.2.1.CS.1', '1.2.1.LI.8'):
        'Acute angle between two intersecting lines via gradient/tangent formula; algebra.',
    ('SHS 1', 'Additional Mathematics', '1.2.1.CS.2', '1.2.1.LI.1'):
        'Forms of vectors & finding unit vectors; vector algebra.',
    ('SHS 1', 'Additional Mathematics', '1.2.1.CS.2', '1.2.1.LI.2'):
        'Placeholder indicator (1.2.1.AS.2); no diagram prompt.',
    ('SHS 1', 'Additional Mathematics', '1.2.2.CS.1', '1.2.2.LI.4'):
        'Trig values of quadrantal angles (0°, 90°, 180°, 270°, 360°); exact recall.',

    # SHS 2 — Additional Mathematics (9 of 10)
    ('SHS 2', 'Additional Mathematics', '2.2.1.CS.1', '2.2.1.LI.1'):
        'Equation of a circle and extracting centre/radius; coordinate algebra.',
    ('SHS 2', 'Additional Mathematics', '2.2.1.CS.1', '2.2.1.LI.2'):
        'Placeholder indicator (2.2.1.AS.2); no diagram prompt.',
    ('SHS 2', 'Additional Mathematics', '2.2.1.CS.1', '2.2.1.LI.3'):
        'Equations of a circle, tangent, and normal; coordinate algebra.',
    ('SHS 2', 'Additional Mathematics', '2.2.1.CS.1', '2.2.1.LI.4'):
        'Algebraic relations of loci under given conditions; coordinate algebra.',
    ('SHS 2', 'Additional Mathematics', '2.2.1.CS.2', '1.2.1.LI.1'):
        'Position vector division (internal/external ratio); vector algebra.',
    ('SHS 2', 'Additional Mathematics', '2.2.1.CS.2', '2.2.1.LI.2'):
        'Scalar (dot) product and angle between two vectors; vector algebra.',
    ('SHS 2', 'Additional Mathematics', '2.2.1.CS.2', '2.2.1.LI.3'):
        'Vector derivations of sine/cosine rules and polygon area formulas; algebra.',
    ('SHS 2', 'Additional Mathematics', '2.2.2.CS.1', '2.2.2.LI.1'):
        'Compound, multiple, and half-angle trig identities; pure algebra.',
    ('SHS 2', 'Additional Mathematics', '2.2.2.CS.1', '2.2.2.LI.3'):
        'Solving trigonometric equations algebraically; pure algebra.',

    # SHS 3 — Additional Mathematics (9 of 15)
    ('SHS 3', 'Additional Mathematics', '3.2.1.CS.1', '3.2.1.L1.4'):
        'Describing a given locus as a parabola; algebraic/conceptual.',
    ('SHS 3', 'Additional Mathematics', '3.2.1.CS.1', '3.2.1.L1.5'):
        'Distance formula to derive general equation of a parabola; pure algebra.',
    ('SHS 3', 'Additional Mathematics', '3.2.1.CS.1', '3.2.1.L1.6'):
        'Deducing directrix and focus from parabolic equation and vice versa; algebra.',
    ('SHS 3', 'Additional Mathematics', '3.2.1.CS.1', '3.2.1.L1.7'):
        'Orientation of a parabola from its algebraic equation; text/algebra.',
    ('SHS 3', 'Additional Mathematics', '3.2.1.CS.1', '3.2.1.L1.9'):
        'Relating equations of lines to derivatives of functions; calculus/algebra.',
    ('SHS 3', 'Additional Mathematics', '3.2.1.CS.1', '3.2.1.L1.10'):
        'Equations of tangent and normal to a parabola; calculus/algebra.',
    ('SHS 3', 'Additional Mathematics', '3.2.1.CS.1', '3.2.1.L1.11'):
        'Point of intersection of a line and a parabola; simultaneous equations.',
    ('SHS 3', 'Additional Mathematics', '3.2.2.CS.2', '3.2.2.L1.1'):
        'Reviewing compound-angle identities; pure algebra.',
    ('SHS 3', 'Additional Mathematics', '3.2.2.CS.2', '3.2.2.L1.2'):
        'Harmonic identities and algebraic max/min of trig functions; pure algebra.',
}

_UNIQUE_CODE_FALLBACK: dict[tuple[str, str, str], str] = {}
_counts: dict[tuple[str, str, str], int] = {}
for (_lvl, _subj, _cs, _code), _reason in GEOMETRY_NO_DIAGRAM_INDICATORS.items():
    _short = (_lvl, _subj, _code)
    _counts[_short] = _counts.get(_short, 0) + 1
    _UNIQUE_CODE_FALLBACK[_short] = _reason
_UNIQUE_CODE_FALLBACK = {
    k: v for k, v in _UNIQUE_CODE_FALLBACK.items() if _counts.get(k) == 1
}


def lookup_no_diagram_reason(level: str, subject: str, cs_code: str, ind_code: str) -> str | None:
    """Return the audited 'no diagram needed' reason, or None if diagrams are suitable."""
    lvl = str(level or '').strip()
    subj = str(subject or '').strip()
    cs = str(cs_code or '').strip()
    code = str(ind_code or '').strip()

    exact = GEOMETRY_NO_DIAGRAM_INDICATORS.get((lvl, subj, cs, code))
    if exact is not None:
        return exact
    if not re.match(r'^SHS\b', lvl, re.IGNORECASE):
        return _UNIQUE_CODE_FALLBACK.get((lvl, subj, code))
    return None


def infer_preferred_visual_types(text: str, is_geometry_strand: bool = False) -> list[str]:
    """Infer up to 3 best-matching visual types from indicator/sub-strand text."""
    t = str(text or '')
    types: list[str] = []

    def add(kind: str):
        if kind not in types:
            types.append(kind)

    if re.search(
        r'\b(?:trigonometric\s+graphs?|graphs?\s+of\s+(?:given\s+)?trigonometric|'
        r'sine\s+graph|cosine\s+graph|tangent\s+graph|parabol\w*|'
        r'graphs?\s+of\s+quadratic|quadratic\s+functions?\b.*\bgraph|'
        r'\b(?:sin|cos|tan)\b.*\bgraph)\b',
        t, re.IGNORECASE,
    ):
        add('function_graph')

    if re.search(
        r'\b(?:angles?|parallel\s+lines?|transversal|complementary|supplementary|'
        r'vertically\s+opposite|alternate\s+and\s+corresponding|protractor|'
        r'acute|obtuse|reflex|straight\s+angle|right\s+angles?)\b',
        t, re.IGNORECASE,
    ) and not (types == ['function_graph']):
        add('angle_diagram')

    if re.search(
        r'\b(?:pythagor\w*|right-?angled?\s+triangle|hypotenuse|'
        r'trigonometric\s+ratios?|elevation\s+and\s+depression|'
        r'sine\s+and\s+cosine\s+rules?|similar\s+and\s+congruent\s+triangles?|'
        r'exterior\s+angle\s+theorem|area\s+of\s+a\s+triangle|'
        r'triangles?)\b',
        t, re.IGNORECASE,
    ):
        add('triangle_diagram')

    if re.search(
        r'\b(?:co-?ordinate\s+(?:plane|graph|grid)|cartesian\s+plane|'
        r'ordered\s+pairs?|reflection|translation|rotation|enlargement|'
        r'gradient|slope|intersecting\s+lines?)\b',
        t, re.IGNORECASE,
    ):
        add('coordinate_graph')

    if re.search(
        r'\b(?:2-?d|3-?d|two-dimensional|three-dimensional|shapes?|solids?|'
        r'prisms?|cubes?|cuboids?|cylinders?|cones?|spheres?|circles?|sectors?|'
        r'perimeter|surface\s+area|volume|nets?|cross-?sections?|symmetr\w*|'
        r'polygons?|quadrilaterals?|rectangles?|squares?|rhombuses?|parallelograms?|'
        r'trapezoids?|trapeziums?|pentagons?|hexagons?)\b',
        t, re.IGNORECASE,
    ):
        add('mensuration_shape')
        if re.search(r'\b(?:grid\s+unit|square\s+grid)\b', t, re.IGNORECASE):
            add('shaded_grid')

    if re.search(r'\bnumber\s+lines?\b', t, re.IGNORECASE):
        add('number_line')
    if re.search(r'\b(?:venn\s+diagrams?|sets?|intersections?|unions?|complements?)\b', t, re.IGNORECASE):
        add('venn_diagram')
    if re.search(r'\bpie\s+charts?\b', t, re.IGNORECASE):
        add('pie_chart')
    if re.search(r'\b(?:bar\s+charts?|bar\s+graphs?|pictographs?|frequency|histograms?)\b', t, re.IGNORECASE):
        add('bar_chart')
        add('table')
    if re.search(r'\b(?:line\s+graphs?|distance-?time|conversion\s+graphs?)\b', t, re.IGNORECASE):
        add('line_graph')
    if re.search(r'\b(?:shaded|part\s+of\s+a\s+whole|fractions?)\b', t, re.IGNORECASE):
        add('shaded_grid')

    if is_geometry_strand and not types:
        return ['mensuration_shape', 'triangle_diagram']

    return types[:3]


def resolve_indicator_visual_profile(indicator) -> dict:
    """Resolve visual suitability, preferred diagram types, and labeling policy for an indicator."""
    cs = indicator.content_standard
    sub_strand = cs.sub_strand
    strand = sub_strand.strand
    subject_name = strand.subject.name if strand and strand.subject else ''
    level_name = strand.level.name if strand and strand.level else ''
    strand_name = strand.name if strand else ''
    sub_strand_name = sub_strand.name if sub_strand else ''
    cs_code = cs.code if cs else ''
    cs_desc = cs.description if cs else ''
    ind_code = indicator.code if indicator else ''
    ind_desc = indicator.description if indicator else ''
    exemplars = list(indicator.exemplars or [])

    if is_science_subject(subject_name):
        db_needs = getattr(indicator, 'needs_diagram', None)
        raw_db_types = getattr(indicator, 'diagram_types', None) or []
        db_types: list[str] = []
        preferred_templates: list[str] = []
        for entry in raw_db_types:
            s = str(entry or '').strip()
            if s.startswith('labeled_diagram:'):
                tpl_id = s.split(':', 1)[1].strip()
                if tpl_id in LABELED_DIAGRAM_TEMPLATES:
                    if tpl_id not in preferred_templates:
                        preferred_templates.append(tpl_id)
                    if 'labeled_diagram' not in db_types:
                        db_types.append('labeled_diagram')
            elif s in SUPPORTED_VISUAL_TYPES and s not in db_types:
                db_types.append(s)
        db_note = str(getattr(indicator, 'diagram_note', '') or '').strip()
        if db_needs is True:
            preferred = db_types or ['table']
            reason = db_note or 'Science visual requires clear labels and values.'
            return {
                'indicator_id': indicator.pk,
                'indicator_code': ind_code,
                'diagram_suitability': 'high',
                'preferred_visual_types': preferred,
                'preferred_templates': preferred_templates,
                'labeling_policy': {
                    'mode': 'measurements',
                    'allow_measurements': True,
                    'allow_labels': True,
                    'reason': reason,
                },
                'reason': reason,
            }
        reason = (
            db_note
            or 'This Science indicator is best assessed without diagrams.'
        )
        return {
            'indicator_id': indicator.pk,
            'indicator_code': ind_code,
            'diagram_suitability': 'none',
            'preferred_visual_types': [],
            'preferred_templates': [],
            'labeling_policy': {
                'mode': 'none',
                'allow_measurements': False,
                'allow_labels': False,
                'reason': reason,
            },
            'reason': reason,
        }

    if not is_math_subject(subject_name):
        return {
            'indicator_id': indicator.pk,
            'indicator_code': ind_code,
            'diagram_suitability': 'default',
            'preferred_visual_types': [],
            'labeling_policy': None,
            'reason': '',
        }

    db_needs = getattr(indicator, 'needs_diagram', None)
    db_types = [
        t for t in (getattr(indicator, 'diagram_types', None) or [])
        if t in SUPPORTED_VISUAL_TYPES
    ]
    db_allow_labels = getattr(indicator, 'allow_diagram_labels', None)
    db_note = str(getattr(indicator, 'diagram_note', '') or '').strip()

    if db_needs is False:
        reason = (
            db_note
            or lookup_no_diagram_reason(level_name, subject_name, cs_code, ind_code)
            or 'This Mathematics indicator is best assessed without diagrams.'
        )
        return {
            'indicator_id': indicator.pk,
            'indicator_code': ind_code,
            'diagram_suitability': 'none',
            'preferred_visual_types': [],
            'labeling_policy': {
                'mode': 'none',
                'allow_measurements': False,
                'allow_labels': False,
                'reason': reason,
            },
            'reason': reason,
        }

    is_geom = bool(re.search(r'geometr', strand_name, re.IGNORECASE))
    policy_texts = [ind_desc, cs_desc, sub_strand_name, *exemplars]
    combined = ' '.join(str(item).strip() for item in policy_texts if isinstance(item, str) and item.strip())

    if db_needs is True:
        preferred = db_types or infer_preferred_visual_types(combined, is_geometry_strand=is_geom)
        auto_policy = determine_visual_labeling_policy(
            policy_texts,
            class_level=level_name,
            diagram_type=preferred[0] if len(preferred) == 1 else 'any',
            strand_name=strand_name,
            sub_strand_name=sub_strand_name,
        )
        if auto_policy.get('rule') == 'lower_primary_2d_shapes_unlabeled':
            labeling_policy = auto_policy
        elif db_allow_labels is False:
            labeling_policy = {
                'mode': 'unlabeled',
                'allow_measurements': False,
                'allow_labels': False,
                'reason': db_note or auto_policy['reason'],
                'matched_signals': auto_policy.get('matched_signals', []),
            }
        elif db_allow_labels is True:
            labeling_policy = {
                'mode': 'measurements',
                'allow_measurements': True,
                'allow_labels': True,
                'reason': db_note or auto_policy['reason'],
                'matched_signals': auto_policy.get('matched_signals', []),
            }
        else:
            labeling_policy = auto_policy
        return {
            'indicator_id': indicator.pk,
            'indicator_code': ind_code,
            'diagram_suitability': 'high',
            'preferred_visual_types': preferred,
            'labeling_policy': labeling_policy,
            'reason': db_note or labeling_policy['reason'],
        }

    # Legacy fallback when indicator.needs_diagram is None (unaudited / unit-test fixtures).
    no_diagram_reason = lookup_no_diagram_reason(level_name, subject_name, cs_code, ind_code)
    if no_diagram_reason is not None:
        return {
            'indicator_id': indicator.pk,
            'indicator_code': ind_code,
            'diagram_suitability': 'none',
            'preferred_visual_types': [],
            'labeling_policy': {
                'mode': 'none',
                'allow_measurements': False,
                'allow_labels': False,
                'reason': no_diagram_reason,
            },
            'reason': no_diagram_reason,
        }

    preferred = infer_preferred_visual_types(combined, is_geometry_strand=is_geom)
    suitability = 'high' if (is_geom or preferred) else 'none'
    labeling_policy = determine_visual_labeling_policy(
        policy_texts,
        class_level=level_name,
        diagram_type=preferred[0] if len(preferred) == 1 else 'any',
        strand_name=strand_name,
        sub_strand_name=sub_strand_name,
    )
    return {
        'indicator_id': indicator.pk,
        'indicator_code': ind_code,
        'diagram_suitability': suitability,
        'preferred_visual_types': preferred,
        'labeling_policy': labeling_policy,
        'reason': (
            labeling_policy['reason']
            if suitability == 'high'
            else 'This Mathematics indicator is best assessed with text and equations.'
        ),
    }


_TYPE_TO_SECTION_NUM = {
    'venn_diagram': '1',
    'coordinate_graph': '2',
    'triangle_diagram': '3',
    'mensuration_shape': '4',
    'angle_diagram': '5',
    'pie_chart': '6',
    'line_graph': '7',
    'function_graph': '8',
    'shaded_grid': '9',
    'table': '9',
    'bar_chart': '9',
    'number_line': '9',
    'sequence': '9',
}


def build_narrowed_visual_schemas(preferred_types=None, strip_escape_hatch: bool = True) -> str:
    """Slice math_visuals.txt down to the relevant visual schema sections + STRICT RULES."""
    raw = read_prompt_text('question_generation/math_visuals.txt')
    if strip_escape_hatch:
        raw = '\n'.join(
            line for line in raw.splitlines()
            if 'write a self-contained text question without' not in line.casefold()
        )

    if not preferred_types:
        return raw.strip()

    wanted_sections = {_TYPE_TO_SECTION_NUM[t] for t in preferred_types if t in _TYPE_TO_SECTION_NUM}
    if not wanted_sections:
        return raw.strip()

    # Split into header, numbered sections (1. .. 9.), and STRICT RULES footer.
    parts = re.split(r'(?m)^(?=STRICT RULES:)', raw, maxsplit=1)
    body = parts[0]
    strict_rules = parts[1].strip() if len(parts) > 1 else ''

    blocks = re.split(r'(?m)^(?=\d+\.\s+)', body)
    header = blocks[0].strip()
    selected = []
    for block in blocks[1:]:
        match = re.match(r'^(\d+)\.\s+', block)
        if match and match.group(1) in wanted_sections:
            selected.append(block.strip())

    if not selected:
        return raw.strip()

    chunks = [header] + selected
    if strict_rules:
        excluded_types = set(_TYPE_TO_SECTION_NUM.keys()) - set(preferred_types)
        filtered_rules = []
        for line in strict_rules.splitlines():
            # Drop type-specific rule bullets referencing only excluded visual types.
            mentioned = [t for t in _TYPE_TO_SECTION_NUM if f'`{t}`' in line]
            if mentioned and all(t in excluded_types for t in mentioned):
                continue
            filtered_rules.append(line)
        chunks.append('\n'.join(filtered_rules).strip())
    return '\n\n'.join(chunks).strip()


def build_labeling_policy_directive(labeling_policy: dict) -> str:
    """Format the shared prompt directive for measurements/labels vs. clean unlabeled diagrams."""
    reason = labeling_policy.get('reason', '')
    if labeling_policy.get('allow_measurements'):
        return (
            'MODE: MEASUREMENTS & LABELS ALLOWED. '
            f'Reason: {reason} '
            'Include only the measurements/labels required to solve each question as non-empty strings '
            '(e.g. {"length": "8 cm", "width": "5 cm"}), using "x" or "?" for unknowns.'
        )
    return (
        'MODE: UNLABELED ONLY — MEASUREMENTS & LABELS EXPLICITLY DENIED. '
        f'Reason: {reason}\n'
        '- For "mensuration_shape", you MUST set "dimensions": {} (empty object). Do NOT put any measurements, '
        'lengths, widths, heights, radii, or units (cm, m, etc.) in the diagram or question.\n'
        '- For "triangle_diagram", you MUST omit "sides", "angles", "vertices", and "height_label", '
        'and set "show_vertices": false.\n'
        '- Ask purely visual/conceptual questions (identifying shapes, classifying 2D vs. 3D, counting '
        'faces/edges/vertices, curved vs. flat surfaces, matching properties).'
    )


def calculate_diagram_quota(
    quantity: int,
    total_indicators: int,
    diagram_indicator_count: int,
    visual_mode: str,
) -> dict:
    """Compute explicit indicator-dependent diagram quotas.

    - Auto: >= 30% of quantity (capped by diagram-eligible indicator share)
    - More diagrams: 40-50% of quantity (capped by diagram-eligible share)
    - Text only ('none') or 0 diagram indicators: 0
    """
    qty = max(0, int(quantity or 0))
    total = max(0, int(total_indicators or 0))
    diag = max(0, int(diagram_indicator_count or 0))

    if visual_mode == 'none' or diag <= 0 or qty <= 0 or total <= 0:
        return {
            'eligible_slots': 0,
            'min_diagrams': 0,
            'target_diagrams': 0,
            'text_count': qty,
        }

    if diag >= total:
        eligible = qty
    else:
        text_indicator_count = total - diag
        proportional = round(qty * diag / total)
        max_without_starving = max(1, qty - text_indicator_count)
        raw_e = max(diag, proportional) if qty >= total else max(1, proportional)
        eligible = max(1, min(max_without_starving, raw_e))

    if visual_mode == 'more':
        min_d = min(eligible, math.ceil(qty * 0.40))
        target_d = max(min_d, min(eligible, math.ceil(qty * 0.50)))
    else:
        min_d = min(eligible, math.ceil(qty * 0.30))
        target_d = min_d

    return {
        'eligible_slots': eligible,
        'min_diagrams': min_d,
        'target_diagrams': target_d,
        'text_count': max(0, qty - target_d),
    }


def interleave_questions(diagram_items: list, text_items: list) -> list:
    """Spread diagram items evenly across text items instead of clumping them at the start."""
    d_len = len(diagram_items)
    t_len = len(text_items)
    if d_len == 0:
        return list(text_items)
    if t_len == 0:
        return list(diagram_items)

    total = d_len + t_len
    diagram_positions = set()
    for i in range(d_len):
        pos = int(i * total / d_len)
        while pos in diagram_positions and pos < total:
            pos += 1
        if pos >= total:
            pos = next(idx for idx in range(total) if idx not in diagram_positions)
        diagram_positions.add(pos)

    merged = []
    di = 0
    ti = 0
    for idx in range(total):
        if idx in diagram_positions:
            merged.append(diagram_items[di])
            di += 1
        else:
            merged.append(text_items[ti])
            ti += 1
    return merged


def build_math_visual_prompt_block(profiles: list[dict], visual_mode: str, quantity: int) -> dict:
    """Build the Mathematics visual generation plan from resolved indicator profiles."""
    diagram_profiles = [p for p in profiles if p.get('diagram_suitability') == 'high']
    text_profiles = [p for p in profiles if p.get('diagram_suitability') == 'none']
    quota = calculate_diagram_quota(
        quantity=quantity,
        total_indicators=len(profiles),
        diagram_indicator_count=len(diagram_profiles),
        visual_mode=visual_mode,
    )

    if visual_mode == 'none' or not diagram_profiles or quota['target_diagrams'] <= 0:
        reason = (
            text_profiles[0]['reason']
            if len(profiles) == 1 and text_profiles
            else 'Selected indicators are best assessed without diagrams.'
        )
        return {
            'visual_mode': visual_mode,
            'should_request_visuals': False,
            'use_split_batch': False,
            'use_diagram_only_prompt': False,
            'diagram_suitability': 'none' if not diagram_profiles else 'disabled',
            'diagram_indicator_ids': [],
            'text_indicator_ids': [p['indicator_id'] for p in profiles],
            'diagram_indicators_count': len(diagram_profiles),
            'total_indicators_count': len(profiles),
            'eligible_slots': quota['eligible_slots'],
            'min_diagrams': quota['min_diagrams'],
            'target_diagrams': quota['target_diagrams'],
            'text_count': quota['text_count'],
            'no_diagram_reason': reason if not diagram_profiles else '',
            'diagram_type_directive': '',
            'labeling_policy_directive': '',
            'visual_schemas_text': '',
            'prompt_directive': '',
            'indicator_id_directive': '',
        }

    preferred_types: list[str] = []
    for profile in diagram_profiles:
        for vtype in profile.get('preferred_visual_types') or []:
            if vtype not in preferred_types:
                preferred_types.append(vtype)
            if len(preferred_types) >= 4:
                break
        if len(preferred_types) >= 4:
            break

    target_visuals = quota['target_diagrams']
    min_visuals = quota['min_diagrams']
    text_count = quota['text_count']
    use_split_batch = target_visuals > 0 and text_count > 0
    use_diagram_only_prompt = target_visuals > 0 and text_count == 0

    if len(preferred_types) == 1:
        diagram_type_directive = (
            f'EVERY diagram question MUST use `"type": "{preferred_types[0]}"` '
            f'following the `{preferred_types[0]}` schema below exactly.'
        )
    elif preferred_types:
        quoted = ', '.join(f'`"{t}"`' for t in preferred_types)
        diagram_type_directive = (
            f'Choose the best matching visual type from: {quoted}. '
            'Follow the exact schema below.'
        )
    else:
        diagram_type_directive = (
            'Choose the best matching visual type from the allowed schemas below.'
        )

    unlabeled_profiles = [
        p for p in diagram_profiles
        if not (p.get('labeling_policy') or {}).get('allow_measurements', True)
    ]
    labeled_profiles = [
        p for p in diagram_profiles
        if (p.get('labeling_policy') or {}).get('allow_measurements', True)
    ]
    if unlabeled_profiles and not labeled_profiles:
        labeling_policy_directive = build_labeling_policy_directive(
            unlabeled_profiles[0]['labeling_policy']
        )
    elif labeled_profiles and not unlabeled_profiles:
        labeling_policy_directive = build_labeling_policy_directive(
            labeled_profiles[0]['labeling_policy']
        )
    else:
        unlabeled_codes = ', '.join(p['indicator_code'] for p in unlabeled_profiles)
        labeled_codes = ', '.join(p['indicator_code'] for p in labeled_profiles)
        labeling_policy_directive = (
            'MIXED LABELING POLICY:\n'
            f'- Indicators [{unlabeled_codes}]: UNLABELED ONLY — set "dimensions": {{}} on '
            '"mensuration_shape" and omit labels ("show_vertices": false) on "triangle_diagram".\n'
            f'- Indicators [{labeled_codes}]: Measurements and labels are allowed where needed '
            'to solve the question (use "x" or "?" for unknowns).'
        )

    visual_schemas_text = build_narrowed_visual_schemas(
        preferred_types,
        strip_escape_hatch=True,
    )

    indicator_id_directive = ''
    if len(diagram_profiles) > 1:
        id_list = ', '.join(str(p['indicator_id']) for p in diagram_profiles)
        indicator_id_directive = (
            f'- Every question MUST also include `"indicator_ids": [<numeric_id>]` '
            f'using one or more exact IDs from [{id_list}].'
        )

    directive_lines = [
        f'VISUALS TARGET: Include a valid "visual" diagram in at least {min_visuals} (target {target_visuals}) of the {quantity} questions.',
        diagram_type_directive,
        'LABELING & MEASUREMENT POLICY:',
        labeling_policy_directive,
        'Never refer to "the diagram/figure/graph/table below" without attaching a matching "visual" object.',
        'Never leak the answer inside any visual label, title, or point label.',
    ]
    if text_profiles:
        diag_codes = ', '.join(p['indicator_code'] for p in diagram_profiles)
        text_codes = ', '.join(p['indicator_code'] for p in text_profiles)
        directive_lines.append(
            f'Attach diagrams ONLY to questions covering indicators [{diag_codes}]. '
            f'Keep questions for [{text_codes}] text-only without a "visual" field.'
        )

    return {
        'visual_mode': visual_mode,
        'should_request_visuals': True,
        'use_split_batch': use_split_batch,
        'use_diagram_only_prompt': use_diagram_only_prompt,
        'diagram_suitability': 'high',
        'diagram_indicator_ids': [p['indicator_id'] for p in diagram_profiles],
        'text_indicator_ids': [p['indicator_id'] for p in text_profiles],
        'diagram_indicators_count': len(diagram_profiles),
        'total_indicators_count': len(profiles),
        'eligible_slots': quota['eligible_slots'],
        'min_diagrams': min_visuals,
        'target_diagrams': target_visuals,
        'text_count': text_count,
        'preferred_visual_types': preferred_types,
        'target_visual_count': target_visuals,
        'no_diagram_reason': '',
        'diagram_type_directive': diagram_type_directive,
        'labeling_policy_directive': labeling_policy_directive,
        'visual_schemas_text': visual_schemas_text,
        'prompt_directive': '\n'.join(directive_lines),
        'indicator_id_directive': indicator_id_directive,
        'prompt_family': 'math',
    }


_SCIENCE_TYPE_TO_SECTION_NUM = {
    'table': '1',
    'sequence': '2',
    'bar_chart': '3',
    'line_graph': '4',
    'pie_chart': '5',
    'number_line': '6',
    'cycle_diagram': '7',
    'circuit_diagram': '8',
    'force_diagram': '9',
    'solar_system_diagram': '10',
    'optics_ray_diagram': '11',
    'food_web_pyramid': '12',
    'atom_bohr_diagram': '13',
    'particle_model': '14',
    'labeled_diagram': '15',
}


def build_science_visual_schemas(
    preferred_types=None,
    strip_escape_hatch: bool = True,
    preferred_templates=None,
) -> str:
    """Slice science_visuals.txt down to the relevant visual schema sections + STRICT RULES."""
    raw = read_prompt_text('question_generation/science_visuals.txt')
    if strip_escape_hatch:
        raw = '\n'.join(
            line for line in raw.splitlines()
            if 'write a self-contained text question without' not in line.casefold()
        )
    pin_guide = ''
    if not preferred_types or 'labeled_diagram' in preferred_types:
        pin_guide = format_labeled_diagram_pin_guide(preferred_templates)
    if not preferred_types:
        return f'{raw.strip()}\n\n{pin_guide}'.strip() if pin_guide else raw.strip()
    wanted_sections = {
        _SCIENCE_TYPE_TO_SECTION_NUM[t]
        for t in preferred_types
        if t in _SCIENCE_TYPE_TO_SECTION_NUM
    }
    if not wanted_sections:
        return raw.strip()
    parts = re.split(r'(?m)^(?=STRICT RULES:)', raw, maxsplit=1)
    body = parts[0]
    strict_rules = parts[1].strip() if len(parts) > 1 else ''
    blocks = re.split(r'(?m)^(?=\d+\.\s+)', body)
    header = blocks[0].strip()
    selected = []
    for block in blocks[1:]:
        match = re.match(r'^(\d+)\.\s+', block)
        if match and match.group(1) in wanted_sections:
            item_txt = block.strip()
            if match.group(1) == '15' and pin_guide:
                item_txt = f'{item_txt}\n\n{pin_guide}'
            selected.append(item_txt)
    if not selected:
        return raw.strip()
    chunks = [header] + selected
    if strict_rules:
        excluded_types = set(_SCIENCE_TYPE_TO_SECTION_NUM.keys()) - set(preferred_types)
        filtered_rules = []
        for line in strict_rules.splitlines():
            mentioned = [t for t in _SCIENCE_TYPE_TO_SECTION_NUM if f'`{t}`' in line]
            if mentioned and all(t in excluded_types for t in mentioned):
                continue
            filtered_rules.append(line)
        chunks.append('\n'.join(filtered_rules).strip())
    return '\n\n'.join(chunks).strip()


def build_science_visual_prompt_block(profiles: list[dict], visual_mode: str, quantity: int) -> dict:
    """Build the Science visual generation plan from resolved indicator profiles."""
    diagram_profiles = [p for p in profiles if p.get('diagram_suitability') == 'high']
    text_profiles = [p for p in profiles if p.get('diagram_suitability') == 'none']
    quota = calculate_diagram_quota(
        quantity=quantity,
        total_indicators=len(profiles),
        diagram_indicator_count=len(diagram_profiles),
        visual_mode=visual_mode,
    )

    if visual_mode == 'none' or not diagram_profiles or quota['target_diagrams'] <= 0:
        reason = (
            text_profiles[0]['reason']
            if len(profiles) == 1 and text_profiles
            else 'Selected indicators are best assessed without diagrams.'
        )
        return {
            'visual_mode': visual_mode,
            'should_request_visuals': False,
            'use_split_batch': False,
            'use_diagram_only_prompt': False,
            'diagram_suitability': 'none' if not diagram_profiles else 'disabled',
            'diagram_indicator_ids': [],
            'text_indicator_ids': [p['indicator_id'] for p in profiles],
            'diagram_indicators_count': len(diagram_profiles),
            'total_indicators_count': len(profiles),
            'eligible_slots': quota['eligible_slots'],
            'min_diagrams': quota['min_diagrams'],
            'target_diagrams': quota['target_diagrams'],
            'text_count': quota['text_count'],
            'no_diagram_reason': reason if not diagram_profiles else '',
            'diagram_type_directive': '',
            'labeling_policy_directive': '',
            'visual_schemas_text': '',
            'prompt_directive': '',
            'indicator_id_directive': '',
            'prompt_family': 'science',
        }

    preferred_types: list[str] = []
    preferred_templates: list[str] = []
    for profile in diagram_profiles:
        for vtype in profile.get('preferred_visual_types') or []:
            if vtype in SCIENCE_VISUAL_TYPES and vtype not in preferred_types:
                preferred_types.append(vtype)
            if len(preferred_types) >= 4:
                break
        for tpl_id in profile.get('preferred_templates') or []:
            if tpl_id not in preferred_templates:
                preferred_templates.append(tpl_id)
        if len(preferred_types) >= 4:
            break

    target_visuals = quota['target_diagrams']
    min_visuals = quota['min_diagrams']
    text_count = quota['text_count']
    use_split_batch = target_visuals > 0 and text_count > 0
    use_diagram_only_prompt = target_visuals > 0 and text_count == 0

    if len(preferred_types) == 1:
        diagram_type_directive = (
            f'EVERY visual question MUST use `"type": "{preferred_types[0]}"` '
            f'following the `{preferred_types[0]}` schema below exactly.'
        )
    elif preferred_types:
        quoted = ', '.join(f'`"{t}"`' for t in preferred_types)
        diagram_type_directive = (
            f'Choose the best matching visual type from: {quoted}. '
            'Follow the exact schema below.'
        )
    else:
        diagram_type_directive = (
            'Choose the best matching visual type from the allowed Science schemas below.'
        )
    if preferred_templates and 'labeled_diagram' in preferred_types:
        tpl_quoted = ', '.join(f'`"{t}"`' for t in preferred_templates)
        diagram_type_directive += f' For `labeled_diagram`, use template: {tpl_quoted}.'

    visual_schemas_text = build_science_visual_schemas(
        preferred_types,
        strip_escape_hatch=True,
        preferred_templates=preferred_templates,
    )

    indicator_id_directive = ''
    if len(diagram_profiles) > 1:
        id_list = ', '.join(str(p['indicator_id']) for p in diagram_profiles)
        indicator_id_directive = (
            f'- Every question MUST also include `"indicator_ids": [<numeric_id>]` '
            f'using one or more exact IDs from [{id_list}].'
        )

    directive_lines = [
        f'VISUALS TARGET: Include a valid "visual" object in at least {min_visuals} (target {target_visuals}) of the {quantity} questions.',
        diagram_type_directive,
        'Never use color emoji characters anywhere in visual JSON or question text.',
        'Never refer to "the table/chart/graph/sequence/scale below" without attaching a matching "visual" object.',
        'Never leak the answer inside any visual label, title, or footnote.',
    ]
    if text_profiles:
        diag_codes = ', '.join(p['indicator_code'] for p in diagram_profiles)
        text_codes = ', '.join(p['indicator_code'] for p in text_profiles)
        directive_lines.append(
            f'Attach visuals ONLY to questions covering indicators [{diag_codes}]. '
            f'Keep questions for [{text_codes}] text-only without a "visual" field.'
        )

    return {
        'visual_mode': visual_mode,
        'should_request_visuals': True,
        'use_split_batch': use_split_batch,
        'use_diagram_only_prompt': use_diagram_only_prompt,
        'diagram_suitability': 'high',
        'diagram_indicator_ids': [p['indicator_id'] for p in diagram_profiles],
        'text_indicator_ids': [p['indicator_id'] for p in text_profiles],
        'diagram_indicators_count': len(diagram_profiles),
        'total_indicators_count': len(profiles),
        'eligible_slots': quota['eligible_slots'],
        'min_diagrams': min_visuals,
        'target_diagrams': target_visuals,
        'text_count': text_count,
        'preferred_visual_types': preferred_types,
        'target_visual_count': target_visuals,
        'no_diagram_reason': '',
        'diagram_type_directive': diagram_type_directive,
        'labeling_policy_directive': '',
        'visual_schemas_text': visual_schemas_text,
        'prompt_directive': '\n'.join(directive_lines),
        'indicator_id_directive': indicator_id_directive,
        'prompt_family': 'science',
    }
