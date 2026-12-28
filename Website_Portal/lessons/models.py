import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q

from portal.mixins import TenantAwareModel

from .curriculum import (
    CONTENT_STATUSES,
    CONTENT_STATUS_MISSING,
    DEFAULT_NOTES_MODE,
    NOTES_MODES,
)


class CurriculumDatasetVersion(models.Model):
    """Single-row monotonic token invalidating all curriculum bootstrap caches."""

    singleton_key = models.PositiveSmallIntegerField(primary_key=True, default=1, editable=False)
    version = models.UUIDField(default=uuid.uuid4, editable=False)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        self.singleton_key = 1
        super().save(*args, **kwargs)

    def __str__(self):
        return str(self.version)


class CurriculumSubject(models.Model):
    """
    National curriculum subject taxonomy (e.g., Science, Mathematics, English).
    Platform-level standard aligned with GES/NaCCA.
    """
    name = models.CharField(max_length=100, unique=True)
    code = models.CharField(max_length=50, blank=True, null=True)
    country = models.CharField(max_length=100, default='Ghana')
    framework = models.CharField(max_length=100, default='NaCCA 2019')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Curriculum Subject'
        verbose_name_plural = 'Curriculum Subjects'
        ordering = ['name']

    def __str__(self):
        return self.name


class CurriculumLevel(models.Model):
    """
    National curriculum grade/level taxonomy (e.g., Basic 1, Basic 5, JHS 1).
    Platform-level standard aligned with GES/NaCCA.
    """
    name = models.CharField(max_length=100, unique=True)
    code = models.CharField(max_length=50, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Curriculum Level'
        verbose_name_plural = 'Curriculum Levels'
        ordering = ['name']

    def __str__(self):
        return self.name


class CurriculumProgramme(models.Model):
    """Canonical SHS programme taxonomy (e.g. General Arts, Science, Business)."""

    code = models.SlugField(max_length=80, unique=True)
    name = models.CharField(max_length=120, unique=True)
    display_order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ['display_order', 'name']

    def __str__(self):
        return self.name


class CurriculumSubjectOffering(models.Model):
    """A subject's availability and source context for a grade/programme."""

    CORE = 'core'
    ELECTIVE = 'elective'
    SUBJECT_TYPE_CHOICES = [
        (CORE, 'Core'),
        (ELECTIVE, 'Elective'),
    ]

    subject = models.ForeignKey(
        CurriculumSubject,
        on_delete=models.CASCADE,
        related_name='offerings',
    )
    level = models.ForeignKey(
        CurriculumLevel,
        on_delete=models.CASCADE,
        related_name='subject_offerings',
    )
    programme = models.ForeignKey(
        CurriculumProgramme,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='subject_offerings',
    )
    programmes = models.ManyToManyField(
        CurriculumProgramme,
        blank=True,
        related_name='multi_subject_offerings',
    )
    subject_type = models.CharField(
        max_length=12,
        choices=SUBJECT_TYPE_CHOICES,
        default=CORE,
    )
    framework = models.CharField(max_length=100, blank=True)
    source_title = models.CharField(max_length=255, blank=True)
    source_publisher = models.CharField(max_length=255, blank=True)
    source_year = models.PositiveSmallIntegerField(null=True, blank=True)
    source_reference = models.CharField(max_length=500, blank=True)
    curriculum_context = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['level__name', 'subject__name', 'programme__name']
        constraints = [
            models.UniqueConstraint(
                fields=['subject', 'level', 'subject_type'],
                condition=Q(programme__isnull=True),
                name='unique_shared_curriculum_offering',
            ),
            models.UniqueConstraint(
                fields=['subject', 'level', 'programme'],
                condition=Q(programme__isnull=False),
                name='unique_programme_curriculum_offering',
            ),
            models.CheckConstraint(
                condition=(
                    Q(subject_type='core', programme__isnull=True)
                    | Q(subject_type='elective')
                ),
                name='curriculum_offering_type_matches_programme',
            ),
        ]

    def programme_names(self):
        """Returns ordered names of linked programmes (uses prefetched cache)."""
        if not self.pk:
            return [self.programme.name] if self.programme_id else []
        names = [p.name for p in self.programmes.all()]
        if not names and self.programme_id:
            names = [self.programme.name]
        return names

    def __str__(self):
        names = self.programme_names()
        programme = ', '.join(names) if names else 'All programmes'
        return f'{self.level} {self.subject} ({self.get_subject_type_display()}: {programme})'


class CurriculumStrand(models.Model):
    """
    High-level topic area or theme under a subject and level (e.g., 'Diversity of Matter', B5.1).
    """
    subject = models.ForeignKey(
        CurriculumSubject,
        on_delete=models.CASCADE,
        related_name='strands'
    )
    level = models.ForeignKey(
        CurriculumLevel,
        on_delete=models.CASCADE,
        related_name='strands'
    )
    offering = models.ForeignKey(
        CurriculumSubjectOffering,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='strands',
    )
    code = models.CharField(max_length=50, db_index=True)
    name = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Curriculum Strand'
        verbose_name_plural = 'Curriculum Strands'
        constraints = [
            models.UniqueConstraint(
                fields=['subject', 'level', 'code'],
                condition=Q(offering__isnull=True),
                name='unique_legacy_curriculum_strand_code',
            ),
            models.UniqueConstraint(
                fields=['offering', 'code'],
                condition=Q(offering__isnull=False),
                name='unique_offering_curriculum_strand_code',
            ),
        ]
        ordering = ['code']

    def __str__(self):
        return f"{self.code} - {self.name}"


class CurriculumSubStrand(models.Model):
    """
    Sub-theme under a specific Strand (e.g., 'Living and Non-Living Things', B5.1.1).
    """
    strand = models.ForeignKey(
        CurriculumStrand,
        on_delete=models.CASCADE,
        related_name='sub_strands'
    )
    code = models.CharField(max_length=50, db_index=True)
    name = models.CharField(max_length=255)
    learning_outcomes = models.JSONField(default=list, blank=True)
    instructional_context = models.JSONField(default=dict, blank=True)
    teaching_resources = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Curriculum Sub-Strand'
        verbose_name_plural = 'Curriculum Sub-Strands'
        unique_together = ('strand', 'code')
        ordering = ['code']

    def __str__(self):
        return f"{self.code} - {self.name}"


class CurriculumContentStandard(models.Model):
    """
    Statement of what learners should know, understand, and be able to do (e.g., B5.1.1.1).
    """
    sub_strand = models.ForeignKey(
        CurriculumSubStrand,
        on_delete=models.CASCADE,
        related_name='content_standards'
    )
    code = models.CharField(max_length=50, db_index=True)
    description = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Curriculum Content Standard'
        verbose_name_plural = 'Curriculum Content Standards'
        unique_together = ('sub_strand', 'code')
        ordering = ['code']

    def __str__(self):
        return f"{self.code}: {self.description[:60]}"


class CurriculumIndicator(models.Model):
    """
    Authoritative NaCCA learning indicator (e.g., B5.1.1.1.1).

    ``exemplars`` and the competency arrays are a faithful extract of the
    curriculum: they describe what happens *in class*. Learner notes therefore
    cannot be derived from them - the note content lives in ``learner_content``
    below, which is authored (AI-drafted, teacher-reviewed) per indicator. See
    ``lessons/curriculum.py`` for the content contract and its validation rules.
    """
    content_standard = models.ForeignKey(
        CurriculumContentStandard,
        on_delete=models.CASCADE,
        related_name='indicators'
    )
    code = models.CharField(max_length=50, db_index=True)
    description = models.TextField()
    core_competencies = models.JSONField(default=list, blank=True)
    subject_specific_practices = models.JSONField(default=list, blank=True)
    exemplars = models.JSONField(default=list, blank=True)
    nb_alerts = models.JSONField(default=list, blank=True)
    projects = models.JSONField(default=list, blank=True)
    assessment = models.JSONField(default=dict, blank=True)
    source_page = models.CharField(
        max_length=32,
        blank=True,
        default='',
        help_text="Printed page or page range in the official NaCCA curriculum PDF (e.g. '14' or '14-15').",
    )

    # ---- Diagram & visual suitability metadata (audited per subject) ---------
    needs_diagram = models.BooleanField(
        null=True,
        blank=True,
        db_index=True,
        help_text="True if questions for this indicator benefit from diagrams/tables/charts; "
                  "False if text/algebra-only; null if unaudited.",
    )
    diagram_types = models.JSONField(
        default=list,
        blank=True,
        help_text="Preferred visual schema types (e.g. ['mensuration_shape'], "
                  "['table', 'bar_chart'], ['function_graph']).",
    )
    allow_diagram_labels = models.BooleanField(
        null=True,
        blank=True,
        help_text="Explicit override for measurements/labels on shape diagrams; "
                  "null falls back to automatic labeling policy.",
    )
    diagram_note = models.CharField(
        max_length=255,
        blank=True,
        default='',
        help_text="Short pedagogical reason for diagram/table suitability.",
    )

    # ---- Learner-facing content (subject- and level-agnostic) ----------------
    learner_content = models.JSONField(
        default=dict,
        blank=True,
        help_text="Reviewed learner notes: definitions, rule, table, worked example, "
                  "misconceptions, key words, self-test with answers, summary.",
    )
    content_status = models.CharField(
        max_length=20,
        choices=CONTENT_STATUSES,
        default=CONTENT_STATUS_MISSING,
        db_index=True,
        help_text="'missing' until learner content exists and a teacher has reviewed it.",
    )
    notes_mode = models.CharField(
        max_length=20,
        choices=[(mode, mode.title()) for mode in NOTES_MODES],
        default=DEFAULT_NOTES_MODE,
        help_text="oral for KG/lower primary, written for upper primary, exam for JHS.",
    )
    content_revision = models.CharField(
        max_length=64,
        blank=True,
        default='',
        help_text="Fingerprint of learner_content; a change sends the block back for review.",
    )
    content_reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reviewed_learner_content',
        help_text="Teacher of record who reviewed this content for its subject and level.",
    )
    content_reviewed_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Curriculum Indicator'
        verbose_name_plural = 'Curriculum Indicators'
        unique_together = ('content_standard', 'code')
        ordering = ['code']

    def __str__(self):
        return f"{self.code}: {self.description[:60]}"


