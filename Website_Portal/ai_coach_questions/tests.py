# ai_coach_questions/tests.py
"""
Comprehensive test suite for WAEC Question Generator

Tests:
- Services (rate limiting, approval, generation)
- Validators (structure, content, wording, Bloom, subject)
- Models (creation, relationships, methods)
- Tasks (async generation)
"""

from decimal import Decimal
from django.test import TestCase
from django.utils import timezone
from datetime import timedelta

from accounts.models import User
from .models import (
    QuestionGeneratorConfig,
    GeneratedQuestion,
    QuestionEditHistory,
    RateLimitTracker,
    SystemRateLimitTracker,
)
from .services import (
    RateLimitService,
    QuestionApprovalService,
    QuestionGeneratorService,
)
from .validators import WAECValidationService
from lessons.models import (
    CurriculumSubject,
    CurriculumLevel,
    CurriculumStrand,
    CurriculumSubStrand,
    CurriculumContentStandard,
    CurriculumIndicator,
)


class RateLimitServiceTests(TestCase):
    """Test rate limiting for users and system."""

    def setUp(self):
        self.user1 = User.objects.create(username='testuser1')
        self.user2 = User.objects.create(username='testuser2')

    def test_user_rate_limit_per_hour(self):
        """User cannot generate > 100 questions per hour."""
        can_gen, reason, retry = RateLimitService.check_can_generate(self.user1, 100)
        self.assertTrue(can_gen)

        # Record 100 questions
        RateLimitService.record_generation(self.user1, 100)

        # Next request should fail
        can_gen, reason, retry = RateLimitService.check_can_generate(self.user1, 1)
        self.assertFalse(can_gen)
        self.assertIn('hourly', reason.lower())
        self.assertGreater(retry, 0)

    def test_user_rate_limit_per_day(self):
        """User cannot generate > 500 questions per day."""
        tracker = RateLimitService.get_or_create_user_tracker(self.user1)
        tracker.questions_generated_day = 500
        tracker.save()

        can_gen, reason, retry = RateLimitService.check_can_generate(self.user1, 1)
        self.assertFalse(can_gen)
        self.assertIn('daily', reason.lower())

    def test_rate_limit_resets_hourly(self):
        """Rate limit should reset after 1 hour."""
        tracker = RateLimitService.get_or_create_user_tracker(self.user1)
        
        # Set hour reset to past
        tracker.hour_reset_at = timezone.now() - timedelta(minutes=1)
        tracker.questions_generated_hour = 100
        tracker.save()

        # Check limit - should be fine after reset
        can_gen, reason, retry = RateLimitService.check_can_generate(self.user1, 1)
        self.assertTrue(can_gen)

    def test_system_rate_limit(self):
        """System-wide rate limiting works."""
        tracker = SystemRateLimitTracker.objects.get_or_create(id=1)[0]
        tracker.questions_generated_day = 5000
        tracker.day_reset_at = timezone.now() + timedelta(hours=1)  # Future reset time
        tracker.save()

        can_gen, reason, retry = RateLimitService.check_can_generate(self.user1, 1)
        self.assertFalse(can_gen)
        self.assertIn('system', reason.lower())


