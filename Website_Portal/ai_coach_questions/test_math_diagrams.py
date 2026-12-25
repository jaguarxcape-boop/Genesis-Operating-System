from unittest.mock import patch

from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from lessons.models import (
    CurriculumContentStandard,
    CurriculumIndicator,
    CurriculumLevel,
    CurriculumStrand,
    CurriculumSubStrand,
    CurriculumSubject,
)

from .math_visual_policy import (
    GEOMETRY_NO_DIAGRAM_INDICATORS,
    build_math_visual_prompt_block,
    build_narrowed_visual_schemas,
    calculate_diagram_quota,
    interleave_questions,
    resolve_indicator_visual_profile,
)
from .models import QuestionGeneratorConfig
from .question_visuals import (
    determine_visual_labeling_policy,
    diagnose_question_visual_coherence,
    diagnose_visual,
    enforce_visual_labeling_policy,
    normalize_question_visual,
    sanitize_question_visual,
    usable_question_visual,
    valid_visual,
)


class DiagnoseVisualUnitTests(TestCase):
    def test_valid_mensuration_shape(self):
        visual = {
            'version': 1,
            'type': 'mensuration_shape',
            'shape': 'cuboid',
            'dimensions': {'length': '8 cm', 'width': '4 cm', 'height': '3 cm'},
        }
        ok, errors = diagnose_visual(visual)
        self.assertTrue(ok)
        self.assertEqual(errors, [])

    def test_missing_visual(self):
        ok, errors = diagnose_visual(None)
        self.assertFalse(ok)
        self.assertEqual(errors, ['visual_missing'])

    def test_missing_version(self):
        visual = {
            'type': 'mensuration_shape',
            'shape': 'cube',
            'dimensions': {'side': '5 cm'},
        }
        ok, errors = diagnose_visual(visual)
        self.assertFalse(ok)
        self.assertTrue(any('invalid_or_missing_version' in e for e in errors))

    def test_unsupported_shape_pyramid(self):
        visual = {
            'version': 1,
            'type': 'mensuration_shape',
            'shape': 'pyramid',
            'dimensions': {'base': '6 cm', 'height': '9 cm'},
        }
        ok, errors = diagnose_visual(visual)
        self.assertFalse(ok)
        self.assertTrue(any("unsupported_shape: 'pyramid'" in e for e in errors))

    def test_empty_dimensions_allowed_for_unlabeled_shapes(self):
        visual = {
            'version': 1,
            'type': 'mensuration_shape',
            'shape': 'cube',
            'dimensions': {},
        }
        ok, errors = diagnose_visual(visual)
        self.assertTrue(ok)
        self.assertEqual(errors, [])

    def test_unlabeled_triangle_diagram_allowed(self):
        visual = {
            'version': 1,
            'type': 'triangle_diagram',
            'variant': 'isosceles',
            'show_vertices': False,
        }
        ok, errors = diagnose_visual(visual)
        self.assertTrue(ok)
        self.assertEqual(errors, [])

    def test_labeling_policy_denies_measurements_for_shape_recognition(self):
        policy = determine_visual_labeling_policy(
            ['Identify and describe properties of 2D and 3D shapes'],
            class_level='Basic 2',
            diagram_type='mensuration_shape',
        )
        self.assertEqual(policy['mode'], 'unlabeled')
        self.assertFalse(policy['allow_measurements'])
        self.assertFalse(policy['allow_labels'])

    def test_labeling_policy_allows_measurements_for_area_and_perimeter(self):
        policy = determine_visual_labeling_policy(
            ['Calculate the area and perimeter of rectangles'],
            class_level='Basic 5',
            diagram_type='mensuration_shape',
        )
        self.assertEqual(policy['mode'], 'measurements')
        self.assertTrue(policy['allow_measurements'])


class AlgebraStrandUpgradesTests(TestCase):
    def test_coordinate_graph_clips_out_of_bounds_line_and_accepts_half_step(self):
        raw = {
            'version': 1, 'type': 'coordinate_graph',
            'x_min': -1, 'x_max': 5, 'y_min': -1, 'y_max': 7, 'step': 0.5,
            'points': [{'x': 1, 'y': 2, 'label': 'A'}, {'x': 3, 'y': 6, 'label': 'B'}],
            'lines': [{'x1': 0, 'y1': 0, 'x2': 4, 'y2': 8, 'label': 'y = 2x'}],
            'show_slope_triangle': True,
        }
        norm = normalize_question_visual(raw)
        self.assertEqual(norm['lines'][0]['x2'], 3.5)
        self.assertEqual(norm['lines'][0]['y2'], 7)
        self.assertTrue(valid_visual(norm), diagnose_visual(norm))

    def test_coordinate_graph_inequalities_and_missing_shading_coherence(self):
        with_ineq = {
            'version': 1, 'type': 'coordinate_graph',
            'x_min': -2, 'x_max': 6, 'y_min': -2, 'y_max': 6, 'step': 1,
            'lines': [{'x1': 0, 'y1': -1, 'x2': 3, 'y2': 5, 'label': 'y = 2x - 1'}],
            'inequalities': [{'a': -2, 'b': 1, 'op': '>=', 'c': -1}, {'a': 1, 'b': 1, 'op': '<=', 'c': 4}],
        }
        self.assertTrue(valid_visual(with_ineq), diagnose_visual(with_ineq))
        q_shaded = {
            'question_text': 'Which point lies in the shaded region shown?',
            'options': {'A': '(1,1)', 'B': '(2,1)', 'C': '(0,4)', 'D': '(5,5)'},
            'correct_answer': 'A',
            'visual': with_ineq,
        }
        self.assertEqual(diagnose_question_visual_coherence(q_shaded), [])
        no_shading = {k: v for k, v in with_ineq.items() if k != 'inequalities'}
        self.assertIn(
            'coordinate_graph_missing_shaded_region',
            diagnose_question_visual_coherence({**q_shaded, 'visual': no_shading}),
        )

    def test_function_graph_cubic_promotion_and_y_step_coarsening(self):
        raw = {
            'version': 1, 'type': 'function_graph', 'x_unit': 'number',
            'x_min': -2, 'x_max': 4, 'x_step': 1,
            'y_min': -4, 'y_max': 9, 'y_step': 1,
            'curves': [{'kind': 'quadratic', 'a': 1, 'b': -3, 'c': -1, 'd': 3, 'label': 'f(x) = x³ - 3x² - x + 3'}],
        }
        norm = normalize_question_visual(raw)
        self.assertEqual(norm['curves'][0]['kind'], 'cubic')
        self.assertEqual(norm['y_step'], 2)
        self.assertTrue(valid_visual(norm), diagnose_visual(norm))
        q = {
            'question_text': 'The graph shows the cubic polynomial f(x) = x³ - 3x² - x + 3. How many real roots?',
            'options': {'A': '1', 'B': '2', 'C': '3', 'D': '4'},
            'correct_answer': 'C',
            'visual': norm,
        }
        self.assertEqual(diagnose_question_visual_coherence(q), [])
        # Unpromoted quadratic for cubic stem fails coherence.
        bad = {**norm, 'curves': [{**norm['curves'][0], 'kind': 'quadratic'}]}
        self.assertIn('function_graph_curve_mismatch: expected cubic', diagnose_question_visual_coherence({**q, 'visual': bad}))

    def test_number_line_inequality_shading_and_open_closed_normalization(self):
        raw_single = {
            'version': 1, 'type': 'number_line',
            'start': -5, 'end': 5, 'step': 1, 'shading': 'right',
            'points': [{'label': 'open', 'value': -2}],
        }
        norm_single = normalize_question_visual(raw_single)
        self.assertEqual(norm_single['points'][0]['style'], 'open')
        self.assertEqual(norm_single['points'][0]['label'], '')
        self.assertTrue(valid_visual(norm_single), diagnose_visual(norm_single))

        raw_between = {
            'version': 1, 'type': 'number_line',
            'start': -4, 'end': 3, 'step': 1, 'shading': 'between',
            'points': [{'label': 'closed', 'value': -3}, {'label': 'open', 'value': 2}],
        }
        norm_between = normalize_question_visual(raw_between)
        self.assertEqual([p['style'] for p in norm_between['points']], ['closed', 'open'])
        self.assertTrue(valid_visual(norm_between), diagnose_visual(norm_between))

    def test_b4_1x100_normalized_to_10x10_passes_each_bar_coherence(self):
        raw = {'version': 1, 'type': 'shaded_grid', 'mode': 'fraction_bars', 'rows': 1, 'columns': 100, 'shaded_per_row': [60]}
        norm = normalize_question_visual(raw)
        q = {
            'question_text': 'Each bar in the diagram represents 1 whole. If each bar is divided into 100 equal parts and 60 parts are shaded in total, what fraction of one whole bar is shaded?',
            'options': {'A': r'$\frac{60}{100}$', 'B': r'$\frac{40}{100}$', 'C': r'$\frac{6}{100}$', 'D': r'$\frac{1}{60}$'},
            'correct_answer': 'A',
            'visual': norm,
        }
        self.assertEqual(diagnose_question_visual_coherence(q), [])
        self.assertTrue(usable_question_visual(q, True))
        self.assertTrue(policy['allow_labels'])

    def test_explicit_unlabeled_rule_for_basic_1_to_3_2d_shapes(self):
        for level in ('Basic 1', 'Basic 2', 'Basic 3'):
            with self.subTest(level=level):
                policy = determine_visual_labeling_policy(
                    ['Compare 2D shapes using their right angles and lengths of sides'],
                    class_level=level,
                    diagram_type='mensuration_shape',
                    strand_name='Geometry and Measurement',
                    sub_strand_name='2D and 3D Shapes',
                )
                self.assertEqual(policy['mode'], 'unlabeled')
                self.assertFalse(policy['allow_measurements'])
                self.assertFalse(policy['allow_labels'])
                self.assertEqual(policy['rule'], 'lower_primary_2d_shapes_unlabeled')

    def test_basic_4_5_perimeter_of_2d_shapes_still_allows_measurements(self):
        for level in ('Basic 4', 'Basic 5'):
            with self.subTest(level=level):
                policy = determine_visual_labeling_policy(
                    ['Calculate the perimeter of 2D shapes'],
                    class_level=level,
                    diagram_type='mensuration_shape',
                    strand_name='Geometry and Measurement',
                    sub_strand_name='2D Shapes',
                )
                self.assertEqual(policy['mode'], 'measurements')
                self.assertTrue(policy['allow_measurements'])

    def test_basic_2_measurement_length_still_allows_measurements(self):
        policy = determine_visual_labeling_policy(
            ['Measure lengths in centimetres'],
            class_level='Basic 2',
            diagram_type='mensuration_shape',
            strand_name='Geometry and Measurement',
            sub_strand_name='Measurement - Length',
        )
        self.assertEqual(policy['mode'], 'measurements')
        self.assertTrue(policy['allow_measurements'])


