from datetime import timedelta
from decimal import Decimal
from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Count, Q, Sum
from .models import (
    ClassAttendanceSession,
    SchoolCalendarDay,
    StudentAttendanceRecord,
    StudentEnrollment,
    StudentProfile,
    FormAssignmentToTeacher,
)

ATTENDED_STATUSES = {
    StudentAttendanceRecord.AttendanceStatus.PRESENT,
    StudentAttendanceRecord.AttendanceStatus.LATE,
}


def calculate_weekly_closing(attendance_records, active_school_days):
    """
    Render the Ghana-style weekly closing value as N/x.

    Holidays and closure days should already be excluded from active_school_days.
    If the week has no active school days, return '-' instead of 0/0.
    """
    if active_school_days <= 0:
        return '-'

    attended_days = sum(
        1
        for record in attendance_records
        if getattr(record, 'attendance_status', record) in ATTENDED_STATUSES
    )
    return f'{attended_days}/{active_school_days}'


def compute_attendance_stats(form_assignment):
    """
    Compute operational intelligence for class attendance register:
    
    - term_summary: active_days, class_avg_pct, low_performers
    - student_summaries: list of {'student':, 'attended':, 'active':, 'pct':}
    - weekly_trends: list of {'week_num':, 'avg_pct':, 'trend': ('up'|'down'|'stable')}
    
    Returns dict ready for template context.
    """
    term = form_assignment.term
    enrollments = StudentEnrollment.objects.filter(
        form=form_assignment.form,
        academic_year=term.year,
        is_current=True,
    ).select_related('student')
    enrollment_count = enrollments.count()
    
    # 1. Term totals: active school days
    active_days = SchoolCalendarDay.objects.filter(
        term=term,
        day_status=SchoolCalendarDay.DayStatus.OPEN,
    ).count()
    
    # 2. Per-student summaries
    student_summaries = []
    total_attended = 0
    
    for enrollment in enrollments:
        attended_count = StudentAttendanceRecord.objects.filter(
            enrollment=enrollment,
            attendance_status__in=ATTENDED_STATUSES,
        ).aggregate(attended=Count('id'))['attended'] or 0
        
        pct = (attended_count / active_days * 100) if active_days else 0
        total_attended += attended_count
        
        student_summaries.append({
            'student': enrollment.student,
            'enrollment': enrollment,
            'attended': attended_count,
            'active': active_days,
            'pct': round(pct, 1),
            'status': 'low' if pct < 80 else 'medium' if pct < 95 else 'high',
        })
    
    if enrollment_count and active_days:
        class_avg_pct = round((total_attended / enrollment_count / active_days * 100), 1)
    else:
        class_avg_pct = 0
    
    # 3. Low performers (<80%)
    low_performers = [s for s in student_summaries if s['pct'] < 80]
    
    # 4. Weekly trends (simplified: last 3 weeks vs prior)
    weekly_trends = []
    weeks = SchoolCalendarDay.objects.filter(
        term=term,
        day_status=SchoolCalendarDay.DayStatus.OPEN,
    ).values('week_number').distinct().order_by('week_number')[:4]  # Last 4 weeks
    
    prior_avg = None
    for week in reversed(weeks):  # Newest first
        week_sessions = ClassAttendanceSession.objects.filter(
            form_assignment=form_assignment,
            calendar_day__week_number=week['week_number'],
        )
        if not week_sessions.exists():
            continue
            
        week_attended = StudentAttendanceRecord.objects.filter(
            session__in=week_sessions,
            attendance_status__in=ATTENDED_STATUSES,
        ).count()
        week_active_days = SchoolCalendarDay.objects.filter(
            term=term,
            week_number=week['week_number'],
            day_status=SchoolCalendarDay.DayStatus.OPEN,
        ).count() * enrollment_count
        week_pct = round((week_attended / week_active_days * 100), 1) if week_active_days else 0
        
        trend = None
        if prior_avg is not None:
            if week_pct > prior_avg + 2: trend = 'up'
            elif week_pct < prior_avg - 2: trend = 'down'
            else: trend = 'stable'
        
        weekly_trends.append({
            'week_num': week['week_number'],
            'avg_pct': week_pct,
            'trend': trend,
        })
        prior_avg = week_pct
    
    return {
        'term_summary': {
            'active_days': active_days,
            'class_avg_pct': class_avg_pct,
            'avg_status': 'low' if class_avg_pct < 80 else 'medium' if class_avg_pct < 95 else 'high',
            'low_performers_count': len(low_performers),
        },
        'student_summaries': student_summaries,
        'weekly_trends': weekly_trends,
    }


