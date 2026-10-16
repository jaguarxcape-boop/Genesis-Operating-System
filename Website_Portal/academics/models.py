from django.db import models
from django.core.validators import RegexValidator, MinValueValidator, MaxValueValidator
from django.core.exceptions import ValidationError
from django.utils import timezone
from accounts.models import User
from decimal import Decimal, ROUND_HALF_UP
from portal.mixins import TenantAwareModel

class AcademicYear(TenantAwareModel):
    class AcademicYearStatus(models.TextChoices):
        ACTIVE = 'ACTIVE', 'Active'
        INACTIVE = 'INACTIVE', 'Inactive'
        ARCHIVED = 'ARCHIVED', 'Archived'

    year = models.CharField(
        max_length=9,
        validators=[RegexValidator(r'^\d{4}/\d{4}$')],
        help_text="Format: YYYY/YYYY (e.g., 2025/2026)",
        blank=True,
        null=True
    )
    starts_at = models.DateField(blank=False, null=True, help_text="Academic year start date")
    year_status = models.CharField(choices=AcademicYearStatus.choices, max_length=20, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    ended_at = models.DateField(blank=True, null=True, help_text="Scheduled end date of the academic year")
    archived_at = models.DateTimeField(
        blank=True, null=True,
        help_text="Exact timestamp when the system definitively closed and archived this year. This triggers a total lock on all data."
    )
    legacy_code = models.CharField(max_length=20, blank=True, null=True, help_text="Legacy session ID (e.g. 2012)")
    is_active = models.BooleanField(default=False)

    @property
    def is_ended(self):
        return bool(self.ended_at and self.ended_at < timezone.now().date())

    class Meta:
        db_table = 'portal_academicyear'
        verbose_name_plural = "Academic Years"
        ordering = ['-year']
        permissions = [
            ("manage_academics", "Can manage academic calendar and curriculum structure"),
            ("manage_academic_calendar", "Can manage the academic calendar (Years & Terms)"),
            ("manage_curriculum", "Can manage curriculum structure (Forms & Subjects)"),
            ("manage_grades", "Can manage and monitor student grades and grading sheets"),
        ]
        constraints = [
            models.UniqueConstraint(fields=['school', 'year'], name='unique_year_per_school')
        ]

    def clean(self):
        errors = {}
        from django.db.models import Q
        
        # 1. Chronological Sanity
        if self.starts_at and self.ended_at and self.starts_at >= self.ended_at:
            errors['ended_at'] = "End date must be strictly after the start date."

        if self.pk:
            orig = AcademicYear.unfiltered_objects.get(pk=self.pk)
            # 2. Date Immutability (LOOSENED FOR TESTING)
            # if orig.is_active or orig.year_status in [self.AcademicYearStatus.ACTIVE, self.AcademicYearStatus.ARCHIVED]:
            #     if orig.starts_at != self.starts_at:
            #         errors['starts_at'] = "Start date is immutable once the academic year becomes active."
            #     if orig.ended_at != self.ended_at:
            #         errors['ended_at'] = "End date is immutable once the academic year becomes active."

        # 3. Unique Dates & Overlap Prevention (LOOSENED FOR TESTING)
        # if self.starts_at:
        #     same_start = AcademicYear.unfiltered_objects.filter(
        #         school_id=self.school_id, starts_at=self.starts_at
        #     ).exclude(pk=self.pk)
        #     if same_start.exists():
        #         errors['starts_at'] = f"Another academic year ({same_start.first().year}) already begins on this date."
        
        # if self.ended_at:
        #     same_end = AcademicYear.unfiltered_objects.filter(
        #         school_id=self.school_id, ended_at=self.ended_at
        #     ).exclude(pk=self.pk)
        #     if same_end.exists():
        #         errors['ended_at'] = f"Another academic year ({same_end.first().year}) already ends on this date."
                
        # Enforce complete date ranges for new academic years
        if not self.pk and (self.starts_at or self.ended_at):
            # Creating a new academic year: require BOTH start and end dates to be defined
            if not self.starts_at or not self.ended_at:
                errors['ended_at'] = "Both start date and end date are required when creating a new academic year."
        
        # 5. Singleton Active Year Enforcement (TEMPORARILY COMMENTED OUT TO ALLOW SWITCHING)
        # if self.is_active:
        #     existing_active = AcademicYear.unfiltered_objects.filter(
        #         school_id=self.school_id,
        #         is_active=True
        #     ).exclude(pk=self.pk)
        #     
        #     if existing_active.exists():
        #         old_year = existing_active.first()
        #         if not old_year.ended_at:
        #             errors['is_active'] = (
        #                 f"Institutional Lock: Cannot activate {self.year} while {old_year.year} is still ACTIVE. "
        #                 f"Please Archive {old_year.year} first to release the operational lock."
        #             )

        # if self.starts_at and self.ended_at:
        #     # Standard overlap check: only between years with defined boundaries
        #     overlapping = AcademicYear.unfiltered_objects.filter(
        #         school_id=self.school_id,
        #         ended_at__isnull=False,  # Only consider years with defined end dates
        #     ).exclude(pk=self.pk).filter(
        #         # Check if intervals overlap: existing_start <= new_end AND existing_end >= new_start
        #         starts_at__lte=self.ended_at, 
        #         ended_at__gte=self.starts_at
        #     )
        #     if overlapping.exists():
        #         errors['starts_at'] = f"The date range overlaps with another academic year ({overlapping.first().year})."

        # if self.is_active:
        #     # 4. Singleton Constraint (Conditional for rollover)
        #     existing_active = AcademicYear.unfiltered_objects.filter(
        #         school_id=self.school_id, 
        #         is_active=True
        #     ).exclude(pk=self.pk)
        #     
        #     if existing_active.exists():
        #         old_year = existing_active.first()
        #         # Check if the third term is fulfilled (locked/ended)
        #         has_third_term_fulfilled = old_year.terms.filter(term='THIRD_TERM', is_locked=True).exists()
        #         
        #         if not has_third_term_fulfilled:
        #             errors['is_active'] = (
        #                 f"Academic Year {old_year.year} is still active and its Third Term is not yet fulfilled. "
        #                 "You cannot activate a new year until the current session is ready to be closed."
        #             )

            # 5. Archive Immortality
            if self.year_status == self.AcademicYearStatus.ARCHIVED:
                errors['is_active'] = (
                    "This Academic Year has been ARCHIVED and locked for institutional integrity. "
                    "It cannot be set to active again."
                )
                
        # 2. Temporal Validity: Prevent activation of concluded years
        # if self.is_active:
        #     today = timezone.now().date()
        #     if self.ended_at and today > self.ended_at:
        #         errors['is_active'] = (
        #             f"Historical Conflict: This academic year ended on {self.ended_at}. "
        #             "Concluded years cannot be reactivated; they must be ARCHIVED."
        #         )

        # 3. Archive Lock: Prevent any modifications if the year is archived
        # if self.pk and self.year_status == self.AcademicYearStatus.ARCHIVED:
        #     # We allow the archive action itself, but not subsequent edits
        #     if not getattr(self, '_archiving_in_progress', False):
        #         raise ValidationError("Institutional Lock: This academic year is ARCHIVED and read-only.")

        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        if not self.school_id:
            from portal.tenant_context import get_current_school_id
            self.school_id = get_current_school_id()
            
        # Identify if this is a deactivation event (for cascading terms)
        is_deactivating = False
        if self.pk:
            was_active = AcademicYear.unfiltered_objects.filter(pk=self.pk, is_active=True).exists()
            if was_active and not self.is_active:
                is_deactivating = True

        # Automatic Deactivation of previous cycle (Respecting Tenant)
        if self.is_active:
            other_active = AcademicYear.unfiltered_objects.filter(
                school_id=self.school_id, 
                is_active=True
            ).exclude(pk=self.pk)
            
            for other in other_active:
                # Triggering deactivation on the old year
                other.is_active = False
                other.save() # This recursive-like call is safe as it won't re-trigger 'self'

        super().save(*args, **kwargs)

        if is_deactivating:
            # Cascading Deactivation: If the year is deactivated, all its terms must also stop being active
            # This prevents portal views from picking up 'active' terms from an 'inactive' year.
            self.terms.filter(is_active=True).update(is_active=False)

    def __str__(self):
        status = self.year_status or ('Active' if self.is_active else 'Inactive')
        return f"{self.year} ({status})"

    @classmethod
    def normalize_year_label(cls, label):
        """Ensures '2023 - 2024' or '2023-2024' becomes '2023/2024'."""
        import re
        if not label: return ""
        match = re.search(r'(\d{4}).*?(\d{4})', label)
        if match:
            return f"{match.group(1)}/{match.group(2)}"
        return label

    @classmethod
    def get_year_suggestions(cls):
        """
        Returns only the current active year or upcoming years.
        Hides archived years from general selection.
        """
        return cls.objects.filter(
            models.Q(is_active=True) | models.Q(year_status='ACTIVE')
        ).values_list('year', 'year')

    @classmethod
    def infer_start_date(cls, label):
        """Best guess for the start date if none provided. Defaults to September 1st of the start year."""
        import re
        from datetime import date
        if not label: return date.today()
        match = re.search(r'(\d{4})', label)
        if match:
            return date(int(match.group(1)), 9, 1)
        return date.today()


class GradingCriteria(TenantAwareModel):
    name = models.CharField(max_length=100, help_text="e.g., 'Standard Primary (60/40)'")
    test_1_max = models.DecimalField(max_digits=5, decimal_places=1, default=15.0)
    test_2_max = models.DecimalField(max_digits=5, decimal_places=1, default=15.0)
    group_work_max = models.DecimalField(max_digits=5, decimal_places=1, default=15.0)
    project_work_max = models.DecimalField(max_digits=5, decimal_places=1, default=15.0)
    exam_max = models.DecimalField(max_digits=5, decimal_places=1, default=100.0)
    ca_weightage = models.DecimalField(max_digits=5, decimal_places=1, default=50.0, help_text="Weight of CA in final score (%)")
    exam_weightage = models.DecimalField(max_digits=5, decimal_places=1, default=50.0, help_text="Weight of Exam in final score (%)")
    pass_mark = models.DecimalField(max_digits=5, decimal_places=1, default=50.0, help_text="Minimum total score (%) to be considered a pass. Default: 50 (C5).")
    is_active = models.BooleanField(default=False, help_text="If set, this will be the default for all new terms.")
    
    # Extensibility & Future-Proofing Provisions
    field_aliases = models.JSONField(
        default=dict,
        blank=True,
        help_text="Custom display names for scoring components (e.g. {'test_1': 'Monthly Quiz'})"
    )
    extra_config = models.JSONField(
        default=dict,
        blank=True,
        help_text="Catch-all for future parameters or school-specific grading logic."
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name

    class Meta:
        db_table = 'portal_gradingcriteria'
        verbose_name_plural = "Grading Criteria"
        ordering = ['-is_active', '-created_at']
        constraints = [
            models.UniqueConstraint(fields=['school', 'name'], name='unique_criteria_per_school')
        ]


def resolve_or_provision_grading_criteria(school, term=None):
    if not school:
        return None

    if term and getattr(term, 'grading_criteria_id', None):
        return term.grading_criteria

    criteria = GradingCriteria.objects.filter(school=school, is_active=True).first()
    if not criteria:
        criteria = GradingCriteria.objects.filter(school=school).first()
        if criteria:
            if not criteria.is_active:
                criteria.is_active = True
                criteria.save(update_fields=['is_active', 'updated_at'])
        else:
            criteria = GradingCriteria.objects.create(
                school=school,
                name="GES Standard Scheme (Default)",
                test_1_max=15.0,
                test_2_max=15.0,
                group_work_max=15.0,
                project_work_max=15.0,
                exam_max=100.0,
                ca_weightage=50.0,
                exam_weightage=50.0,
                is_active=True,
            )

    if term and getattr(term, 'pk', None) and not getattr(term, 'grading_criteria_id', None):
        term.grading_criteria = criteria
        term.save(update_fields=['grading_criteria', 'updated_at'])

    return criteria


class AcademicTerm(TenantAwareModel):
    class AcademicTermChoices(models.TextChoices):
        FIRST_TERM = 'FIRST_TERM', 'First Term'
        SECOND_TERM = 'SECOND_TERM', 'Second Term'
        THIRD_TERM = 'THIRD_TERM', 'Third Term'

    year = models.ForeignKey(AcademicYear, on_delete=models.CASCADE, related_name='terms')
    term = models.CharField(choices=AcademicTermChoices.choices, max_length=100)
    starts_on = models.DateField(blank=True, null=True, help_text="Inclusive first date covered by this term.")
    ends_on = models.DateField(blank=True, null=True, help_text="Inclusive last date covered by this term.")
    created_at = models.DateTimeField(auto_now_add=True) 
    updated_at = models.DateTimeField(auto_now=True)
    ended_at = models.DateField(blank=True, null=True, help_text="The actual date this term was formally closed. Once set, this term is locked.")
    legacy_code = models.CharField(max_length=20, blank=True, null=True, help_text="Legacy term encoding (e.g. 20123)")
    total_attendance_possible = models.IntegerField(default=0, help_text="Maximum possible attendance for this term")
    is_active = models.BooleanField(default=False)
    is_locked = models.BooleanField(default=False, help_text="Admin freeze: prevents all grade edits.")
    results_released = models.BooleanField(default=False, help_text="Visibility toggle: When True, students can see their subject grades in the portal.")
    report_cards_released = models.BooleanField(default=False, help_text="Visibility toggle: When True, students can download their formal report card PDFs.")
    grading_criteria = models.ForeignKey(GradingCriteria, on_delete=models.SET_NULL, null=True, blank=True, related_name='terms')

    class Meta:
        db_table = 'portal_academicterm'
        constraints = [
            models.UniqueConstraint(fields=['school', 'year', 'term'], name='unique_term_per_year_academics'),
        ]

    def __str__(self):
        return f"{self.term} ({self.year})"

    def clean(self):
        super().clean()
        errors = {}
        from django.db.models import Q
        
        # 1. Relational Integrity: Ensure Year and Term belong to the same school
        if self.year_id and self.year.school_id != self.school_id:
            errors['year'] = "The selected academic year belongs to a different institution."

        # 2. Chronological Sanity
        if self.starts_on and self.ends_on and self.starts_on >= self.ends_on:
            errors['ends_on'] = "End date must be strictly after the start date."
            
        # 3. Parent Bounds Enclosure
        if self.year_id:
            if self.starts_on and self.year.starts_at and self.starts_on < self.year.starts_at:
                errors['starts_on'] = f"Term cannot start before the academic year begins ({self.year.starts_at})."
            if self.ends_on and self.year.ended_at and self.ends_on > self.year.ended_at:
                errors['ends_on'] = f"Term cannot end after the academic year ends ({self.year.ended_at})."

        if self.pk:
            orig = AcademicTerm.unfiltered_objects.get(pk=self.pk)
            # 4. Date Immutability
            # if orig.is_active or orig.is_locked:
            #     if orig.starts_on != self.starts_on:
            #         errors['starts_on'] = "Start date is immutable once the academic term becomes active."
            #     if orig.ends_on != self.ends_on:
            #         errors['ends_on'] = "End date is immutable once the academic term becomes active."
                    
        # 5. Unique Dates & Overlap Prevention
        if self.starts_on:
            same_start = AcademicTerm.unfiltered_objects.filter(
                school_id=self.school_id, starts_on=self.starts_on
            ).exclude(pk=self.pk)
            if same_start.exists():
                errors['starts_on'] = f"Another academic term ({same_start.first().get_term_display()}) already begins on this date."
                
        if self.ends_on:
            same_end = AcademicTerm.unfiltered_objects.filter(
                school_id=self.school_id, ends_on=self.ends_on
            ).exclude(pk=self.pk)
            if same_end.exists():
                errors['ends_on'] = f"Another academic term ({same_end.first().get_term_display()}) already ends on this date."

        if self.starts_on and self.ends_on:
            from django.db.models import Q
            overlapping = AcademicTerm.unfiltered_objects.filter(
                school_id=self.school_id,
            ).exclude(pk=self.pk).filter(
                Q(ends_on__isnull=False, starts_on__lte=self.ends_on, ends_on__gte=self.starts_on) |
                Q(ends_on__isnull=True, starts_on__lte=self.ends_on)
            )
            if overlapping.exists():
                errors['starts_on'] = f"The date range overlaps with another academic term ({overlapping.first().get_term_display()})."

        if self.is_active:
            # 6. Singleton Constraint (TEMPORARILY COMMENTED OUT TO ALLOW SWITCHING)
            # existing_active = AcademicTerm.unfiltered_objects.filter(
            #     school_id=self.school_id,
            #     is_active=True
            # ).exclude(pk=self.pk)
            #
            # if existing_active.exists():
            #     errors['is_active'] = (
            #         f"{existing_active.first().get_term_display()} is already marked as ACTIVE. "
            #         "A school can only have one active academic term. Please deactivate the current one first."
            #     )
# THIS CODE BLOCK HAS BEEN UNDONE FOR TESTING PURPOSES
            # 7. Closure Integrity
            # if self.is_locked or self.ended_at:
            #     errors['is_active'] = (
            #         "This term has been officially CLOSED or LOCKED. "
            #         "Historical records cannot be set to active again."
            #     )
            # 8. Start date requirement
            if not self.starts_on:
                errors['starts_on'] = "Active academic terms must have a start date."
                
        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        if not self.school_id:
            from portal.tenant_context import get_current_school_id
            self.school_id = get_current_school_id()

        # Automatic Deactivation of other active terms for the school
        if self.is_active and self.school_id:
            other_active = AcademicTerm.unfiltered_objects.filter(
                school_id=self.school_id,
                is_active=True
            ).exclude(pk=self.pk)
            for other in other_active:
                other.is_active = False
                other.save()

        # Safegaurd: Report cards cannot be released if underlying results are withheld
        if not self.results_released:
            self.report_cards_released = False

        # BLOCK release when there are no completed grades.
        # This fixes: report cards/results being "released" even if students have no COMPLETE GradeResult rows.
        from academics.models import GradeResult  # safe self-import for Django app registry

        # Determine if this save is attempting to enable release flags.
        attempting_results_release = bool(self.results_released)
        attempting_report_release = bool(self.report_cards_released)

        if attempting_results_release or attempting_report_release:
            completed_exists = (
                self.pk is not None
                and GradeResult.objects.filter(
                    term=self,
                    entry_status__in=GradeResult.RELEASED_STATUSES,
                ).exists()
            )

            if not completed_exists:
                raise ValidationError({
                    "results_released": "Cannot release results: no completed grades exist for this term.",
                    "report_cards_released": "Cannot release report cards: no completed grades exist for this term.",
                })

        if not self.grading_criteria_id and self.school_id:
            criteria = resolve_or_provision_grading_criteria(self.school, None)
            if criteria:
                self.grading_criteria = criteria

        super().save(*args, **kwargs)


class GradingWindow(TenantAwareModel):
    term = models.ForeignKey(AcademicTerm, on_delete=models.CASCADE, related_name='grading_windows')
    name = models.CharField(max_length=100)
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    
    ca_editing_allowed = models.BooleanField(default=False)
    exam_editing_allowed = models.BooleanField(default=False)
    
    class Meta:
        db_table = 'academics_gradingwindow'
        ordering = ['-starts_at']


class Department(TenantAwareModel):
    class DepartmentCategory(models.TextChoices):
        ACADEMIC = 'ACADEMIC', 'Academic / Teaching'
        ADMINISTRATIVE = 'ADMINISTRATIVE', 'Administrative / Non-Teaching'

    class DepartmentChoices(models.TextChoices):
        EARLY_GRADE = 'EARLY_GRADE', 'Early Grade'
        LOWER_PRIMARY = 'LOWER_PRIMARY', 'Lower Primary'
        UPPER_PRIMARY = 'UPPER_PRIMARY', 'Upper Primary'
        JHS = 'JHS', 'Jhs'

    name = models.CharField(max_length=100, help_text="e.g. EARLY_GRADE, JHS, Finance, Transport, Security, or a custom name")
    category = models.CharField(
        max_length=20,
        choices=DepartmentCategory.choices,
        default=DepartmentCategory.ACADEMIC,
        help_text="Classifies whether this department owns curriculum or administrative operations."
    )
    head_of_department = models.ForeignKey('staff.StaffProfile', on_delete=models.SET_NULL, blank=True, null=True, related_name='department_headed')
    
    def __str__(self):
        return f"{self.name} [{self.get_category_display()}]"

    def delete(self, using=None, keep_parents=False):
        """Soft delete the department and cascade soft-delete to its child forms and subjects."""
        from django.utils import timezone
        now = timezone.now()
        self.is_deleted = True
        self.deleted_at = now
        self.save(update_fields=['is_deleted', 'deleted_at'])

        for form in self.forms.filter(is_deleted=False):
            form.delete(using=using, keep_parents=keep_parents)

        for subject in self.subjects.filter(is_deleted=False):
            subject.delete(using=using, keep_parents=keep_parents)

    class Meta:
        db_table = 'portal_department'
        permissions = [
            ("manage_department_grades", "Can manage grades within their assigned department"),
        ]
        constraints = [
            models.UniqueConstraint(fields=['school', 'name'], name='unique_department_per_school')
        ]


class SchoolForm(TenantAwareModel):
    name = models.CharField(max_length=50, help_text="e.g., Basic 7")
    code = models.CharField(max_length=10, help_text="e.g., B7")
    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name='forms', blank=True, null=True)
    next_form = models.ForeignKey(
        'self', on_delete=models.SET_NULL, blank=True, null=True, related_name='previous_forms', help_text="Default next class/form for annual promotion."
    )
    capacity = models.IntegerField(default=40, help_text="Maximum number of students for this class.")

    def __str__(self):
        if not self.department_id:
            return f"[NO DEPT] {self.name}"
        dept_code = self.department.name if self.department else "NO DEPT"
        return f"[{dept_code}] {self.name}"

    def clean(self):
        if self.department_id:
            try:
                dept = Department.unfiltered_objects.get(id=self.department_id)
                if self.school_id and dept.school_id and dept.school_id != self.school_id:
                    raise ValidationError("The selected department belongs to a different institution.")
                if dept.category != Department.DepartmentCategory.ACADEMIC:
                    raise ValidationError("Classes can only be assigned to Academic (Teaching) departments.")
            except Department.DoesNotExist:
                pass
        if self.next_form_id:
            try:
                nf = SchoolForm.unfiltered_objects.get(id=self.next_form_id)
                if self.school_id and nf.school_id and nf.school_id != self.school_id:
                    raise ValidationError("The selected 'next class' belongs to a different institution.")
            except SchoolForm.DoesNotExist:
                pass
        super().clean()

    def delete(self, using=None, keep_parents=False):
        """Soft delete the class and deactivate associated active teacher assignments."""
        from django.utils import timezone
        now = timezone.now()
        self.is_deleted = True
        self.deleted_at = now
        self.save(update_fields=['is_deleted', 'deleted_at'])

        try:
            from staff.models import FormAssignment, SubjectAssignment
            FormAssignment.objects.filter(form=self, is_active=True).update(is_active=False)
            SubjectAssignment.objects.filter(form=self).delete()
        except Exception:
            pass

    class Meta:
        db_table = 'portal_schoolform'
        constraints = [
            models.UniqueConstraint(fields=['school', 'name'], name='unique_form_name_per_school'),
            models.UniqueConstraint(fields=['school', 'code'], name='unique_form_code_per_school')
        ]


class Subject(TenantAwareModel):
    class CategoryChoices(models.TextChoices):
        ACADEMIC = 'ACADEMIC', 'Academic'
        VOCATIONAL = 'VOCATIONAL', 'Vocational / Technical'
        INTERNAL = 'INTERNAL', 'Institutional / Internal'
        OTHER = 'OTHER', 'Other'

    name = models.CharField(max_length=100, help_text="Format: 'Subject Name (DEPT)' e.g., 'Mathematics (LP)'")
    code = models.CharField(max_length=20, help_text="e.g., MATH-LP, ENG-JHS")
    description = models.TextField(blank=True)
    is_core = models.BooleanField(default=True)
    is_elective = models.BooleanField(default=False)
    category = models.CharField(
        max_length=20, 
        choices=CategoryChoices.choices, 
        default=CategoryChoices.ACADEMIC,
        help_text="Broad classification of the subject."
    )
    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name='subjects', blank=True, null=True)
    forms = models.ManyToManyField(SchoolForm, related_name='subjects', blank=True)

    def clean(self):
        if self.department_id:
            try:
                dept = Department.unfiltered_objects.get(id=self.department_id)
                if self.school_id and dept.school_id and dept.school_id != self.school_id:
                    raise ValidationError("The selected department belongs to a different institution.")
                if dept.category != Department.DepartmentCategory.ACADEMIC:
                    raise ValidationError("Subjects can only be assigned to Academic (Teaching) departments.")
            except Department.DoesNotExist:
                pass
        if self.is_core:
            self.is_elective = False
        else:
            self.is_elective = True
        super().clean()

    def save(self, *args, **kwargs):
        if self.is_core:
            self.is_elective = False
        else:
            self.is_elective = True
        super().save(*args, **kwargs)

    def delete(self, using=None, keep_parents=False):
        """Soft delete the subject and clean up active teacher assignments."""
        from django.utils import timezone
        now = timezone.now()
        self.is_deleted = True
        self.deleted_at = now
        self.save(update_fields=['is_deleted', 'deleted_at'])

        try:
            from staff.models import SubjectAssignment
            SubjectAssignment.objects.filter(subject=self).delete()
        except Exception:
            pass

    class Meta:
        db_table = 'portal_subject'
        constraints = [
            models.UniqueConstraint(fields=['school', 'name', 'department'], name='unique_subject_name_per_school'),
            models.UniqueConstraint(fields=['school', 'code', 'department'], name='unique_subject_code_per_school')
        ]

    def __str__(self):
        return f"{self.name} ({self.code})"


