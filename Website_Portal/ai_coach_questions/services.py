# ai_coach_questions/services.py
"""
Core services for WAEC question generation pipeline.
Handles business logic: rate limiting, service orchestration, question approval.
"""

import logging
from decimal import Decimal
from django.utils import timezone
from django.contrib.auth.models import User
from django.db import transaction

from .models import (
    RateLimitTracker,
    SystemRateLimitTracker,
    GeneratedQuestion,
    QuestionGeneratorConfig,
)
from .ghanaian_language import is_ghanaian_language_subject

logger = logging.getLogger(__name__)


class RateLimitService:
    """
    Enforces per-user and system-wide rate limits for question generation.
    
    Limits:
    - Per user: 100/hour, 500/day
    - System: 1000/hour, 5000/day
    """
    
    HOURLY_LIMIT_USER = 100
    DAILY_LIMIT_USER = 500
    HOURLY_LIMIT_SYSTEM = 1000
    DAILY_LIMIT_SYSTEM = 5000

    @staticmethod
    def get_or_create_user_tracker(user: User) -> RateLimitTracker:
        """Get or create tracker for a user, initializing reset times if needed."""
        tracker, created = RateLimitTracker.objects.get_or_create(
            user=user,
            defaults={
                'hour_reset_at': timezone.now() + timezone.timedelta(hours=1),
                'day_reset_at': timezone.now() + timezone.timedelta(days=1),
            }
        )
        return tracker

    @staticmethod
    def get_or_create_system_tracker() -> SystemRateLimitTracker:
        """Get or create the single system-wide rate limit tracker."""
        tracker, created = SystemRateLimitTracker.objects.get_or_create(
            id=1,
            defaults={
                'hour_reset_at': timezone.now() + timezone.timedelta(hours=1),
                'day_reset_at': timezone.now() + timezone.timedelta(days=1),
            }
        )
        return tracker

    @staticmethod
    def reserve_system_quota(quantity: int) -> tuple[bool, str, int, bool]:
        with transaction.atomic():
            tracker = RateLimitService.get_or_create_system_tracker()
            tracker = type(tracker).objects.select_for_update().get(pk=tracker.pk)
            allowed, reason, retry = tracker.check_rate_limit()
            if not allowed:
                return False, reason or 'Rate limited', retry, False
            if (tracker.questions_generated_hour + quantity > RateLimitService.HOURLY_LIMIT_SYSTEM
                    or tracker.questions_generated_day + quantity > RateLimitService.DAILY_LIMIT_SYSTEM):
                return False, (
                    'System question generation limit reached. Please wait for the current window '
                    'to reset before generating more questions.'
                ), retry or 3600, True
            tracker.increment_usage(quantity)
        return True, '', 0, False

    @staticmethod
    def check_can_generate(user: User, quantity: int) -> tuple[bool, str, int]:
        """
        Check if user and system can generate `quantity` questions.
        
        Returns:
            (can_generate: bool, reason: str, retry_after_seconds: int)
        """
        # Check system-wide limit
        system_tracker = RateLimitService.get_or_create_system_tracker()
        can_generate_system, reason_system, retry_system = system_tracker.check_rate_limit()
        
        if not can_generate_system:
            logger.warning(f"System rate limit exceeded: {reason_system}")
            return False, reason_system, retry_system

        # Check user limit
        user_tracker = RateLimitService.get_or_create_user_tracker(user)
        can_generate_user, reason_user, retry_user = user_tracker.check_rate_limit()
        
        if not can_generate_user:
            logger.warning(f"User {user.id} rate limit exceeded: {reason_user}")
            return False, reason_user, retry_user

        # Both checks passed
        return True, 'OK', 0

    @staticmethod
    def record_generation(user: User, quantity: int):
        """Record successful question generation for both user and system."""
        user_tracker = RateLimitService.get_or_create_user_tracker(user)
        user_tracker.increment_usage(quantity)

        system_tracker = RateLimitService.get_or_create_system_tracker()
        system_tracker.increment_usage(quantity)

        logger.info(f"User {user.id} generated {quantity} questions. "
                   f"Daily total: {user_tracker.questions_generated_day}")


