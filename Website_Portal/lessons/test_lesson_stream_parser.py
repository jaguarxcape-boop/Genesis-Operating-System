import unittest

from lessons.lesson_stream_parser import LessonPlanStreamParser, OutlineStreamParser


SAMPLE_LESSON_STREAM = """Sure, here is the lesson plan!
<!-- block:materials -->
- Housefly life cycle chart
- Flashcards of egg, larva, pupa, and adult stages
<!-- block:keywords -->
- Metamorphosis
- Larva
- Pupa
<!-- block:competencies -->
- Critical Thinking and Problem Solving (CP)
- Communication and Collaboration (CC)
<!-- block:starter_teacher duration="10" -->
1. Display a chart showing stages of a housefly and ask learners where flies lay eggs.
2. Connect learner answers to $x < 5$ days for egg hatching.
<!-- block:starter_learner -->
1. Observe the chart and discuss where houseflies breed in the community.
2. Share predictions with a partner.
<!-- block:activity_teacher index="1" title="Sequencing the four stages" duration="25" competencies="Critical Thinking and Problem Solving (CP)" -->
1. Distribute stage cards to groups of four learners.
2. Model how egg develops into larva, pupa, and adult fly.
<!-- block:activity_learner index="1" -->
1. Arrange the four stage cards in the correct order.
2. Describe one physical feature of each stage aloud.
<!-- block:activity_teacher index="2" title="Diagram labelling and discussion" duration="15" competencies="Communication and Collaboration (CC)" -->
1. Draw the cycle on the board and guide learners to add arrows and labels.
<!-- block:activity_learner index="2" -->
1. Sketch and label the four stages in exercise books.
<!-- block:board_notes title="Life Cycle of the Housefly" -->
### Four Stages of Development
- Egg: Laid on decaying organic matter and hatches within 24 hours.
- Larva (Maggot): Feeds actively and grows rapidly.
- Pupa: Resting stage inside a hard brown puparium.
- Adult: Emerges ready to feed and reproduce.
<!-- block:exercises -->
1. Arrange these stages in order: pupa, egg, adult, larva.
2. Explain why keeping surroundings clean interrupts the egg and larva stages.
<!-- block:reflection_plenary duration="10" -->
Review all four stages as a class and ask two volunteers to trace the cycle on the board.
<!-- block:reflection_questions -->
1. Which stage of the housefly feeds most actively?
2. What changes occur inside the puparium?
<!-- block:reflection_homework -->
1. Draw and label the four stages of the housefly life cycle in your exercise book.
<!-- block:differentiation -->
- Support: Provide a pre-labelled word bank of the four stages.
- Extension: Compare the housefly cycle with the mosquito life cycle.
"""