class Period(TenantAwareModel):
    """An ordered teaching block within the school day (lesson, break or assembly)."""

    class PeriodType(models.TextChoices):
        LESSON = 'LESSON', 'Lesson'
        BREAK = 'BREAK', 'Break'
        ASSEMBLY = 'ASSEMBLY', 'Assembly'

    name = models.CharField(max_length=50, help_text="e.g. Period 1, Morning Break")
    start_time = models.TimeField()
    end_time = models.TimeField()
    period_type = models.CharField(
        max_length=20,
        choices=PeriodType.choices,
        default=PeriodType.LESSON,
        help_text="Lesson, break or assembly block.",
    )
    order = models.PositiveIntegerField(help_text="Sequential position of this period within the school day.")

    class Meta:
        db_table = 'portal_period'
        ordering = ['school', 'order']
        unique_together = ('school', 'order')
        indexes = [
            models.Index(fields=['school', 'period_type'], name='period_school_type_idx'),
        ]

    def __str__(self):
        return f"{self.name} ({self.start_time} - {self.end_time})"


class Room(TenantAwareModel):
    """A physical space in which lessons may be held."""

    name = models.CharField(max_length=100, help_text="e.g. Science Lab")
    code = models.CharField(max_length=20, blank=True)
    capacity = models.PositiveIntegerField(null=True, blank=True)

    class Meta:
        db_table = 'portal_room'
        ordering = ['school', 'name']
        unique_together = ('school', 'name')

    def __str__(self):
        return f"{self.name} ({self.code})" if self.code else self.name


