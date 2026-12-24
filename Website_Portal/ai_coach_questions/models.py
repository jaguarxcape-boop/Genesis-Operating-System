import uuid
from decimal import Decimal
from django.db import models
from django.conf import settings
from django.core.validators import MinValueValidator, MaxValueValidator
from portal.mixins import TenantAwareModel
from lessons.models import CurriculumIndicator
from django.utils import timezone


class QuestionGeneratorConfig(models.Model):
    """
    Configuration for generating WAEC-standard objective questions
    linked to a specific curriculum indicator.

    Questions are system-wide (no school FK), but configs are user-scoped.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    # --- Curriculum Link ---
    indicator = models.ForeignKey(
        CurriculumIndicator,
        on_delete=models.CASCADE,
        related_name='question_configs',
        help_text="Curriculum indicator that questions will be based on"
    )

    # --- Configuration ---
    name = models.CharField(
        max_length=100,
        help_text="User-friendly name for this configuration"
    )

    # --- Question Parameters ---
    DIFFICULTY_CHOICES = [
        ('foundation', 'Foundation'),
        ('core', 'Core'),
        ('extended', 'Extended'),
    ]
    difficulty_level = models.CharField(
        max_length=20,
        choices=DIFFICULTY_CHOICES,
        default='core',
        help_text="Question difficulty aligned with curriculum level"
    )

    QUESTION_TYPE_CHOICES = [
        ('MC', 'Multiple Choice (4 options)'),
        ('TF', 'True/False'),
        ('Matching', 'Matching Pairs'),
        ('FillBlank', 'Fill-in-the-Blank'),
    ]
    question_type = models.CharField(
        max_length=20,
        choices=QUESTION_TYPE_CHOICES,
        default='MC',
        help_text="Type of objective question"
    )

    quantity = models.PositiveIntegerField(
        default=5,
        validators=[MinValueValidator(1), MaxValueValidator(40)],
        help_text="Number of questions to generate (max 40)"
    )

    BLOOM_CHOICES = [
        (3, 'Apply (Bloom 3)'),
        (4, 'Analyze (Bloom 4)'),
        (5, 'Evaluate (Bloom 5)'),
        (6, 'Create (Bloom 6)'),
    ]
    bloom_level = models.PositiveIntegerField(
        choices=BLOOM_CHOICES,
        default=3,
        help_text="Minimum Bloom's taxonomy level (no recall-only questions)"
    )

    # --- Metadata ---
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='question_generator_configs'
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Question Generator Configuration'
        verbose_name_plural = 'Question Generator Configurations'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['indicator', 'created_by']),
            models.Index(fields=['created_at']),
        ]

    def __str__(self):
        return f"{self.name} ({self.indicator.code})"

    def get_context_for_ai(self):
        """
        Build complete curriculum context for AI question generation.
        This is sent to the AIService to inform question creation.
        """
        indicator = self.indicator
        content_standard = indicator.content_standard
        sub_strand = content_standard.sub_strand
        strand = sub_strand.strand
        offering = getattr(strand, 'offering', None)

        raw_assessment = indicator.assessment if isinstance(indicator.assessment, dict) else {}
        compact_assessment = {}
        if raw_assessment:
            if raw_assessment.get('code'):
                compact_assessment['code'] = raw_assessment['code']
            primary_dok = [
                str(item).strip() for item in (raw_assessment.get('primary_depth_of_knowledge') or [])
                if str(item).strip()
            ]
            if primary_dok:
                compact_assessment['primary_depth_of_knowledge'] = primary_dok
            compact_tasks = []
            for task in (raw_assessment.get('tasks') or [])[:3]:
                if not isinstance(task, dict):
                    continue
                prompt = str(task.get('prompt') or '').strip()
                if not prompt:
                    continue
                if len(prompt) > 300:
                    prompt = prompt[:297].rstrip() + '...'
                entry = {'prompt': prompt}
                dok_level = str(task.get('dok_level') or '').strip()
                if dok_level:
                    entry['dok_level'] = dok_level
                compact_tasks.append(entry)
            if compact_tasks:
                compact_assessment['tasks'] = compact_tasks

        compact_learning_outcomes = [
            {
                'code': str(lo.get('code') or '').strip(),
                'description': str(lo.get('description') or '').strip(),
            }
            for lo in (sub_strand.learning_outcomes or [])
            if isinstance(lo, dict) and str(lo.get('description') or '').strip()
        ]
        inst_ctx = sub_strand.instructional_context if isinstance(sub_strand.instructional_context, dict) else {}
        offering_ctx = offering.curriculum_context if (offering and isinstance(offering.curriculum_context, dict)) else {}

        subject_payload = {
            "name": strand.subject.name,
            "code": strand.subject.code or "",
            "framework": (offering.framework if offering and offering.framework else strand.subject.framework) or "",
        }
        if offering is not None:
            subject_payload["subject_type"] = offering.subject_type
            subject_payload["programmes"] = offering.programme_names()
            goal = str(offering_ctx.get('goal') or '').strip()
            if goal:
                subject_payload["goal"] = goal

        return {
            "indicator": {
                "id": indicator.pk,
                "code": indicator.code,
                "description": indicator.description,
                "exemplars": indicator.exemplars or [],
                "learner_content": indicator.learner_content or {},
                "core_competencies": indicator.core_competencies or [],
                "subject_specific_practices": indicator.subject_specific_practices or [],
                "nb_alerts": indicator.nb_alerts or [],
                "projects": indicator.projects or [],
                "assessment": compact_assessment,
                "needs_diagram": indicator.needs_diagram,
                "diagram_types": indicator.diagram_types or [],
                "allow_diagram_labels": indicator.allow_diagram_labels,
            },
            "subject": subject_payload,
            "level": {
                "name": strand.level.name,
                "code": strand.level.code or "",
            },
            "strand": {
                "code": strand.code,
                "name": strand.name,
            },
            "sub_strand": {
                "code": sub_strand.code,
                "name": sub_strand.name,
                "learning_outcomes": compact_learning_outcomes,
                "teaching_resources": sub_strand.teaching_resources or [],
                "instructional_approach": str(inst_ctx.get('approach') or '').strip(),
            },
            "content_standard": {
                "code": content_standard.code,
                "description": content_standard.description,
            },
            "config": {
                "difficulty_level": self.difficulty_level,
                "question_type": self.question_type,
                "quantity": self.quantity,
                "bloom_level": self.bloom_level,
            }
        }


class GeneratedQuestion(models.Model):
    """
    A WAEC-standard objective question generated by AI, linked to a curriculum indicator.

    Questions are SYSTEM-WIDE (not school-scoped) and shared globally.
    Edits create new versions, preserving original.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    # --- Links ---
    config = models.ForeignKey(
        QuestionGeneratorConfig,
        on_delete=models.CASCADE,
        related_name='generated_questions',
        help_text="Configuration that generated this question"
    )
    indicator = models.ForeignKey(
        CurriculumIndicator,
        on_delete=models.CASCADE,
        related_name='generated_questions',
        help_text="Curriculum indicator this question tests"
    )

    # --- Question Content ---
    question_text = models.TextField(
        help_text="The stem/prompt of the question"
    )
    options = models.JSONField(
        help_text='{"A": "Option text", "B": "...", "C": "...", "D": "..."}'
    )
    correct_answer = models.CharField(
        max_length=1,
        choices=[('A', 'A'), ('B', 'B'), ('C', 'C'), ('D', 'D'), ('T', 'True'), ('F', 'False')],
        help_text="The correct option letter"
    )
    explanation = models.TextField(
        blank=True,
        help_text="Why this answer is correct (for feedback)"
    )

    # --- Quality Metrics ---
    bloom_level = models.PositiveIntegerField(
        choices=QuestionGeneratorConfig.BLOOM_CHOICES,
        help_text="Bloom's taxonomy level tested"
    )
    critical_thinking_score = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0')), MaxValueValidator(Decimal('100'))],
        help_text="Score 0-100: How well does this test critical thinking?"
    )
    quality_score = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0')), MaxValueValidator(Decimal('100'))],
        help_text="Composite quality score: 0-100 (structure + content + wording + Bloom + subject)"
    )

    # --- Approval & Editing ---
    APPROVAL_CHOICES = [
        ('pending', 'Pending Review'),
        ('approved', 'Approved'),
        ('approved_with_warnings', 'Approved with Warnings'),
        ('needs_refinement', 'Needs Refinement'),
        ('rejected', 'Rejected'),
    ]
    approval_status = models.CharField(
        max_length=30,
        choices=APPROVAL_CHOICES,
        default='pending',
        db_index=True,
        help_text="Review status (auto-populated based on quality score)"
    )

    original_version = models.ForeignKey(
        'self',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='edited_versions',
        help_text="If edited, links to the original version"
    )
    edited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='edited_questions',
        help_text="Teacher who edited this question"
    )
    edited_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text="When this version was edited"
    )
    edit_reason = models.TextField(
        blank=True,
        help_text="Why this question was edited"
    )

    # --- Metadata ---
    usage_count = models.PositiveIntegerField(
        default=0,
        help_text="Number of times this question has been used in exams"
    )
    
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Generated Question'
        verbose_name_plural = 'Generated Questions'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['indicator', 'approval_status']),
            models.Index(fields=['bloom_level', 'quality_score']),
            models.Index(fields=['created_at']),
        ]

    def __str__(self):
        return f"Q#{self.id} ({self.indicator.code}) - {self.quality_score}/100"

    def approve(self):
        """Auto-approve based on quality score."""
        if self.quality_score >= 80:
            self.approval_status = 'approved'
        elif self.quality_score >= 65:
            self.approval_status = 'approved_with_warnings'
        elif self.quality_score >= 50:
            self.approval_status = 'needs_refinement'
        else:
            self.approval_status = 'rejected'
        self.save()

    def create_edited_version(self, edited_by, question_text=None, options=None,
                             correct_answer=None, explanation=None, reason=""):
        """
        Create a new version of this question with edits.
        Preserves original, links to it.
        """
        new_version = GeneratedQuestion.objects.create(
            config=self.config,
            indicator=self.indicator,
            question_text=question_text or self.question_text,
            options=options or self.options,
            correct_answer=correct_answer or self.correct_answer,
            explanation=explanation or self.explanation,
            bloom_level=self.bloom_level,
            critical_thinking_score=self.critical_thinking_score,
            quality_score=self.quality_score,  # Re-validate separately
            approval_status='pending',  # Edited questions need re-review
            original_version=self.original_version or self,
            edited_by=edited_by,
            edited_at=timezone.now(),
            edit_reason=reason,
        )

        # Log the edit
        QuestionEditHistory.objects.create(
            question=self,
            edited_by=edited_by,
            changes={
                'question_text_changed': question_text != self.question_text if question_text else False,
                'options_changed': options != self.options if options else False,
                'correct_answer_changed': correct_answer != self.correct_answer if correct_answer else False,
                'explanation_changed': explanation != self.explanation if explanation else False,
            },
            reason=reason,
        )

        return new_version


