from datetime import date
from decimal import Decimal, ROUND_HALF_UP

from django.db import models
from django.contrib.auth.models import AbstractUser
from django.utils import timezone
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator, MaxValueValidator, RegexValidator

from accounts.models import User
from academics.models import AcademicYear, AcademicTerm, Department, SchoolForm, Subject, GradingCriteria
from students.models import StudentProfile, StudentEnrollment, PromotionDecision
from staff.models import TeacherProfile, SubjectAssignmentToTeacher, FormAssignmentToTeacher
        










class ClassTeacherRemark(models.Model):
    class EntryStatus(models.TextChoices):
        EMPTY = 'EMPTY', 'Empty'
        DRAFT = 'DRAFT', 'Draft'
        COMPLETE = 'COMPLETE', 'Complete'

    class ConductRating(models.TextChoices):
        EXCELLENT = 'EXCELLENT', 'Excellent'
        VERY_GOOD = 'VERY_GOOD', 'Very Good'
        GOOD = 'GOOD', 'Good'
        FAIR = 'FAIR', 'Fair'
        NEEDS_IMPROVEMENT = 'NEEDS_IMPROVEMENT', 'Needs Improvement'

    student = models.ForeignKey(StudentProfile, on_delete=models.PROTECT, related_name='class_teacher_remarks')
    enrollment = models.ForeignKey(StudentEnrollment, on_delete=models.PROTECT, related_name='class_teacher_remarks')
    term = models.ForeignKey(AcademicTerm, on_delete=models.PROTECT, related_name='class_teacher_remarks')
    form_assignment = models.ForeignKey(
        FormAssignmentToTeacher,
        on_delete=models.PROTECT,
        related_name='class_teacher_remarks',
    )
    conduct_rating = models.CharField(
        max_length=20,
        choices=ConductRating.choices,
        blank=True,
        help_text='Structured conduct assessment for the student in this term.',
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

        if getattr(self, 'term_id', None) and self.term.ended_at:
            raise ValidationError("This term has ended. No further changes can be made to its records.")

        if self.enrollment_id and self.student_id and self.enrollment.student_id != self.student_id:
            errors['enrollment'] = 'Selected enrollment does not belong to this student.'

        if self.form_assignment_id and self.term_id and self.form_assignment.term_id != self.term_id:
            errors['form_assignment'] = 'Form assignment term must match the selected term.'

        if self.enrollment_id and self.term_id and self.enrollment.academic_year_id != self.term.year_id:
            errors['enrollment'] = 'Enrollment academic year must match the selected term year.'

        if self.enrollment_id and self.form_assignment_id and self.enrollment.form_id != self.form_assignment.form_id:
            errors['form_assignment'] = 'Form assignment must match the student enrollment form.'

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
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.student} - Class Teacher Remark ({self.term})"

    class Meta:
        ordering = ['student__user__last_name', 'student__user__first_name', 'student__admission_number']
        constraints = [
            models.UniqueConstraint(
                fields=['student', 'term'],
                name='unique_class_teacher_remark_per_student_term',
            ),
        ]