class SubjectAllocation(TenantAwareModel):
    """Term-scoped curriculum rule: the weekly teaching load for one form/subject pair.

    This is the *input* to the Phase 5 timetable generator. The solver pairs every
    rule with the teacher declared in ``staff.SubjectAssignment`` for the same
    (term, form, subject) triple and places ``periods_per_week`` lessons into free
    (day, period) slots.

    Soft delete is inherited. The unique constraint is partial (``is_deleted`` is
    False) so a retired rule never blocks re-creating one for the same triple,
    mirroring ``Timetable``'s period-keyed slot guards.
    """

    term = models.ForeignKey(AcademicTerm, on_delete=models.CASCADE, related_name='subject_allocations')
    form = models.ForeignKey(SchoolForm, on_delete=models.CASCADE, related_name='subject_allocations')
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name='subject_allocations')
    periods_per_week = models.PositiveIntegerField(
        default=4,
        validators=[MinValueValidator(1), MaxValueValidator(20)],
        help_text="Teaching periods this subject needs per week in this form.",
    )
    allow_double_periods = models.BooleanField(
        default=False,
        help_text="When True the generator may place two consecutive periods on one day.",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'portal_subjectallocation'
        verbose_name = 'Subject Allocation'
        verbose_name_plural = 'Subject Allocations'
        ordering = ['form', 'subject']
        constraints = [
            models.UniqueConstraint(
                fields=['school', 'term', 'form', 'subject'],
                condition=models.Q(is_deleted=False),
                name='unique_subject_allocation_per_term',
            ),
        ]
        indexes = [
            models.Index(fields=['school', 'term'], name='subjalloc_school_term_idx'),
        ]

    def clean(self):
        errors = {}

        # Relational isolation: every referenced object must belong to this school.
        if self.term_id and self.term.school_id != self.school_id:
            errors['term'] = "The selected term belongs to a different institution."
        if self.form_id and self.form.school_id != self.school_id:
            errors['form'] = "The selected form/class belongs to a different institution."
        if self.subject_id and self.subject.school_id != self.school_id:
            errors['subject'] = "The selected subject belongs to a different institution."

        # Curriculum agreement, mirroring staff.SubjectAssignment.clean(): the
        # subject must actually be offered to this form, and both must sit in the
        # same department, otherwise the generator would be told to teach a lesson
        # the curriculum never approved.
        #
        # Queried through SchoolForm.unfiltered_objects on purpose: the reverse
        # accessor (subject.forms) resolves via SchoolForm's TenantAwareManager,
        # which fails closed to .none() whenever no tenant context is active, so
        # the relation test would silently always fail.
        if self.subject_id and self.form_id and 'form' not in errors:
            offered = SchoolForm.unfiltered_objects.filter(
                pk=self.form_id, subjects=self.subject_id
            ).exists()
            if not offered:
                errors['form'] = "Selected form is not assigned to this subject."
            elif (
                self.form.department_id
                and self.subject.department_id
                and self.form.department_id != self.subject.department_id
            ):
                errors['form'] = "Selected form does not belong to the same department as this subject."

        if errors:
            raise ValidationError(errors)

        # Duplicate guard: a conditional UniqueConstraint is not caught by
        # Model.full_clean()'s unique checks, and validating it through the
        # tenant-aware default manager would fail closed outside a request
        # context, so the clash is detected explicitly on the unfiltered manager.
        if self.school_id and self.term_id and self.form_id and self.subject_id:
            duplicate = SubjectAllocation.unfiltered_objects.filter(
                school_id=self.school_id,
                term_id=self.term_id,
                form_id=self.form_id,
                subject_id=self.subject_id,
                is_deleted=False,
            )
            if self.pk:
                duplicate = duplicate.exclude(pk=self.pk)
            if duplicate.exists():
                errors['subject'] = (
                    "This subject is already allocated to the selected class for this term."
                )

        if errors:
            raise ValidationError(errors)

        super().clean()

    def __str__(self):
        return f"{self.form.name} - {self.subject.name} ({self.periods_per_week}/week)"


class Timetable(TenantAwareModel):
    class DayOfWeek(models.IntegerChoices):
        MONDAY = 1, 'Monday'
        TUESDAY = 2, 'Tuesday'
        WEDNESDAY = 3, 'Wednesday'
        THURSDAY = 4, 'Thursday'
        FRIDAY = 5, 'Friday'

    class Status(models.TextChoices):
        DRAFT = 'DRAFT', 'Draft'
        PUBLISHED = 'PUBLISHED', 'Published'
        LOCKED = 'LOCKED', 'Locked'

    term = models.ForeignKey(AcademicTerm, on_delete=models.CASCADE, related_name='timetables')
    form = models.ForeignKey(SchoolForm, on_delete=models.CASCADE, related_name='timetables')
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name='timetables')
    teacher = models.ForeignKey('staff.StaffProfile', on_delete=models.CASCADE, related_name='timetables')
    period = models.ForeignKey(
        Period,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='timetables',
        help_text="Teaching block for this entry, if the school has defined periods.",
    )
    room = models.ForeignKey(
        Room,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='timetables',
        help_text="Physical space for this entry, if one is allocated.",
    )
    
    day_of_week = models.IntegerField(choices=DayOfWeek.choices)
    start_time = models.TimeField()
    end_time = models.TimeField()
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
        db_index=True,
        help_text="Publication lifecycle of this timetable entry.",
    )
    
    class Meta:
        db_table = 'portal_timetable'
        verbose_name_plural = "Timetables"
        ordering = ['term', 'form', 'day_of_week', 'start_time']
        permissions = [
            ("manage_timetables", "Can manage timetables"),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=['school', 'term', 'form', 'day_of_week', 'start_time'],
                condition=models.Q(is_deleted=False),
                name='unique_timetable_class_slot',
            ),
            models.UniqueConstraint(
                fields=['school', 'term', 'teacher', 'day_of_week', 'start_time'],
                condition=models.Q(is_deleted=False),
                name='unique_timetable_teacher_slot',
            ),
            # Period-keyed slot guards (Phase 4): apply to active, period-based entries only.
            models.UniqueConstraint(
                fields=['school', 'term', 'day_of_week', 'period', 'teacher'],
                condition=models.Q(is_deleted=False, period__isnull=False, teacher__isnull=False),
                name='unique_active_teacher_period_slot',
            ),
            models.UniqueConstraint(
                fields=['school', 'term', 'day_of_week', 'period', 'form'],
                condition=models.Q(is_deleted=False, period__isnull=False, form__isnull=False),
                name='unique_active_form_period_slot',
            ),
            models.UniqueConstraint(
                fields=['school', 'term', 'day_of_week', 'period', 'room'],
                condition=models.Q(is_deleted=False, period__isnull=False, room__isnull=False),
                name='unique_active_room_period_slot',
            ),
        ]
        indexes = [
            models.Index(fields=['school', 'term', 'day_of_week'], name='timetable_school_term_day_idx'),
        ]
        
    def sync_period_times(self):
        """Mirror the linked Period's window onto this entry.

        When a period is selected it is authoritative for the time window, so
        start_time/end_time are kept in step with it on every validation and save.
        """
        if self.period_id:
            self.start_time = self.period.start_time
            self.end_time = self.period.end_time

    @classmethod
    def find_period_clashes(cls, *, school_id, term, day_of_week, period,
                            teacher=None, form=None, room=None, exclude_pk=None):
        """Return {field: message} for entries already occupying a (school, term, day, period) slot.

        Single source of truth for period-keyed clash detection, shared by
        Timetable.clean() and the check-clash API endpoint. Every query is
        tenant-scoped (school_id) and soft-delete aware (is_deleted=False).
        """
        clashes = {}
        if not (school_id and term and day_of_week and period):
            return clashes

        queryset = cls.unfiltered_objects.filter(
            school_id=school_id,
            is_deleted=False,
            term=term,
            day_of_week=day_of_week,
            period=period,
        )
        if exclude_pk is not None:
            queryset = queryset.exclude(pk=exclude_pk)

        if teacher is not None:
            conflict = queryset.filter(teacher=teacher).first()
            if conflict is not None:
                clashes['teacher'] = (
                    f"Teacher is already booked for {conflict.subject.name} in "
                    f"{conflict.form.name} during this period."
                )

        if form is not None:
            conflict = queryset.filter(form=form).first()
            if conflict is not None:
                clashes['form'] = (
                    f"This class already has {conflict.subject.name} scheduled during this period."
                )

        if room is not None:
            conflict = queryset.filter(room=room).first()
            if conflict is not None:
                clashes['room'] = (
                    f"{room.name} is already in use by {conflict.form.name} during this period."
                )

        return clashes

    def clean(self):
        errors = {}

        # Period (when selected) is authoritative for the time window.
        self.sync_period_times()

        if self.start_time and self.end_time and self.start_time >= self.end_time:
            errors['end_time'] = "End time must be strictly after start time."

        # Term lock integrity: a locked or closed term is immutable for timetabling.
        if self.term_id and (self.term.is_locked or self.term.ended_at):
            errors['term'] = (
                "This academic term is locked or has ended. "
                "Timetable entries for it cannot be created or modified."
            )

        if self.teacher_id and self.day_of_week and self.start_time and self.end_time:
            # Prevent teacher double-booking globally across ANY class at that time.
            # Tenant-scoped and soft-delete aware.
            overlapping_teacher = Timetable.unfiltered_objects.filter(
                school_id=self.school_id,
                is_deleted=False,
                term=self.term,
                teacher=self.teacher,
                day_of_week=self.day_of_week,
                start_time__lt=self.end_time,
                end_time__gt=self.start_time
            ).exclude(pk=self.pk)
            
            if overlapping_teacher.exists():
                conflict = overlapping_teacher.first()
                errors['teacher'] = f"Teacher is already booked for {conflict.subject.name} in {conflict.form.name} during this time."

        if self.form_id and self.day_of_week and self.start_time and self.end_time:
            # Prevent a class from having two overlapping subjects.
            # Tenant-scoped and soft-delete aware.
            overlapping_form = Timetable.unfiltered_objects.filter(
                school_id=self.school_id,
                is_deleted=False,
                term=self.term,
                form=self.form,
                day_of_week=self.day_of_week,
                start_time__lt=self.end_time,
                end_time__gt=self.start_time
            ).exclude(pk=self.pk)

            if overlapping_form.exists():
                conflict = overlapping_form.first()
                errors['form'] = f"This class already has {conflict.subject.name} scheduled during this time."

        if self.room_id and self.day_of_week and self.start_time and self.end_time:
            # A room cannot host two lessons at the same time. Tenant-scoped, soft-delete aware.
            overlapping_room = Timetable.unfiltered_objects.filter(
                school_id=self.school_id,
                is_deleted=False,
                term=self.term,
                room=self.room,
                day_of_week=self.day_of_week,
                start_time__lt=self.end_time,
                end_time__gt=self.start_time
            ).exclude(pk=self.pk)

            if overlapping_room.exists():
                conflict = overlapping_room.first()
                errors['room'] = f"{self.room.name} is already in use by {conflict.form.name} during this time."

        # Period-keyed clash detection: single source of truth, shared with the
        # check-clash API endpoint (TimetableViewSet.check_clash).
        if self.period_id:
            errors.update(self.find_period_clashes(
                school_id=self.school_id,
                term=self.term,
                day_of_week=self.day_of_week,
                period=self.period,
                teacher=self.teacher if self.teacher_id else None,
                form=self.form if self.form_id else None,
                room=self.room if self.room_id else None,
                exclude_pk=self.pk,
            ))

        # Relational Isolation Checks
        if self.term_id and self.term.school_id != self.school_id:
            errors['term'] = "The selected term belongs to a different institution."
        if self.form_id and self.form.school_id != self.school_id:
            errors['form'] = "The selected form/class belongs to a different institution."
        if self.subject_id and self.subject.school_id != self.school_id:
            errors['subject'] = "The selected subject belongs to a different institution."
        if self.teacher_id and self.teacher.school_id != self.school_id:
            errors['teacher'] = "The selected teacher belongs to a different institution."
        if self.period_id and self.period.school_id != self.school_id:
            errors['period'] = "The selected period belongs to a different institution."
        if self.room_id and self.room.school_id != self.school_id:
            errors['room'] = "The selected room belongs to a different institution."

        if errors:
            raise ValidationError(errors)
        
        super().clean()

    def save(self, *args, **kwargs):
        # Keep start_time/end_time in step with the selected period on every save
        # path (serializer create/update, ORM, admin, soft delete) before persisting.
        self.sync_period_times()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.form.name} - {self.subject.name} ({self.get_day_of_week_display()})"