class GeneratedLessonPlan(TenantAwareModel):
    """
    Persisted GES/NaCCA document generated for a teacher.

    The document belongs to the SCHOOL, not the individual author: a lesson note
    is a school's teaching record and must survive the teacher leaving, and must
    never be readable by another school. It is therefore tenant-scoped like every
    other school-owned record (school FK, soft delete, TenantAwareManager).

    ``teacher`` is retained as authorship only. It is SET_NULL so deleting an
    account cannot take the record with it, and because ``school`` is a separate
    required FK, a plan whose author is gone stays attributed to its school
    instead of becoming an unattributable orphan.

    Stores the full structured output payload from AILessonPlanView.

    Two distinct artifacts share this table because they share the same
    curriculum grounding, persistence and listing surface:

    * ``lesson_plan`` — the formal GES 3-phase weekly lesson plan (teacher-facing).
    * ``learner_notes`` — learner-facing study notes for exercise books, with no
      teaching steps. This exists because asking the lesson-plan engine for
      "notes for the learners" otherwise returns the teaching phases.
    """
    DOC_TYPE_LESSON_PLAN = 'lesson_plan'
    DOC_TYPE_LEARNER_NOTES = 'learner_notes'
    DOC_TYPE_CHOICES = [
        (DOC_TYPE_LESSON_PLAN, 'GES Lesson Plan'),
        (DOC_TYPE_LEARNER_NOTES, 'Learner Notes'),
    ]

    teacher = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='generated_lesson_plans'
    )
    indicator = models.ForeignKey(
        CurriculumIndicator,
        on_delete=models.CASCADE,
        related_name='generated_plans'
    )
    doc_type = models.CharField(
        max_length=20,
        choices=DOC_TYPE_CHOICES,
        default=DOC_TYPE_LESSON_PLAN,
        db_index=True,
        help_text="Artifact type: full GES lesson plan or learner-facing study notes."
    )
    class_duration = models.IntegerField(default=60, help_text="Duration in minutes")
    class_size = models.IntegerField(default=35, null=True, blank=True)
    plan_data = models.JSONField(default=dict, help_text="Complete structured GES lesson plan payload")
    version = models.PositiveIntegerField(default=1)

    # --- Teacher edits --------------------------------------------------
    # The engine's output lives in ``plan_data``; a teacher's rewording lives in
    # ``plan_data['edits']``, keyed by field path and sanitized by
    # ``lessons.richtext``. Keeping the two apart is what lets the sheet disclose
    # that it was edited, makes "revert to the AI version" exact, and means the
    # record always shows what the engine produced alongside what the school
    # chose to print.
    edited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='edited_lesson_plans',
        help_text="Teacher who last edited this document, for the printed provenance line."
    )
    edited_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Generated Lesson Plan'
        verbose_name_plural = 'Generated Lesson Plans'
        ordering = ['-created_at']

    def __str__(self):
        teacher_display = self.teacher.username if self.teacher else 'Anonymous'
        return f"Plan #{self.id} ({self.indicator.code}) by {teacher_display} on {self.created_at.strftime('%Y-%m-%d')}"


