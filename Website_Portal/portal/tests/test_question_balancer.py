import unittest
from portal.services.question_balancer import QuestionBalancer


class QuestionBalancerTests(unittest.TestCase):
    def test_calculate_quotas_multiples_of_four(self):
        quotas_20 = QuestionBalancer.calculate_quotas(20)
        self.assertEqual(quotas_20, {'A': 5, 'B': 5, 'C': 5, 'D': 5})

        quotas_40 = QuestionBalancer.calculate_quotas(40)
        self.assertEqual(quotas_40, {'A': 10, 'B': 10, 'C': 10, 'D': 10})

    def test_calculate_quotas_with_remainder(self):
        quotas_5 = QuestionBalancer.calculate_quotas(5)
        self.assertEqual(sum(quotas_5.values()), 5)
        self.assertEqual(max(quotas_5.values()), 2)
        self.assertEqual(min(quotas_5.values()), 1)

        quotas_10 = QuestionBalancer.calculate_quotas(10)
        self.assertEqual(sum(quotas_10.values()), 10)
        self.assertEqual(max(quotas_10.values()), 3)
        self.assertEqual(min(quotas_10.values()), 2)

    def test_generate_balanced_sequence_constraints(self):
        for n in [4, 5, 8, 10, 20, 40]:
            seq = QuestionBalancer.generate_balanced_sequence(n, max_run=2)
            self.assertEqual(len(seq), n)

            # Check counts
            counts = {k: seq.count(k) for k in ('A', 'B', 'C', 'D')}
            self.assertTrue(max(counts.values()) - min(counts.values()) <= 1)

            # Check consecutive streak <= 2
            for i in range(len(seq) - 2):
                self.assertFalse(
                    seq[i] == seq[i + 1] == seq[i + 2],
                    f"Found run of 3 identical keys at index {i}: {seq[i:i+3]} in {seq}",
                )

    def test_self_referential_options_detected(self):
        safe_opts = {
            'A': 'Oxygen',
            'B': 'Nitrogen',
            'C': 'Carbon dioxide',
            'D': 'Hydrogen',
        }
        self.assertFalse(QuestionBalancer.has_self_referential_options(safe_opts))

        unsafe_opts_all = {
            'A': 'Mammal',
            'B': 'Reptile',
            'C': 'Amphibian',
            'D': 'All of the above',
        }
        self.assertTrue(QuestionBalancer.has_self_referential_options(unsafe_opts_all))

        unsafe_opts_both = {
            'A': 'Light',
            'B': 'Sound',
            'C': 'Both A and B',
            'D': 'None of the above',
        }
        self.assertTrue(QuestionBalancer.has_self_referential_options(unsafe_opts_both))

    def test_sanitize_explanation(self):
        text = "Option B is correct because water expands upon freezing."
        sanitized = QuestionBalancer.sanitize_explanation(text, old_key='B', new_key='D')
        self.assertEqual(sanitized, "Option D is correct because water expands upon freezing.")

        text2 = "Choice C is correct."
        sanitized2 = QuestionBalancer.sanitize_explanation(text2, old_key='C', new_key='A')
        self.assertEqual(sanitized2, "Choice A is correct.")

        text3 = "The correct answer is B because photosynthesis requires light."
        sanitized3 = QuestionBalancer.sanitize_explanation(text3, old_key='B', new_key='C')
        self.assertEqual(sanitized3, "The correct answer is C because photosynthesis requires light.")

    def test_balance_batch_skewed_input(self):
        # Create 20 questions where 100% of answers are 'B' (the exact problem reported)
        skewed_batch = []
        for i in range(20):
            skewed_batch.append({
                'question_text': f'What is question {i + 1}?',
                'options': {
                    'A': f'Distractor 1 for Q{i + 1}',
                    'B': f'Correct Answer for Q{i + 1}',
                    'C': f'Distractor 2 for Q{i + 1}',
                    'D': f'Distractor 3 for Q{i + 1}',
                },
                'correct_answer': 'B',
                'explanation': f'Option B is correct because of fact {i + 1}.',
                'difficulty': 'core',
            })

        balanced = QuestionBalancer.balance_batch(skewed_batch)
        self.assertEqual(len(balanced), 20)

        # 1. Distribution across A, B, C, D must be exactly 5 each (25%)
        answer_keys = [q['correct_answer'] for q in balanced]
        key_counts = {k: answer_keys.count(k) for k in ('A', 'B', 'C', 'D')}
        self.assertEqual(key_counts, {'A': 5, 'B': 5, 'C': 5, 'D': 5})

        # 2. Verify answer integrity: the option text at q['correct_answer'] must be the real correct answer
        for i, q in enumerate(balanced):
            correct_key = q['correct_answer']
            expected_text = f'Correct Answer for Q{i + 1}'
            self.assertEqual(q['options'][correct_key], expected_text)

            # All 4 options must be present and unique
            self.assertEqual(set(q['options'].keys()), {'A', 'B', 'C', 'D'})
            self.assertEqual(len(set(q['options'].values())), 4)

            # Explanation should match new key
            self.assertIn(f'Option {correct_key} is correct', q['explanation'])

    def test_balance_batch_preserves_self_referential_questions(self):
        batch = [
            {
                'question_text': 'Which of the following is true?',
                'options': {
                    'A': 'Photosynthesis occurs in chloroplasts.',
                    'B': 'Cellular respiration occurs in mitochondria.',
                    'C': 'Both A and B',
                    'D': 'Neither A nor B',
                },
                'correct_answer': 'C',
                'explanation': 'Both A and B are true statements.',
            }
        ]

        balanced = QuestionBalancer.balance_batch(batch)
        # Self-referential question must be left untouched
        self.assertEqual(balanced[0]['correct_answer'], 'C')
        self.assertEqual(balanced[0]['options']['C'], 'Both A and B')
