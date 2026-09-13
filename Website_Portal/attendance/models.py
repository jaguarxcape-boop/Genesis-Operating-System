from django.db import models
from django.utils import timezone
from django.core.exceptions import ValidationError
from accounts.models import User
from academics.models import AcademicTerm
from students.models import StudentProfile, StudentEnrollment
from staff.models import StaffProfile, FormAssignment
from portal.mixins import TenantAwareModel


class SchoolCalendarDay(TenantAwareModel):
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
        # if getattr(self, 'term_id', None) and self.term.ended_at:
        #     raise ValidationError("This term has ended. No further changes can be made to its records.")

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
        super().save(*args, **kwargs)

    def __str__(self):
        suffix = self.label or self.get_day_status_display()
        return f"{self.date.isoformat()} - {suffix} ({self.term})"

    class Meta:
        db_table = 'portal_schoolcalendarday'
        ordering = ['date']
        constraints = [
            models.UniqueConstraint(fields=['school', 'term', 'date'], name='unique_calendar_day_per_term_attendance'),
        ]
        indexes = [
            models.Index(fields=['term', 'week_number', 'date']),
            models.Index(fields=['term', 'day_status']),
        ]


class ClassAttendanceSession(TenantAwareModel):
    form_assignment = models.ForeignKey(
        FormAssignment,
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
        on_delete=models.CASCADE,
        related_name='attendance_sessions',
    )
    marked_by = models.ForeignKey(
        StaffProfile,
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
        # if getattr(self, 'term_id', None) and self.term.ended_at:
        #     raise ValidationError("This term has ended. No further changes can be made to its records.")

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
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.form_assignment.form} attendance on {self.calendar_day.date}"

    class Meta:
        db_table = 'portal_classattendancesession'
        ordering = ['calendar_day__date', 'form_assignment__form__name']
        constraints = [
            models.UniqueConstraint(fields=['school', 'form_assignment', 'calendar_day'], name='unique_att_session_per_form_day_attendance'),
        ]
        indexes = [
            models.Index(fields=['term', 'calendar_day']),
            models.Index(fields=['form_assignment', 'is_submitted']),
        ]
        permissions = [
            ("manage_attendance", "Can manage school attendance records"),
        ]


class StudentAttendanceRecord(TenantAwareModel):
    class AttendanceStatus(models.TextChoices):
        PRESENT = 'PRESENT', 'Present'
        ABSENT = 'ABSENT', 'Absent'
        LATE = 'LATE', 'Late'
        EXCUSED = 'EXCUSED', 'Excused'
        MEDICAL = 'MEDICAL', 'Medical'
        UNAUTHORIZED_ABSENT = 'UNAUTHORIZED_ABSENT', 'Unauthorized Absent'

    session = models.ForeignKey(
        ClassAttendanceSession,
        on_delete=models.CASCADE,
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
        StaffProfile,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='attendance_marks_created'
    )
    remark = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    version = models.PositiveIntegerField(default=1, editable=False)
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
        # if getattr(self, 'session_id', None) and getattr(self.session, 'term_id', None) and self.session.term.ended_at:
        #     raise ValidationError("This term has ended. No further changes can be made to its records.")

        if self.enrollment_id and self.student_id and self.enrollment.student_id != self.student_id:
            errors['enrollment'] = 'Attendance enrollment must belong to the selected student.'
        if self.session_id and self.enrollment_id and self.enrollment.academic_year_id != self.session.term.year_id:
            errors['enrollment'] = 'Attendance enrollment year must match the attendance session term year.'
        if self.session_id and self.enrollment_id and self.enrollment.form_id != self.session.form_assignment.form_id:
            errors['enrollment'] = 'Attendance enrollment form must match the class attendance session form.'
        if self.session_id and self.session.calendar_day.day_status != SchoolCalendarDay.DayStatus.OPEN:
            errors['session'] = 'Student attendance records can only exist for open school days.'
        
        if self.session_id and self.marked_by_id:
            if self.session.form_assignment.teacher_id != self.marked_by_id:
                errors['marked_by'] = 'Only the assigned teacher can mark attendance for this session.'

        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.remark = (self.remark or '').strip()
        if not self.pk:
            from django.db import transaction
            with transaction.atomic():
                StudentAttendanceRecord.objects.select_for_update().filter(
                    session=self.session,
                    student=self.student,
                    is_current=True
                ).update(is_current=False)
                super().save(*args, **kwargs)
        else:
            super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.student} - {self.session.calendar_day.date}: {self.get_attendance_status_display()}"

    class Meta:
        db_table = 'portal_studentattendancerecord'
        ordering = ['student__user__last_name', 'student__user__first_name', 'student__admission_number']
        indexes = [
            models.Index(fields=['session', 'attendance_status']),
            models.Index(fields=['student', 'attendance_status']),
            models.Index(fields=['session', 'student', 'is_current']),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=['school', 'session', 'student'],
                condition=models.Q(is_current=True),
                name='unique_current_attendance_per_session_student'
            )
        ]