@transaction.atomic
def generate_open_calendar_days(term):
    """
    Generate Monday-Friday calendar rows for a term.

    Existing holiday/closure rows are preserved so admins can safely rerun the
    generator after adjusting term dates or week numbering.
    """
    if not term.starts_on or not term.ends_on:
        raise ValidationError('Set both term start and end dates before generating calendar days.')

    if term.starts_on > term.ends_on:
        raise ValidationError('Term end date must be on or after the start date.')

    created_count = 0
    updated_count = 0
    preserved_exception_count = 0
    current_date = term.starts_on

    while current_date <= term.ends_on:
        if current_date.weekday() <= 4:
            calendar_day, created = SchoolCalendarDay.objects.get_or_create(
                term=term,
                date=current_date,
                defaults={
                    'day_status': SchoolCalendarDay.DayStatus.OPEN,
                },
            )
            if created:
                created_count += 1
            else:
                expected_week_number = calendar_day._expected_week_number()
                if expected_week_number is not None and calendar_day.week_number != expected_week_number:
                    calendar_day.week_number = expected_week_number
                    calendar_day.save(update_fields=['week_number'])
                    updated_count += 1

                if calendar_day.day_status != SchoolCalendarDay.DayStatus.OPEN:
                    preserved_exception_count += 1

        current_date += timedelta(days=1)

    open_days_count = SchoolCalendarDay.objects.filter(
        term=term,
        day_status=SchoolCalendarDay.DayStatus.OPEN,
    ).count()

    return {
        'created_count': created_count,
        'updated_count': updated_count,
        'preserved_exception_count': preserved_exception_count,
        'open_days_count': open_days_count,
    }


@transaction.atomic
def bulk_mark_present(form_assignment, teacher_profile, student_ids, calendar_day_ids):
    """
    Bulk mark attendance as PRESENT for selected students/days.
    
    Used for field trips, corrections, whole-class activities.
    Creates audit trail via ClassAttendanceSession.marked_by.
    
    Returns: {'marked_count': int, 'day_count': int}
    """
    from .models import (
        StudentAttendanceRecord, ClassAttendanceSession,
        SchoolCalendarDay
    )
    
    students = StudentProfile.objects.filter(id__in=student_ids)
    days = SchoolCalendarDay.objects.filter(
        id__in=calendar_day_ids,
        term=form_assignment.term,
        day_status=SchoolCalendarDay.DayStatus.OPEN,
    )
    
    if not students.exists() or not days.exists():
        raise ValidationError('No valid students or open school days selected.')
    
    enrollments = StudentEnrollment.objects.filter(
        student__in=students,
        form=form_assignment.form,
        academic_year=form_assignment.term.year,
        is_current=True,
    )
    
    marked_count = 0
    enrollment_map = {e.student_id: e for e in enrollments}
    
    for day in days:
        session, created = ClassAttendanceSession.objects.get_or_create(
            form_assignment=form_assignment,
            calendar_day=day,
            defaults={
                'marked_by': teacher_profile,
                'term': form_assignment.term,
                'school': getattr(form_assignment, 'school', None),
            },
        )
        if created:
            session.marked_by = teacher_profile
            session.save()
        
        existing_records = StudentAttendanceRecord.objects.filter(
            session=session,
            student__in=students,
        )
        existing_student_ids = set(existing_records.values_list('student_id', flat=True))
        
        # Only update non-present records
        to_update = existing_records.exclude(
            attendance_status=StudentAttendanceRecord.AttendanceStatus.PRESENT
        )
        updated = to_update.update(
            attendance_status=StudentAttendanceRecord.AttendanceStatus.PRESENT,
        )
        marked_count += updated
        
        # Create missing records
        missing_student_ids = set(student_ids) - existing_student_ids
        records_to_create = []
        for sid in missing_student_ids:
            enr = enrollment_map.get(sid)
            if not enr:
                continue
            records_to_create.append(
                StudentAttendanceRecord(
                    school=getattr(form_assignment, 'school', None),
                    session=session,
                    student_id=sid,
                    enrollment=enr,
                    attendance_status=StudentAttendanceRecord.AttendanceStatus.PRESENT,
                    marked_by=teacher_profile,
                    is_current=True,
                    version=1,
                )
            )
            
        if records_to_create:
            StudentAttendanceRecord.objects.bulk_create(records_to_create)
            marked_count += len(records_to_create)
            
        # Ensure session is marked as submitted if all active students have records
        all_active_enrollments = StudentEnrollment.objects.filter(
            form=form_assignment.form,
            academic_year=form_assignment.term.year,
            is_current=True,
            status="ACTIVE",
        ).values_list("student_id", flat=True)
        
        current_student_record_count = StudentAttendanceRecord.objects.filter(
            session=session,
            student_id__in=all_active_enrollments,
            is_current=True
        ).count()
        
        session.is_submitted = (current_student_record_count >= len(all_active_enrollments))
        session.save()
    
    return {
        'marked_count': marked_count,
        'day_count': days.count(),
        'students_count': students.count(),
    }