class SchoolCalendarDay(models.Model):
    class DayStatus(models.TextChoices):
        OPEN = 'OPEN', 'Open'
        HOLIDAY = 'HOLIDAY', 'Holiday'
        CLOSED = 'CLOSED', 'Closed'

    term = models.ForeignKey(AcademicTerm, on_delete=models.PROTECT, related_name='calendar_days')
    date = models.DateField()
    week_number = models.PositiveIntegerField(
        editable=False,
        db_index=True,
        help_text='Auto-calculated sequential register week within the term.',
    )
    day_status = models.CharField(
        max_length=20,
        choices=DayStatus.choices,
        default=DayStatus.OPEN,
    )
    label = models.CharField(
        max_length=120,
        blank=True,
        help_text='Required for holidays or closure days. This is the vertical day label in the register.',
    )
    notes = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def _expected_week_number(self):
        if not self.term_id or not self.date or not self.term.starts_on:
            return None
        return ((self.date - self.term.starts_on).days // 7) + 1

    def clean(self):
        errors = {}

        if getattr(self, 'term_id', None) and self.term.ended_at:
            raise ValidationError("This term has ended. No further changes can be made to its records.")

        label = (self.label or '').strip()

        if self.term_id:
            if not self.term.starts_on or not self.term.ends_on:
                errors['term'] = 'Set both term start and end dates before creating attendance calendar days.'

        if self.date:
            if self.date.weekday() > 4:
                errors['date'] = 'Attendance register calendar currently supports Monday to Friday only.'

            if self.term_id and self.term.starts_on and self.date < self.term.starts_on:
                errors['date'] = 'Calendar day cannot be earlier than the term start date.'

            if self.term_id and self.term.ends_on and self.date > self.term.ends_on:
                errors['date'] = 'Calendar day cannot be later than the term end date.'

        if self.day_status in {self.DayStatus.HOLIDAY, self.DayStatus.CLOSED} and not label:
            errors['label'] = 'Holiday and closure days require a visible label.'

        if self.day_status == self.DayStatus.OPEN and label:
            errors['label'] = 'Leave the label blank for open school days.'

        if errors:
            raise ValidationError(errors)

        expected_week_number = self._expected_week_number()
        if expected_week_number is not None:
            self.week_number = expected_week_number

        self.label = label

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        suffix = self.label or self.get_day_status_display()
        return f"{self.date.isoformat()} - {suffix} ({self.term})"

    class Meta:
        ordering = ['date']
        constraints = [
            models.UniqueConstraint(
                fields=['term', 'date'],
                name='unique_calendar_day_per_term',
            ),
        ]
        indexes = [
            models.Index(fields=['term', 'week_number', 'date']),
            models.Index(fields=['term', 'day_status']),
        ]


class ClassAttendanceSession(models.Model):
    form_assignment = models.ForeignKey(
        FormAssignmentToTeacher,
        on_delete=models.PROTECT,
        related_name='attendance_sessions',
    )
    term = models.ForeignKey(
        AcademicTerm,
        on_delete=models.PROTECT,
        related_name='attendance_sessions',
    )
    calendar_day = models.ForeignKey(
        SchoolCalendarDay,
        on_delete=models.PROTECT,
        related_name='attendance_sessions',
    )
    marked_by = models.ForeignKey(
        TeacherProfile,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='attendance_sessions_marked',
    )
    is_submitted = models.BooleanField(default=False)
    submitted_at = models.DateTimeField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def clean(self):
        errors = {}

        if getattr(self, 'term_id', None) and self.term.ended_at:
            raise ValidationError("This term has ended. No further changes can be made to its records.")

        if self.form_assignment_id and self.term_id and self.form_assignment.term_id != self.term_id:
            errors['form_assignment'] = 'Attendance session term must match the class-teacher assignment term.'

        if self.calendar_day_id and self.term_id and self.calendar_day.term_id != self.term_id:
            errors['calendar_day'] = 'Attendance session term must match the selected calendar day term.'

        if self.calendar_day_id and self.calendar_day.day_status != SchoolCalendarDay.DayStatus.OPEN:
            errors['calendar_day'] = 'Attendance sessions can only be created for open school days.'

        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        if self.is_submitted and not self.submitted_at:
            self.submitted_at = timezone.now()
        elif not self.is_submitted:
            self.submitted_at = None

        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.form_assignment.form} attendance on {self.calendar_day.date}"

    class Meta:
        ordering = ['calendar_day__date', 'form_assignment__form__name']
        constraints = [
            models.UniqueConstraint(
                fields=['form_assignment', 'calendar_day'],
                name='unique_attendance_session_per_form_day',
            ),
        ]
        indexes = [
            models.Index(fields=['term', 'calendar_day']),
            models.Index(fields=['form_assignment', 'is_submitted']),
        ]