class PredefinedConductOption(TenantAwareModel):
    label = models.CharField(max_length=100, help_text="e.g. Excellent, Satisfactory, Needs Improvement")
    description = models.TextField(blank=True, help_text="Internal description of what this rating signifies.")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.label

    class Meta:
        db_table = 'portal_predefinedconductoption'
        verbose_name_plural = "Predefined Conduct Options"
        constraints = [
            models.UniqueConstraint(fields=['school', 'label'], name='unique_conduct_label_per_school')
        ]


class ClassTeacherRemark(TenantAwareModel):
    class EntryStatus(models.TextChoices):
        EMPTY = 'EMPTY', 'Empty'
        DRAFT = 'DRAFT', 'Draft'
        COMPLETE = 'COMPLETE', 'Complete'

    student = models.ForeignKey('students.StudentProfile', on_delete=models.PROTECT, related_name='class_teacher_remarks')
    enrollment = models.ForeignKey('students.StudentEnrollment', on_delete=models.PROTECT, related_name='class_teacher_remarks')
    term = models.ForeignKey(AcademicTerm, on_delete=models.PROTECT, related_name='class_teacher_remarks')
    form_assignment = models.ForeignKey(
        'staff.FormAssignment',
        on_delete=models.PROTECT,
        related_name='class_teacher_remarks',
    )
    conduct_rating = models.CharField(
        max_length=100,
        blank=True,
        help_text='Standardized conduct assessment selected from Admin options.',
    )
    interest = models.CharField(
        max_length=100,
        blank=True,
        help_text='Student interests or extracurricular activities, e.g. Games, Reading, Music.',
    )
    remark = models.TextField(
        blank=True,
        help_text='Narrative class teacher remark for the student in this term.',
    )
    status = models.CharField(
        max_length=20,
        choices=EntryStatus.choices,
        default=EntryStatus.EMPTY,
        editable=False,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def clean(self):
        errors = {}
        if getattr(self, 'term_id', None):
            if self.term.ended_at or not self.term.is_active or not self.term.year.is_active:
                raise ValidationError("This academic session is inactive or has ended. Remarks are now read-only.")

        if self.enrollment_id and self.student_id and self.enrollment.student_id != self.student_id:
            errors['enrollment'] = 'Selected enrollment does not belong to this student.'
        if self.form_assignment_id and self.term_id and self.form_assignment.term_id != self.term_id:
            errors['form_assignment'] = 'Form assignment term must match the selected term.'
        if self.enrollment_id and self.term_id and self.enrollment.academic_year_id != self.term.year_id:
            errors['enrollment'] = 'Enrollment academic year must match the selected term year.'
        if self.enrollment_id and self.form_assignment_id and self.enrollment.form_id != self.form_assignment.form_id:
            errors['form_assignment'] = 'Form assignment must match the student enrollment form.'

        # Relational Isolation Checks
        if self.student_id and self.student.school_id != self.school_id:
            errors['student'] = "The selected student belongs to a different institution."
        if self.term_id and self.term.school_id != self.school_id:
            errors['term'] = "The selected term belongs to a different institution."
        if self.form_assignment_id and self.form_assignment.school_id != self.school_id:
            errors['form_assignment'] = "The selected teacher assignment belongs to a different institution."

        if errors:
            raise ValidationError(errors)

    def recompute_status(self):
        remark_text = (self.remark or '').strip()
        has_remark = bool(remark_text)
        has_conduct = bool(self.conduct_rating)
        if has_remark and has_conduct:
            self.status = self.EntryStatus.COMPLETE
        elif has_remark or has_conduct:
            self.status = self.EntryStatus.DRAFT
        else:
            self.status = self.EntryStatus.EMPTY
        self.remark = remark_text

    def save(self, *args, **kwargs):
        self.recompute_status()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.student} - Class Teacher Remark ({self.term})"

    class Meta:
        db_table = 'portal_classteacherremark'
        ordering = ['student__user__last_name', 'student__user__first_name', 'student__admission_number']
        constraints = [
            models.UniqueConstraint(fields=['school', 'student', 'term'], name='unique_class_teacher_remark_per_student_term_academics'),
        ]