class QuestionEditHistory(models.Model):
    """
    Audit trail of edits made to questions.
    Tracks who edited what and when.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    question = models.ForeignKey(
        GeneratedQuestion,
        on_delete=models.CASCADE,
        related_name='edit_history'
    )
    edited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name='question_edits'
    )
    
    # What changed
    changes = models.JSONField(
        default=dict,
        help_text="Dict of which fields were changed"
    )
    reason = models.TextField(
        blank=True,
        help_text="Why this edit was made"
    )

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        verbose_name = 'Question Edit History'
        verbose_name_plural = 'Question Edit Histories'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['question', 'created_at']),
        ]

    def __str__(self):
        return f"Edit to {self.question.id} by {self.edited_by} on {self.created_at}"


class QuestionUsageLog(models.Model):
    """
    Track where and how questions are used (exams, assignments, practice).
    Helps identify popular questions and usage patterns.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    question = models.ForeignKey(
        GeneratedQuestion,
        on_delete=models.CASCADE,
        related_name='usage_logs'
    )

    # Where it was used
    USAGE_TYPE_CHOICES = [
        ('mock_exam', 'Mock Examination'),
        ('assignment', 'Assignment'),
        ('practice', 'Practice Question'),
        ('assessment', 'Assessment'),
    ]
    used_in = models.CharField(
        max_length=20,
        choices=USAGE_TYPE_CHOICES
    )
    
    # Reference to the external object
    reference_id = models.CharField(
        max_length=100,
        help_text="FK to MockExamination, Assignment, etc. (not enforced for flexibility)"
    )

    # Optional: student response data (for analytics)
    student_responses = models.JSONField(
        null=True,
        blank=True,
        help_text="Aggregated student answer distribution {A: 45, B: 12, C: 8, D: 5}"
    )

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        verbose_name = 'Question Usage Log'
        verbose_name_plural = 'Question Usage Logs'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['question', 'created_at']),
        ]

    def __str__(self):
        return f"{self.question.id} used in {self.get_used_in_display()}"