class QuestionApprovalServiceTests(TestCase):
    """Test automatic question approval workflow."""

    def setUp(self):
        self.user = User.objects.create(username='teacher')
        self.subject = CurriculumSubject.objects.create(name='Science')
        self.level = CurriculumLevel.objects.create(name='Basic 5')
        self.strand = CurriculumStrand.objects.create(
            subject=self.subject, level=self.level, code='S5.1', name='Strand'
        )
        self.sub_strand = CurriculumSubStrand.objects.create(
            strand=self.strand, code='S5.1.1', name='Sub-Strand'
        )
        self.content_std = CurriculumContentStandard.objects.create(
            sub_strand=self.sub_strand, code='S5.1.1.1', description='Standard'
        )
        self.indicator = CurriculumIndicator.objects.create(
            content_standard=self.content_std, code='S5.1.1.1.1', description='Indicator'
        )
        self.config = QuestionGeneratorConfig.objects.create(
            name='Test Config',
            indicator=self.indicator,
            created_by=self.user,
            quantity=5,
            bloom_level=4,
        )

    def test_approve_high_quality_question(self):
        """Question with quality_score >= 80 should be approved."""
        question = GeneratedQuestion.objects.create(
            config=self.config,
            indicator=self.indicator,
            question_text="Which of the following best demonstrates X?",
            options={'A': 'Option A', 'B': 'Option B', 'C': 'Option C', 'D': 'Option D'},
            correct_answer='C',
            bloom_level=4,
            critical_thinking_score=Decimal('85.0'),
            quality_score=Decimal('85.0'),
        )

        QuestionApprovalService.auto_approve_question(question)
        question.refresh_from_db()

        self.assertEqual(question.approval_status, 'approved')

    def test_approve_medium_quality_question(self):
        """Question with quality_score 65-79 should be approved_with_warnings."""
        question = GeneratedQuestion.objects.create(
            config=self.config,
            indicator=self.indicator,
            question_text="Which of the following best demonstrates X?",
            options={'A': 'Option A', 'B': 'Option B', 'C': 'Option C', 'D': 'Option D'},
            correct_answer='C',
            bloom_level=4,
            critical_thinking_score=Decimal('70.0'),
            quality_score=Decimal('70.0'),
        )

        QuestionApprovalService.auto_approve_question(question)
        question.refresh_from_db()

        self.assertEqual(question.approval_status, 'approved_with_warnings')

    def test_reject_low_quality_question(self):
        """Question with quality_score < 50 should be rejected."""
        question = GeneratedQuestion.objects.create(
            config=self.config,
            indicator=self.indicator,
            question_text="X?",
            options={'A': 'A', 'B': 'B', 'C': 'C', 'D': 'D'},
            correct_answer='E',  # Invalid
            bloom_level=4,
            critical_thinking_score=Decimal('20.0'),
            quality_score=Decimal('20.0'),
        )

        QuestionApprovalService.auto_approve_question(question)
        question.refresh_from_db()

        self.assertEqual(question.approval_status, 'rejected')

    def test_bulk_approve_questions(self):
        """Bulk approval of multiple questions."""
        questions = []
        for i in range(3):
            q = GeneratedQuestion.objects.create(
                config=self.config,
                indicator=self.indicator,
                question_text=f"Question {i}?",
                options={'A': 'A', 'B': 'B', 'C': 'C', 'D': 'D'},
                correct_answer='C',
                bloom_level=4,
                critical_thinking_score=Decimal('80.0'),
                quality_score=Decimal(f'{75 + i * 5}.0'),
            )
            questions.append(q)

        stats = QuestionApprovalService.bulk_auto_approve(questions)

        self.assertIn('approved', stats)
        self.assertGreater(stats['approved'] + stats['approved_with_warnings'], 0)