class StudentAttendanceRecord(models.Model):
    class AttendanceStatus(models.TextChoices):
        PRESENT = 'PRESENT', 'Present'
        ABSENT = 'ABSENT', 'Absent'
        LATE = 'LATE', 'Late'
        EXCUSED = 'EXCUSED', 'Excused'
        MEDICAL = 'MEDICAL', 'Medical'
        UNAUTHORIZED_ABSENT = 'UNAUTHORIZED_ABSENT', 'Unauthorized Absent'

    session = models.ForeignKey(
        ClassAttendanceSession,
        on_delete=models.PROTECT,
        related_name='student_records',
    )
    student = models.ForeignKey(
        StudentProfile,
        on_delete=models.PROTECT,
        related_name='attendance_records',
    )
    enrollment = models.ForeignKey(
        StudentEnrollment,
        on_delete=models.PROTECT,
        related_name='attendance_records',
    )
    attendance_status = models.CharField(
        max_length=20,
        choices=AttendanceStatus.choices,
    )
    marked_by = models.ForeignKey(
        'staff.TeacherProfile',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='attendance_marks_created'
    )
    remark = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    # Bug 2.2: Optimistic Locking version
    version = models.PositiveIntegerField(default=1, editable=False)
    # Bug 3.1: Support for append-only "latest" lookup
    is_current = models.BooleanField(default=True, db_index=True)

    @property
    def counts_as_attended(self):
        return self.attendance_status in {
            self.AttendanceStatus.PRESENT,
            self.AttendanceStatus.LATE,
            self.AttendanceStatus.MEDICAL,
        }

    def clean(self):
        errors = {}

        if getattr(self, 'session_id', None) and getattr(self.session, 'term_id', None) and self.session.term.ended_at:
            raise ValidationError("This term has ended. No further changes can be made to its records.")

        if self.enrollment_id and self.student_id and self.enrollment.student_id != self.student_id:
            errors['enrollment'] = 'Attendance enrollment must belong to the selected student.'

        if self.session_id and self.enrollment_id and self.enrollment.academic_year_id != self.session.term.year_id:
            errors['enrollment'] = 'Attendance enrollment year must match the attendance session term year.'

        if self.session_id and self.enrollment_id and self.enrollment.form_id != self.session.form_assignment.form_id:
            errors['enrollment'] = 'Attendance enrollment form must match the class attendance session form.'

        if self.session_id and self.session.calendar_day.day_status != SchoolCalendarDay.DayStatus.OPEN:
            errors['session'] = 'Student attendance records can only exist for open school days.'

        # Bug 5.1: Ownership validation at model level
        if self.session_id and self.marked_by_id:
            if self.session.form_assignment.teacher_id != self.marked_by_id:
                errors['marked_by'] = 'Only the assigned teacher can mark attendance for this session.'

        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.remark = (self.remark or '').strip()
        if not self.pk:
            # Ensure new records for a student/session combo deprecate old ones
            StudentAttendanceRecord.objects.filter(
                session=self.session,
                student=self.student,
                is_current=True
            ).update(is_current=False)
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.student} - {self.session.calendar_day.date}: {self.get_attendance_status_display()}"

    class Meta:
        ordering = ['student__user__last_name', 'student__user__first_name', 'student__admission_number']
        indexes = [
            models.Index(fields=['session', 'attendance_status']),
            models.Index(fields=['student', 'attendance_status']),
            models.Index(fields=['session', 'student', 'is_current']),
        ]