class RateLimitTracker(models.Model):
    """
    Track user question generation rate limits.
    Enforces: 100/hour, 500/day per user; 5000/day system-wide.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='rate_limit_tracker'
    )

    # Current period usage
    questions_generated_hour = models.PositiveIntegerField(
        default=0,
        help_text="Questions generated in the last hour"
    )
    questions_generated_day = models.PositiveIntegerField(
        default=0,
        help_text="Questions generated today"
    )

    # Rate limit status
    is_rate_limited = models.BooleanField(
        default=False,
        db_index=True,
        help_text="Whether user is currently rate-limited"
    )
    rate_limit_reason = models.CharField(
        max_length=100,
        blank=True,
        help_text="'hourly' or 'daily'"
    )

    # When limits reset
    hour_reset_at = models.DateTimeField(
        default=timezone.now,
        help_text="When hourly limit resets"
    )
    day_reset_at = models.DateTimeField(
        default=timezone.now,
        help_text="When daily limit resets"
    )

    last_request_time = models.DateTimeField(
        null=True,
        blank=True,
        help_text="Last time user requested question generation"
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Rate Limit Tracker'
        verbose_name_plural = 'Rate Limit Trackers'

    def __str__(self):
        status = "LIMITED" if self.is_rate_limited else "OK"
        return f"{self.user.username} - {status} ({self.questions_generated_day}/500 today)"

    def check_rate_limit(self):
        """
        Check if user can generate more questions.
        Returns: (can_generate: bool, reason: str, retry_after_seconds: int)
        """
        now = timezone.now()

        # Reset counters if periods have passed
        if now >= self.hour_reset_at:
            self.questions_generated_hour = 0
            self.hour_reset_at = now + timezone.timedelta(hours=1)

        if now >= self.day_reset_at:
            self.questions_generated_day = 0
            self.day_reset_at = now + timezone.timedelta(days=1)

        # Check hourly limit (100/hour)
        if self.questions_generated_hour >= 100:
            self.is_rate_limited = True
            self.rate_limit_reason = 'hourly'
            retry_after = int((self.hour_reset_at - now).total_seconds())
            self.save()
            return False, 'Hourly limit (100/hour) exceeded', retry_after

        # Check daily limit (500/day)
        if self.questions_generated_day >= 500:
            self.is_rate_limited = True
            self.rate_limit_reason = 'daily'
            retry_after = int((self.day_reset_at - now).total_seconds())
            self.save()
            return False, 'Daily limit (500/day) exceeded', retry_after

        # OK to proceed
        self.is_rate_limited = False
        self.rate_limit_reason = ''
        self.save()
        return True, 'OK', 0

    def increment_usage(self, quantity):
        """Record that user generated `quantity` questions."""
        self.questions_generated_hour += quantity
        self.questions_generated_day += quantity
        self.last_request_time = timezone.now()
        self.save()


class SystemRateLimitTracker(models.Model):
    """
    Track system-wide question generation rate limits.
    Enforces: 5000/day, 1000/hour system-wide (prevents runaway costs).
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    questions_generated_hour = models.PositiveIntegerField(
        default=0,
        help_text="Questions generated in the last hour (system-wide)"
    )
    questions_generated_day = models.PositiveIntegerField(
        default=0,
        help_text="Questions generated today (system-wide)"
    )

    is_rate_limited = models.BooleanField(
        default=False,
        db_index=True
    )
    rate_limit_reason = models.CharField(
        max_length=100,
        blank=True,
        help_text="'hourly' or 'daily'"
    )

    hour_reset_at = models.DateTimeField(
        default=timezone.now
    )
    day_reset_at = models.DateTimeField(
        default=timezone.now
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'System Rate Limit Tracker'

    def __str__(self):
        status = "LIMITED" if self.is_rate_limited else "OK"
        return f"System-wide - {status} ({self.questions_generated_day}/5000 today)"

    def check_rate_limit(self):
        """
        Check if system can generate more questions.
        Returns: (can_generate: bool, reason: str, retry_after_seconds: int)
        """
        now = timezone.now()

        # Reset counters if periods have passed
        if now >= self.hour_reset_at:
            self.questions_generated_hour = 0
            self.hour_reset_at = now + timezone.timedelta(hours=1)

        if now >= self.day_reset_at:
            self.questions_generated_day = 0
            self.day_reset_at = now + timezone.timedelta(days=1)

        # Check hourly limit (1000/hour)
        if self.questions_generated_hour >= 1000:
            self.is_rate_limited = True
            self.rate_limit_reason = 'hourly'
            retry_after = int((self.hour_reset_at - now).total_seconds())
            self.save()
            return False, 'System hourly limit (1000/hour) exceeded', retry_after

        # Check daily limit (5000/day)
        if self.questions_generated_day >= 5000:
            self.is_rate_limited = True
            self.rate_limit_reason = 'daily'
            retry_after = int((self.day_reset_at - now).total_seconds())
            self.save()
            return False, 'System daily limit (5000/day) exceeded', retry_after

        # OK to proceed
        self.is_rate_limited = False
        self.rate_limit_reason = ''
        self.save()
        return True, 'OK', 0

    def increment_usage(self, quantity):
        """Record that system generated `quantity` questions."""
        self.questions_generated_hour += quantity
        self.questions_generated_day += quantity
        self.save()


class PublicQuestionGeneration(models.Model):
    """Usage metadata for one public MC or Primary Mathematics subjective request; stores no question text."""

    STATUS_PENDING = 'pending'
    STATUS_SUCCEEDED = 'succeeded'
    STATUS_FAILED = 'failed'
    STATUS_RATE_LIMITED = 'rate_limited'
    STATUS_CHOICES = [
        (STATUS_PENDING, 'Pending'),
        (STATUS_SUCCEEDED, 'Succeeded'),
        (STATUS_FAILED, 'Failed'),
        (STATUS_RATE_LIMITED, 'Rate Limited'),
    ]

    visitor_id = models.UUIDField(db_index=True, help_text="Persistent anonymous client browser UUID")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='public_question_generations',
        help_text="Authenticated user context if logged in",
    )
    status = models.CharField(
        max_length=16,
        choices=STATUS_CHOICES,
        default=STATUS_PENDING,
        db_index=True,
    )

    SOURCE_TYPE_CURRICULUM = 'curriculum'
    SOURCE_TYPE_UPLOADED_MATERIAL = 'uploaded_material'
    SOURCE_TYPE_CHOICES = [
        (SOURCE_TYPE_CURRICULUM, 'Curriculum'),
        (SOURCE_TYPE_UPLOADED_MATERIAL, 'Uploaded Material'),
    ]

    # Curriculum & pedagogical context
    source_type = models.CharField(
        max_length=24,
        choices=SOURCE_TYPE_CHOICES,
        default=SOURCE_TYPE_CURRICULUM,
        db_index=True,
    )
    subject = models.CharField(max_length=100, blank=True, db_index=True)
    level = models.CharField(max_length=100, blank=True, db_index=True)
    indicator_codes = models.JSONField(default=list, blank=True, help_text="Indicator codes requested")
    bloom_level = models.PositiveSmallIntegerField(default=2, help_text="1=Knowledge ... 6=Evaluation")
    difficulty_level = models.CharField(max_length=20, default='core')
    question_format = models.CharField(
        max_length=20,
        choices=[('multiple_choice', 'Multiple choice'), ('subjective', 'Written response')],
        default='multiple_choice',
        db_index=True,
    )

    # Quantities & validation metrics
    quantity_requested = models.PositiveSmallIntegerField(default=5)
    total_marks = models.PositiveSmallIntegerField(null=True, blank=True)
    quantity_generated = models.PositiveSmallIntegerField(default=0)
    math_verified = models.PositiveSmallIntegerField(default=0)
    math_corrected = models.PositiveSmallIntegerField(default=0)
    math_dropped = models.PositiveSmallIntegerField(default=0)
    generation_feedback = models.JSONField(default=dict, blank=True, help_text="Structured count and curriculum coverage outcome")
    avg_quality_score = models.FloatField(null=True, blank=True, help_text="Average WAEC quality score (0-100)")

    # Performance & provider telemetry
    provider = models.CharField(max_length=50, blank=True, help_text="AI provider / model used")
    duration_ms = models.PositiveIntegerField(null=True, blank=True, help_text="End-to-end generation latency in ms")
    ai_service_duration_ms = models.PositiveIntegerField(
        null=True, blank=True, help_text="Time spent in the AI question generation service in ms",
    )
    client_request_duration_ms = models.PositiveIntegerField(
        null=True, blank=True, help_text="Browser time waiting for the generation API response in ms",
    )
    client_save_duration_ms = models.PositiveIntegerField(
        null=True, blank=True, help_text="Browser time saving the generated batch locally in ms",
    )
    http_status = models.PositiveSmallIntegerField(null=True, blank=True)
    is_regeneration = models.BooleanField(default=False)
    error_message = models.TextField(blank=True)

    # Post-generation classroom / tool action tracking
    launched_projection = models.BooleanField(default=False, db_index=True, help_text="User launched QuestionProjection mode")
    exported_word_doc = models.BooleanField(default=False, help_text="User downloaded batch as Word document")
    copied_to_clipboard = models.BooleanField(default=False, help_text="User copied question batch")

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = 'Public Question Generation'
        verbose_name_plural = 'Public Question Generations'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['status', 'created_at']),
            models.Index(fields=['visitor_id', 'created_at']),
            models.Index(fields=['subject', 'level']),
            models.Index(fields=['launched_projection', 'created_at']),
        ]

    def __str__(self):
        return f"Public question gen #{self.pk} ({self.status}) - {self.subject} ({self.quantity_generated} qs)"