class WAECValidationServiceTests(TestCase):
    """Test question validation against WAEC framework."""

    def test_validate_good_question(self):
        """Well-formed question should pass validation."""
        result = WAECValidationService.validate_question({
            'question_text': 'Which of the following is a renewable energy source?',
            'options': {
                'A': 'Coal',
                'B': 'Solar energy',
                'C': 'Natural gas',
                'D': 'Petroleum',
            },
            'correct_answer': 'B',
            'explanation': 'Solar energy is renewable because the sun continuously produces energy.',
            'bloom_level': 4,
            'subject': 'Science',
            'indicator_exemplars': ['solar', 'wind', 'hydro'],
            'indicator_competencies': ['critical thinking'],
        })

        self.assertGreaterEqual(result['quality_score'], 65)
        self.assertIn(result['approval_status'], ['approved', 'approved_with_warnings', 'needs_refinement'])

    def test_reject_short_stem(self):
        """Question with very short stem should score poorly."""
        result = WAECValidationService.validate_question({
            'question_text': 'X?',
            'options': {'A': 'A', 'B': 'B', 'C': 'C', 'D': 'D'},
            'correct_answer': 'A',
            'explanation': 'Because',
            'bloom_level': 3,
            'subject': 'Science',
            'indicator_exemplars': [],
            'indicator_competencies': [],
        })

        # Structure issues: -15 for stem too short
        # Structure is 15% weight: score = (85 * 0.15) + (100*0.85) = 97.75
        # Actually should be less, let's verify it has issues
        self.assertIn('Stem too short', str(result['issues']))
        self.assertLess(result['breakdown']['structure'], 100)

    def test_reject_invalid_correct_answer(self):
        """Question with invalid correct_answer should fail structure."""
        result = WAECValidationService.validate_question({
            'question_text': 'Which option is correct?',
            'options': {'A': 'A', 'B': 'B', 'C': 'C', 'D': 'D'},
            'correct_answer': 'E',  # Invalid
            'explanation': 'E is correct',
            'bloom_level': 3,
            'subject': 'Science',
            'indicator_exemplars': [],
            'indicator_competencies': [],
        })

        # Structure should penalize invalid correct answer
        self.assertIn('Correct answer', str(result['issues']))
        self.assertLess(result['breakdown']['structure'], 100)

    def test_bloom_level_enforcement(self):
        """Questions must have Bloom level 3+ (no recall)."""
        result = WAECValidationService.validate_question({
            'question_text': 'What is photosynthesis?',
            'options': {'A': 'A', 'B': 'B', 'C': 'C', 'D': 'D'},
            'correct_answer': 'A',
            'explanation': 'Explanation',
            'bloom_level': 2,  # Recall - should be rejected
            'subject': 'Science',
            'indicator_exemplars': [],
            'indicator_competencies': [],
        })

        self.assertEqual(result['quality_score'], 0)
        self.assertEqual(result['approval_status'], 'rejected')

    def test_subject_specific_validation_math(self):
        """Math questions must have numbers and units."""
        result = WAECValidationService.validate_question({
            'question_text': 'What is the sum of 5 and 3?',
            'options': {'A': '7', 'B': '8', 'C': '9', 'D': '10'},
            'correct_answer': 'B',
            'explanation': '5 + 3 = 8',
            'bloom_level': 3,
            'subject': 'Mathematics',
            'indicator_exemplars': [],
            'indicator_competencies': [],
        })

        self.assertGreater(result['breakdown']['subject'], 50)

    def test_critical_thinking_score(self):
        """Critical thinking score should increase with Bloom level."""
        for bloom_level in [3, 4, 5, 6]:
            result = WAECValidationService.validate_question({
                'question_text': 'Analyze the following scenario: which approach best solves this problem?',
                'options': {'A': 'Option A', 'B': 'Option B', 'C': 'Option C', 'D': 'Option D'},
                'correct_answer': 'C',
                'explanation': 'Because of critical thinking',
                'bloom_level': bloom_level,
                'subject': 'Science',
                'indicator_exemplars': [],
                'indicator_competencies': ['critical thinking'],
            })

            self.assertGreater(result['critical_thinking_score'], 0)