class GradeResult(TenantAwareModel):
    class EntryStatus(models.TextChoices):
        EMPTY = 'EMPTY', 'Empty'
        IN_PROGRESS = 'IN_PROGRESS', 'In Progress'
        COMPLETE = 'COMPLETE', 'Complete (Draft)'
        FINALIZED = 'FINALIZED', 'Finalized (Approved)'

    # Canonical sequence of statuses that represent released/student-visible results.
    # Use this in all student-facing queries instead of hard-coding individual statuses.
    RELEASED_STATUSES = (
        EntryStatus.COMPLETE,
        EntryStatus.FINALIZED,
    )

    RAW_SCORE_FIELDS = ('test_1', 'group_work', 'test_2', 'project_work', 'exam_score')

    student = models.ForeignKey('students.StudentProfile', on_delete=models.PROTECT, related_name='grades')
    subject = models.ForeignKey(Subject, on_delete=models.PROTECT)
    term = models.ForeignKey(AcademicTerm, on_delete=models.PROTECT)
    assignment = models.ForeignKey(
        'staff.SubjectAssignment',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='grade_results',
    )
    enrollment = models.ForeignKey(
        'students.StudentEnrollment',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='grade_results',
    )
    
    test_1 = models.DecimalField(
        verbose_name="Test 1", max_digits=5, decimal_places=1, default=None, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(500)],
    )
    group_work = models.DecimalField(
        verbose_name="Group Work", max_digits=5, decimal_places=1, default=None, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(500)],
    )
    test_2 = models.DecimalField(
        verbose_name="Test 2", max_digits=5, decimal_places=1, default=None, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(500)],
    )
    project_work = models.DecimalField(
        verbose_name="Project Work", max_digits=5, decimal_places=1, default=None, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(500)],
    )
    exam_score = models.DecimalField(
        verbose_name="Exam Score", max_digits=5, decimal_places=1, default=None, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(500)],
    )

    entry_status = models.CharField(
        max_length=20,
        choices=EntryStatus.choices,
        default=EntryStatus.EMPTY,
        db_index=True,
        help_text="Lifecycle state for this grade row: empty, in progress, or complete."
    )
    
    # Provision for future/unstructured scoring components
    extra_scores = models.JSONField(
        default=dict,
        blank=True,
        help_text="Scores for extra components defined in the grading schema."
    )
    
    ca_weighted = models.DecimalField(max_digits=5, decimal_places=2, editable=False, default=None, null=True, blank=True)
    exam_weighted = models.DecimalField(max_digits=5, decimal_places=2, editable=False, default=None, null=True, blank=True)
    total_score = models.DecimalField(max_digits=5, decimal_places=2, editable=False, default=None, null=True, blank=True)
    grade_letter = models.CharField(max_length=5, editable=False, blank=True)

    @property
    def ca_subtotal(self):
        from decimal import Decimal
        return sum(
            (self.get_decimal_score(field) or Decimal('0') for field in self.RAW_SCORE_FIELDS[:4]),
            Decimal('0')
        )

    def get_decimal_score(self, field_name):
        from decimal import Decimal
        value = getattr(self, field_name)
        if value is None: return None
        return Decimal(str(value))

    @property
    def entered_component_count(self):
        return sum(1 for field in self.RAW_SCORE_FIELDS if getattr(self, field) is not None)

    @property
    def has_any_scores(self):
        return self.entered_component_count > 0

    @property
    def completion_percentage(self):
        if not self.RAW_SCORE_FIELDS:
            return 0
        return int((self.entered_component_count / len(self.RAW_SCORE_FIELDS)) * 100)

    @property
    def is_complete(self):
        return self.entry_status == self.EntryStatus.COMPLETE

    def recalculate_totals(self):
        from decimal import Decimal, ROUND_HALF_UP
        entered_count = self.entered_component_count
        if entered_count == 0:
            self.entry_status = self.EntryStatus.EMPTY
            self.ca_weighted = self.exam_weighted = self.total_score = None
            self.grade_letter = ''
            return
        if entered_count < len(self.RAW_SCORE_FIELDS):
            self.entry_status = self.EntryStatus.IN_PROGRESS
            self.ca_weighted = self.exam_weighted = self.total_score = None
            self.grade_letter = ''
            return
        if self.entry_status != self.EntryStatus.FINALIZED:
            self.entry_status = self.EntryStatus.COMPLETE
        criteria = resolve_or_provision_grading_criteria(self.school, self.term)
        if not criteria:
            ca_max, exam_max, ca_weight, exam_weight = Decimal('60'), Decimal('100'), Decimal('50'), Decimal('50')
        else:
            from decimal import Decimal
            ca_max = Decimal(str(criteria.test_1_max + criteria.test_2_max + criteria.group_work_max + criteria.project_work_max))
            exam_max = Decimal(str(criteria.exam_max))
            ca_weight = Decimal(str(criteria.ca_weightage))
            exam_weight = Decimal(str(criteria.exam_weightage))
        
        self.ca_weighted = ((self.ca_subtotal / ca_max) * ca_weight).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
        self.exam_weighted = ((self.get_decimal_score('exam_score') / exam_max) * exam_weight).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
        self.total_score = (self.ca_weighted + self.exam_weighted).quantize(Decimal('1'), rounding=ROUND_HALF_UP)
        self.grade_letter = self.get_grade_letter_logic(self.total_score)

    def get_grade_letter_logic(self, score):
        if score >= 80: return "A1"
        if score >= 70: return "B2"
        if score >= 60: return "B3"
        if score >= 55: return "C4"
        if score >= 50: return "C5"
        if score >= 45: return "C6"
        if score >= 40: return "D7"
        if score >= 35: return "E8"
        return "F9"

    def clean(self):
        from decimal import Decimal, ROUND_HALF_UP
        # Enforce whole numbers for all raw scores
        for field in self.RAW_SCORE_FIELDS:
            val = getattr(self, field)
            if val is not None:
                rounded_val = Decimal(str(val)).quantize(Decimal('1'), rounding=ROUND_HALF_UP)
                setattr(self, field, rounded_val)

        if getattr(self, 'term_id', None):
            if self.term.ended_at or not self.term.is_active or not self.term.year.is_active:
                raise ValidationError("This academic session is inactive or has ended. Grades are now read-only.")

        # Relational Isolation Checks
        if self.student_id and self.student.school_id != self.school_id:
            raise ValidationError("The selected student belongs to a different institution.")
        if self.subject_id and self.subject.school_id != self.school_id:
            raise ValidationError("The selected subject belongs to a different institution.")
        if self.term_id and self.term.school_id != self.school_id:
            raise ValidationError("The selected term belongs to a different institution.")

        # Score Validation against Grading Criteria
        criteria = resolve_or_provision_grading_criteria(self.school, self.term)
        if criteria:
            errors = {}
            if self.test_1 is not None and self.test_1 > criteria.test_1_max:
                errors['test_1'] = f"Score ({self.test_1}) exceeds maximum allowed ({criteria.test_1_max}) for Test 1."
            if self.test_2 is not None and self.test_2 > criteria.test_2_max:
                errors['test_2'] = f"Score ({self.test_2}) exceeds maximum allowed ({criteria.test_2_max}) for Test 2."
            if self.group_work is not None and self.group_work > criteria.group_work_max:
                errors['group_work'] = f"Score ({self.group_work}) exceeds maximum allowed ({criteria.group_work_max}) for Group Work."
            if self.project_work is not None and self.project_work > criteria.project_work_max:
                errors['project_work'] = f"Score ({self.project_work}) exceeds maximum allowed ({criteria.project_work_max}) for Project Work."
            if self.exam_score is not None and self.exam_score > criteria.exam_max:
                errors['exam_score'] = f"Score ({self.exam_score}) exceeds maximum allowed ({criteria.exam_max}) for Exam."
            
            if errors:
                raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.recalculate_totals()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.subject} Grade"

    class Meta:
        db_table = 'portal_graderesult'
        unique_together = ('school', 'student', 'subject', 'term')
        indexes = [models.Index(fields=['assignment', 'student'])]