class LessonPlanDraft(models.Model):
    """Private, resumable setup state for one lesson-plan generation attempt."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    teacher = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='lesson_plan_drafts',
    )
    draft_data = models.JSONField(default=dict)
    revision = models.PositiveIntegerField(default=1)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at']
        indexes = [
            models.Index(fields=['teacher', '-updated_at'], name='lesson_draft_owner_updated'),
        ]

    def __str__(self):
        return f"Lesson-plan draft {self.pk} for user {self.teacher_id}"


class LessonSupportNote(TenantAwareModel):
    """Teacher reference or learner-facing notes attached to a generated lesson."""

    TYPE_TEACHER = 'teacher'
    TYPE_LEARNER = 'learner'
    TYPE_CHOICES = [
        (TYPE_TEACHER, 'Teacher Notes'),
        (TYPE_LEARNER, 'Learner Notes'),
    ]

    lesson_plan = models.ForeignKey(
        GeneratedLessonPlan,
        on_delete=models.CASCADE,
        related_name='support_notes',
    )
    lesson_key = models.CharField(max_length=100, default='lesson-1')
    note_type = models.CharField(max_length=20, choices=TYPE_CHOICES, db_index=True)
    content = models.JSONField(default=dict)
    generation_context = models.JSONField(default=dict)
    source_version = models.PositiveIntegerField(default=1)
    version = models.PositiveIntegerField(default=1)
    generated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='generated_lesson_support_notes',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['lesson_plan', 'lesson_key', 'note_type'],
                name='unique_support_note_per_lesson',
            ),
        ]
        ordering = ['lesson_key', 'note_type']


class PublicPlanGeneration(models.Model):
    """Usage metadata for one public plan-generation request; never stores plan text."""

    STATUS_PENDING = 'pending'
    STATUS_SUCCEEDED = 'succeeded'
    STATUS_FAILED = 'failed'
    STATUS_CHOICES = [
        (STATUS_PENDING, 'Pending'),
        (STATUS_SUCCEEDED, 'Succeeded'),
        (STATUS_FAILED, 'Failed'),
    ]

    visitor_id = models.UUIDField(db_index=True)
    status = models.CharField(max_length=12, choices=STATUS_CHOICES, default=STATUS_PENDING, db_index=True)
    indicator_code = models.CharField(max_length=50, blank=True)
    subject = models.CharField(max_length=100, blank=True)
    level = models.CharField(max_length=100, blank=True)
    doc_type = models.CharField(max_length=20, blank=True)
    is_regeneration = models.BooleanField(default=False)
    duration_ms = models.PositiveIntegerField(null=True, blank=True)
    http_status = models.PositiveSmallIntegerField(null=True, blank=True)
    used_fallback = models.BooleanField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = 'Public Plan Generation'
        verbose_name_plural = 'Public Plan Generations'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['status', 'created_at']),
            models.Index(fields=['visitor_id', 'created_at']),
        ]

    def __str__(self):
        return f"Public generation #{self.pk} ({self.status})"


class PublicPlanFeedback(models.Model):
    """Optional anonymous feedback attached to a public generation."""

    REASON_CHOICES = [
        ('accurate', 'Accurate and useful'),
        ('easy_to_use', 'Easy to use'),
        ('missing_detail', 'Missing detail'),
        ('incorrect', 'Inaccurate content'),
        ('other', 'Other'),
    ]

    generation = models.OneToOneField(
        PublicPlanGeneration,
        on_delete=models.CASCADE,
        related_name='feedback',
    )
    helpful = models.BooleanField()
    reason = models.CharField(max_length=20, choices=REASON_CHOICES, blank=True)
    comment = models.CharField(max_length=1000, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Public Plan Feedback'
        verbose_name_plural = 'Public Plan Feedback'
        ordering = ['-created_at']

    def __str__(self):
        response = 'helpful' if self.helpful else 'not helpful'
        return f"Feedback for generation #{self.generation_id}: {response}"