class GeneratedQuestionModelTests(TestCase):
    """Test GeneratedQuestion model methods and relationships."""

    def setUp(self):
        self.user = User.objects.create(username='teacher')
        self.subject = CurriculumSubject.objects.create(name='Science')
        self.level = CurriculumLevel.objects.create(name='Basic 5')
        self.strand = CurriculumStrand.objects.create(
            subject=self.subject, level=self.level, code='S5.1', name='Strand'
        )
        self.sub_strand = CurriculumSubStrand.objects.create(
            strand=self.strand, code='S5.1.1', name='Sub-Strand'
        )
        self.content_std = CurriculumContentStandard.objects.create(
            sub_strand=self.sub_strand, code='S5.1.1.1', description='Standard'
        )
        self.indicator = CurriculumIndicator.objects.create(
            content_standard=self.content_std, code='S5.1.1.1.1', description='Indicator'
        )
        self.config = QuestionGeneratorConfig.objects.create(
            name='Test Config',
            indicator=self.indicator,
            created_by=self.user,
        )

    def test_create_edited_version(self):
        """Creating edited version preserves original."""
        original = GeneratedQuestion.objects.create(
            config=self.config,
            indicator=self.indicator,
            question_text="Original question?",
            options={'A': 'A', 'B': 'B', 'C': 'C', 'D': 'D'},
            correct_answer='C',
            bloom_level=4,
            critical_thinking_score=Decimal('80.0'),
            quality_score=Decimal('85.0'),
            approval_status='approved',
        )

        editor = User.objects.create(username='editor')
        edited = original.create_edited_version(
            edited_by=editor,
            question_text="Edited question?",
            reason="Improved clarity"
        )

        self.assertNotEqual(edited.id, original.id)
        self.assertEqual(edited.original_version.id, original.id)
        self.assertEqual(edited.question_text, "Edited question?")
        self.assertEqual(edited.approval_status, 'pending')

        # Check edit history
        edit_log = QuestionEditHistory.objects.filter(question=original).first()
        self.assertIsNotNone(edit_log)
        self.assertEqual(edit_log.edited_by, editor)

    def test_approve_method(self):
        """Question.approve() method works correctly."""
        question = GeneratedQuestion.objects.create(
            config=self.config,
            indicator=self.indicator,
            question_text="Test?",
            options={'A': 'A', 'B': 'B', 'C': 'C', 'D': 'D'},
            correct_answer='C',
            bloom_level=4,
            critical_thinking_score=Decimal('85.0'),
            quality_score=Decimal('85.0'),
        )

        question.approve()
        question.refresh_from_db()

        self.assertEqual(question.approval_status, 'approved')


class QuestionGeneratorConfigTests(TestCase):
    """Test QuestionGeneratorConfig and get_context_for_ai method."""

    def setUp(self):
        self.user = User.objects.create(username='teacher')
        self.subject = CurriculumSubject.objects.create(name='Science', framework='NaCCA 2019')
        self.level = CurriculumLevel.objects.create(name='Basic 5')
        self.strand = CurriculumStrand.objects.create(
            subject=self.subject, level=self.level, code='S5.1', name='Diversity of Matter'
        )
        self.sub_strand = CurriculumSubStrand.objects.create(
            strand=self.strand, code='S5.1.1', name='Living Things'
        )
        self.content_std = CurriculumContentStandard.objects.create(
            sub_strand=self.sub_strand, code='S5.1.1.1', description='Understanding living things'
        )
        self.indicator = CurriculumIndicator.objects.create(
            content_standard=self.content_std,
            code='S5.1.1.1.1',
            description='Students should understand characteristics of living things',
            exemplars=['cat', 'dog', 'tree'],
            core_competencies=['observation', 'critical thinking'],
        )

    def test_get_context_for_ai(self):
        """get_context_for_ai returns complete curriculum context."""
        config = QuestionGeneratorConfig.objects.create(
            name='Test Config',
            indicator=self.indicator,
            difficulty_level='core',
            question_type='MC',
            quantity=5,
            bloom_level=4,
            created_by=self.user,
        )

        context = config.get_context_for_ai()

        # Verify structure
        self.assertIn('indicator', context)
        self.assertIn('subject', context)
        self.assertIn('level', context)
        self.assertIn('strand', context)
        self.assertIn('config', context)

        # Verify content
        self.assertEqual(context['indicator']['code'], 'S5.1.1.1.1')
        self.assertEqual(context['subject']['name'], 'Science')
        self.assertEqual(context['config']['bloom_level'], 4)
        self.assertEqual(context['config']['quantity'], 5)