@transaction.atomic
def save_class_attendance_register(form_assignment, teacher_profile, enrollments, editable_days, posted_values, audit_context=None):
    """
    Persist the class-teacher attendance grid for the currently editable open days.

    `posted_values` should map `(enrollment_id, calendar_day_id)` to one of the
    StudentAttendanceRecord.AttendanceStatus values or an empty string.
    """
    valid_statuses = StudentAttendanceRecord.AttendanceStatus.values
    enrollment_map = {enrollment.pk: enrollment for enrollment in enrollments}
    editable_day_map = {calendar_day.pk: calendar_day for calendar_day in editable_days}
    current_student_ids = {enrollment.student_id for enrollment in enrollments}
    expected_student_count = len(enrollments)

    for (_, _), status in posted_values.items():
        if status and status not in valid_statuses:
            raise ValidationError('One or more attendance values are invalid.')

    sessions = {
        session.calendar_day_id: session
        for session in ClassAttendanceSession.objects.filter(
            form_assignment=form_assignment,
            calendar_day_id__in=editable_day_map.keys(),
        )
    }

    for calendar_day_id, calendar_day in editable_day_map.items():
        session = sessions.get(calendar_day_id)
        non_blank_entries = []

        for enrollment_id, enrollment in enrollment_map.items():
            status = (posted_values.get((enrollment_id, calendar_day_id)) or '').strip()
            if status:
                non_blank_entries.append((enrollment, status))

        if non_blank_entries:
            if session is None:
                session = ClassAttendanceSession.objects.create(
                    form_assignment=form_assignment,
                    term=form_assignment.term,
                    school=getattr(form_assignment, 'school', None),
                    calendar_day=calendar_day,
                    marked_by=teacher_profile,
                )
                sessions[calendar_day_id] = session
            else:
                session.marked_by = teacher_profile

            submitted_student_ids = []
            for enrollment, status in non_blank_entries:
                # Bug 3.1: Append-only logic. We never update existing rows.
                # We check if the current active mark is different before inserting a new one.
                latest_record = StudentAttendanceRecord.objects.filter(
                    session=session, 
                    student=enrollment.student,
                    is_current=True
                ).first()

                if not latest_record or latest_record.attendance_status != status:
                    new_record = StudentAttendanceRecord.objects.create(
                        school=getattr(form_assignment, 'school', None),
                        session=session,
                        student=enrollment.student,
                        enrollment=enrollment,
                        attendance_status=status,
                        marked_by=teacher_profile,
                        is_current=True,
                        version=(latest_record.version + 1) if latest_record else 1
                    )

                    if audit_context:
                        from .models import AttendanceAuditLog
                        AttendanceAuditLog.objects.create(
                            school=getattr(form_assignment, 'school', None),
                            attendance_record=new_record,
                            old_status=latest_record.attendance_status if latest_record else None,
                            new_status=status,
                            changed_by=teacher_profile.user,
                            ip_address=audit_context.get('ip_address'),
                            user_agent=audit_context.get('user_agent')
                        )

                submitted_student_ids.append(enrollment.student_id)

            # Bug 3.2: Soft-deprecate rather than hard delete students removed from roster
            StudentAttendanceRecord.objects.filter(
                session=session,
                student_id__in=current_student_ids,
                is_current=True
            ).exclude(
                student_id__in=submitted_student_ids,
            ).update(is_current=False)

            current_student_record_count = StudentAttendanceRecord.objects.filter(
                session=session,
                student_id__in=current_student_ids,
            ).count()
            session.is_submitted = current_student_record_count == expected_student_count
            session.save()
            continue

        if session is None:
            continue

        StudentAttendanceRecord.objects.filter(
            session=session,
            student_id__in=current_student_ids,
        ).delete()

        if StudentAttendanceRecord.objects.filter(session=session).exists():
            session.marked_by = teacher_profile
            session.is_submitted = False
            session.save()
        else:
            session.delete()