class PublicQuestionFeedback(models.Model):
    """Anonymous feedback attached to a public question generation."""

    REASON_ACCURACY = 'accuracy'
    REASON_FORMATTING = 'formatting'
    REASON_CURRICULUM = 'curriculum'
    REASON_DIFFICULTY = 'difficulty'
    REASON_OTHER = 'other'
    REASON_CHOICES = [
        (REASON_ACCURACY, 'Answer / Question Accuracy'),
        (REASON_FORMATTING, 'Formatting or Layout'),
        (REASON_CURRICULUM, 'Curriculum Alignment'),
        (REASON_DIFFICULTY, 'Difficulty Level Mismatch'),
        (REASON_OTHER, 'Other'),
    ]

    generation = models.ForeignKey(
        PublicQuestionGeneration,
        on_delete=models.CASCADE,
        related_name='feedback',
    )
    helpful = models.BooleanField()
    rating = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(5)],
        help_text="1 to 5 star rating",
    )
    reason = models.CharField(max_length=30, choices=REASON_CHOICES, blank=True)
    comment = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Public Question Feedback'
        verbose_name_plural = 'Public Question Feedbacks'
        ordering = ['-created_at']

    def __str__(self):
        sentiment = "Helpful" if self.helpful else "Not Helpful"
        return f"Question Feedback #{self.pk} - {sentiment} for Gen #{self.generation_id}"