class GradeAuditLog(TenantAwareModel):
    grade_result = models.ForeignKey(GradeResult, on_delete=models.PROTECT, related_name='audit_logs')
    assignment = models.ForeignKey('staff.SubjectAssignment', on_delete=models.PROTECT)
    term = models.ForeignKey(AcademicTerm, on_delete=models.PROTECT)
    teacher = models.ForeignKey('staff.StaffProfile', on_delete=models.SET_NULL, null=True)
    form_snapshot = models.ForeignKey(SchoolForm, on_delete=models.SET_NULL, null=True, blank=True, related_name='grade_audit_logs')
    
    student_name_snapshot = models.CharField(max_length=255, blank=True)
    student_admission_number_snapshot = models.CharField(max_length=20, blank=True)
    subject_name_snapshot = models.CharField(max_length=100, blank=True)
    subject_code_snapshot = models.CharField(max_length=20, blank=True)
    teacher_name_snapshot = models.CharField(max_length=255, blank=True)
    teacher_employee_id_snapshot = models.CharField(max_length=20, blank=True)
    form_name_snapshot = models.CharField(max_length=50, blank=True)
    form_code_snapshot = models.CharField(max_length=10, blank=True)
    term_name_snapshot = models.CharField(max_length=100, blank=True)
    academic_year_snapshot = models.CharField(max_length=9, blank=True)
    
    field_name = models.CharField(max_length=50)
    old_value = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    new_value = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.TextField(blank=True)
    reason = models.CharField(max_length=200, blank=True)
    changed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'portal_gradeauditlog'
        ordering = ['-changed_at']
        indexes = [
            models.Index(fields=['assignment', 'term']),
            models.Index(fields=['teacher', 'changed_at']),
            models.Index(fields=['term', 'changed_at']),
            models.Index(fields=['form_snapshot', 'changed_at']),
        ]

    def __str__(self):
        return f"{self.teacher} -> {self.field_name}: {self.old_value} -> {self.new_value}"