class AlgebraStrandUpgradesTests(TestCase):
    def test_coordinate_graph_clips_out_of_bounds_line_and_accepts_half_step(self):
        raw = {
            'version': 1, 'type': 'coordinate_graph',
            'x_min': -1, 'x_max': 5, 'y_min': -1, 'y_max': 7, 'step': 0.5,
            'points': [{'x': 1, 'y': 2, 'label': 'A'}, {'x': 3, 'y': 6, 'label': 'B'}],
            'lines': [{'x1': 0, 'y1': 0, 'x2': 4, 'y2': 8, 'label': 'y = 2x'}],
            'show_slope_triangle': True,
        }
        norm = normalize_question_visual(raw)
        self.assertEqual(norm['lines'][0]['x2'], 3.5)
        self.assertEqual(norm['lines'][0]['y2'], 7)
        self.assertTrue(valid_visual(norm), diagnose_visual(norm))

    def test_coordinate_graph_inequalities_and_missing_shading_coherence(self):
        with_ineq = {
            'version': 1, 'type': 'coordinate_graph',
            'x_min': -2, 'x_max': 6, 'y_min': -2, 'y_max': 6, 'step': 1,
            'lines': [{'x1': 0, 'y1': -1, 'x2': 3, 'y2': 5, 'label': 'y = 2x - 1'}],
            'inequalities': [{'a': -2, 'b': 1, 'op': '>=', 'c': -1}, {'a': 1, 'b': 1, 'op': '<=', 'c': 4}],
        }
        self.assertTrue(valid_visual(with_ineq), diagnose_visual(with_ineq))
        q_shaded = {
            'question_text': 'Which point lies in the shaded region shown?',
            'options': {'A': '(1,1)', 'B': '(2,1)', 'C': '(0,4)', 'D': '(5,5)'},
            'correct_answer': 'A',
            'visual': with_ineq,
        }
        self.assertEqual(diagnose_question_visual_coherence(q_shaded), [])
        no_shading = {k: v for k, v in with_ineq.items() if k != 'inequalities'}
        self.assertIn(
            'coordinate_graph_missing_shaded_region',
            diagnose_question_visual_coherence({**q_shaded, 'visual': no_shading}),
        )

    def test_function_graph_cubic_promotion_and_y_step_coarsening(self):
        raw = {
            'version': 1, 'type': 'function_graph', 'x_unit': 'number',
            'x_min': -2, 'x_max': 4, 'x_step': 1,
            'y_min': -4, 'y_max': 9, 'y_step': 1,
            'curves': [{'kind': 'quadratic', 'a': 1, 'b': -3, 'c': -1, 'd': 3, 'label': 'f(x) = x³ - 3x² - x + 3'}],
        }
        norm = normalize_question_visual(raw)
        self.assertEqual(norm['curves'][0]['kind'], 'cubic')
        self.assertEqual(norm['y_step'], 2)
        self.assertTrue(valid_visual(norm), diagnose_visual(norm))
        q = {
            'question_text': 'The graph shows the cubic polynomial f(x) = x³ - 3x² - x + 3. How many real roots?',
            'options': {'A': '1', 'B': '2', 'C': '3', 'D': '4'},
            'correct_answer': 'C',
            'visual': norm,
        }
        self.assertEqual(diagnose_question_visual_coherence(q), [])
        # Unpromoted quadratic for cubic stem fails coherence.
        bad = {**norm, 'curves': [{**norm['curves'][0], 'kind': 'quadratic'}]}
        self.assertIn('function_graph_curve_mismatch: expected cubic', diagnose_question_visual_coherence({**q, 'visual': bad}))

    def test_number_line_inequality_shading_and_open_closed_normalization(self):
        raw_single = {
            'version': 1, 'type': 'number_line',
            'start': -5, 'end': 5, 'step': 1, 'shading': 'right',
            'points': [{'label': 'open', 'value': -2}],
        }
        norm_single = normalize_question_visual(raw_single)
        self.assertEqual(norm_single['points'][0]['style'], 'open')
        self.assertEqual(norm_single['points'][0]['label'], '')
        self.assertTrue(valid_visual(norm_single), diagnose_visual(norm_single))

        raw_between = {
            'version': 1, 'type': 'number_line',
            'start': -4, 'end': 3, 'step': 1, 'shading': 'between',
            'points': [{'label': 'closed', 'value': -3}, {'label': 'open', 'value': 2}],
        }
        norm_between = normalize_question_visual(raw_between)
        self.assertEqual([p['style'] for p in norm_between['points']], ['closed', 'open'])
        self.assertTrue(valid_visual(norm_between), diagnose_visual(norm_between))

    def test_b4_1x100_normalized_to_10x10_passes_each_bar_coherence(self):
        raw = {'version': 1, 'type': 'shaded_grid', 'mode': 'fraction_bars', 'rows': 1, 'columns': 100, 'shaded_per_row': [60]}
        norm = normalize_question_visual(raw)
        q = {
            'question_text': 'Each bar in the diagram represents 1 whole. If each bar is divided into 100 equal parts and 60 parts are shaded in total, what fraction of one whole bar is shaded?',
            'options': {'A': r'$\frac{60}{100}$', 'B': r'$\frac{40}{100}$', 'C': r'$\frac{6}{100}$', 'D': r'$\frac{1}{60}$'},
            'correct_answer': 'A',
            'visual': norm,
        }
        self.assertEqual(diagnose_question_visual_coherence(q), [])
        self.assertTrue(usable_question_visual(q, True))

    def test_enforce_policy_strips_dimensions_and_triangle_labels(self):
        unlabeled_policy = {'mode': 'unlabeled', 'allow_measurements': False, 'allow_labels': False}
        prism = {
            'version': 1,
            'type': 'mensuration_shape',
            'shape': 'triangular_prism',
            'dimensions': {'base': '5 cm', 'height': '4 cm', 'length': '7 cm'},
        }
        cleaned_prism, changed = enforce_visual_labeling_policy(prism, unlabeled_policy)
        self.assertTrue(changed)
        self.assertEqual(cleaned_prism['dimensions'], {})

        tri = {
            'version': 1,
            'type': 'triangle_diagram',
            'variant': 'right',
            'right_angle_at': 'B',
            'vertices': {'A': 'A', 'B': 'B', 'C': 'C'},
            'sides': {'AB': '6 cm', 'BC': '8 cm'},
            'angles': {'C': '37°'},
            'height_label': 'h',
        }
        cleaned_tri, changed_tri = enforce_visual_labeling_policy(tri, unlabeled_policy)
        self.assertTrue(changed_tri)
        self.assertFalse(cleaned_tri['show_vertices'])
        for key in ('vertices', 'sides', 'angles', 'height_label'):
            self.assertNotIn(key, cleaned_tri)

        labeled_policy = {'mode': 'measurements', 'allow_measurements': True, 'allow_labels': True}
        kept_prism, kept_changed = enforce_visual_labeling_policy(prism, labeled_policy)
        self.assertFalse(kept_changed)
        self.assertEqual(kept_prism['dimensions'], prism['dimensions'])

    def test_non_string_dimension_value(self):
        visual = {
            'version': 1,
            'type': 'mensuration_shape',
            'shape': 'rectangle',
            'dimensions': {'length': 8, 'width': '5 cm'},
        }
        ok, errors = diagnose_visual(visual)
        self.assertFalse(ok)
        self.assertTrue(any('invalid_dimension_entry' in e and 'length' in e for e in errors))

    def test_unsupported_visual_type(self):
        ok, errors = diagnose_visual({'version': 1, 'type': 'hologram'})
        self.assertFalse(ok)
        self.assertTrue(any("unsupported_visual_type: 'hologram'" in e for e in errors))

    def test_valid_function_graph_trig_and_quadratic(self):
        sin_graph = {
            'version': 1,
            'type': 'function_graph',
            'x_unit': 'degrees',
            'x_min': 0,
            'x_max': 360,
            'x_step': 90,
            'y_min': -2,
            'y_max': 2,
            'y_step': 1,
            'x_label': 'θ',
            'y_label': 'y',
            'curves': [{'kind': 'sin', 'a': 1, 'b': 1, 'c': 0, 'd': 0, 'label': 'y = sin θ'}],
            'points': [{'x': 90, 'y': 1, 'label': '(90°, 1)'}],
        }
        tan_graph = {
            'version': 1,
            'type': 'function_graph',
            'x_unit': 'degrees',
            'x_min': 0,
            'x_max': 180,
            'x_step': 45,
            'y_min': -5,
            'y_max': 5,
            'y_step': 1,
            'curves': [{'kind': 'tan', 'a': 1, 'b': 1, 'c': 0, 'd': 0}],
            'asymptotes': [90],
            'show_asymptotes': True,
        }
        quad_graph = {
            'version': 1,
            'type': 'function_graph',
            'x_unit': 'number',
            'x_min': -4,
            'x_max': 4,
            'x_step': 1,
            'y_min': -2,
            'y_max': 10,
            'y_step': 2,
            'curves': [{'kind': 'quadratic', 'a': 1, 'b': 0, 'c': -1, 'label': 'y = x² - 1'}],
        }
        for graph in (sin_graph, tan_graph, quad_graph):
            with self.subTest(graph=graph['curves'][0]['kind']):
                ok, errors = diagnose_visual(graph)
                self.assertTrue(ok, errors)
                self.assertEqual(errors, [])

    def test_invalid_function_graph_diagnostics(self):
        bad = {
            'version': 1,
            'type': 'function_graph',
            'x_unit': 'number',
            'x_min': 0,
            'x_max': 1500,
            'x_step': 100,
            'y_min': -2,
            'y_max': 2,
            'y_step': 1,
            'curves': [{'kind': 'quartic'}],
        }
        ok, errors = diagnose_visual(bad)
        self.assertFalse(ok)
        self.assertTrue(any('invalid_x_max' in e for e in errors))
        self.assertTrue(any('unsupported_kind' in e for e in errors))

        too_many = {
            'version': 1,
            'type': 'function_graph',
            'x_unit': 'number',
            'x_min': 0,
            'x_max': 100,
            'x_step': 2,
            'y_min': -2,
            'y_max': 2,
            'y_step': 1,
            'curves': [{'kind': 'linear', 'a': 1, 'b': 0}],
        }
        ok2, errors2 = diagnose_visual(too_many)
        self.assertFalse(ok2)
        self.assertTrue(any('too_many_x_ticks' in e for e in errors2))

    def test_sanitize_function_graph_strips_answer_leaking_label(self):
        q = {
            'question_text': 'Which function is shown in the graph?',
            'options': {'A': '$y = 2\\sin\\theta$', 'B': '$y = \\cos\\theta$'},
            'correct_answer': 'A',
            'visual': {
                'version': 1,
                'type': 'function_graph',
                'x_unit': 'degrees',
                'x_min': 0,
                'x_max': 360,
                'x_step': 90,
                'y_min': -3,
                'y_max': 3,
                'y_step': 1,
                'title': 'Graph of y = 2sinθ',
                'curves': [{'kind': 'sin', 'a': 2, 'label': 'y = 2sinθ'}],
            },
        }
        cleaned = sanitize_question_visual(q)
        self.assertNotIn('title', cleaned['visual'])
        self.assertNotIn('label', cleaned['visual']['curves'][0])
        self.assertEqual(cleaned['answer_visual']['curves'][0]['label'], 'y = 2sinθ')

    def test_normalize_question_visual_defaults_and_coerces_types(self):
        cuboid = normalize_question_visual({
            'type': 'mensuration_shape',
            'shape': 'cuboid',
            'dimensions': {'length': 8, 'width': 4.5, 'height': '3 cm'},
        })
        self.assertEqual(cuboid['version'], 1)
        self.assertEqual(
            cuboid['dimensions'],
            {'length': '8', 'width': '4.5', 'height': '3 cm'},
        )

        unlabeled = normalize_question_visual({
            'type': 'mensuration_shape',
            'shape': 'cube',
            'dimensions': None,
        })
        self.assertEqual(unlabeled['version'], 1)
        self.assertEqual(unlabeled['dimensions'], {})

        angle = normalize_question_visual({
            'version': None,
            'type': 'angle_diagram',
            'variant': 'parallel_transversal',
            'angles': [110, 'x'],
        })
        self.assertEqual(angle['version'], 1)
        self.assertEqual(angle['angles'], ['110°', 'x'])

    def test_sanitize_function_graph_strips_leaked_point_label(self):
        q = {
            'question_text': 'The graph shows $y = \\tan\\theta$. At which value of $\\theta$ does the first vertical asymptote occur?',
            'options': {'A': '$45^\\circ$', 'B': '$90^\\circ$', 'C': '$135^\\circ$', 'D': '$180^\\circ$'},
            'correct_answer': 'B',
            'visual': {
                'version': 1,
                'type': 'function_graph',
                'x_unit': 'degrees',
                'x_min': 0,
                'x_max': 180,
                'x_step': 45,
                'y_min': -5,
                'y_max': 5,
                'y_step': 1,
                'curves': [{'kind': 'tan', 'a': 1, 'b': 1, 'c': 0, 'd': 0}],
                'asymptotes': [90],
                'show_asymptotes': True,
                'points': [
                    {'x': 90, 'y': 0, 'label': '(90°, 0)'},
                    {'x': 45, 'y': 1, 'label': '(45°, 1)'},
                ],
            },
        }
        cleaned = sanitize_question_visual(q)
        self.assertNotIn('label', cleaned['visual']['points'][0])
        self.assertEqual(cleaned['visual']['points'][1]['label'], '(45°, 1)')
        self.assertEqual(cleaned['answer_visual']['points'][0]['label'], '(90°, 0)')

    def test_normalize_triangle_maps_renamed_vertices_and_second_triangle(self):
        visual = normalize_question_visual({
            'type': 'triangle_diagram',
            'variant': 'scalene',
            'vertices': {'A': 'A', 'B': 'B', 'C': 'C'},
            'sides': {'AB': 4, 'BC': '6 cm', 'AC': '5 cm'},
            'second_triangle': {
                'variant': 'scalene',
                'scale': 1.35,
                'vertices': {'A': 'D', 'B': 'E', 'C': 'F'},
                'sides': {'DE': 6, 'EF': 'x', 'DF': '7.5 cm'},
                'angles': {'D': 52},
            },
        })
        self.assertEqual(visual['version'], 1)
        self.assertEqual(visual['sides']['AB'], '4')
        self.assertEqual(
            visual['second_triangle']['sides'],
            {'AB': '6', 'BC': 'x', 'AC': '7.5 cm'},
        )
        self.assertEqual(visual['second_triangle']['angles'], {'A': '52°'})
        ok, errors = diagnose_visual(visual)
        self.assertTrue(ok, errors)

    def test_valid_and_invalid_second_triangle(self):
        valid = {
            'version': 1,
            'type': 'triangle_diagram',
            'variant': 'scalene',
            'vertices': {'A': 'A', 'B': 'B', 'C': 'C'},
            'sides': {'AB': '4 cm', 'BC': '6 cm', 'AC': '5 cm'},
            'second_triangle': {
                'variant': 'scalene',
                'scale': 1.35,
                'vertices': {'A': 'D', 'B': 'E', 'C': 'F'},
                'sides': {'AB': '6 cm', 'BC': 'x', 'AC': '7.5 cm'},
            },
        }
        ok, errors = diagnose_visual(valid)
        self.assertTrue(ok, errors)

        bad = {
            **valid,
            'second_triangle': {
                'variant': 'scalene',
                'scale': 5.0,
                'sides': {'DE': '6 cm'},
            },
        }
        ok2, errors2 = diagnose_visual(bad)
        self.assertFalse(ok2)
        self.assertTrue(any('second_triangle_invalid_scale' in e for e in errors2))
        self.assertTrue(any('second_triangle_invalid_sides_key' in e for e in errors2))

    def test_coherence_rejects_missing_second_triangle_and_missing_unknown(self):
        broken = {
            'question_text': 'In the diagram below, triangle $ABC$ is similar to triangle $DEF$. What is the value of $x$?',
            'options': {'A': '12 cm', 'B': '9 cm', 'C': '15 cm', 'D': '6 cm'},
            'correct_answer': 'B',
            'visual': {
                'version': 1,
                'type': 'triangle_diagram',
                'variant': 'scalene',
                'vertices': {'A': 'A', 'B': 'B', 'C': 'C'},
                'sides': {'AB': '4 cm', 'BC': '6 cm', 'AC': '5 cm'},
            },
        }
        errs = diagnose_question_visual_coherence(broken)
        self.assertIn('missing_second_triangle_in_visual', errs)
        self.assertIn('missing_unknown_in_visual: x', errs)
        self.assertFalse(usable_question_visual(broken, True))

    def test_coherence_accepts_valid_dual_triangle_and_valid_single_questions(self):
        valid_dual = {
            'question_text': 'In the diagram below, triangle $ABC$ is similar to triangle $DEF$. What is the value of $x$?',
            'options': {'A': '12 cm', 'B': '9 cm', 'C': '15 cm', 'D': '6 cm'},
            'correct_answer': 'B',
            'visual': {
                'version': 1,
                'type': 'triangle_diagram',
                'variant': 'scalene',
                'vertices': {'A': 'A', 'B': 'B', 'C': 'C'},
                'sides': {'AB': '4 cm', 'BC': '6 cm', 'AC': '5 cm'},
                'second_triangle': {
                    'variant': 'scalene',
                    'scale': 1.35,
                    'vertices': {'A': 'D', 'B': 'E', 'C': 'F'},
                    'sides': {'AB': '6 cm', 'BC': 'x', 'AC': '7.5 cm'},
                },
            },
        }
        self.assertEqual(diagnose_question_visual_coherence(valid_dual), [])
        self.assertTrue(usable_question_visual(valid_dual, True))

        pythag = {
            'question_text': 'In the right-angled triangle shown, find the value of $x$.',
            'options': {'A': '10 cm', 'B': '12 cm', 'C': '14 cm', 'D': '8 cm'},
            'correct_answer': 'A',
            'visual': {
                'version': 1,
                'type': 'triangle_diagram',
                'variant': 'right',
                'sides': {'AB': '6 cm', 'BC': '8 cm', 'AC': 'x'},
            },
        }
        self.assertEqual(diagnose_question_visual_coherence(pythag), [])

        angle_q = {
            'question_text': 'Find the value of $x$.',
            'options': {'A': '50°', 'B': '60°', 'C': '40°', 'D': '30°'},
            'correct_answer': 'A',
            'visual': {
                'version': 1,
                'type': 'angle_diagram',
                'variant': 'parallel_transversal',
                'angles': ['110°', '2x + 10°'],
            },
        }
        self.assertEqual(diagnose_question_visual_coherence(angle_q), [])

        area_q = {
            'question_text': 'Find the area of the triangle shown.',
            'options': {'A': '24 cm²', 'B': '12 cm²', 'C': '14 cm²', 'D': '20 cm²'},
            'correct_answer': 'B',
            'visual': {
                'version': 1,
                'type': 'triangle_diagram',
                'variant': 'right',
                'type': 'triangle_diagram',
                'variant': 'right',
                'sides': {'AB': '6 cm', 'BC': '4 cm'},
            },
        }
        self.assertEqual(diagnose_question_visual_coherence(area_q), [])

        stem_eq = {
            'question_text': 'The length of the rectangle is $(2x + 1)$ cm and its width is $5$ cm. If the perimeter is $32$ cm, what is the value of $x$?',
            'options': {'A': '5', 'B': '6', 'C': '7', 'D': '8'},
            'correct_answer': 'A',
            'visual': {
                'version': 1,
                'type': 'mensuration_shape',
                'shape': 'rectangle',
                'dimensions': {'width': '5 cm'},
            },
        }
        self.assertEqual(diagnose_question_visual_coherence(stem_eq), [])

    def test_enforce_policy_strips_second_triangle_labels_when_unlabeled(self):
        unlabeled_policy = {'mode': 'unlabeled', 'allow_measurements': False, 'allow_labels': False}
        dual = {
            'version': 1,
            'type': 'triangle_diagram',
            'variant': 'scalene',
            'vertices': {'A': 'A', 'B': 'B', 'C': 'C'},
            'sides': {'AB': '4 cm'},
            'second_triangle': {
                'variant': 'scalene',
                'scale': 1.2,
                'vertices': {'A': 'D', 'B': 'E', 'C': 'F'},
                'sides': {'AB': '6 cm'},
                'angles': {'A': '40°'},
                'height_label': 'h',
            },
        }
        cleaned, changed = enforce_visual_labeling_policy(dual, unlabeled_policy)
        self.assertTrue(changed)
        self.assertFalse(cleaned['show_vertices'])
        self.assertFalse(cleaned['second_triangle']['show_vertices'])
        for key in ('vertices', 'sides', 'angles', 'height_label'):
            self.assertNotIn(key, cleaned['second_triangle'])

    def test_all_13_visual_types_coherence_guards(self):
        # 1. triangle_diagram: missing measurements & impossible angle sum
        self.assertIn(
            'missing_measurements_for_calculation',
            diagnose_question_visual_coherence({
                'question_text': 'Find the hypotenuse of the right triangle shown.',
                'visual': {'version': 1, 'type': 'triangle_diagram', 'variant': 'right', 'sides': {'AB': '6 cm'}},
            }),
        )
        self.assertIn(
            'triangle_angle_sum_impossible',
            diagnose_question_visual_coherence({
                'question_text': 'Find angle $x$.',
                'visual': {
                    'version': 1, 'type': 'triangle_diagram', 'variant': 'scalene',
                    'angles': {'A': '100°', 'B': '90°', 'C': 'x'},
                },
            }),
        )

        # 2. mensuration_shape: shape mismatch & missing dimensions
        self.assertTrue(any(
            'shape_mismatch_with_question' in e
            for e in diagnose_question_visual_coherence({
                'question_text': 'Calculate the volume of the cylinder shown.',
                'visual': {'version': 1, 'type': 'mensuration_shape', 'shape': 'cube', 'dimensions': {'side': '4 cm'}},
            })
        ))
        self.assertIn(
            'missing_dimensions_for_calculation',
            diagnose_question_visual_coherence({
                'question_text': 'Calculate the volume of the cuboid shown.',
                'visual': {'version': 1, 'type': 'mensuration_shape', 'shape': 'cuboid', 'dimensions': {}},
            }),
        )
        # Valid square-base / shape-recognition wording must NOT false-positive.
        self.assertEqual(
            diagnose_question_visual_coherence({
                'question_text': 'Which of the following best describes the cylinder shown?',
                'visual': {'version': 1, 'type': 'mensuration_shape', 'shape': 'cylinder', 'dimensions': {}},
            }),
            [],
        )

        # 3. angle_diagram: overflow & impossible sums
        ok_overflow, overflow_errs = diagnose_visual({
            'version': 1, 'type': 'angle_diagram', 'variant': 'straight_line',
            'angles': ['40°', '50°', '60°', '30°'],
        })
        self.assertFalse(ok_overflow)
        self.assertTrue(any('angle_diagram_overflow' in e for e in overflow_errs))
        self.assertIn(
            'angle_sum_impossible: straight_line',
            diagnose_question_visual_coherence({
                'question_text': 'Find the value of $x$.',
                'visual': {'version': 1, 'type': 'angle_diagram', 'variant': 'straight_line', 'angles': ['120°', '70°', 'x']},
            }),
        )
        self.assertIn(
            'angle_sum_impossible: around_point',
            diagnose_question_visual_coherence({
                'question_text': 'Find the value of $x$.',
                'visual': {'version': 1, 'type': 'angle_diagram', 'variant': 'around_point', 'angles': ['200°', '170°', 'x']},
            }),
        )

        # 4. pie_chart: degree & percent totals
        self.assertIn(
            'pie_chart_degree_total_mismatch',
            diagnose_question_visual_coherence({
                'question_text': 'Find $x$ from the pie chart.',
                'visual': {
                    'version': 1, 'type': 'pie_chart', 'title': 'Items',
                    'slices': [{'label': 'A', 'value': 200, 'display': '200°'}, {'label': 'B', 'value': 190, 'display': '190°'}],
                },
            }),
        )
        self.assertIn(
            'pie_chart_percent_total_mismatch',
            diagnose_question_visual_coherence({
                'question_text': 'Read the pie chart.',
                'visual': {
                    'version': 1, 'type': 'pie_chart', 'title': 'Items',
                    'slices': [{'label': 'A', 'value': 60, 'display': '60%'}, {'label': 'B', 'value': 60, 'display': '60%'}],
                },
            }),
        )
        self.assertEqual(
            diagnose_question_visual_coherence({
                'question_text': 'Find the value of $x$ in the pie chart.',
                'visual': {
                    'version': 1, 'type': 'pie_chart', 'title': 'Fruit',
                    'slices': [
                        {'label': 'Mango', 'value': 90, 'display': '90°'},
                        {'label': 'Orange', 'value': 150, 'display': '150°'},
                        {'label': 'Apple', 'value': 120, 'display': 'x'},
                    ],
                },
            }),
            [],
        )

        # 5. venn_diagram: missing shaded & sum > stated total
        self.assertIn(
            'venn_missing_shaded_regions',
            diagnose_question_visual_coherence({
                'question_text': 'What set is represented by the shaded region?',
                'visual': {
                    'version': 1, 'type': 'venn_diagram', 'sets': 2, 'labels': ['M', 'S'],
                    'regions': {'a_only': 10, 'ab': 5, 'b_only': 8, 'outside': 2},
                },
            }),
        )
        self.assertIn(
            'venn_region_sum_exceeds_total',
            diagnose_question_visual_coherence({
                'question_text': 'In a class of 40 students, use the Venn diagram.',
                'visual': {
                    'version': 1, 'type': 'venn_diagram', 'sets': 2, 'labels': ['M', 'S'],
                    'regions': {'a_only': 20, 'ab': 10, 'b_only': 10, 'outside': 5},
                },
            }),
        )

        # 6. coordinate_graph: missing line, missing 2nd line, missing named point
        self.assertIn(
            'missing_line_in_coordinate_graph',
            diagnose_question_visual_coherence({
                'question_text': 'Find the gradient of the line shown.',
                'visual': {'version': 1, 'type': 'coordinate_graph', 'x_min': -5, 'x_max': 5, 'y_min': -5, 'y_max': 5, 'points': [{'x': 1, 'y': 2}], 'lines': []},
            }),
        )
        self.assertIn(
            'missing_second_line_for_intersection',
            diagnose_question_visual_coherence({
                'question_text': 'Find the point of intersection of the two lines.',
                'visual': {'version': 1, 'type': 'coordinate_graph', 'x_min': -5, 'x_max': 5, 'y_min': -5, 'y_max': 5, 'points': [], 'lines': [{'x1': 0, 'y1': 0, 'x2': 2, 'y2': 2}]},
            }),
        )
        self.assertIn(
            'missing_named_point_in_graph: P',
            diagnose_question_visual_coherence({
                'question_text': 'What are the coordinates of point P?',
                'visual': {'version': 1, 'type': 'coordinate_graph', 'x_min': -5, 'x_max': 5, 'y_min': -5, 'y_max': 5, 'points': [{'x': 1, 'y': 2, 'label': 'A'}], 'lines': []},
            }),
        )

        # 7. function_graph: curve mismatch, hidden asymptotes, missing 2nd curve
        fg_errs = diagnose_question_visual_coherence({
            'question_text': 'From the graph of $y = \\sin\\theta$, find the vertical asymptote of the two curves.',
            'visual': {
                'version': 1, 'type': 'function_graph', 'x_unit': 'degrees',
                'x_min': 0, 'x_max': 360, 'x_step': 90, 'y_min': -2, 'y_max': 2, 'y_step': 1,
                'curves': [{'kind': 'cos', 'a': 1, 'b': 1, 'c': 0, 'd': 0}],
                'show_asymptotes': False,
            },
        })
        self.assertIn('function_graph_curve_mismatch: expected sin', fg_errs)
        self.assertIn('function_graph_asymptotes_hidden', fg_errs)
        self.assertIn('function_graph_missing_second_curve', fg_errs)

        # 8. bar_chart: too few bars & tied max
        self.assertIn(
            'bar_chart_too_few_bars',
            diagnose_question_visual_coherence({
                'question_text': 'Which item has the highest sales?',
                'visual': {'version': 1, 'type': 'bar_chart', 'title': 'Sales', 'value_label': 'Count', 'bars': [{'label': 'A', 'value': 5}]},
            }),
        )
        self.assertIn(
            'bar_chart_tied_extremum: max',
            diagnose_question_visual_coherence({
                'question_text': 'Which fruit has the highest count?',
                'visual': {'version': 1, 'type': 'bar_chart', 'title': 'Fruit', 'value_label': 'Count', 'bars': [{'label': 'Mango', 'value': 8}, {'label': 'Apple', 'value': 8}, {'label': 'Pear', 'value': 3}]},
            }),
        )

        # 9. line_graph: flat extremum & tied max
        self.assertIn(
            'line_graph_flat_extremum',
            diagnose_question_visual_coherence({
                'question_text': 'When was the temperature highest?',
                'visual': {'version': 1, 'type': 'line_graph', 'title': 'Temp', 'x_label': 'Time', 'y_label': '°C', 'points': [{'x': '1', 'y': 20}, {'x': '2', 'y': 20}]},
            }),
        )
        self.assertIn(
            'line_graph_tied_extremum: max',
            diagnose_question_visual_coherence({
                'question_text': 'At which hour was the temperature highest?',
                'visual': {'version': 1, 'type': 'line_graph', 'title': 'Temp', 'x_label': 'Time', 'y_label': '°C', 'points': [{'x': '1', 'y': 20}, {'x': '2', 'y': 30}, {'x': '3', 'y': 30}]},
            }),
        )

        # 10. table: missing unknown k vs valid table header y
        self.assertIn(
            'missing_unknown_in_visual: k',
            diagnose_question_visual_coherence({
                'question_text': 'Find the missing value $k$ in the table.',
                'visual': {'version': 1, 'type': 'table', 'headers': ['x', 'y'], 'rows': [['1', '3'], ['2', '5']]},
            }),
        )
        self.assertEqual(
            diagnose_question_visual_coherence({
                'question_text': 'What is the value of $y$ when $x = 2$?',
                'visual': {'version': 1, 'type': 'table', 'headers': ['x', 'y'], 'rows': [['1', '3'], ['2', '5']]},
            }),
            [],
        )

        # 11. number_line: missing points & named point & sanitizer leak strip
        self.assertIn(
            'number_line_missing_points',
            diagnose_question_visual_coherence({
                'question_text': 'What number is marked at point P?',
                'visual': {'version': 1, 'type': 'number_line', 'start': 0, 'end': 10, 'step': 2, 'points': []},
            }),
        )
        self.assertIn(
            'missing_named_point_in_number_line: P',
            diagnose_question_visual_coherence({
                'question_text': 'What value does point P represent?',
                'visual': {'version': 1, 'type': 'number_line', 'start': 0, 'end': 10, 'step': 2, 'points': [{'label': 'A', 'value': 4}]},
            }),
        )
        sanitized_nl = sanitize_question_visual({
            'question_text': 'What value does point P represent?',
            'options': {'A': '4', 'B': '6'},
            'correct_answer': 'A',
            'visual': {'version': 1, 'type': 'number_line', 'start': 0, 'end': 10, 'step': 2, 'points': [{'label': 'P (4)', 'value': 4}]},
        })
        self.assertEqual(sanitized_nl['visual']['points'][0]['label'], 'P')
        self.assertEqual(sanitized_nl['answer_visual']['points'][0]['label'], 'P (4)')

        # 12. shaded_grid: percentage mismatch vs match
        self.assertIn(
            'shaded_grid_answer_mismatch: percent',
            diagnose_question_visual_coherence({
                'question_text': 'What percentage of the grid is shaded?',
                'options': {'A': '50%', 'B': '25%'},
                'correct_answer': 'A',
                'visual': {'version': 1, 'type': 'shaded_grid', 'rows': 2, 'columns': 2, 'shaded': 1},
            }),
        )
        self.assertEqual(
            diagnose_question_visual_coherence({
                'question_text': 'What percentage of the grid is shaded?',
                'options': {'A': '50%', 'B': '25%'},
                'correct_answer': 'B',
                'visual': {'version': 1, 'type': 'shaded_grid', 'rows': 2, 'columns': 2, 'shaded': 1},
            }),
            [],
        )

        # 13. sequence: missing placeholder vs next term
        self.assertIn(
            'sequence_missing_placeholder',
            diagnose_question_visual_coherence({
                'question_text': 'What is the missing term in the sequence?',
                'visual': {'version': 1, 'type': 'sequence', 'steps': ['2', '4', '6', '8']},
            }),
        )
        self.assertEqual(
            diagnose_question_visual_coherence({
                'question_text': 'What is the next term in the sequence?',
                'visual': {'version': 1, 'type': 'sequence', 'steps': ['2', '4', '6', '8']},
            }),
            [],
        )