class AttendanceAuditLog(TenantAwareModel):
    attendance_record = models.ForeignKey(
        StudentAttendanceRecord, on_delete=models.CASCADE, related_name='audit_logs'
    )
    old_status = models.CharField(max_length=20, choices=StudentAttendanceRecord.AttendanceStatus.choices, null=True, blank=True)
    new_status = models.CharField(max_length=20, choices=StudentAttendanceRecord.AttendanceStatus.choices, null=True, blank=True)
    changed_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    changed_at = models.DateTimeField(auto_now_add=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.TextField(blank=True)

    class Meta:
        db_table = 'portal_attendanceauditlog'
        ordering = ['-changed_at']


# ---------------------------------------------------------------------------
# Canonical attendance classification & summary
# ---------------------------------------------------------------------------
# Single source of truth for "what counts as attended" for a student. These
# mirror StudentAttendanceRecord.counts_as_attended so consumers don't each
# re-define the status sets inline (and drift from one another).
ATTENDED_STATUSES = {
    StudentAttendanceRecord.AttendanceStatus.PRESENT,
    StudentAttendanceRecord.AttendanceStatus.LATE,
    StudentAttendanceRecord.AttendanceStatus.MEDICAL,
}

ABSENT_STATUSES = {
    StudentAttendanceRecord.AttendanceStatus.ABSENT,
    StudentAttendanceRecord.AttendanceStatus.UNAUTHORIZED_ABSENT,
}

EXCUSED_STATUSES = {
    StudentAttendanceRecord.AttendanceStatus.EXCUSED,
}


def compute_attendance_percentage(attended_days, open_days):
    """Return the unrounded attendance percentage (0.0 when no open days)."""
    if not open_days:
        return 0.0
    return (attended_days / open_days) * 100.0


def get_student_attendance_counts(student, term, enrollment=None):
    """
    Canonical current-term attendance summary for a single student.

    Only considers the authoritative ``is_current=True`` record for each
    attendance event, so superseded (corrected) records are never
    double-counted.

    Returns a dict with keys:
        present, late, medical, absent, excused,
        attended_days, marked_days, open_days
    """
    from django.db.models import Count, Q

    records = StudentAttendanceRecord.objects.filter(
        student=student,
        session__term=term,
        is_current=True,
    )
    if enrollment is not None:
        records = records.filter(enrollment=enrollment)

    counts = records.aggregate(
        present=Count(
            "id",
            filter=Q(attendance_status=StudentAttendanceRecord.AttendanceStatus.PRESENT),
        ),
        late=Count(
            "id",
            filter=Q(attendance_status=StudentAttendanceRecord.AttendanceStatus.LATE),
        ),
        medical=Count(
            "id",
            filter=Q(attendance_status=StudentAttendanceRecord.AttendanceStatus.MEDICAL),
        ),
        absent=Count(
            "id",
            filter=Q(attendance_status__in=ABSENT_STATUSES),
        ),
        excused=Count(
            "id",
            filter=Q(attendance_status=StudentAttendanceRecord.AttendanceStatus.EXCUSED),
        ),
        marked_days=Count("id"),
    )

    open_days = SchoolCalendarDay.objects.filter(
        term=term,
        day_status=SchoolCalendarDay.DayStatus.OPEN,
    ).count()

    attended_days = counts["present"] + counts["late"] + counts["medical"]

    return {
        "present": counts["present"],
        "late": counts["late"],
        "medical": counts["medical"],
        "absent": counts["absent"],
        "excused": counts["excused"],
        "attended_days": attended_days,
        "marked_days": counts["marked_days"],
        "open_days": open_days,
    }