class LessonStreamParserTests(unittest.TestCase):
    def _selected_lesson(self):
        return {
            'title': 'Lesson 1: Housefly Life Cycle',
            'focus': 'Describe the four stages of the housefly life cycle.',
            'indicator_codes': ['B7.2.2.1.1'],
            'performance_indicators': [
                'Learners can describe the four stages of the housefly life cycle.',
            ],
            'indicator_coverage': [{
                'indicator_code': 'B7.2.2.1.1',
                'performance_indicator': 'Learners can describe the four stages of the housefly life cycle.',
                'teaching_evidence': 'Learners sequence and label stage cards.',
                'assessment_evidence': 'Learners list stages in order.',
                'source_evidence': [],
                'source_note': '',
            }],
        }

    def test_parses_single_char_chunks_and_preserves_math_lt_without_stalling(self):
        parser = LessonPlanStreamParser()
        events = []
        for ch in SAMPLE_LESSON_STREAM:
            events.extend(parser.feed(ch))
        events.extend(parser.finish())

        block_starts = [e for e in events if e['event'] == 'block_start']
        self.assertGreaterEqual(len(block_starts), 10)
        # Preamble before first marker is discarded
        all_delta_text = ''.join(e['text'] for e in events if e['event'] == 'delta')
        self.assertNotIn('Sure, here is the lesson plan!', all_delta_text)
        self.assertIn('$x < 5$', all_delta_text)

        canonical = parser.to_canonical_lesson(self._selected_lesson(), duration_minutes=60)
        self.assertEqual(canonical['title'], 'Lesson 1: Housefly Life Cycle')
        self.assertEqual(len(canonical['teaching_learning_materials']), 2)
        self.assertEqual(canonical['phases']['phase_1_starter']['duration_minutes'], 10)
        self.assertIn('$x < 5$', canonical['phases']['phase_1_starter']['teacher_activities'])
        self.assertEqual(len(canonical['phases']['phase_2_main_activities']), 2)
        self.assertEqual(canonical['phases']['phase_2_main_activities'][0]['title'], 'Sequencing the four stages')
        self.assertEqual(canonical['phases']['phase_2_main_activities'][0]['duration_minutes'], 25)
        self.assertEqual(canonical['phases']['phase_2_main_activities'][1]['duration_minutes'], 15)
        self.assertEqual(canonical['phases']['detailed_student_notes']['title'], 'Life Cycle of the Housefly')
        self.assertEqual(len(canonical['phases']['detailed_student_notes']['sections'][0]['points']), 4)
        self.assertEqual(len(canonical['phases']['class_exercises']), 2)
        self.assertEqual(canonical['phases']['phase_3_reflection']['duration_minutes'], 10)
        self.assertEqual(len(canonical['phases']['phase_3_reflection']['formative_assessment_questions']), 2)
        self.assertEqual(len(canonical['phases']['phase_3_reflection']['homework_or_project']), 1)
        self.assertEqual(len(canonical['indicator_coverage']), 1)
        self.assertEqual(canonical['differentiation']['support'], 'Provide a pre-labelled word bank of the four stages.')

    def test_anti_deadlock_flushes_unclosed_comment_on_newline_and_cap(self):
        parser = LessonPlanStreamParser()
        events = parser.feed('<!-- block:starter_teacher duration="10" -->\nLine 1 <!-- unclosed\nLine 2')
        events.extend(parser.finish())
        text = ''.join(e['text'] for e in events if e['event'] == 'delta')
        self.assertIn('<!-- unclosed', text)
        self.assertIn('Line 2', text)

    def test_phase_retry_bundle_compilation(self):
        parser = LessonPlanStreamParser()
        parser.feed(
            '<!-- block:reflection_plenary duration="10" -->\nRecap key ideas.\n'
            '<!-- block:reflection_questions -->\n1. Question A?\n2. Question B?\n'
            '<!-- block:reflection_homework -->\n1. Do task 1.\n'
        )
        parser.finish()
        bundle = parser.to_phase_bundle('phase_3_reflection', duration_minutes=60)
        self.assertIn('phase_3_reflection', bundle)
        self.assertEqual(bundle['phase_3_reflection']['duration_minutes'], 10)
        self.assertEqual(len(bundle['phase_3_reflection']['formative_assessment_questions']), 2)
        self.assertEqual(bundle['phase_3_reflection']['homework_or_project'], ['Do task 1.'])

    def test_outline_stream_parser_compiles_canonical_outline(self):
        outline_stream = """<!-- block:outline_title -->
Housefly Life Cycle Sequence
<!-- block:outline_rationale -->
Two focused 60-minute lessons give learners enough time to observe stages and design hygiene interventions.
<!-- block:outline_lesson day="1" title="Lesson 1: Four Stages of the Housefly" codes="B7.2.2.1.1" -->
Focus: Identify and sequence the egg, larva, pupa, and adult stages.
Outcome [PI1] (B7.2.2.1.1): Learners can describe the four stages of the housefly life cycle.
Practice: Learners arrange flashcards of the four stages in pairs.
Assessment: Learners draw and label the four stages in order.
<!-- block:outline_lesson day="2" title="Lesson 2: Controlling Houseflies" codes="B7.2.2.1.1" -->
Focus: Explain hygiene practices that break the housefly life cycle.
Outcome [PI2] (B7.2.2.1.1): Learners can propose community hygiene measures to reduce houseflies.
Practice: Groups inspect scenarios and identify breeding hotspots.
Assessment: Learners write two practical household hygiene actions.
"""
        parser = OutlineStreamParser()
        events = []
        for idx in range(0, len(outline_stream), 7):
            events.extend(parser.feed(outline_stream[idx:idx + 7]))
        events.extend(parser.finish())

        canonical = parser.to_canonical_outline(['B7.2.2.1.1'])
        self.assertEqual(canonical['title'], 'Housefly Life Cycle Sequence')
        self.assertEqual(len(canonical['lessons']), 2)
        self.assertEqual(canonical['lessons'][0]['indicator_codes'], ['B7.2.2.1.1'])
        self.assertEqual(canonical['lessons'][0]['indicator_coverage'][0]['outcome_id'], 'PI1')
        self.assertEqual(canonical['lessons'][1]['indicator_coverage'][0]['outcome_id'], 'PI2')
        self.assertIn('flashcards', canonical['lessons'][0]['indicator_coverage'][0]['teaching_evidence'])