@override_settings(
    ALLOWED_HOSTS=['testserver', 'localhost', '127.0.0.1'],
    CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}},
    MATH_DIAGRAM_LAB_ENABLED=True,
)
class PublicMathDiagramGenerationTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.url = '/api/ai-coach/question-generator/public/math-diagrams/generate/'

        math_subject = CurriculumSubject.objects.create(name='Mathematics')
        sci_subject = CurriculumSubject.objects.create(name='Science')
        level = CurriculumLevel.objects.create(name='Basic 5')

        math_strand = CurriculumStrand.objects.create(
            subject=math_subject, level=level, code='B5.3', name='Geometry and Measurement'
        )
        math_sub = CurriculumSubStrand.objects.create(
            strand=math_strand, code='B5.3.1', name='Lines and Shapes'
        )
        math_cs = CurriculumContentStandard.objects.create(
            sub_strand=math_sub, code='B5.3.1.1', description='2D and 3D shapes'
        )
        self.math_indicator = CurriculumIndicator.objects.create(
            content_standard=math_cs,
            code='B5.3.1.1.1',
            description='Identify and describe properties of 2D and 3D shapes',
        )

        sci_strand = CurriculumStrand.objects.create(
            subject=sci_subject, level=level, code='B5.1', name='Diversity of Matter'
        )
        sci_sub = CurriculumSubStrand.objects.create(
            strand=sci_strand, code='B5.1.1', name='Materials'
        )
        sci_cs = CurriculumContentStandard.objects.create(
            sub_strand=sci_sub, code='B5.1.1.1', description='Materials'
        )
        self.sci_indicator = CurriculumIndicator.objects.create(
            content_standard=sci_cs, code='B5.1.1.1.1', description='Classify materials'
        )

    def tearDown(self):
        cache.clear()

    @override_settings(MATH_DIAGRAM_LAB_ENABLED=False)
    def test_returns_404_when_flag_disabled(self):
        res = self.client.post(
            self.url,
            {'topic': '2D and 3D shapes', 'class_level': 'Basic 5', 'quantity': 3},
            format='json',
        )
        self.assertEqual(res.status_code, 404)

    def test_rejects_non_math_indicator(self):
        res = self.client.post(
            self.url,
            {'indicator': self.sci_indicator.pk, 'quantity': 3},
            format='json',
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn('indicator', res.data)

    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    def test_mixed_visual_diagnostics_and_prompt_rendering_for_topic(self, mock_gen):
        ai_questions = [
            {
                'question_text': 'Find the volume of the cuboid shown.',
                'options': {'A': '96 cm³', 'B': '48 cm³', 'C': '24 cm³', 'D': '15 cm³'},
                'correct_answer': 'A',
                'explanation': 'Multiply length, width, and height.',
                'difficulty': 'core',
                'visual': {
                    'version': 1,
                    'type': 'mensuration_shape',
                    'shape': 'cuboid',
                    'dimensions': {'length': '8 cm', 'width': '4 cm', 'height': '3 cm'},
                },
            },
            {
                'question_text': 'Identify the pyramid shown.',
                'options': {'A': 'Pyramid', 'B': 'Cube', 'C': 'Cone', 'D': 'Sphere'},
                'correct_answer': 'A',
                'explanation': 'A pyramid has triangular faces meeting at a vertex.',
                'difficulty': 'core',
                'visual': {
                    'version': 1,
                    'type': 'mensuration_shape',
                    'shape': 'pyramid',
                    'dimensions': {},
                },
            },
            {
                'question_text': 'How many faces does a cube have?',
                'options': {'A': '6', 'B': '4', 'C': '8', 'D': '12'},
                'correct_answer': 'A',
                'explanation': 'A cube has 6 flat square faces.',
                'difficulty': 'core',
            },
        ]
        mock_gen.return_value = ({'questions': ai_questions}, None, 'gemini')

        res = self.client.post(
            self.url,
            {
                'topic': '2D and 3D shapes',
                'class_level': 'Basic 5',
                'quantity': 3,
                'bloom_level': 3,
                'difficulty_level': 'core',
                'diagram_type': 'mensuration_shape',
                'provider_override': 'gemini',
            },
            format='json',
        )

        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data['provider'], 'gemini')
        self.assertEqual(len(res.data['questions']), 1)

        diag = res.data['diagnostics']
        self.assertEqual(diag['raw_count'], 3)
        self.assertEqual(diag['structure_valid_count'], 3)
        self.assertEqual(diag['emitted_visual_count'], 2)
        self.assertEqual(diag['valid_visual_count'], 1)
        self.assertEqual(diag['invalid_visual_count'], 1)
        self.assertEqual(diag['missing_visual_count'], 1)
        self.assertEqual(diag['provider_requested'], 'gemini')

        raw_items = diag['raw_items']
        self.assertEqual(diag['labeling_policy']['mode'], 'unlabeled')
        self.assertEqual(diag['policy_stripped_count'], 1)
        self.assertEqual(raw_items[0]['visual_status'], 'valid')
        self.assertTrue(raw_items[0]['policy_stripped_labels'])
        self.assertEqual(raw_items[0]['visual']['dimensions'], {})
        self.assertEqual(raw_items[1]['visual_status'], 'invalid')
        self.assertTrue(any("unsupported_shape: 'pyramid'" in e for e in raw_items[1]['visual_errors']))
        self.assertNotIn('dimensions_empty', raw_items[1]['visual_errors'])
        self.assertEqual(raw_items[2]['visual_status'], 'missing')

        sent_prompt = mock_gen.call_args.kwargs['prompt']
        sent_system = mock_gen.call_args.kwargs['system_message']
        self.assertNotRegex(sent_prompt, r'\[\[[A-Z][A-Z0-9_]*\]\]')
        self.assertIn('mensuration_shape', sent_prompt)
        self.assertIn('2D and 3D shapes', sent_prompt)
        self.assertIn('UNLABELED ONLY', sent_prompt)
        self.assertNotIn('write a self-contained text question without', sent_prompt.casefold())
        self.assertIn('REQUIRED 6th key', sent_system)
        self.assertEqual(mock_gen.call_args.kwargs['provider_override'], 'gemini')

    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    def test_accepts_math_curriculum_indicator_excludes_strand_measurement_word(self, mock_gen):
        mock_gen.return_value = ({
            'questions': [{
                'question_text': 'Look at the triangular prism shown. How many vertices does it have?',
                'options': {'A': '4', 'B': '5', 'C': '6', 'D': '8'},
                'correct_answer': 'C',
                'explanation': 'A triangular prism has 6 vertices.',
                'difficulty': 'core',
                'visual': {
                    'version': 1,
                    'type': 'mensuration_shape',
                    'shape': 'triangular_prism',
                    'dimensions': {'base': '5 cm', 'height': '4 cm', 'length': '7 cm'},
                },
            }],
        }, None, 'openrouter')

        res = self.client.post(
            self.url,
            {'indicator': self.math_indicator.pk, 'quantity': 1},
            format='json',
        )
        self.assertEqual(res.status_code, 200, res.data)
        diag = res.data['diagnostics']
        self.assertEqual(diag['valid_visual_count'], 1)
        # Umbrella strand is "Geometry and Measurement", but indicator is shape recognition.
        self.assertEqual(diag['labeling_policy']['mode'], 'unlabeled')
        self.assertEqual(diag['policy_stripped_count'], 1)
        self.assertEqual(diag['raw_items'][0]['visual']['dimensions'], {})
        sent_prompt = mock_gen.call_args.kwargs['prompt']
        self.assertIn(self.math_indicator.code, sent_prompt)
        self.assertIn('UNLABELED ONLY', sent_prompt)
        self.assertNotRegex(sent_prompt, r'\[\[[A-Z][A-Z0-9_]*\]\]')
        self.assertIsNone(mock_gen.call_args.kwargs['provider_override'])

    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    def test_mensuration_indicator_preserves_dimensions(self, mock_gen):
        math_strand = self.math_indicator.content_standard.sub_strand.strand
        vol_sub = CurriculumSubStrand.objects.create(
            strand=math_strand, code='B5.3.2', name='Volume'
        )
        vol_cs = CurriculumContentStandard.objects.create(
            sub_strand=vol_sub, code='B5.3.2.1', description='Volume of cuboids'
        )
        vol_ind = CurriculumIndicator.objects.create(
            content_standard=vol_cs,
            code='B5.3.2.1.1',
            description='Calculate the volume of cuboids and cylinders',
        )
        mock_gen.return_value = ({
            'questions': [{
                'question_text': 'Find the volume of the cuboid shown.',
                'options': {'A': '96 cm³', 'B': '48 cm³', 'C': '24 cm³', 'D': '15 cm³'},
                'correct_answer': 'A',
                'explanation': 'Volume equals length × width × height.',
                'difficulty': 'core',
                'visual': {
                    'version': 1,
                    'type': 'mensuration_shape',
                    'shape': 'cuboid',
                    'dimensions': {'length': '8 cm', 'width': '4 cm', 'height': '3 cm'},
                },
            }],
        }, None, 'openrouter')

        res = self.client.post(
            self.url,
            {'indicator': vol_ind.pk, 'quantity': 1},
            format='json',
        )
        self.assertEqual(res.status_code, 200, res.data)
        diag = res.data['diagnostics']
        self.assertEqual(diag['labeling_policy']['mode'], 'measurements')
        self.assertEqual(diag['policy_stripped_count'], 0)
        self.assertEqual(
            diag['raw_items'][0]['visual']['dimensions'],
            {'length': '8 cm', 'width': '4 cm', 'height': '3 cm'},
        )
        sent_prompt = mock_gen.call_args.kwargs['prompt']
        self.assertIn('MEASUREMENTS & LABELS ALLOWED', sent_prompt)

    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    def test_basic_3_2d_shapes_indicator_forces_unlabeled_even_with_measurement_words(self, mock_gen):
        math_subject = CurriculumSubject.objects.get(name='Mathematics')
        b3_level = CurriculumLevel.objects.create(name='Basic 3')
        b3_strand = CurriculumStrand.objects.create(
            subject=math_subject, level=b3_level, code='B3.3', name='Geometry and Measurement'
        )
        b3_sub = CurriculumSubStrand.objects.create(
            strand=b3_strand, code='B3.3.1', name='2D Shapes'
        )
        b3_cs = CurriculumContentStandard.objects.create(
            sub_strand=b3_sub, code='B3.3.1.1', description='Describe 2D shapes'
        )
        b3_ind = CurriculumIndicator.objects.create(
            content_standard=b3_cs,
            code='B3.3.1.1.1',
            description='Compare 2D shapes by their angles and lengths of sides',
        )
        mock_gen.return_value = ({
            'questions': [{
                'question_text': 'Look at the rectangle shown. How many sides does it have?',
                'options': {'A': '3', 'B': '4', 'C': '5', 'D': '6'},
                'correct_answer': 'B',
                'explanation': 'A rectangle has 4 sides.',
                'difficulty': 'core',
                'visual': {
                    'version': 1,
                    'type': 'mensuration_shape',
                    'shape': 'rectangle',
                    'dimensions': {'length': '6 cm', 'width': '3 cm'},
                },
            }],
        }, None, 'openrouter')

        res = self.client.post(
            self.url,
            {'indicator': b3_ind.pk, 'quantity': 1},
            format='json',
        )
        self.assertEqual(res.status_code, 200, res.data)
        diag = res.data['diagnostics']
        self.assertEqual(diag['labeling_policy']['mode'], 'unlabeled')
        self.assertEqual(diag['labeling_policy']['rule'], 'lower_primary_2d_shapes_unlabeled')
        self.assertEqual(diag['policy_stripped_count'], 1)
        self.assertEqual(diag['raw_items'][0]['visual']['dimensions'], {})
        sent_prompt = mock_gen.call_args.kwargs['prompt']
        self.assertIn('UNLABELED ONLY', sent_prompt)

    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    def test_math_diagram_lab_flags_incoherent_question_as_invalid(self, mock_gen):
        mock_gen.return_value = ({
            'questions': [{
                'question_text': 'In the diagram below, triangle $ABC$ is similar to triangle $DEF$. What is the value of $x$?',
                'options': {'A': '12 cm', 'B': '9 cm', 'C': '15 cm', 'D': '6 cm'},
                'correct_answer': 'B',
                'explanation': 'Scale factor is 1.5.',
                'difficulty': 'core',
                'visual': {
                    'version': 1,
                    'type': 'triangle_diagram',
                    'variant': 'scalene',
                    'vertices': {'A': 'A', 'B': 'B', 'C': 'C'},
                    'sides': {'AB': '4 cm', 'BC': '6 cm', 'AC': '5 cm'},
                },
            }],
        }, None, 'openrouter')

        res = self.client.post(
            self.url,
            {
                'topic': 'Similar triangles',
                'class_level': 'JHS 3',
                'quantity': 1,
                'diagram_type': 'triangle_diagram',
            },
            format='json',
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(len(res.data['questions']), 0)
        diag = res.data['diagnostics']
        self.assertEqual(diag['valid_visual_count'], 0)
        self.assertEqual(diag['invalid_visual_count'], 1)
        errs = diag['raw_items'][0]['visual_errors']
        self.assertIn('missing_second_triangle_in_visual', errs)
        self.assertIn('missing_unknown_in_visual: x', errs)


class MathVisualPolicyUnitTests(TestCase):
    def setUp(self):
        self.math_subject = CurriculumSubject.objects.create(name='Mathematics')
        self.add_math_subject = CurriculumSubject.objects.create(name='Additional Mathematics')

        b2 = CurriculumLevel.objects.create(name='Basic 2')
        b2_strand = CurriculumStrand.objects.create(
            subject=self.math_subject, level=b2, code='B2.3', name='Geometry and Measurement'
        )
        b2_sub = CurriculumSubStrand.objects.create(
            strand=b2_strand, code='B2.3.1', name='Lines and Shapes'
        )
        b2_cs = CurriculumContentStandard.objects.create(
            sub_strand=b2_sub, code='B2.3.1.1', description='Describe 2D shapes'
        )
        self.b2_2d_ind = CurriculumIndicator.objects.create(
            content_standard=b2_cs,
            code='B2.3.1.1.1',
            description='Identify and describe 2D shapes such as triangles, squares, and circles',
        )

        b3 = CurriculumLevel.objects.create(name='Basic 3')
        b3_strand = CurriculumStrand.objects.create(
            subject=self.math_subject, level=b3, code='B3.3', name='Geometry and Measurement'
        )
        b3_sub = CurriculumSubStrand.objects.create(
            strand=b3_strand, code='B3.3.3', name='Measurement - Mass and Capacity'
        )
        b3_cs = CurriculumContentStandard.objects.create(
            sub_strand=b3_sub, code='B3.3.3.2', description='Measure mass and capacity'
        )
        self.b3_mass_ind = CurriculumIndicator.objects.create(
            content_standard=b3_cs,
            code='B3.3.3.2.1',
            description='Convert between kilograms and grams, litres and millilitres',
        )

        shs3 = CurriculumLevel.objects.create(name='SHS 3')
        shs3_strand = CurriculumStrand.objects.create(
            subject=self.add_math_subject,
            level=shs3,
            code='3.2',
            name='Geometric Reasoning and Measurement',
        )
        shs3_sub = CurriculumSubStrand.objects.create(
            strand=shs3_strand, code='3.2.2', name='Trigonometry'
        )
        cs1 = CurriculumContentStandard.objects.create(
            sub_strand=shs3_sub, code='3.2.2.CS.1', description='Trigonometric graphs'
        )
        self.shs3_trig_graph_ind = CurriculumIndicator.objects.create(
            content_standard=cs1,
            code='3.2.2.L1.1',
            description='Sketch basic trigonometric graphs by hand and analyse their properties in the unit circle.',
        )
        cs2 = CurriculumContentStandard.objects.create(
            sub_strand=shs3_sub, code='3.2.2.CS.2', description='Compound angle identities'
        )
        self.shs3_compound_ind = CurriculumIndicator.objects.create(
            content_standard=cs2,
            code='3.2.2.L1.1',
            description='Review compound angle identities and simplify trigonometric expressions.',
        )

    def test_no_diagram_audit_map_has_91_entries(self):
        self.assertEqual(len(GEOMETRY_NO_DIAGRAM_INDICATORS), 91)

    def test_resolve_indicator_visual_profile(self):
        b2_profile = resolve_indicator_visual_profile(self.b2_2d_ind)
        self.assertEqual(b2_profile['diagram_suitability'], 'high')
        self.assertFalse(b2_profile['labeling_policy']['allow_measurements'])
        self.assertIn('mensuration_shape', b2_profile['preferred_visual_types'])

        b3_profile = resolve_indicator_visual_profile(self.b3_mass_ind)
        self.assertEqual(b3_profile['diagram_suitability'], 'none')
        self.assertEqual(b3_profile['preferred_visual_types'], [])

        # Same indicator code 3.2.2.L1.1 under different Content Standards must resolve differently.
        trig_profile = resolve_indicator_visual_profile(self.shs3_trig_graph_ind)
        self.assertEqual(trig_profile['diagram_suitability'], 'high')
        self.assertIn('function_graph', trig_profile['preferred_visual_types'])

        compound_profile = resolve_indicator_visual_profile(self.shs3_compound_ind)
        self.assertEqual(compound_profile['diagram_suitability'], 'none')

    def test_build_narrowed_visual_schemas_filters_sections(self):
        narrowed = build_narrowed_visual_schemas(['function_graph'])
        self.assertIn('function_graph', narrowed)
        self.assertIn('STRICT RULES', narrowed)
        self.assertNotIn('venn_diagram', narrowed)
        self.assertNotIn('pie_chart', narrowed)

    def test_build_math_visual_prompt_block_modes(self):
        b2_profile = resolve_indicator_visual_profile(self.b2_2d_ind)
        b3_profile = resolve_indicator_visual_profile(self.b3_mass_ind)

        single_one = build_math_visual_prompt_block([b2_profile], 'more', 1)
        self.assertTrue(single_one['should_request_visuals'])
        self.assertTrue(single_one['use_diagram_only_prompt'])
        self.assertFalse(single_one['use_split_batch'])

        single_more = build_math_visual_prompt_block([b2_profile], 'more', 3)
        self.assertTrue(single_more['should_request_visuals'])
        self.assertTrue(single_more['use_split_batch'])
        self.assertFalse(single_more['use_diagram_only_prompt'])
        self.assertEqual(single_more['min_diagrams'], 2)
        self.assertEqual(single_more['target_diagrams'], 2)

        single_none = build_math_visual_prompt_block([b3_profile], 'more', 3)
        self.assertFalse(single_none['should_request_visuals'])
        self.assertFalse(single_none['use_diagram_only_prompt'])
        self.assertEqual(single_none['diagram_suitability'], 'none')

        mixed = build_math_visual_prompt_block([b2_profile, b3_profile], 'more', 4)
        self.assertTrue(mixed['should_request_visuals'])
        self.assertTrue(mixed['use_split_batch'])
        self.assertEqual(mixed['diagram_indicator_ids'], [self.b2_2d_ind.pk])
        self.assertEqual(mixed['text_indicator_ids'], [self.b3_mass_ind.pk])

    def test_calculate_diagram_quota_matrix(self):
        expected_all_diag = [
            # (qty, auto_min, auto_target, more_min, more_target)
            (1, 1, 1, 1, 1),
            (3, 1, 1, 2, 2),
            (5, 2, 2, 2, 3),
            (8, 3, 3, 4, 4),
            (10, 3, 3, 4, 5),
            (15, 5, 5, 6, 8),
            (20, 6, 6, 8, 10),
            (40, 12, 12, 16, 20),
        ]
        for qty, a_min, a_tgt, m_min, m_tgt in expected_all_diag:
            with self.subTest(qty=qty, mode='auto'):
                q = calculate_diagram_quota(qty, 1, 1, 'auto')
                self.assertEqual((q['min_diagrams'], q['target_diagrams']), (a_min, a_tgt))
                self.assertEqual(q['target_diagrams'] + q['text_count'], qty)
            with self.subTest(qty=qty, mode='more'):
                q = calculate_diagram_quota(qty, 1, 1, 'more')
                self.assertEqual((q['min_diagrams'], q['target_diagrams']), (m_min, m_tgt))
                self.assertEqual(q['target_diagrams'] + q['text_count'], qty)
            with self.subTest(qty=qty, mode='none'):
                q = calculate_diagram_quota(qty, 1, 1, 'none')
                self.assertEqual((q['min_diagrams'], q['target_diagrams'], q['text_count']), (0, 0, qty))

        # Zero diagram indicators always yield 0 even under 'more'.
        zero = calculate_diagram_quota(10, 2, 0, 'more')
        self.assertEqual((zero['min_diagrams'], zero['target_diagrams'], zero['text_count']), (0, 0, 10))

        # Mixed selection caps eligible slots proportionally without starving text indicators.
        mixed = calculate_diagram_quota(10, 5, 1, 'more')
        self.assertEqual(mixed['eligible_slots'], 2)
        self.assertEqual(mixed['target_diagrams'], 2)
        self.assertEqual(mixed['text_count'], 8)

    def test_interleave_questions_spreads_diagrams(self):
        merged = interleave_questions(['D1', 'D2', 'D3'], ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'])
        self.assertEqual(len(merged), 10)
        diag_positions = [i for i, item in enumerate(merged) if item.startswith('D')]
        self.assertEqual(diag_positions, [0, 3, 6])

    def test_resolve_profile_reads_db_fields_first(self):
        b2_sub = self.b2_2d_ind.content_standard.sub_strand
        data_cs = CurriculumContentStandard.objects.create(
            sub_strand=b2_sub, code='B2.4.1.1', description='Data tables'
        )
        table_ind = CurriculumIndicator.objects.create(
            content_standard=data_cs,
            code='B2.4.1.1.1',
            description='Organize data into simple tables',
            needs_diagram=True,
            diagram_types=['table', 'bar_chart'],
            allow_diagram_labels=True,
            diagram_note='Organize data in tables and bar charts.',
        )
        profile = resolve_indicator_visual_profile(table_ind)
        self.assertEqual(profile['diagram_suitability'], 'high')
        self.assertEqual(profile['preferred_visual_types'], ['table', 'bar_chart'])
        self.assertTrue(profile['labeling_policy']['allow_measurements'])
        self.assertEqual(profile['reason'], 'Organize data in tables and bar charts.')

        cfg = QuestionGeneratorConfig(indicator=table_ind, name='test')
        ctx = cfg.get_context_for_ai()
        self.assertTrue(ctx['indicator']['needs_diagram'])
        self.assertEqual(ctx['indicator']['diagram_types'], ['table', 'bar_chart'])
        self.assertTrue(ctx['indicator']['allow_diagram_labels'])


@override_settings(
    ALLOWED_HOSTS=['testserver', 'localhost', '127.0.0.1'],
    CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}},
    LEARNER_QUESTION_VISUALS_ENABLED=True,
    ENHANCED_MATH_VISUALS_ENABLED=True,
    PUBLIC_AI_LESSON_PLAN_THROTTLING_ENABLED=False,
)
class ProductionMathVisualIntegrationTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.url = '/api/ai-coach/question-generator/public/generate/'

        self.math_subject = CurriculumSubject.objects.create(name='Mathematics')
        self.add_math_subject = CurriculumSubject.objects.create(name='Additional Mathematics')

        b2 = CurriculumLevel.objects.create(name='Basic 2')
        b2_strand = CurriculumStrand.objects.create(
            subject=self.math_subject, level=b2, code='B2.3', name='Geometry and Measurement'
        )
        b2_sub = CurriculumSubStrand.objects.create(
            strand=b2_strand, code='B2.3.1', name='Lines and Shapes'
        )
        b2_cs = CurriculumContentStandard.objects.create(
            sub_strand=b2_sub, code='B2.3.1.1', description='Describe 2D shapes'
        )
        self.b2_2d_ind = CurriculumIndicator.objects.create(
            content_standard=b2_cs,
            code='B2.3.1.1.1',
            description='Identify and describe 2D shapes such as triangles, squares, and circles',
        )

        b3 = CurriculumLevel.objects.create(name='Basic 3')
        b3_strand = CurriculumStrand.objects.create(
            subject=self.math_subject, level=b3, code='B3.3', name='Geometry and Measurement'
        )
        b3_sub = CurriculumSubStrand.objects.create(
            strand=b3_strand, code='B3.3.3', name='Measurement - Mass and Capacity'
        )
        b3_cs = CurriculumContentStandard.objects.create(
            sub_strand=b3_sub, code='B3.3.3.2', description='Measure mass and capacity'
        )
        self.b3_mass_ind = CurriculumIndicator.objects.create(
            content_standard=b3_cs,
            code='B3.3.3.2.1',
            description='Convert between kilograms and grams, litres and millilitres',
        )

        shs3 = CurriculumLevel.objects.create(name='SHS 3')
        shs3_strand = CurriculumStrand.objects.create(
            subject=self.add_math_subject,
            level=shs3,
            code='3.2',
            name='Geometric Reasoning and Measurement',
        )
        shs3_sub = CurriculumSubStrand.objects.create(
            strand=shs3_strand, code='3.2.2', name='Trigonometry'
        )
        cs1 = CurriculumContentStandard.objects.create(
            sub_strand=shs3_sub, code='3.2.2.CS.1', description='Trigonometric graphs'
        )
        self.shs3_trig_graph_ind = CurriculumIndicator.objects.create(
            content_standard=cs1,
            code='3.2.2.L1.1',
            description='Sketch basic trigonometric graphs by hand and analyse their properties in the unit circle.',
        )

    def tearDown(self):
        cache.clear()

    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    def test_basic_2_2d_shapes_uses_diagram_only_prompt_normalizes_and_strips_labels(self, mock_gen):
        mock_gen.return_value = ({
            'questions': [{
                'question_text': 'Look at the shape shown. How many sides does it have?',
                'options': {'A': '3', 'B': '4', 'C': '5', 'D': '6'},
                'correct_answer': 'B',
                'explanation': 'A rectangle has 4 sides.',
                'difficulty': 'core',
                'visual': {
                    # Intentionally omit version and pass numeric dimensions to test normalization + stripping.
                    'type': 'mensuration_shape',
                    'shape': 'rectangle',
                    'dimensions': {'length': 8, 'width': 4},
                },
            }],
        }, None, 'openrouter')

        res = self.client.post(
            self.url,
            {
                'indicator': self.b2_2d_ind.pk,
                'quantity': 1,
                'bloom_level': 3,
                'difficulty_level': 'core',
                'visual_mode': 'more',
            },
            format='json',
        )

        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data['visual_summary']['diagram_suitability'], 'high')
        self.assertEqual(res.data['visual_summary']['policy_stripped'], 1)
        self.assertEqual(res.data['visual_summary']['visuals_delivered'], 1)
        self.assertEqual(res.data['visual_summary']['visuals_rejected'], 0)
        self.assertEqual(res.data['questions'][0]['visual']['version'], 1)
        self.assertEqual(res.data['questions'][0]['visual']['dimensions'], {})

        sent_system = mock_gen.call_args.kwargs['system_message']
        sent_prompt = mock_gen.call_args.kwargs['prompt']
        self.assertIn('REQUIRED 6th key', sent_system)
        self.assertIn('UNLABELED ONLY', sent_prompt)
        self.assertNotRegex(sent_prompt, r'\[\[[A-Z][A-Z0-9_]*\]\]')

    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    def test_no_diagram_indicator_omits_visual_schemas_and_reports_none(self, mock_gen):
        mock_gen.return_value = ({
            'questions': [{
                'question_text': 'Convert 3 kilograms to grams.',
                'options': {'A': '30 g', 'B': '300 g', 'C': '3000 g', 'D': '30000 g'},
                'correct_answer': 'C',
                'explanation': '1 kg = 1000 g, so 3 kg = 3000 g.',
                'difficulty': 'core',
            }],
        }, None, 'openrouter')

        res = self.client.post(
            self.url,
            {
                'indicator': self.b3_mass_ind.pk,
                'quantity': 1,
                'bloom_level': 3,
                'difficulty_level': 'core',
                'visual_mode': 'more',
            },
            format='json',
        )

        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data['visual_summary']['diagram_suitability'], 'none')
        self.assertEqual(res.data['visual_summary']['visuals_delivered'], 0)
        self.assertTrue(res.data['visual_summary'].get('no_diagram_reason'))
        self.assertNotIn('visual', res.data['questions'][0])

        sent_prompt = mock_gen.call_args.kwargs['prompt']
        self.assertIn('Do not include a "visual" field', sent_prompt)
        self.assertNotIn('mensuration_shape', sent_prompt)

    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    def test_shs3_trig_graph_narrows_to_function_graph_and_strips_leaked_point_label(self, mock_gen):
        mock_gen.return_value = ({
            'questions': [{
                'question_text': 'The graph shows $y = \\tan\\theta$ for $0^\\circ \\le \\theta < 180^\\circ$. At which value of $\\theta$ does the first vertical asymptote occur?',
                'options': {'A': '$45^\\circ$', 'B': '$90^\\circ$', 'C': '$135^\\circ$', 'D': '$180^\\circ$'},
                'correct_answer': 'B',
                'explanation': 'The tangent function has a vertical asymptote at 90 degrees.',
                'difficulty': 'core',
                'visual': {
                    'version': 1,
                    'type': 'function_graph',
                    'x_unit': 'degrees',
                    'x_min': 0,
                    'x_max': 180,
                    'x_step': 45,
                    'y_min': -5,
                    'y_max': 5,
                    'y_step': 1,
                    'curves': [{'kind': 'tan', 'a': 1, 'b': 1, 'c': 0, 'd': 0}],
                    'asymptotes': [90],
                    'show_asymptotes': True,
                    'points': [{'x': 90, 'y': 0, 'label': '(90°, 0)'}],
                },
            }],
        }, None, 'openrouter')

        res = self.client.post(
            self.url,
            {
                'indicator': self.shs3_trig_graph_ind.pk,
                'quantity': 1,
                'bloom_level': 3,
                'difficulty_level': 'core',
                'visual_mode': 'more',
            },
            format='json',
        )

        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data['visual_summary']['diagram_suitability'], 'high')
        self.assertEqual(res.data['visual_summary']['visuals_delivered'], 1)
        q = res.data['questions'][0]
        self.assertNotIn('label', q['visual']['points'][0])
        self.assertEqual(q['answer_visual']['points'][0]['label'], '(90°, 0)')

        sent_prompt = mock_gen.call_args.kwargs['prompt']
        self.assertIn('function_graph', sent_prompt)
        self.assertNotIn('venn_diagram', sent_prompt)
        self.assertNotIn('pie_chart', sent_prompt)

    @override_settings(ENHANCED_MATH_VISUALS_ENABLED=False)
    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    def test_feature_flag_disabled_omits_visual_summary(self, mock_gen):
        mock_gen.return_value = ({
            'questions': [{
                'question_text': 'Convert 3 kilograms to grams.',
                'options': {'A': '30 g', 'B': '300 g', 'C': '3000 g', 'D': '30000 g'},
                'correct_answer': 'C',
                'explanation': '1 kg = 1000 g, so 3 kg = 3000 g.',
                'difficulty': 'core',
            }],
        }, None, 'openrouter')

        res = self.client.post(
            self.url,
            {
                'indicator': self.b3_mass_ind.pk,
                'quantity': 1,
                'bloom_level': 3,
                'difficulty_level': 'core',
                'visual_mode': 'more',
            },
            format='json',
        )

        self.assertEqual(res.status_code, 200, res.data)
        self.assertNotIn('visual_summary', res.data)

    @staticmethod
    def _make_diagram_question(idx, indicator_ids=None, valid=True):
        q = {
            'question_text': f'Look at shape {idx}. How many sides does it have?',
            'options': {'A': '3', 'B': '4', 'C': '5', 'D': '6'},
            'correct_answer': 'B',
            'explanation': 'A rectangle has 4 sides.',
            'difficulty': 'core',
            'visual': (
                {
                    'version': 1,
                    'type': 'mensuration_shape',
                    'shape': 'rectangle',
                    'dimensions': {},
                }
                if valid
                else {
                    'version': 1,
                    'type': 'mensuration_shape',
                    'shape': 'pyramid',
                    'dimensions': {},
                }
            ),
        }
        if indicator_ids is not None:
            q['indicator_ids'] = indicator_ids
        return q

    @staticmethod
    def _make_text_question(idx, indicator_ids=None):
        q = {
            'question_text': f'Question {idx}: Convert {idx + 1} kilograms to grams.',
            'options': {'A': '30 g', 'B': '300 g', 'C': f'{(idx + 1) * 1000} g', 'D': '30000 g'},
            'correct_answer': 'C',
            'explanation': '1 kg = 1000 g.',
            'difficulty': 'core',
        }
        if indicator_ids is not None:
            q['indicator_ids'] = indicator_ids
        return q

    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    def test_split_batch_q10_auto_delivers_3_interleaved_diagrams(self, mock_gen):
        self.b2_2d_ind.needs_diagram = True
        self.b2_2d_ind.diagram_types = ['mensuration_shape']
        self.b2_2d_ind.allow_diagram_labels = False
        self.b2_2d_ind.save()

        def fake_gen(prompt, system_message, **kwargs):
            if 'REQUIRED 6th key' in system_message:
                return ({'questions': [self._make_diagram_question(i) for i in range(4)]}, None, 'openrouter')
            return ({'questions': [self._make_text_question(i) for i in range(8)]}, None, 'openrouter')

        mock_gen.side_effect = fake_gen
        res = self.client.post(
            self.url,
            {
                'indicator': self.b2_2d_ind.pk,
                'quantity': 10,
                'bloom_level': 3,
                'difficulty_level': 'core',
                'visual_mode': 'auto',
            },
            format='json',
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(mock_gen.call_count, 2)
        self.assertEqual(len(res.data['questions']), 10)
        summary = res.data['visual_summary']
        self.assertEqual(summary['target_min'], 3)
        self.assertEqual(summary['target_max'], 3)
        self.assertEqual(summary['visuals_delivered'], 3)
        self.assertTrue(summary['quota_met'])
        diag_positions = [i for i, q in enumerate(res.data['questions']) if q.get('visual')]
        self.assertEqual(diag_positions, [0, 3, 6])

    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    def test_split_batch_q10_more_delivers_5_diagrams(self, mock_gen):
        self.b2_2d_ind.needs_diagram = True
        self.b2_2d_ind.diagram_types = ['mensuration_shape']
        self.b2_2d_ind.allow_diagram_labels = False
        self.b2_2d_ind.save()

        def fake_gen(prompt, system_message, **kwargs):
            if 'REQUIRED 6th key' in system_message:
                return ({'questions': [self._make_diagram_question(i) for i in range(6)]}, None, 'openrouter')
            return ({'questions': [self._make_text_question(i) for i in range(6)]}, None, 'openrouter')

        mock_gen.side_effect = fake_gen
        res = self.client.post(
            self.url,
            {
                'indicator': self.b2_2d_ind.pk,
                'quantity': 10,
                'bloom_level': 3,
                'difficulty_level': 'core',
                'visual_mode': 'more',
            },
            format='json',
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(mock_gen.call_count, 2)
        summary = res.data['visual_summary']
        self.assertEqual(summary['target_min'], 4)
        self.assertEqual(summary['target_max'], 5)
        self.assertEqual(summary['visuals_delivered'], 5)
        self.assertTrue(summary['quota_met'])

    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    def test_split_batch_q5_auto_2_and_more_3(self, mock_gen):
        self.b2_2d_ind.needs_diagram = True
        self.b2_2d_ind.diagram_types = ['mensuration_shape']
        self.b2_2d_ind.save()

        def fake_gen(prompt, system_message, **kwargs):
            if 'REQUIRED 6th key' in system_message:
                return ({'questions': [self._make_diagram_question(i) for i in range(4)]}, None, 'openrouter')
            return ({'questions': [self._make_text_question(i) for i in range(4)]}, None, 'openrouter')

        mock_gen.side_effect = fake_gen
        res_auto = self.client.post(
            self.url,
            {'indicator': self.b2_2d_ind.pk, 'quantity': 5, 'bloom_level': 3, 'difficulty_level': 'core', 'visual_mode': 'auto'},
            format='json',
        )
        self.assertEqual(res_auto.status_code, 200, res_auto.data)
        self.assertEqual(res_auto.data['visual_summary']['visuals_delivered'], 2)
        self.assertTrue(res_auto.data['visual_summary']['quota_met'])

        res_more = self.client.post(
            self.url,
            {'indicator': self.b2_2d_ind.pk, 'quantity': 5, 'bloom_level': 3, 'difficulty_level': 'core', 'visual_mode': 'more'},
            format='json',
        )
        self.assertEqual(res_more.status_code, 200, res_more.data)
        self.assertEqual(res_more.data['visual_summary']['visuals_delivered'], 3)
        self.assertTrue(res_more.data['visual_summary']['quota_met'])

    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    def test_split_batch_buffer_absorbs_invalid_visual(self, mock_gen):
        self.b2_2d_ind.needs_diagram = True
        self.b2_2d_ind.diagram_types = ['mensuration_shape']
        self.b2_2d_ind.save()

        def fake_gen(prompt, system_message, **kwargs):
            if 'REQUIRED 6th key' in system_message:
                qs = [self._make_diagram_question(0, valid=False)] + [
                    self._make_diagram_question(i, valid=True) for i in range(1, 4)
                ]
                return ({'questions': qs}, None, 'openrouter')
            return ({'questions': [self._make_text_question(i) for i in range(8)]}, None, 'openrouter')

        mock_gen.side_effect = fake_gen
        res = self.client.post(
            self.url,
            {'indicator': self.b2_2d_ind.pk, 'quantity': 10, 'bloom_level': 3, 'difficulty_level': 'core', 'visual_mode': 'auto'},
            format='json',
        )
        self.assertEqual(res.status_code, 200, res.data)
        summary = res.data['visual_summary']
        self.assertEqual(summary['visuals_delivered'], 3)
        self.assertEqual(summary['visuals_rejected'], 1)
        self.assertTrue(summary['quota_met'])

    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    def test_split_batch_mixed_indicators_only_diagrams_eligible_indicator(self, mock_gen):
        b2_level = self.b2_2d_ind.content_standard.sub_strand.strand.level
        b2_strand = self.b2_2d_ind.content_standard.sub_strand.strand
        b2_sub2 = CurriculumSubStrand.objects.create(strand=b2_strand, code='B2.3.3', name='Measurement')
        b2_cs2 = CurriculumContentStandard.objects.create(sub_strand=b2_sub2, code='B2.3.3.1', description='Mass')
        b2_text_ind = CurriculumIndicator.objects.create(
            content_standard=b2_cs2,
            code='B2.3.3.1.1',
            description='Compare masses using words',
            needs_diagram=False,
            diagram_types=[],
        )
        self.b2_2d_ind.needs_diagram = True
        self.b2_2d_ind.diagram_types = ['mensuration_shape']
        self.b2_2d_ind.save()

        def fake_gen(prompt, system_message, **kwargs):
            if 'REQUIRED 6th key' in system_message:
                return ({'questions': [self._make_diagram_question(i) for i in range(6)]}, None, 'openrouter')
            return ({'questions': [self._make_text_question(i, indicator_ids=[b2_text_ind.pk]) for i in range(6)]}, None, 'openrouter')

        mock_gen.side_effect = fake_gen
        res = self.client.post(
            self.url,
            {
                'indicators': [self.b2_2d_ind.pk, b2_text_ind.pk],
                'quantity': 10,
                'bloom_level': 3,
                'difficulty_level': 'core',
                'visual_mode': 'more',
            },
            format='json',
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(mock_gen.call_count, 2)
        for q in res.data['questions']:
            if q.get('visual'):
                self.assertIn(self.b2_2d_ind.pk, q['indicator_ids'])
                self.assertNotIn(b2_text_ind.pk, q['indicator_ids'])
            else:
                self.assertIn(b2_text_ind.pk, q['indicator_ids'])
        self.assertEqual(res.data['visual_summary']['diagram_indicators_count'], 1)
        self.assertEqual(res.data['visual_summary']['total_indicators_count'], 2)
        self.assertTrue(res.data['visual_summary']['quota_met'])

    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    def test_non_math_subject_uses_single_legacy_call(self, mock_gen):
        social = CurriculumSubject.objects.create(name='Social Studies')
        b5 = CurriculumLevel.objects.create(name='Basic 5')
        s_strand = CurriculumStrand.objects.create(subject=social, level=b5, code='B5.1', name='Environment')
        s_sub = CurriculumSubStrand.objects.create(strand=s_strand, code='B5.1.1', name='Mapping')
        s_cs = CurriculumContentStandard.objects.create(sub_strand=s_sub, code='B5.1.1.1', description='Mapping')
        social_ind = CurriculumIndicator.objects.create(content_standard=s_cs, code='B5.1.1.1.1', description='Read simple maps')

        mock_gen.return_value = ({'questions': [self._make_text_question(i) for i in range(5)]}, None, 'openrouter')
        res = self.client.post(
            self.url,
            {'indicator': social_ind.pk, 'quantity': 5, 'bloom_level': 3, 'difficulty_level': 'core', 'visual_mode': 'more'},
            format='json',
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(mock_gen.call_count, 1)
        self.assertNotIn('visual_summary', res.data)

    def test_curriculum_apis_expose_diagram_fields(self):
        self.b2_2d_ind.needs_diagram = True
        self.b2_2d_ind.diagram_types = ['table', 'bar_chart']
        self.b2_2d_ind.allow_diagram_labels = True
        self.b2_2d_ind.diagram_note = 'Supports tables and bar charts.'
        self.b2_2d_ind.save()

        tree_res = self.client.get('/api/lessons/tree/', {'subject': 'Mathematics', 'level': 'Basic 2'})
        self.assertEqual(tree_res.status_code, 200)
        ind_node = tree_res.data['strands'][0]['sub_strands'][0]['content_standards'][0]['indicators'][0]
        self.assertTrue(ind_node['needs_diagram'])
        self.assertEqual(ind_node['diagram_types'], ['table', 'bar_chart'])
        self.assertTrue(ind_node['allow_diagram_labels'])
        self.assertEqual(ind_node['diagram_note'], 'Supports tables and bar charts.')

        ind_res = self.client.get('/api/ai-coach/question-generator/public/indicators/')
        self.assertEqual(ind_res.status_code, 200)
        rows = ind_res.data.get('results', ind_res.data)
        matched = next(r for r in rows if r['id'] == self.b2_2d_ind.pk)
        self.assertTrue(matched['needs_diagram'])
        self.assertEqual(matched['diagram_types'], ['table', 'bar_chart'])
        self.assertEqual(matched['diagram_note'], 'Supports tables and bar charts.')


class ShadedGridFractionBarsTests(TestCase):
    def test_fraction_bars_improper_and_mixed_answers_pass(self):
        visual = {
            'version': 1,
            'type': 'shaded_grid',
            'mode': 'fraction_bars',
            'rows': 3,
            'columns': 5,
            'shaded_per_row': [2, 2, 2],
        }
        self.assertTrue(valid_visual(visual))
        for ans in (r'$\frac{6}{5}$', r'$1\frac{1}{5}$'):
            q = {
                'question_text': 'Each bar in the diagram represents 1 whole. If 3 bars are each divided into 5 equal parts and 2 parts from each bar are shaded, what fraction of a whole bar is shaded in total?',
                'options': {'A': ans, 'B': r'$\frac{2}{5}$', 'C': r'$\frac{3}{5}$', 'D': r'$\frac{5}{5}$'},
                'correct_answer': 'A',
                'visual': visual,
            }
            self.assertEqual(diagnose_question_visual_coherence(q), [])
            self.assertTrue(usable_question_visual(q, True))

    def test_fraction_bars_four_strips_and_simplified_integer_pass(self):
        visual = {
            'version': 1,
            'type': 'shaded_grid',
            'mode': 'fraction_bars',
            'rows': 4,
            'columns': 6,
            'shaded_per_row': [3, 3, 3, 3],
        }
        for ans in (r'$\frac{12}{6}$', '$2$'):
            q = {
                'question_text': 'A strip is divided into 6 equal parts. Each part represents $\\frac{1}{6}$ of a whole. If 4 such strips are used and 3 parts from each are shaded, what fraction of one whole strip is shaded in total?',
                'options': {'A': r'$\frac{3}{6}$', 'B': r'$\frac{7}{6}$', 'C': ans, 'D': r'$\frac{9}{6}$'},
                'correct_answer': 'C',
                'visual': visual,
            }
            self.assertEqual(diagnose_question_visual_coherence(q), [])
            self.assertTrue(usable_question_visual(q, True))

    def test_fraction_bars_wrong_answer_fails_coherence(self):
        q = {
            'question_text': 'Each bar in the diagram represents 1 whole. What fraction of a whole bar is shaded in total?',
            'options': {'A': r'$\frac{2}{5}$', 'B': r'$\frac{6}{5}$', 'C': r'$\frac{3}{5}$', 'D': r'$\frac{5}{5}$'},
            'correct_answer': 'A',
            'visual': {
                'version': 1,
                'type': 'shaded_grid',
                'mode': 'fraction_bars',
                'rows': 3,
                'columns': 5,
                'shaded_per_row': [2, 2, 2],
            },
        }
        self.assertIn('shaded_grid_answer_mismatch: fraction', diagnose_question_visual_coherence(q))
        self.assertFalse(usable_question_visual(q, True))

    def test_plain_shaded_grid_with_each_bar_whole_stem_requires_fraction_bars_mode(self):
        q = {
            'question_text': 'Each bar in the diagram represents 1 whole. If 3 bars are each divided into 5 equal parts and 2 parts from each bar are shaded, what fraction of a whole bar is shaded in total?',
            'options': {'A': r'$\frac{6}{5}$', 'B': r'$\frac{2}{5}$', 'C': r'$\frac{3}{5}$', 'D': r'$\frac{5}{5}$'},
            'correct_answer': 'A',
            'visual': {'version': 1, 'type': 'shaded_grid', 'rows': 3, 'columns': 5, 'shaded': 6},
        }
        self.assertIn('shaded_grid_needs_fraction_bars_mode', diagnose_question_visual_coherence(q))
        self.assertFalse(usable_question_visual(q, True))

    def test_normalize_shaded_grid_infers_mode_and_sum(self):
        raw = {'version': 1, 'type': 'shaded_grid', 'rows': 3, 'columns': 5, 'shaded_per_row': [2, 2, 2]}
        norm = normalize_question_visual(raw)
        self.assertEqual(norm['mode'], 'fraction_bars')
        self.assertEqual(norm['shaded'], 6)
        self.assertTrue(valid_visual(norm))
        # Mismatched explicit shaded is rejected by validator & diagnosed.
        bad = {**norm, 'shaded': 5}
        self.assertFalse(valid_visual(bad))
        ok, errs = diagnose_visual(bad)
        self.assertFalse(ok)
        self.assertTrue(any('shaded_per_row_sum_mismatch' in e for e in errs))

    def test_ten_by_ten_shaded_grid_supported(self):
        visual = {'version': 1, 'type': 'shaded_grid', 'rows': 10, 'columns': 10, 'shaded': 35}
        self.assertTrue(valid_visual(visual))
        for q_text, ans in (
            ('What percentage of the grid below is shaded?', '35%'),
            ('What decimal represents the shaded part of the grid shown?', '0.35'),
        ):
            q = {
                'question_text': q_text,
                'options': {'A': ans, 'B': '0.5', 'C': '0.2', 'D': '0.7'},
                'correct_answer': 'A',
                'visual': visual,
            }
            self.assertEqual(diagnose_question_visual_coherence(q), [])
            self.assertTrue(usable_question_visual(q, True))
        self.assertFalse(valid_visual({**visual, 'rows': 11}))


class NumberStrandAuditFixesTests(TestCase):
    def test_number_line_supports_decimals_large_bounds_and_off_tick_points(self):
        cases = [
            {'version': 1, 'type': 'number_line', 'start': 0, 'end': 1, 'step': 0.2, 'points': [{'label': 'A', 'value': 0.4}]},
            {'version': 1, 'type': 'number_line', 'start': 0, 'end': 1, 'step': 0.25, 'points': [{'label': 'P', 'value': 0.25}]},
            {'version': 1, 'type': 'number_line', 'start': 0, 'end': 1, 'step': 0.333, 'points': [{'label': 'x', 'value': 0.333}]},
            {'version': 1, 'type': 'number_line', 'start': 0, 'end': 1, 'step': 0.125, 'points': [{'label': 'x', 'value': 0.25}]},
            {'version': 1, 'type': 'number_line', 'start': 10000, 'end': 12000, 'step': 500, 'points': [{'label': '10,500', 'value': 10500}]},
            {'version': 1, 'type': 'number_line', 'start': 10000, 'end': 50000, 'step': 5000, 'points': [{'label': 'A', 'value': 25000}]},
            {'version': 1, 'type': 'number_line', 'start': -100, 'end': 0, 'step': 20, 'points': [{'label': 'After rise', 'value': -45}]},
        ]
        for visual in cases:
            with self.subTest(visual=visual):
                self.assertTrue(valid_visual(visual), diagnose_visual(visual))
        # Too many ticks still rejected.
        self.assertFalse(valid_visual({'version': 1, 'type': 'number_line', 'start': 1, 'end': 20, 'step': 1, 'points': []}))

    def test_venn_diagram_normalize_strips_empty_region_strings(self):
        raw = {
            'version': 1,
            'type': 'venn_diagram',
            'sets': 2,
            'universal_label': 'U',
            'labels': ['Prime factors of 12', 'Prime factors of 18'],
            'regions': {'a_only': '2, 2', 'ab': '2, 3', 'b_only': '3', 'outside': ''},
            'shaded': ['ab'],
        }
        norm = normalize_question_visual(raw)
        self.assertNotIn('outside', norm['regions'])
        self.assertTrue(valid_visual(norm))

    def test_table_allows_blank_place_value_cells(self):
        visual = {
            'version': 1,
            'type': 'table',
            'headers': ['Tens', 'Ones', 'Tenths', 'Hundredths'],
            'rows': [['', '3', '7', '']],
        }
        self.assertTrue(valid_visual(visual))

    def test_bar_chart_accepts_float_values(self):
        visual = {
            'version': 1,
            'type': 'bar_chart',
            'title': 'Fraction Values',
            'value_label': 'Decimal',
            'bars': [
                {'label': 'A', 'value': 0.375},
                {'label': 'B', 'value': 0.4},
                {'label': 'C', 'value': 0.75},
            ],
        }
        self.assertTrue(valid_visual(visual))

    def test_shaded_grid_ratio_strips_1x100_normalize_and_equiv_fraction_bars(self):
        self.assertTrue(valid_visual({'version': 1, 'type': 'shaded_grid', 'rows': 1, 'columns': 12, 'shaded': 8}))
        self.assertTrue(valid_visual({'version': 1, 'type': 'shaded_grid', 'rows': 1, 'columns': 30, 'shaded': 18}))
        self.assertFalse(valid_visual({'version': 1, 'type': 'shaded_grid', 'rows': 2, 'columns': 12, 'shaded': 8}))

        norm_100 = normalize_question_visual({
            'version': 1, 'type': 'shaded_grid', 'mode': 'fraction_bars', 'rows': 1, 'columns': 100, 'shaded_per_row': [30],
        })
        self.assertEqual((norm_100['rows'], norm_100['columns'], norm_100['shaded']), (10, 10, 30))
        self.assertNotIn('mode', norm_100)
        self.assertTrue(valid_visual(norm_100))

        equiv_q = {
            'question_text': 'Look at the two shaded fraction bars. Each bar represents 1 whole. If 2/4 is shaded in the first bar, which equivalent fraction is shaded in the second bar?',
            'options': {'A': r'$\frac{1}{2}$', 'B': r'$\frac{3}{4}$', 'C': r'$\frac{4}{4}$', 'D': r'$\frac{1}{4}$'},
            'correct_answer': 'A',
            'visual': {'version': 1, 'type': 'shaded_grid', 'mode': 'fraction_bars', 'rows': 2, 'columns': 4, 'shaded_per_row': [2, 2]},
        }
        self.assertEqual(diagnose_question_visual_coherence(equiv_q), [])
        self.assertTrue(usable_question_visual(equiv_q, True))

        second_bar_q = {
            'question_text': 'The diagram shows two fraction bars. What fraction of one whole bar is shaded in the second bar?',
            'options': {'A': r'$\frac{1}{3}$', 'B': r'$\frac{2}{3}$', 'C': r'$\frac{3}{3}$', 'D': r'$\frac{1}{2}$'},
            'correct_answer': 'B',
            'visual': {'version': 1, 'type': 'shaded_grid', 'mode': 'fraction_bars', 'rows': 2, 'columns': 3, 'shaded_per_row': [1, 2]},
        }
        self.assertEqual(diagnose_question_visual_coherence(second_bar_q), [])
        self.assertTrue(usable_question_visual(second_bar_q, True))

    def test_function_graph_allows_proportional_rate_bounds(self):
        visual = {
            'version': 1,
            'type': 'function_graph',
            'x_unit': 'number',
            'x_min': 0, 'x_max': 6, 'x_step': 1,
            'y_min': 0, 'y_max': 360, 'y_step': 60,
            'x_label': 'Time (h)',
            'y_label': 'Distance (km)',
            'curves': [{'kind': 'linear', 'a': 90, 'b': 0, 'label': 'y = 90x'}],
            'points': [{'x': 2, 'y': 180, 'label': '(2, 180)'}],
        }
        self.assertTrue(valid_visual(visual), diagnose_visual(visual))

    def test_labeling_policy_number_chart_allows_labels(self):
        policy = determine_visual_labeling_policy(
            ['Identify positions of numbers in number charts/lines using multiples of 500 between 1,000 and 10,000'],
            class_level='Basic 4',
            diagram_type='any',
            strand_name='Number',
            sub_strand_name='Counting, Representation and Cardinality',
        )
        self.assertEqual(policy['mode'], 'measurements')
        self.assertTrue(policy['allow_measurements'])

    def test_pass2_normalizer_tables_coords_and_place_value(self):
        # shaded array normalized to fraction_bars
        sh_norm = normalize_question_visual({'version': 1, 'type': 'shaded_grid', 'rows': 2, 'columns': 3, 'shaded': [2, 1]})
        self.assertEqual(sh_norm['mode'], 'fraction_bars')
        self.assertEqual(sh_norm['shaded_per_row'], [2, 1])
        self.assertEqual(sh_norm['shaded'], 3)
        self.assertTrue(valid_visual(sh_norm))

        # number_line fraction strings + dense step auto-coarsening
        nl_frac = normalize_question_visual({
            'version': 1, 'type': 'number_line', 'start': 0, 'end': 1, 'step': '1/3',
            'points': [{'label': 'A', 'value': '1/3'}, {'label': 'B', 'value': '2/3'}],
        })
        self.assertAlmostEqual(nl_frac['step'], 1 / 3, places=5)
        self.assertTrue(valid_visual(nl_frac), diagnose_visual(nl_frac))

        nl_dense1 = normalize_question_visual({'version': 1, 'type': 'number_line', 'start': -10, 'end': 10, 'step': 1, 'points': [{'label': 'Start', 'value': 3}]})
        self.assertEqual(nl_dense1['step'], 2)
        self.assertTrue(valid_visual(nl_dense1), diagnose_visual(nl_dense1))

        nl_dense2 = normalize_question_visual({'version': 1, 'type': 'number_line', 'start': -80, 'end': 60, 'step': 10, 'points': [{'label': 'Start', 'value': 0}]})
        self.assertEqual(nl_dense2['step'], 20)
        self.assertTrue(valid_visual(nl_dense2), diagnose_visual(nl_dense2))

        # Headerless 10-column number-chart table
        chart_table = {
            'version': 1,
            'type': 'table',
            'headers': [''] * 10,
            'rows': [[str(i + r * 10) for i in range(1, 11)] for r in range(3)],
        }
        self.assertTrue(valid_visual(chart_table), diagnose_visual(chart_table))

        # coordinate_graph wide proportional bounds + trig rejection guard
        coord_wide = {
            'version': 1, 'type': 'coordinate_graph',
            'x_min': 0, 'x_max': 5, 'y_min': 0, 'y_max': 250, 'step': 1,
            'points': [{'x': 0, 'y': 0, 'label': '(0,0)'}, {'x': 4, 'y': 200, 'label': '(4,200)'}],
            'lines': [{'x1': 0, 'y1': 0, 'x2': 5, 'y2': 250, 'label': 'y = 50x'}],
        }
        self.assertTrue(valid_visual(coord_wide), diagnose_visual(coord_wide))
        trig_coord_q = {
            'question_text': r'Sketch $y = \sin\theta$ on the coordinate plane.',
            'options': {'A': '1', 'B': '2', 'C': '3', 'D': '4'},
            'correct_answer': 'A',
            'visual': coord_wide,
        }
        self.assertIn('use_function_graph_for_trig', diagnose_question_visual_coherence(trig_coord_q))

        # Place-value decimal question passes coherence
        pv_q = {
            'question_text': 'The shaded part of the grid represents a decimal. What is the value of the digit in the tenths place?',
            'options': {'A': '0.7', 'B': '0.03', 'C': '7', 'D': '3'},
            'correct_answer': 'A',
            'visual': {'version': 1, 'type': 'shaded_grid', 'rows': 10, 'columns': 10, 'shaded': 73},
        }
        self.assertEqual(diagnose_question_visual_coherence(pv_q), [])

    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    @override_settings(
        ALLOWED_HOSTS=['testserver', 'localhost', '127.0.0.1'],
        PUBLIC_AI_LESSON_PLAN_THROTTLING_ENABLED=False,
        LEARNER_QUESTION_VISUALS_ENABLED=True,
    )
    def test_math_diagram_view_normalizes_venn_and_1x100_grid(self, mock_gen):
        mock_gen.return_value = (
            {
                'questions': [
                    {
                        'question_text': 'Use the Venn diagram to find the HCF of 12 and 18.',
                        'options': {'A': '2', 'B': '3', 'C': '6', 'D': '12'},
                        'correct_answer': 'C',
                        'explanation': 'The common factors multiply to 6.',
                        'difficulty': 'core',
                        'visual': {
                            'version': 1,
                            'type': 'venn_diagram',
                            'sets': 2,
                            'universal_label': 'U',
                            'labels': ['12', '18'],
                            'regions': {'a_only': '2', 'ab': '2, 3', 'b_only': '3', 'outside': ''},
                        },
                    },
                    {
                        'question_text': 'What percentage of the model is shaded?',
                        'options': {'A': '30%', 'B': '40%', 'C': '60%', 'D': '70%'},
                        'correct_answer': 'A',
                        'explanation': '30 out of 100 parts are shaded.',
                        'difficulty': 'core',
                        'visual': {
                            'version': 1,
                            'type': 'shaded_grid',
                            'mode': 'fraction_bars',
                            'rows': 1,
                            'columns': 100,
                            'shaded_per_row': [30],
                        },
                    },
                ]
            },
            None,
            'openrouter',
        )
        client = APIClient()
        res = client.post(
            '/api/ai-coach/question-generator/public/math-diagrams/generate/',
            {'topic': 'Fractions and HCF', 'class_level': 'Basic 6', 'quantity': 2, 'bloom_level': 3, 'difficulty_level': 'core'},
            format='json',
        )
        self.assertEqual(res.status_code, 200, res.data)
        items = res.data['diagnostics']['raw_items']
        self.assertEqual([it['visual_status'] for it in items], ['valid', 'valid'])
        self.assertNotIn('outside', items[0]['visual']['regions'])
        self.assertEqual((items[1]['visual']['rows'], items[1]['visual']['columns'], items[1]['visual']['shaded']), (10, 10, 30))


class AlgebraStrandUpgradesTests(TestCase):
    def test_coordinate_graph_clips_out_of_bounds_line_and_accepts_half_step(self):
        raw = {
            'version': 1, 'type': 'coordinate_graph',
            'x_min': -1, 'x_max': 5, 'y_min': -1, 'y_max': 7, 'step': 0.5,
            'points': [{'x': 1, 'y': 2, 'label': 'A'}, {'x': 3, 'y': 6, 'label': 'B'}],
            'lines': [{'x1': 0, 'y1': 0, 'x2': 4, 'y2': 8, 'label': 'y = 2x'}],
            'show_slope_triangle': True,
        }
        norm = normalize_question_visual(raw)
        self.assertEqual(norm['lines'][0]['x2'], 3.5)
        self.assertEqual(norm['lines'][0]['y2'], 7)
        self.assertTrue(valid_visual(norm), diagnose_visual(norm))

    def test_coordinate_graph_inequalities_and_missing_shading_coherence(self):
        with_ineq = {
            'version': 1, 'type': 'coordinate_graph',
            'x_min': -2, 'x_max': 6, 'y_min': -2, 'y_max': 6, 'step': 1,
            'lines': [{'x1': 0, 'y1': -1, 'x2': 3, 'y2': 5, 'label': 'y = 2x - 1'}],
            'inequalities': [{'a': -2, 'b': 1, 'op': '>=', 'c': -1}, {'a': 1, 'b': 1, 'op': '<=', 'c': 4}],
        }
        self.assertTrue(valid_visual(with_ineq), diagnose_visual(with_ineq))
        q_shaded = {
            'question_text': 'Which point lies in the shaded region shown?',
            'options': {'A': '(1,1)', 'B': '(2,1)', 'C': '(0,4)', 'D': '(5,5)'},
            'correct_answer': 'A',
            'visual': with_ineq,
        }
        self.assertEqual(diagnose_question_visual_coherence(q_shaded), [])
        no_shading = {k: v for k, v in with_ineq.items() if k != 'inequalities'}
        self.assertIn(
            'coordinate_graph_missing_shaded_region',
            diagnose_question_visual_coherence({**q_shaded, 'visual': no_shading}),
        )

    def test_function_graph_cubic_promotion_and_y_step_coarsening(self):
        raw = {
            'version': 1, 'type': 'function_graph', 'x_unit': 'number',
            'x_min': -2, 'x_max': 4, 'x_step': 1,
            'y_min': -4, 'y_max': 9, 'y_step': 1,
            'curves': [{'kind': 'quadratic', 'a': 1, 'b': -3, 'c': -1, 'd': 3, 'label': 'f(x) = x³ - 3x² - x + 3'}],
        }
        norm = normalize_question_visual(raw)
        self.assertEqual(norm['curves'][0]['kind'], 'cubic')
        self.assertEqual(norm['y_step'], 2)
        self.assertTrue(valid_visual(norm), diagnose_visual(norm))
        q = {
            'question_text': 'The graph shows the cubic polynomial f(x) = x³ - 3x² - x + 3. How many real roots?',
            'options': {'A': '1', 'B': '2', 'C': '3', 'D': '4'},
            'correct_answer': 'C',
            'visual': norm,
        }
        self.assertEqual(diagnose_question_visual_coherence(q), [])
        # Unpromoted quadratic for cubic stem fails coherence.
        bad = {**norm, 'curves': [{**norm['curves'][0], 'kind': 'quadratic'}]}
        self.assertIn('function_graph_curve_mismatch: expected cubic', diagnose_question_visual_coherence({**q, 'visual': bad}))

    def test_number_line_inequality_shading_and_open_closed_normalization(self):
        raw_single = {
            'version': 1, 'type': 'number_line',
            'start': -5, 'end': 5, 'step': 1, 'shading': 'right',
            'points': [{'label': 'open', 'value': -2}],
        }
        norm_single = normalize_question_visual(raw_single)
        self.assertEqual(norm_single['points'][0]['style'], 'open')
        self.assertEqual(norm_single['points'][0]['label'], '')
        self.assertTrue(valid_visual(norm_single), diagnose_visual(norm_single))

        raw_between = {
            'version': 1, 'type': 'number_line',
            'start': -4, 'end': 3, 'step': 1, 'shading': 'between',
            'points': [{'label': 'closed', 'value': -3}, {'label': 'open', 'value': 2}],
        }
        norm_between = normalize_question_visual(raw_between)
        self.assertEqual([p['style'] for p in norm_between['points']], ['closed', 'open'])
        self.assertTrue(valid_visual(norm_between), diagnose_visual(norm_between))

    def test_b4_1x100_normalized_to_10x10_passes_each_bar_coherence(self):
        raw = {'version': 1, 'type': 'shaded_grid', 'mode': 'fraction_bars', 'rows': 1, 'columns': 100, 'shaded_per_row': [60]}
        norm = normalize_question_visual(raw)
        q = {
            'question_text': 'Each bar in the diagram represents 1 whole. If each bar is divided into 100 equal parts and 60 parts are shaded in total, what fraction of one whole bar is shaded?',
            'options': {'A': r'$\frac{60}{100}$', 'B': r'$\frac{40}{100}$', 'C': r'$\frac{6}{100}$', 'D': r'$\frac{1}{60}$'},
            'correct_answer': 'A',
            'visual': norm,
        }
        self.assertEqual(diagnose_question_visual_coherence(q), [])
        self.assertTrue(usable_question_visual(q, True))




class DataStrandUpgradesTests(TestCase):
    def test_grouped_bar_chart_validation_and_coherence(self):
        grouped = {
            'version': 1,
            'type': 'bar_chart',
            'title': 'Books Read',
            'value_label': 'Books',
            'legend': ['Boys', 'Girls'],
            'bars': [
                {'label': 'Mon', 'value': 12, 'group': 'Boys'},
                {'label': 'Mon', 'value': 15, 'group': 'Girls'},
                {'label': 'Tue', 'value': 15, 'group': 'Boys'},
                {'label': 'Tue', 'value': 10, 'group': 'Girls'},
            ],
        }
        self.assertTrue(valid_visual(grouped), diagnose_visual(grouped))
        q = {
            'question_text': 'Which day had the highest number of books read by girls?',
            'options': {'A': 'Mon', 'B': 'Tue', 'C': 'Wed', 'D': 'Thu'},
            'correct_answer': 'A',
            'visual': grouped,
        }
        self.assertEqual(diagnose_question_visual_coherence(q), [])

        dup_pair = {
            **grouped,
            'bars': [
                {'label': 'Mon', 'value': 12, 'group': 'Boys'},
                {'label': 'Mon', 'value': 15, 'group': 'Boys'},
            ],
        }
        ok, errs = diagnose_visual(dup_pair)
        self.assertFalse(ok)
        self.assertIn('duplicate_bar_labels', errs)

        ungrouped_dup = {
            'version': 1,
            'type': 'bar_chart',
            'title': 'Scores',
            'value_label': 'Count',
            'bars': [
                {'label': 'Mon', 'value': 5},
                {'label': 'Mon', 'value': 8},
            ],
        }
        ok2, errs2 = diagnose_visual(ungrouped_dup)
        self.assertFalse(ok2)
        self.assertIn('duplicate_bar_labels', errs2)

    def test_coordinate_graph_scatter_plot_and_inequalities_strip_polygon(self):
        scatter = {
            'version': 1,
            'type': 'coordinate_graph',
            'title': 'Income vs Savings',
            'x_label': 'Income (GH¢)',
            'y_label': 'Savings (GH¢)',
            'x_min': 0,
            'x_max': 20000,
            'y_min': 0,
            'y_max': 12000,
            'step': 1000,
            'points': [{'x': i * 1500, 'y': i * 800, 'label': f'P{i}'} for i in range(1, 13)],
        }
        self.assertTrue(valid_visual(scatter), diagnose_visual(scatter))

        with_both = {
            'version': 1,
            'type': 'coordinate_graph',
            'x_min': 0,
            'x_max': 6,
            'y_min': 0,
            'y_max': 6,
            'step': 1,
            'inequalities': [{'a': 1, 'b': 1, 'op': '<=' , 'c': 5}],
            'shaded_polygon': [{'x': 0, 'y': 0}, {'x': 10, 'y': 0}, {'x': 0, 'y': 10}],
        }
        norm = normalize_question_visual(with_both)
        self.assertNotIn('shaded_polygon', norm)
        self.assertTrue(valid_visual(norm), diagnose_visual(norm))

    def test_table_12_rows_footnote_coercion_and_emoji_guard(self):
        raw = {
            'version': 1,
            'type': 'table',
            'title': 'Eggs Collected',
            'footnote': 'Key: each * represents 5 eggs.',
            'headers': ['Day', 'Count'],
            'rows': [[f'Day {i}', i * 2] for i in range(1, 13)],
        }
        norm = normalize_question_visual(raw)
        self.assertTrue(valid_visual(norm), diagnose_visual(norm))
        self.assertEqual(norm['rows'][0][1], '2')

        too_many = {**norm, 'rows': norm['rows'] + [['Day 13', '26']]}
        self.assertFalse(valid_visual(too_many))

        emoji_table = {
            'version': 1,
            'type': 'table',
            'headers': ['Item', 'Pictograph'],
            'rows': [['Eggs', '🥚🥚🥚']],
            'footnote': 'Each 🥚 = 5 eggs',
        }
        self.assertIn(
            'table_contains_emoji',
            diagnose_question_visual_coherence({'question_text': 'How many eggs?', 'visual': emoji_table}),
        )

    def test_pie_chart_normalizes_single_unknown_value(self):
        raw_deg = {
            'version': 1,
            'type': 'pie_chart',
            'title': 'Transport',
            'slices': [
                {'label': 'Bus', 'value': 150, 'display': '150°'},
                {'label': 'Walk', 'value': 120, 'display': '120°'},
                {'label': 'School', 'value': 'x'},
            ],
        }
        norm_deg = normalize_question_visual(raw_deg)
        self.assertTrue(valid_visual(norm_deg), diagnose_visual(norm_deg))
        self.assertEqual(norm_deg['slices'][2]['value'], 90)
        self.assertEqual(norm_deg['slices'][2]['display'], 'x')

        raw_pct = {
            'version': 1,
            'type': 'pie_chart',
            'title': 'Budget',
            'slices': [
                {'label': 'Food', 'value': 45, 'display': '45%'},
                {'label': 'Rent', 'value': 30, 'display': '30%'},
                {'label': 'Other', 'value': 'x'},
            ],
        }
        norm_pct = normalize_question_visual(raw_pct)
        self.assertTrue(valid_visual(norm_pct), diagnose_visual(norm_pct))
        self.assertEqual(norm_pct['slices'][2]['value'], 25)
        self.assertEqual(norm_pct['slices'][2]['display'], 'x')


class CalculusSafetyFixesTests(TestCase):
    def test_reciprocal_exp_open_holes_and_line_graph_12(self):
        recip = {
            'version': 1, 'type': 'function_graph', 'x_unit': 'number',
            'x_min': 0, 'x_max': 6, 'x_step': 1, 'y_min': -5, 'y_max': 5, 'y_step': 1,
            'curves': [{'kind': 'reciprocal', 'a': 1, 'b': 1, 'c': -3, 'd': 0, 'label': 'y = 1/(x-3)'}],
        }
        self.assertTrue(valid_visual(recip), diagnose_visual(recip))
        bad_recip = {**recip, 'curves': [{**recip['curves'][0], 'b': 0}]}
        ok, errs = diagnose_visual(bad_recip)
        self.assertFalse(ok)
        self.assertIn('curve_0_reciprocal_b_zero', errs)

        exp_v = {
            'version': 1, 'type': 'function_graph', 'x_unit': 'number',
            'x_min': -2, 'x_max': 2, 'x_step': 1, 'y_min': -1, 'y_max': 8, 'y_step': 1,
            'curves': [{'kind': 'exp', 'a': 1, 'b': 1, 'c': 0, 'd': 0, 'label': 'y = e^x'}],
            'points': [{'x': 0, 'y': 1, 'label': 'open'}, {'x': 1, 'y': 2, 'style': 'closed', 'label': ''}],
        }
        norm_exp = normalize_question_visual(exp_v)
        self.assertEqual(norm_exp['points'][0]['style'], 'open')
        self.assertNotIn('label', norm_exp['points'][0])
        self.assertNotIn('label', norm_exp['points'][1])
        self.assertTrue(valid_visual(norm_exp), diagnose_visual(norm_exp))

        # Coherence guards
        fake_sin = {
            'version': 1, 'type': 'function_graph', 'x_unit': 'radians',
            'x_min': -2, 'x_max': 2, 'x_step': 1, 'y_min': -1, 'y_max': 2, 'y_step': 1,
            'curves': [{'kind': 'sin', 'a': 1, 'b': 1, 'c': 0, 'd': 0}],
        }
        self.assertIn(
            'function_graph_unsupported_sinc',
            diagnose_question_visual_coherence({
                'question_text': r'Find $\lim_{x \to 0} \frac{\sin x}{x}$ from the graph.',
                'visual': fake_sin,
            }),
        )
        fake_lin = {
            'version': 1, 'type': 'function_graph', 'x_unit': 'number',
            'x_min': 0, 'x_max': 6, 'x_step': 1, 'y_min': -5, 'y_max': 5, 'y_step': 1,
            'curves': [{'kind': 'linear', 'a': 1, 'b': -3}],
        }
        self.assertIn(
            'function_graph_curve_mismatch: expected reciprocal',
            diagnose_question_visual_coherence({
                'question_text': r'Use the graph of $f(x) = \frac{1}{x - 3}$ to find the limit.',
                'visual': fake_lin,
            }),
        )
        self.assertIn(
            'function_graph_curve_mismatch: expected exp',
            diagnose_question_visual_coherence({
                'question_text': 'Find the area between $y = e^x$ and $y = x + 1$.',
                'visual': fake_lin,
            }),
        )

        # line_graph 12 points accepted, 13 rejected
        line12 = {
            'version': 1, 'type': 'line_graph', 'title': 'Monthly Sales',
            'x_label': 'Month', 'y_label': 'Sales',
            'points': [{'x': str(i), 'y': i * 10} for i in range(1, 13)],
        }
        self.assertTrue(valid_visual(line12), diagnose_visual(line12))
        self.assertFalse(valid_visual({**line12, 'points': line12['points'] + [{'x': '13', 'y': 130}]}))