class ArchiveAccessLog(TenantAwareModel):
    """
    Immutable audit trail of every read/export action against sealed archive records.
    Rows are never deleted — retention is governed by statutory requirements.
    """
    ACTION_CHOICES = [
        ('VIEW',        'Viewed'),
        ('EXPORT_CSV',  'Exported CSV'),
        ('EXPORT_XLSX', 'Exported XLSX'),
        ('BULK_EXPORT', 'Bulk Exported'),
        ('PRINT',       'Printed'),
    ]

    user          = models.ForeignKey(User, on_delete=models.PROTECT, related_name='archive_access_logs')
    academic_year = models.ForeignKey('AcademicYear', on_delete=models.PROTECT, related_name='access_logs', null=True, blank=True)
    action        = models.CharField(max_length=20, choices=ACTION_CHOICES)
    resource_type = models.CharField(max_length=50)   # 'grades' | 'attendance' | 'enrollment' | 'finance' | 'search'
    resource_scope = models.JSONField(default=dict)   # e.g. {"form": "JHS 2", "term": "Term 2"}
    student_id    = models.IntegerField(null=True, blank=True)
    ip_address    = models.GenericIPAddressField(null=True, blank=True)
    timestamp     = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'portal_archiveaccesslog'
        ordering = ['-timestamp']
        indexes = [
            models.Index(fields=['academic_year', 'timestamp']),
            models.Index(fields=['user', 'timestamp']),
            models.Index(fields=['action', 'timestamp']),
        ]

    def __str__(self):
        return f"{self.user} | {self.action} | {self.resource_type} @ {self.timestamp:%Y-%m-%d %H:%M}"


