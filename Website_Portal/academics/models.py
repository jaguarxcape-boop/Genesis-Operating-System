from django.db import models
from django.utils import timezone
from django.core.exceptions import ValidationError
from django.core.validators import RegexValidator
from datetime import date
from accounts.models import User

class AcademicYear(models.Model):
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
    is_active = models.BooleanField(default=False)

    @property
    def is_ended(self):
        return bool(self.ended_at and self.ended_at < timezone.now().date())

    class Meta:
        db_table = 'portal_academicyear'
        verbose_name_plural = "Academic Years"
        ordering = ['-year']

    def __str__(self):
        status = self.year_status or ('Active' if self.is_active else 'Inactive')
        return f"{self.year} ({status})"


class GradingCriteria(models.Model):
    name = models.CharField(max_length=100, unique=True, help_text="e.g., 'Standard Primary (60/40)'")
    test_1_max = models.DecimalField(max_digits=5, decimal_places=1, default=15.0)
    test_2_max = models.DecimalField(max_digits=5, decimal_places=1, default=15.0)
    group_work_max = models.DecimalField(max_digits=5, decimal_places=1, default=15.0)
    project_work_max = models.DecimalField(max_digits=5, decimal_places=1, default=15.0)
    exam_max = models.DecimalField(max_digits=5, decimal_places=1, default=100.0)
    ca_weightage = models.DecimalField(max_digits=5, decimal_places=1, default=50.0, help_text="Weight of CA in final score (%)")
    exam_weightage = models.DecimalField(max_digits=5, decimal_places=1, default=50.0, help_text="Weight of Exam in final score (%)")
    is_active = models.BooleanField(default=False, help_text="If set, this will be the default for all new terms.")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name

    class Meta:
        db_table = 'portal_gradingcriteria'
        verbose_name_plural = "Grading Criteria"
        ordering = ['-is_active', '-created_at']


class AcademicTerm(models.Model):
    class AcademicTermStatus(models.TextChoices):
        ACTIVE = 'ACTIVE', 'Active'
        INACTIVE = 'INACTIVE', 'Inactive'

    class AcademicTermChoices(models.TextChoices):
        FIRST_TERM = 'FIRST_TERM', 'First Term'
        SECOND_TERM = 'SECOND_TERM', 'Second Term'
        THIRD_TERM = 'THIRD_TERM', 'Third Term'

    year = models.ForeignKey(AcademicYear, on_delete=models.CASCADE, related_name='terms')
    term = models.CharField(choices=AcademicTermChoices.choices, max_length=100)
    term_status = models.CharField(choices=AcademicTermStatus.choices, max_length=20, blank=True, null=True)
    starts_on = models.DateField(blank=True, null=True, help_text="Inclusive first date covered by this term.")
    ends_on = models.DateField(blank=True, null=True, help_text="Inclusive last date covered by this term.")
    created_at = models.DateTimeField(auto_now_add=True) 
    updated_at = models.DateTimeField(auto_now=True)
    ended_at = models.DateField(blank=True, null=True, help_text="The actual date this term was formally closed. Once set, this term is locked.")
    is_active = models.BooleanField(default=False)
    is_locked = models.BooleanField(default=False, help_text="Admin freeze: prevents all grade edits.")
    grading_criteria = models.ForeignKey(GradingCriteria, on_delete=models.SET_NULL, null=True, blank=True, related_name='terms')

    class Meta:
        db_table = 'portal_academicterm'
        constraints = [
            models.UniqueConstraint(fields=['year', 'term'], name='unique_term_per_year_academics'),
        ]

    def __str__(self):
        return f"{self.term} ({self.year})"


class Department(models.Model):
    class DepartmentChoices(models.TextChoices):
        EARLY_GRADE = 'EARLY_GRADE', 'Early Grade'
        LOWER_PRIMARY = 'LOWER_PRIMARY', 'Lower Primary'
        UPPER_PRIMARY = 'UPPER_PRIMARY', 'Upper Primary'
        JHS = 'JHS', 'Jhs'
    name = models.CharField(choices=DepartmentChoices.choices, unique=True, max_length=50)
    head_of_department = models.ForeignKey('staff.TeacherProfile', on_delete=models.SET_NULL, blank=True, null=True, related_name='department_headed')
    
    def __str__(self):
        return self.get_name_display()

    class Meta:
        db_table = 'portal_department'


class SchoolForm(models.Model):
    name = models.CharField(max_length=50, unique=True, help_text="e.g., Basic 7")
    code = models.CharField(max_length=10, unique=True, help_text="e.g., B7")
    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name='forms', null=True)
    next_form = models.ForeignKey(
        'self', on_delete=models.SET_NULL, blank=True, null=True, related_name='previous_forms', help_text="Default next class/form for annual promotion."
    )

    def __str__(self):
        dept_code = self.department.name if self.department else "NO DEPT"
        return f"[{dept_code}] {self.name}"

    class Meta:
        db_table = 'portal_schoolform'


class Subject(models.Model):
    name = models.CharField(max_length=100, help_text="Format: 'Subject Name (DEPT)' e.g., 'Mathematics (LP)'")
    code = models.CharField(max_length=20, help_text="e.g., MATH-LP, ENG-JHS")
    description = models.TextField(blank=True)
    is_core = models.BooleanField(default=True)
    is_elective = models.BooleanField(default=False)
    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name='subjects', blank=True, null=True)
    forms = models.ManyToManyField(SchoolForm, related_name='subjects', blank=True)

    class Meta:
        db_table = 'portal_subject'
        unique_together = (('name', 'department'), ('code', 'department'))

    def __str__(self):
        return f"{self.name} ({self.code})"


class Timetable(models.Model):
    class DayOfWeek(models.IntegerChoices):
        MONDAY = 1, 'Monday'
        TUESDAY = 2, 'Tuesday'
        WEDNESDAY = 3, 'Wednesday'
        THURSDAY = 4, 'Thursday'
        FRIDAY = 5, 'Friday'

    term = models.ForeignKey(AcademicTerm, on_delete=models.CASCADE, related_name='timetables')
    form = models.ForeignKey(SchoolForm, on_delete=models.CASCADE, related_name='timetables')
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name='timetables')
    teacher = models.ForeignKey('staff.TeacherProfile', on_delete=models.CASCADE, related_name='timetables')
    
    day_of_week = models.IntegerField(choices=DayOfWeek.choices)
    start_time = models.TimeField()
    end_time = models.TimeField()
    
    class Meta:
        db_table = 'portal_timetable'
        verbose_name_plural = "Timetables"
        ordering = ['term', 'form', 'day_of_week', 'start_time']
        
    def clean(self):
        errors = {}

        if self.start_time and self.end_time and self.start_time >= self.end_time:
            errors['end_time'] = "End time must be strictly after start time."

        if self.teacher_id and self.day_of_week and self.start_time and self.end_time:
            # Prevent teacher double-booking globally across ANY class at that time
            overlapping_teacher = Timetable.objects.filter(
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
            # Prevent a class from having two overlapping subjects
            overlapping_form = Timetable.objects.filter(
                term=self.term,
                form=self.form,
                day_of_week=self.day_of_week,
                start_time__lt=self.end_time,
                end_time__gt=self.start_time
            ).exclude(pk=self.pk)

            if overlapping_form.exists():
                conflict = overlapping_form.first()
                errors['form'] = f"This class already has {conflict.subject.name} scheduled during this time."

        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.form.name} - {self.subject.name} ({self.get_day_of_week_display()})"
