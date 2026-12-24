import unittest

from portal.services.question_linter import lint_waec_question


class QuestionLinterTests(unittest.TestCase):
    def _base_question(self, **overrides):
        q = {
            'question_text': 'Ama buys two books at GH₵12 each and pays with GH₵50. How much change does she get?',
            'options': {
                'A': 'GH₵24',
                'B': 'GH₵26',
                'C': 'GH₵38',
                'D': 'GH₵28',
            },
            'correct_answer': 'B',
            'explanation': 'Two books cost GH₵24, so GH₵50 minus GH₵24 leaves GH₵26.',
            'difficulty': 'core',
        }
        q.update(overrides)
        return q

    def test_valid_question_passes_cleanly(self):
        result = lint_waec_question(self._base_question())
        self.assertTrue(result['ok'])
        self.assertEqual(result['errors'], [])
        self.assertEqual(result['warnings'], [])

    def test_short_fixture_options_pass_cleanly(self):
        q = self._base_question(
            question_text='Which letter represents the correct choice in this sample item?',
            options={'A': 'A', 'B': 'B', 'C': 'C', 'D': 'D'},
        )
        result = lint_waec_question(q)
        self.assertTrue(result['ok'])
        self.assertEqual(result['errors'], [])

    def test_duplicate_options_hard_fail(self):
        q = self._base_question(
            options={'A': 'GH₵ 26', 'B': 'gh₵ 26', 'C': 'GH₵38', 'D': 'GH₵28'},
        )
        result = lint_waec_question(q)
        self.assertFalse(result['ok'])
        self.assertIn('duplicate_options', result['errors'])

    def test_invalid_filler_options_hard_fail(self):
        for filler in (
            'None',
            'None of the above',
            'All of the above.',
            'Both A and B',
            'Somehow',
            'Not sure',
            'N/A',
        ):
            with self.subTest(filler=filler):
                q = self._base_question(
                    options={'A': 'GH₵24', 'B': 'GH₵26', 'C': 'GH₵28', 'D': filler},
                )
                result = lint_waec_question(q)
                self.assertFalse(result['ok'])
                self.assertIn('invalid_filler_option', result['errors'])

    def test_dangling_visual_reference_hard_fails_without_visual(self):
        for stem in (
            'Look at the diagram below. What is the value of angle x?',
            'What is the name of this shape?',
            'Using the figure above, find the perimeter of the garden.',
            'From the table below, find the total sales.',
        ):
            with self.subTest(stem=stem):
                q = self._base_question(question_text=stem)
                result = lint_waec_question(q)
                self.assertFalse(result['ok'])
                self.assertIn('dangling_visual_reference', result['errors'])

    def test_visual_reference_passes_with_visual_spec_or_inline_table(self):
        q_with_visual = self._base_question(
            question_text='What fraction of the diagram below is shaded?',
            visual={'version': 1, 'type': 'shaded_grid', 'rows': 2, 'columns': 2, 'shaded': 1},
        )
        self.assertTrue(lint_waec_question(q_with_visual)['ok'])

        q_with_table = self._base_question(
            question_text=(
                'Use the table below to find the total number of books borrowed.\n'
                'Day | Books\n'
                'Mon | 12\n'
                'Tue | 15'
            ),
        )
        self.assertTrue(lint_waec_question(q_with_table)['ok'])

    def test_perishable_officeholder_hard_fails(self):
        q = self._base_question(
            question_text='Who is the current president of Ghana?',
            options={'A': 'Leader A', 'B': 'Leader B', 'C': 'Leader C', 'D': 'Leader D'},
        )
        result = lint_waec_question(q)
        self.assertFalse(result['ok'])
        self.assertIn('perishable_officeholder', result['errors'])

    def test_explanation_meta_leak_hard_fails(self):
        for leak in (
            'Wait, let me fix that: Save stores changes to the file.',
            "Wait, 6 + 6 is 12, so let's recalculate the total.",
            'My mistake, the area is 54 square metres.',
            'Correction: GH₵26 is the right change.',
        ):
            with self.subTest(leak=leak):
                q = self._base_question(explanation=leak)
                result = lint_waec_question(q)
                self.assertFalse(result['ok'])
                self.assertIn('explanation_meta_leak', result['errors'])

    def test_non_blocking_warnings_do_not_fail_ok(self):
        q = self._base_question(
            question_text=(
                'Which of the following is not used to save a school file on a '
                'floppy disk if a pencil costs GH₵ 5,000?'
            ),
            options={
                'A': 'Save',
                'B': 'Copy',
                'C': 'Exit',
                'D': 'Select the entire document and carefully press the save command twice',
            },
            explanation='Save stores changes to the file on the storage device.',
        )
        result = lint_waec_question(q)
        self.assertTrue(result['ok'])
        self.assertEqual(result['errors'], [])
        for expected_warning in (
            'option_length_imbalance',
            'unemphasized_negative_stem',
            'implausible_ghs_price',
            'pre_ccp_obsolete_term',
        ):
            with self.subTest(warning=expected_warning):
                self.assertIn(expected_warning, result['warnings'])