class PublicAnswerChallenge(models.Model):
    """Audit record for a learner challenging a revealed answer. Stores no question text."""

    VERDICT_ORIGINAL_CORRECT = 'original_correct'
    VERDICT_LEARNER_CORRECT = 'learner_correct'
    VERDICT_QUESTION_FLAWED = 'question_flawed'
    VERDICT_INCONCLUSIVE = 'inconclusive'
    VERDICT_CHOICES = [
        (VERDICT_ORIGINAL_CORRECT, 'Original Answer Correct'),
        (VERDICT_LEARNER_CORRECT, 'Learner Correct'),
        (VERDICT_QUESTION_FLAWED, 'Question Flawed'),
        (VERDICT_INCONCLUSIVE, 'Inconclusive'),
    ]

    CONFIDENCE_HIGH = 'high'
    CONFIDENCE_MEDIUM = 'medium'
    CONFIDENCE_LOW = 'low'
    CONFIDENCE_CHOICES = [
        (CONFIDENCE_HIGH, 'High'),
        (CONFIDENCE_MEDIUM, 'Medium'),
        (CONFIDENCE_LOW, 'Low'),
    ]

    EVIDENCE_WEB_SOURCES = 'web_sources'
    EVIDENCE_WORKED_SOLUTION = 'worked_solution'
    EVIDENCE_TYPE_CHOICES = [
        (EVIDENCE_WEB_SOURCES, 'Web Sources'),
        (EVIDENCE_WORKED_SOLUTION, 'Worked Solution'),
    ]

    generation = models.ForeignKey(
        PublicQuestionGeneration,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='challenges',
    )
    question_hash = models.CharField(max_length=64, db_index=True)
    subject = models.CharField(max_length=100, blank=True, db_index=True)
    class_level = models.CharField(max_length=60, blank=True)
    learner_choice = models.CharField(max_length=2)
    original_answer = models.CharField(max_length=2)
    verdict = models.CharField(max_length=24, choices=VERDICT_CHOICES, db_index=True)
    confidence = models.CharField(max_length=10, choices=CONFIDENCE_CHOICES, default=CONFIDENCE_LOW)
    source_count = models.PositiveSmallIntegerField(default=0)
    evidence_type = models.CharField(
        max_length=20,
        choices=EVIDENCE_TYPE_CHOICES,
        default=EVIDENCE_WEB_SOURCES,
    )
    provider = models.CharField(max_length=50, blank=True)
    duration_ms = models.PositiveIntegerField(null=True, blank=True)
    learner_accepted = models.BooleanField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Public Answer Challenge'
        verbose_name_plural = 'Public Answer Challenges'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['question_hash', 'created_at']),
            models.Index(fields=['verdict', 'created_at']),
            models.Index(fields=['subject', 'verdict']),
        ]

    def __str__(self):
        return f"Answer Challenge #{self.pk} ({self.verdict}) - {self.subject or 'Unknown'}"