class AttendanceAuditLog(models.Model):
    """
    Immutable log for attendance changes to satisfy GES inspections.
    """
    attendance_record = models.ForeignKey(
        StudentAttendanceRecord, on_delete=models.CASCADE, related_name='audit_logs'
    )
    old_status = models.CharField(max_length=20, choices=StudentAttendanceRecord.AttendanceStatus.choices, null=True)
    new_status = models.CharField(max_length=20, choices=StudentAttendanceRecord.AttendanceStatus.choices)
    changed_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    changed_at = models.DateTimeField(auto_now_add=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.TextField(blank=True)

    class Meta:
        ordering = ['-changed_at']



class GradeResult(models.Model):
    class EntryStatus(models.TextChoices):
        EMPTY = 'EMPTY', 'Empty'
        IN_PROGRESS = 'IN_PROGRESS', 'In Progress'
        COMPLETE = 'COMPLETE', 'Complete'

    RAW_SCORE_FIELDS = ('test_1', 'group_work', 'test_2', 'project_work', 'exam_score')

    student = models.ForeignKey(StudentProfile, on_delete=models.PROTECT, related_name='grades')
    subject = models.ForeignKey(Subject, on_delete=models.PROTECT)
    term = models.ForeignKey(AcademicTerm, on_delete=models.PROTECT)
    assignment = models.ForeignKey(
        SubjectAssignmentToTeacher,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='grade_results',
    )
    enrollment = models.ForeignKey(
        StudentEnrollment,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='grade_results',
    )
    
    # --- Raw CA Components (Flexible Max) ---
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
    
    # --- Raw Exam (Flexible Max) ---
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
    
    @property
    def ca_subtotal(self):
        return sum(
            (self.get_decimal_score(field) or Decimal('0') for field in self.RAW_SCORE_FIELDS[:4]),
            Decimal('0')
        )

    def get_decimal_score(self, field_name):
        value = getattr(self, field_name)
        if value is None:
            return None
        if isinstance(value, Decimal):
            return value
        return Decimal(str(value))

    @property
    def entered_component_count(self):
        return sum(1 for field in self.RAW_SCORE_FIELDS if getattr(self, field) is not None)

    @property
    def has_any_scores(self):
        return self.entered_component_count > 0

    @property
    def is_complete(self):
        return self.entry_status == self.EntryStatus.COMPLETE

    @property
    def completion_percentage(self):
        return round((self.entered_component_count / len(self.RAW_SCORE_FIELDS)) * 100)

    # --- Weighted Results (Stored for Performance) ---
    ca_weighted = models.DecimalField(max_digits=5, decimal_places=2, editable=False, default=None, null=True, blank=True)
    exam_weighted = models.DecimalField(max_digits=5, decimal_places=2, editable=False, default=None, null=True, blank=True)
    total_score = models.DecimalField(max_digits=5, decimal_places=2, editable=False, default=None, null=True, blank=True)
    grade_letter = models.CharField(max_length=5, editable=False, blank=True)

    def __str__(self):
        return f"{self.subject} Grade"

    def clear_calculated_fields(self):
        self.ca_weighted = None
        self.exam_weighted = None
        self.total_score = None
        self.grade_letter = ''

    def recalculate_totals(self):
        """
        SERVER-SIDE CALCULATION MANDATE.
        Keeps lifecycle state and computed results in sync before save.
        
        Lifecycle:
        - EMPTY: no score component entered yet
        - IN_PROGRESS: some components entered, but not all
        - COMPLETE: all five components entered, including legitimate zeroes
        """
        entered_count = self.entered_component_count

        if entered_count == 0:
            self.entry_status = self.EntryStatus.EMPTY
            self.clear_calculated_fields()
            return

        if entered_count < len(self.RAW_SCORE_FIELDS):
            self.entry_status = self.EntryStatus.IN_PROGRESS
            self.clear_calculated_fields()
            return

        self.entry_status = self.EntryStatus.COMPLETE
        
        # 1. Fetch Criteria (Priority: Term -> Global Active -> Hardcoded Fallback)
        criteria = None
        if self.term and self.term.grading_criteria:
            criteria = self.term.grading_criteria
        else:
            criteria = GradingCriteria.objects.filter(is_active=True).first()
            
        if not criteria:
            # Emergency Hardcoded Fallback
            ca_max = Decimal('60')
            exam_max = Decimal('100')
            ca_weight = Decimal('50')
            exam_weight = Decimal('50')
        else:
            ca_max = criteria.test_1_max + criteria.test_2_max + criteria.group_work_max + criteria.project_work_max
            exam_max = criteria.exam_max
            ca_weight = criteria.ca_weightage
            exam_weight = criteria.exam_weightage

        # 2. Weighted Calculations
        self.ca_weighted = ((self.ca_subtotal / ca_max) * ca_weight).quantize(
            Decimal('0.01'),
            rounding=ROUND_HALF_UP,
        )
        self.exam_weighted = ((self.get_decimal_score('exam_score') / exam_max) * exam_weight).quantize(
            Decimal('0.01'),
            rounding=ROUND_HALF_UP,
        )
        self.total_score = (self.ca_weighted + self.exam_weighted).quantize(
            Decimal('1'),
            rounding=ROUND_HALF_UP,
        )
        self.grade_letter = self.get_grade_letter(self.total_score)

    def clean(self):
        errors = {}

        if getattr(self, 'term_id', None) and getattr(self, 'term', None) and self.term.ended_at:
            raise ValidationError("This term has ended. No further changes can be made to its records.")

        if self.assignment_id:
            if self.subject_id and self.assignment.subject_id != self.subject_id:
                errors['assignment'] = 'Grade assignment subject must match the selected subject.'
            if self.term_id and self.assignment.term_id != self.term_id:
                errors['assignment'] = 'Grade assignment term must match the selected term.'

        if self.enrollment_id:
            if self.student_id and self.enrollment.student_id != self.student_id:
                errors['enrollment'] = 'Grade enrollment student must match the selected student.'
            if self.term_id and self.term.year_id and self.enrollment.academic_year_id != self.term.year_id:
                errors['enrollment'] = 'Grade enrollment must belong to the same academic year as the selected term.'

        if self.assignment_id and self.enrollment_id:
            if self.assignment.form_id != self.enrollment.form_id:
                errors['assignment'] = 'Grade assignment form must match the enrollment form.'
            if self.assignment.term.year_id and self.assignment.term.year_id != self.enrollment.academic_year_id:
                errors['enrollment'] = 'Grade enrollment year must match the assignment term year.'
            if (
                self.assignment.form.department_id
                and self.enrollment.department_id
                and self.assignment.form.department_id != self.enrollment.department_id
            ):
                errors['enrollment'] = 'Grade enrollment department must match the assignment form department.'

        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.recalculate_totals()
        self.full_clean()
        super().save(*args, **kwargs)

    def get_grade_letter(self, score):
        if score >= 80: return "A1"
        if score >= 70: return "B2"
        if score >= 60: return "B3"
        if score >= 55: return "C4"
        if score >= 50: return "C5"
        if score >= 45: return "C6"
        if score >= 40: return "D7"
        if score >= 35: return "E8"
        return "F9"

    def get_standards_grade(self, score=None):
        """
        Standards-based grading used in Ghana's new primary curriculum.
        Returns (grade_code, remark_text) tuple.
        """
        s = score if score is not None else self.total_score
        if s is None:
            return ('', '')
        s = float(s)
        if s >= 80:
            return ('P', 'Proficient')
        if s >= 70:
            return ('AP', 'Approaching Proficient')
        if s >= 65:
            return ('D', 'Developing')
        return ('B', 'Beginning')

    class Meta:
        unique_together = ('student', 'subject', 'term')
        indexes = [
            models.Index(fields=['assignment', 'student']),
        ]


class GradeAuditLog(models.Model):
    """
    Immutable, contextual log of all grade changes.
    Tracks: who changed what, when, from where, on which device.
    
    Purpose:
    - Accountability: Answer "Who changed this grade?"
    - Dispute resolution: Prove grade changes with IP + device + timestamp
    - Compliance: Maintain audit trail for school audits
    - Investigation: Query by teacher, term, assignment, timestamp
    
    This model is READ-ONLY in production. Audit logs are never edited or deleted.
    """
    
    grade_result = models.ForeignKey(
        GradeResult,
        on_delete=models.PROTECT,
        related_name='audit_logs',
        help_text="The grade record that was changed"
    )
    
    # Denormalized for efficient querying
    assignment = models.ForeignKey(
        SubjectAssignmentToTeacher,
        on_delete=models.PROTECT,
        help_text="Assignment (teacher-subject-form-term) for filtering"
    )
    term = models.ForeignKey(
        AcademicTerm,
        on_delete=models.PROTECT,
        help_text="Term for filtering by period"
    )
    
    teacher = models.ForeignKey(
        TeacherProfile,
        on_delete=models.SET_NULL,
        null=True,
        help_text="Teacher who made the change (SET_NULL if deleted)"
    )
    form_snapshot = models.ForeignKey(
        SchoolForm,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='grade_audit_logs',
        help_text="Class/form captured at the time of the grade change for stable audit reporting."
    )

    student_name_snapshot = models.CharField(
        max_length=255,
        blank=True,
        help_text="Student full name captured at the time of the grade change."
    )
    student_admission_number_snapshot = models.CharField(
        max_length=20,
        blank=True,
        help_text="Student admission number captured at the time of the grade change."
    )
    subject_name_snapshot = models.CharField(
        max_length=100,
        blank=True,
        help_text="Subject display name captured at the time of the grade change."
    )
    subject_code_snapshot = models.CharField(
        max_length=20,
        blank=True,
        help_text="Subject code captured at the time of the grade change."
    )
    teacher_name_snapshot = models.CharField(
        max_length=255,
        blank=True,
        help_text="Teacher full name captured at the time of the grade change."
    )
    teacher_employee_id_snapshot = models.CharField(
        max_length=20,
        blank=True,
        help_text="Teacher employee ID captured at the time of the grade change."
    )
    form_name_snapshot = models.CharField(
        max_length=50,
        blank=True,
        help_text="Form name captured at the time of the grade change."
    )
    form_code_snapshot = models.CharField(
        max_length=10,
        blank=True,
        help_text="Form code captured at the time of the grade change."
    )
    term_name_snapshot = models.CharField(
        max_length=100,
        blank=True,
        help_text="Term label captured at the time of the grade change."
    )
    academic_year_snapshot = models.CharField(
        max_length=9,
        blank=True,
        help_text="Academic year label captured at the time of the grade change."
    )
    
    # What changed?
    FIELD_CHOICES = [
        ('test_1', 'Test 1'),
        ('group_work', 'Group Work'),
        ('test_2', 'Test 2'),
        ('project_work', 'Project Work'),
        ('exam_score', 'Exam Score'),
    ]
    field_name = models.CharField(
        max_length=50,
        choices=FIELD_CHOICES,
        help_text="Which grade component changed"
    )
    
    old_value = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        null=True,
        blank=True,
        help_text="Previous value (null if creating new record)"
    )
    new_value = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        null=True,
        blank=True,
        help_text="New value after change"
    )
    
    # Device context
    ip_address = models.GenericIPAddressField(
        null=True,
        blank=True,
        help_text="Request IP address for device identification"
    )
    user_agent = models.TextField(
        blank=True,
        help_text="Browser/device user agent string"
    )
    
    # Optional context
    reason = models.CharField(
        max_length=200,
        blank=True,
        help_text="Optional: Why was this changed? (e.g., 'Marking error', 'Student appeal')"
    )
    
    changed_at = models.DateTimeField(
        auto_now_add=True,
        help_text="When the change occurred (auto-set)"
    )
    
    class Meta:
        ordering = ['-changed_at']
        verbose_name = "Grade Audit Log"
        verbose_name_plural = "Grade Audit Logs"
        # Index for efficient filtering by (assignment, term) and (teacher, changed_at)
        indexes = [
            models.Index(fields=['assignment', 'term']),
            models.Index(fields=['teacher', 'changed_at']),
            models.Index(fields=['term', 'changed_at']),
            models.Index(fields=['form_snapshot', 'changed_at']),
        ]
    
    def __str__(self):
        return f"{self.teacher} → {self.field_name}: {self.old_value} → {self.new_value} ({self.changed_at.strftime('%Y-%m-%d %H:%M')})"