class QuestionApprovalService:
    """
    Automatically approves or flags questions based on quality score.
    Bridges gap between AI validation and human review.
    """

    APPROVED_THRESHOLD = 80  # >= 80: approved
    APPROVED_WITH_WARNINGS_THRESHOLD = 65  # 65-79: approved with warnings
    NEEDS_REFINEMENT_THRESHOLD = 50  # 50-64: needs refinement
    REJECTED_THRESHOLD = 0  # < 50: rejected

    @staticmethod
    def auto_approve_question(question: GeneratedQuestion):
        """
        Auto-approve question based on quality score.
        Sets approval_status appropriately.
        """
        quality_score = float(question.quality_score)

        if quality_score >= QuestionApprovalService.APPROVED_THRESHOLD:
            question.approval_status = 'approved'
        elif quality_score >= QuestionApprovalService.APPROVED_WITH_WARNINGS_THRESHOLD:
            question.approval_status = 'approved_with_warnings'
        elif quality_score >= QuestionApprovalService.NEEDS_REFINEMENT_THRESHOLD:
            question.approval_status = 'needs_refinement'
        else:
            question.approval_status = 'rejected'

        # Ghanaian Language questions always require teacher review before full approval.
        try:
            subject_name = (
                question.indicator.content_standard.sub_strand.strand.subject.name
            )
        except AttributeError:
            subject_name = ''
        if is_ghanaian_language_subject(subject_name) and question.approval_status == 'approved':
            question.approval_status = 'approved_with_warnings'

        question.save()
        logger.info(f"Question {question.id} auto-approved as: {question.approval_status}")

        return question

    @staticmethod
    def bulk_auto_approve(questions: list[GeneratedQuestion]):
        """Auto-approve a batch of questions."""
        approved_count = {
            'approved': 0,
            'approved_with_warnings': 0,
            'needs_refinement': 0,
            'rejected': 0,
        }

        for question in questions:
            QuestionApprovalService.auto_approve_question(question)
            approved_count[question.approval_status] += 1

        logger.info(f"Batch auto-approval complete: {approved_count}")
        return approved_count


class QuestionGeneratorService:
    """
    Orchestrates the question generation pipeline.
    Coordinates: Config → Context → AIService → Validation → Approval → Storage
    """

    @staticmethod
    def prepare_generation_request(config: QuestionGeneratorConfig) -> dict:
        """
        Prepare complete context for AI question generation.
        
        This data is sent to AIService to guide question creation based on
        curriculum content.
        """
        curriculum_context = config.get_context_for_ai()

        return {
            "config_id": str(config.id),
            "curriculum_context": curriculum_context,
            "waec_framework_version": "2.0",
            "timestamp": timezone.now().isoformat(),
        }

    @staticmethod
    def get_question_stats_by_indicator(indicator_id):
        """Get usage and quality stats for all questions under an indicator."""
        from django.db.models import Avg, Count

        stats = GeneratedQuestion.objects.filter(
            indicator_id=indicator_id
        ).aggregate(
            total_count=Count('id'),
            approved_count=Count('id', filter=models.Q(approval_status__in=['approved', 'approved_with_warnings'])),
            avg_quality_score=Avg('quality_score'),
            avg_critical_thinking_score=Avg('critical_thinking_score'),
            total_usage=Count('usage_logs'),
        )

        return stats

    @staticmethod
    def get_system_stats():
        """Get system-wide generation statistics."""
        from django.db.models import Avg, Count
        from datetime import timedelta

        now = timezone.now()
        last_24h = now - timedelta(hours=24)

        return {
            "total_questions_all_time": GeneratedQuestion.objects.count(),
            "total_questions_24h": GeneratedQuestion.objects.filter(created_at__gte=last_24h).count(),
            "avg_quality_score": GeneratedQuestion.objects.aggregate(Avg('quality_score'))['quality_score__avg'],
            "approval_distribution": {
                status: GeneratedQuestion.objects.filter(approval_status=status).count()
                for status in ['approved', 'approved_with_warnings', 'needs_refinement', 'rejected', 'pending']
            },
            "total_usage": sum(
                q.usage_count for q in GeneratedQuestion.objects.all()
            ),
        }