class ArchiveSavedFilter(TenantAwareModel):
    """
    Per-user persisted filter sets for archive tabs.
    Eliminates the secretary's repeated re-selection of the same Term/Form every session.
    """
    TAB_CHOICES = [
        ('academic',    'Academic'),
        ('enrollment',  'Enrollment'),
        ('attendance',  'Attendance'),
        ('finance',     'Finance'),
    ]

    user       = models.ForeignKey(User, on_delete=models.CASCADE, related_name='archive_saved_filters')
    name       = models.CharField(max_length=100)
    tab        = models.CharField(max_length=20, choices=TAB_CHOICES)
    filters    = models.JSONField(default=dict)   # {"year_id": 3, "term_id": 1, "form_id": 5}
    is_default = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'portal_archivesavedfilter'
        unique_together = ('user', 'name')
        ordering = ['-is_default', '-created_at']

    def save(self, *args, **kwargs):
        # Enforce single default per user+tab
        if self.is_default:
            ArchiveSavedFilter.objects.filter(
                user=self.user, tab=self.tab, is_default=True
            ).exclude(pk=self.pk).update(is_default=False)
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.user} | {self.tab} | {self.name}"


class DailyAssessment(TenantAwareModel):
    """
    Formative classroom assessments (quizzes, daily tests, speed drills, homework, exit tickets).
    Unlike summative Mock Exams or rigid terminal GradeResults, these happen frequently with flexible scales.
    """
    class AssessmentType(models.TextChoices):
        CLASS_TEST = 'CLASS_TEST', 'Class Test / Quiz'
        HOMEWORK = 'HOMEWORK', 'Homework / Assignment'
        POP_QUIZ = 'POP_QUIZ', 'Pop Quiz / Mental Drill'
        CLASSWORK = 'CLASSWORK', 'Classwork / Exercise'
        LAB_PRACTICAL = 'LAB_PRACTICAL', 'Practical / Project'

    class SBAComponent(models.TextChoices):
        TEST_1 = 'test_1', 'Test 1'
        TEST_2 = 'test_2', 'Test 2'
        GROUP_WORK = 'group_work', 'Group Work'
        PROJECT_WORK = 'project_work', 'Project Work'

    subject_assignment = models.ForeignKey(
        'staff.SubjectAssignment',
        on_delete=models.CASCADE,
        related_name='daily_assessments'
    )
    term = models.ForeignKey(
        AcademicTerm,
        on_delete=models.CASCADE,
        related_name='daily_assessments'
    )
    title = models.CharField(max_length=150, help_text="e.g. Indices Speed Test 1")
    assessment_type = models.CharField(
        max_length=25,
        choices=AssessmentType.choices,
        default=AssessmentType.CLASS_TEST
    )
    topic = models.CharField(
        max_length=200,
        blank=True,
        null=True,
        help_text="Curriculum topic or GES sub-strand (e.g. Photosynthesis, Quadratic Equations)"
    )
    date_administered = models.DateField(default=timezone.now)
    max_score = models.DecimalField(
        max_digits=5,
        decimal_places=1,
        default=Decimal('10.0'),
        validators=[MinValueValidator(Decimal('0.1'))],
        help_text="Maximum obtainable score (e.g. 10.0, 20.0, 50.0)"
    )
    target_sba_component = models.CharField(
        max_length=20,
        choices=SBAComponent.choices,
        blank=True,
        null=True,
        help_text="Optional default SBA column to map into when rolling up"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'academics_dailyassessment'
        ordering = ['-date_administered', '-created_at']

    def __str__(self):
        return f"{self.title} ({self.date_administered}) - Max {self.max_score}"


class DailyAssessmentScore(TenantAwareModel):
    """
    Individual student score for a specific DailyAssessment.
    """
    assessment = models.ForeignKey(
        DailyAssessment,
        on_delete=models.CASCADE,
        related_name='scores'
    )
    student = models.ForeignKey(
        'students.StudentProfile',
        on_delete=models.CASCADE,
        related_name='daily_assessment_scores'
    )
    score = models.DecimalField(
        max_digits=5,
        decimal_places=1,
        null=True,
        blank=True,
        validators=[MinValueValidator(Decimal('0'))],
        help_text="Recorded score. Null if absent or exempt."
    )
    is_absent = models.BooleanField(default=False)
    quick_note = models.CharField(
        max_length=120,
        blank=True,
        null=True,
        help_text="Quick diagnostic teacher feedback (e.g. 'Struggled with negative exponents')"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'academics_dailyassessmentscore'
        constraints = [
            models.UniqueConstraint(
                fields=['assessment', 'student'],
                name='unique_daily_assessment_score_per_student'
            )
        ]

    def clean(self):
        super().clean()
        if self.score is not None and hasattr(self, 'assessment') and self.assessment:
            if self.score > self.assessment.max_score:
                raise ValidationError({
                    'score': f"Score {self.score} cannot exceed the assessment maximum score of {self.assessment.max_score}."
                })

    def __str__(self):
        return f"{self.student} - {self.assessment.title}: {self.score}/{self.assessment.max_score}"


