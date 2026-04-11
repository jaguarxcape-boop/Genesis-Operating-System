from collections import defaultdict

from django.db.models import Count, Q
from django.utils import timezone

from .attendance import calculate_weekly_closing
from .grade_context import ensure_assignment_grade_rows
from .models import (
    ClassAttendanceSession,
    ClassTeacherRemark,
    FormAssignmentToTeacher,
    GradeResult,
    SchoolCalendarDay,
    StudentAttendanceRecord,
    StudentEnrollment,
    SubjectAssignmentToTeacher,
)


def get_active_form_tutor_assignments(teacher_profile, active_year, active_term):
    if not teacher_profile or not active_year or not active_term:
        return FormAssignmentToTeacher.objects.none()

    return (
        FormAssignmentToTeacher.objects.select_related(
            'form__department',
            'term__year',
        )
        .filter(
            teacher=teacher_profile,
            term=active_term,
            term__year=active_year,
            is_active=True,
        )
        .order_by('form__name')
    )


def _term_label(term):
    if hasattr(term, 'get_term_display'):
        return term.get_term_display()
    return term.term


def _student_name(student):
    full_name = student.user.get_full_name().strip()
    if full_name:
        return full_name
    return student.user.username


def _student_initials(name):
    parts = [part for part in name.split() if part]
    if len(parts) >= 2:
        return f'{parts[0][0]}{parts[1][0]}'.upper()
    if parts:
        return parts[0][:2].upper()
    return '--'


def _subject_name(subject):
    if hasattr(subject, 'get_name_display'):
        return subject.get_name_display()
    return subject.name


def _guardian_relationship_label(student):
    if student.guardian_relationship and hasattr(student, 'get_guardian_relationship_display'):
        return student.get_guardian_relationship_display()
    return student.guardian_relationship or 'Missing'


def _contact_status_for_student(student):
    missing_fields = []
    if not student.guardian_name:
        missing_fields.append('Guardian name')
    if not student.guardian_phone:
        missing_fields.append('Guardian phone')
    if not student.guardian_relationship:
        missing_fields.append('Guardian relationship')

    if not student.guardian_phone:
        return missing_fields, 'Critical Gap', 'danger'
    if missing_fields:
        return missing_fields, 'Incomplete', 'warning'
    return missing_fields, 'Complete', 'success'


def _subject_readiness_status(total_students, completed_rows, in_progress_rows):
    if total_students == 0:
        return 'No Students', 'secondary'
    if completed_rows == total_students:
        return 'Ready', 'success'
    if completed_rows == 0 and in_progress_rows == 0:
        return 'Not Started', 'secondary'
    return 'In Progress', 'warning'


def _student_marks_status(completed_count, in_progress_count, empty_count):
    incomplete_count = in_progress_count + empty_count

    if completed_count > 0 and incomplete_count == 0:
        return 'Complete', 'success'
    if completed_count == 0 and in_progress_count == 0 and empty_count > 0:
        return 'No Marks Yet', 'secondary'
    if completed_count == 0 and in_progress_count == 0 and empty_count == 0:
        return 'No Subjects Yet', 'secondary'
    return 'Needs Follow-up', 'warning'


def _remark_status_tone(status):
    if status == ClassTeacherRemark.EntryStatus.COMPLETE:
        return 'success'
    if status == ClassTeacherRemark.EntryStatus.DRAFT:
        return 'warning'
    return 'secondary'


def _attendance_status_metadata(status):
    metadata = {
        StudentAttendanceRecord.AttendanceStatus.PRESENT: ('/', 'Present', 'success'),
        StudentAttendanceRecord.AttendanceStatus.ABSENT: ('A', 'Absent', 'danger'),
        StudentAttendanceRecord.AttendanceStatus.LATE: ('L', 'Late', 'warning'),
        StudentAttendanceRecord.AttendanceStatus.EXCUSED: ('E', 'Excused', 'secondary'),
        '': ('-', 'Not Marked', 'light'),
        None: ('-', 'Not Marked', 'light'),
    }
    return metadata.get(status, ('-', 'Not Marked', 'light'))


def _build_today_attendance_status(form_assignment, enrollments, today=None):
    today = today or timezone.localdate()
    calendar_days = SchoolCalendarDay.objects.filter(term=form_assignment.term)
    if not calendar_days.exists():
        return {
            'label': 'Calendar not generated',
            'tone': 'secondary',
            'summary': 'Admin still needs to generate the term calendar before daily attendance can be tracked.',
            'needs_action': False,
        }

    today_day = calendar_days.filter(date=today).first()
    if today_day is None:
        return {
            'label': 'No school today',
            'tone': 'secondary',
            'summary': 'Today does not have an active class register column for this term.',
            'needs_action': False,
        }

    if today_day.day_status == SchoolCalendarDay.DayStatus.HOLIDAY:
        return {
            'label': 'Holiday today',
            'tone': 'secondary',
            'summary': today_day.label or 'Today is marked as a holiday in the school calendar.',
            'needs_action': False,
        }

    if today_day.day_status == SchoolCalendarDay.DayStatus.CLOSED:
        return {
            'label': 'School closed today',
            'tone': 'secondary',
            'summary': today_day.label or 'Today is marked as a closure day in the school calendar.',
            'needs_action': False,
        }

    student_count = len(enrollments)
    if student_count == 0:
        return {
            'label': 'No active students',
            'tone': 'secondary',
            'summary': 'This class has no active students to mark today.',
            'needs_action': False,
        }

    session = ClassAttendanceSession.objects.filter(
        form_assignment=form_assignment,
        calendar_day=today_day,
    ).first()
    marked_count = 0
    if session:
        marked_count = StudentAttendanceRecord.objects.filter(
            session=session,
            enrollment__in=enrollments,
        ).count()

    if marked_count == 0:
        return {
            'label': 'Today not yet marked',
            'tone': 'danger',
            'summary': f'No attendance has been recorded yet for {today.strftime("%a, %d %b")}.',
            'needs_action': True,
        }

    if marked_count < student_count or not session.is_submitted:
        return {
            'label': 'Today in progress',
            'tone': 'warning',
            'summary': f'{marked_count}/{student_count} student marks saved for {today.strftime("%a, %d %b")}.',
            'needs_action': True,
        }

    return {
        'label': 'Today marked',
        'tone': 'success',
        'summary': f'Attendance is complete for today: {marked_count}/{student_count} students marked.',
        'needs_action': False,
    }


def _active_enrollments_for_form_assignment(form_assignment):
    if not form_assignment.term_id or not form_assignment.term.year_id:
        return StudentEnrollment.objects.none()

    return (
        StudentEnrollment.objects.select_related(
            'student__user',
            'form',
            'department',
            'academic_year',
        )
        .filter(
            academic_year=form_assignment.term.year,
            form=form_assignment.form,
            status=StudentEnrollment.EnrollmentStatus.ACTIVE,
            student__is_active=True,
            student__is_alumnus=False,
        )
        .order_by('student__user__last_name', 'student__user__first_name', 'student__admission_number')
    )


def _subject_assignments_for_form_assignment(form_assignment):
    return (
        SubjectAssignmentToTeacher.objects.select_related('subject', 'teacher__user')
        .filter(
            form=form_assignment.form,
            term=form_assignment.term,
        )
        .order_by('subject__name', 'pk')
    )


def _build_grade_rows(form_assignment, subject_assignments, enrollments):
    student_ids = [enrollment.student_id for enrollment in enrollments]

    for subject_assignment in subject_assignments:
        ensure_assignment_grade_rows(subject_assignment)

    if not student_ids:
        return GradeResult.objects.none()

    return GradeResult.objects.filter(
        term=form_assignment.term,
        assignment__form=form_assignment.form,
        student_id__in=student_ids,
    )


def _student_grade_status_map(grade_rows):
    return {
        row['student_id']: row
        for row in grade_rows.values('student_id').annotate(
            completed_count=Count('id', filter=Q(entry_status=GradeResult.EntryStatus.COMPLETE)),
            in_progress_count=Count('id', filter=Q(entry_status=GradeResult.EntryStatus.IN_PROGRESS)),
            empty_count=Count('id', filter=Q(entry_status=GradeResult.EntryStatus.EMPTY)),
        )
    }


def _build_student_attention_data(enrollments, grade_rows):
    per_student_grade_status = _student_grade_status_map(grade_rows)

    attention_entries = []
    guardian_contact_gaps = []

    for enrollment in enrollments:
        student = enrollment.student
        missing_fields, _, _ = _contact_status_for_student(student)

        student_grade_status = per_student_grade_status.get(
            student.pk,
            {'completed_count': 0, 'in_progress_count': 0, 'empty_count': 0},
        )
        incomplete_count = student_grade_status['in_progress_count'] + student_grade_status['empty_count']

        issues = list(missing_fields)
        if (
            student_grade_status['completed_count'] > 0
            and incomplete_count >= 2
        ):
            issues.append('Multiple subject marks still incomplete')

        if missing_fields:
            guardian_contact_gaps.append(
                {
                    'student': student,
                    'student_name': _student_name(student),
                    'admission_number': student.admission_number,
                    'missing_fields': missing_fields,
                    'guardian_phone': student.guardian_phone,
                }
            )

        if issues:
            attention_entries.append(
                {
                    'student': student,
                    'student_name': _student_name(student),
                    'admission_number': student.admission_number,
                    'issues': issues,
                }
            )

    return attention_entries, guardian_contact_gaps


def _build_student_register_rows(enrollments, grade_rows):
    per_student_grade_status = _student_grade_status_map(grade_rows)
    student_rows = []

    for enrollment in enrollments:
        student = enrollment.student
        missing_fields, contact_status_label, contact_status_tone = _contact_status_for_student(student)

        student_grade_status = per_student_grade_status.get(
            student.pk,
            {'completed_count': 0, 'in_progress_count': 0, 'empty_count': 0},
        )
        completed_count = student_grade_status['completed_count']
        in_progress_count = student_grade_status['in_progress_count']
        empty_count = student_grade_status['empty_count']
        incomplete_count = in_progress_count + empty_count
        raw_mark_status_label, mark_status_tone = _student_marks_status(
            completed_count,
            in_progress_count,
            empty_count,
        )
        mark_status_label = 'On Track' if raw_mark_status_label == 'Complete' else raw_mark_status_label

        flags = list(missing_fields)
        if completed_count > 0 and incomplete_count >= 2:
            flags.append('Multiple incomplete subject marks')
        elif completed_count == 0 and empty_count > 0:
            flags.append('No completed marks yet')

        student_rows.append(
            {
                'student': student,
                'student_name': _student_name(student),
                'admission_number': student.admission_number,
                'gender': student.get_gender_display() if student.gender else 'Not recorded',
                'guardian_name': student.guardian_name,
                'guardian_phone': student.guardian_phone,
                'contact_status_label': contact_status_label,
                'contact_status_tone': contact_status_tone,
                'mark_status_label': mark_status_label,
                'mark_status_tone': mark_status_tone,
                'completed_count': completed_count,
                'in_progress_count': in_progress_count,
                'empty_count': empty_count,
                'flags': flags,
            }
        )

    return student_rows


def _build_contact_rows(enrollments):
    contact_rows = []

    for enrollment in enrollments:
        student = enrollment.student
        missing_fields, contact_status_label, contact_status_tone = _contact_status_for_student(student)
        contact_rows.append(
            {
                'student': student,
                'student_name': _student_name(student),
                'admission_number': student.admission_number,
                'guardian_name': student.guardian_name,
                'guardian_relationship': _guardian_relationship_label(student),
                'guardian_phone': student.guardian_phone,
                'guardian_email': student.guardian_email,
                'residential_address': student.residential_address,
                'gps_address': student.gps_address,
                'contact_status_label': contact_status_label,
                'contact_status_tone': contact_status_tone,
                'missing_fields': missing_fields,
            }
        )

    return contact_rows


def _build_remark_rows(form_assignment, enrollments, grade_rows):
    student_ids = [enrollment.student_id for enrollment in enrollments]
    remark_map = {
        remark.student_id: remark
        for remark in ClassTeacherRemark.objects.filter(
            term=form_assignment.term,
            student_id__in=student_ids,
        ).select_related('student__user', 'enrollment', 'form_assignment')
    }
    student_grade_status = _student_grade_status_map(grade_rows)
    remark_rows = []

    for enrollment in enrollments:
        student = enrollment.student
        grade_counts = student_grade_status.get(
            student.pk,
            {'completed_count': 0, 'in_progress_count': 0, 'empty_count': 0},
        )
        completed_count = grade_counts['completed_count']
        in_progress_count = grade_counts['in_progress_count']
        empty_count = grade_counts['empty_count']
        marks_status_label, marks_status_tone = _student_marks_status(
            completed_count,
            in_progress_count,
            empty_count,
        )

        existing_remark = remark_map.get(student.pk)
        remark_status = (
            existing_remark.status
            if existing_remark is not None
            else ClassTeacherRemark.EntryStatus.EMPTY
        )

        remark_rows.append(
            {
                'student': student,
                'enrollment': enrollment,
                'existing_remark': existing_remark,
                'student_name': _student_name(student),
                'admission_number': student.admission_number,
                'completed_count': completed_count,
                'in_progress_count': in_progress_count,
                'empty_count': empty_count,
                'marks_status_label': marks_status_label,
                'marks_status_tone': marks_status_tone,
                'conduct_rating': existing_remark.conduct_rating if existing_remark else '',
                'remark_text': existing_remark.remark if existing_remark else '',
                'remark_status': remark_status,
                'remark_status_label': (
                    existing_remark.get_status_display()
                    if existing_remark is not None
                    else ClassTeacherRemark.EntryStatus.EMPTY.label
                ),
                'remark_status_tone': _remark_status_tone(remark_status),
            }
        )

    return remark_rows


def _build_subject_readiness(form_assignment, subject_assignments, enrollments, grade_rows):
    total_students = len(enrollments)
    readiness_counts = {
        row['assignment_id']: row
        for row in grade_rows.values('assignment_id').annotate(
            completed_rows=Count('id', filter=Q(entry_status=GradeResult.EntryStatus.COMPLETE)),
            in_progress_rows=Count('id', filter=Q(entry_status=GradeResult.EntryStatus.IN_PROGRESS)),
            empty_rows=Count('id', filter=Q(entry_status=GradeResult.EntryStatus.EMPTY)),
        )
    }

    readiness_rows = []
    for subject_assignment in subject_assignments:
        counts = readiness_counts.get(
            subject_assignment.pk,
            {'completed_rows': 0, 'in_progress_rows': 0, 'empty_rows': 0},
        )
        ready_students = counts['completed_rows']
        status_label, status_tone = _subject_readiness_status(
            total_students,
            ready_students,
            counts['in_progress_rows'],
        )
        readiness_rows.append(
            {
                'assignment': subject_assignment,
                'subject_name': _subject_name(subject_assignment.subject),
                'subject_code': subject_assignment.subject.code,
                'teacher_name': subject_assignment.teacher.user.get_full_name() or subject_assignment.teacher.user.username,
                'total_students': total_students,
                'completed_rows': ready_students,
                'in_progress_rows': counts['in_progress_rows'],
                'empty_rows': counts['empty_rows'],
                'readiness_percent': round((ready_students / total_students) * 100) if total_students else 0,
                'is_ready': total_students > 0 and ready_students == total_students,
                'status_label': status_label,
                'status_tone': status_tone,
            }
        )

    return readiness_rows


def build_class_teacher_cards(teacher_profile, active_year, active_term):
    cards = []
    today = timezone.localdate()

    for form_assignment in get_active_form_tutor_assignments(teacher_profile, active_year, active_term):
        enrollments = list(_active_enrollments_for_form_assignment(form_assignment))
        subject_assignments = list(_subject_assignments_for_form_assignment(form_assignment))
        grade_rows = _build_grade_rows(form_assignment, subject_assignments, enrollments)

        grade_summary = grade_rows.aggregate(
            completed_rows=Count('id', filter=Q(entry_status=GradeResult.EntryStatus.COMPLETE)),
            in_progress_rows=Count('id', filter=Q(entry_status=GradeResult.EntryStatus.IN_PROGRESS)),
            empty_rows=Count('id', filter=Q(entry_status=GradeResult.EntryStatus.EMPTY)),
        )

        attention_entries, guardian_contact_gaps = _build_student_attention_data(enrollments, grade_rows)
        attendance_today = _build_today_attendance_status(form_assignment, enrollments, today=today)

        cards.append(
            {
                'form_assignment': form_assignment,
                'form': form_assignment.form,
                'form_name': form_assignment.form.name,
                'form_code': form_assignment.form.code,
                'department_name': (
                    form_assignment.form.department.get_name_display()
                    if form_assignment.form.department
                    else 'No department'
                ),
                'term_label': _term_label(form_assignment.term),
                'academic_year_label': form_assignment.term.year.year if form_assignment.term.year_id else '',
                'student_count': len(enrollments),
                'subject_count': len(subject_assignments),
                'completed_rows': grade_summary['completed_rows'] or 0,
                'in_progress_rows': grade_summary['in_progress_rows'] or 0,
                'empty_rows': grade_summary['empty_rows'] or 0,
                'attention_count': len(attention_entries),
                'contact_gap_count': len(guardian_contact_gaps),
                'attendance_today_label': attendance_today['label'],
                'attendance_today_tone': attendance_today['tone'],
                'attendance_today_summary': attendance_today['summary'],
                'attendance_today_needs_action': attendance_today['needs_action'],
            }
        )

    return cards


def build_class_teacher_overview(class_teacher_cards):
    return {
        'assignment_count': len(class_teacher_cards),
        'student_count': sum(card['student_count'] for card in class_teacher_cards),
        'attention_count': sum(card['attention_count'] for card in class_teacher_cards),
        'attendance_pending_count': sum(
            1 for card in class_teacher_cards if card['attendance_today_needs_action']
        ),
    }


def build_class_overview(form_assignment):
    enrollments = list(_active_enrollments_for_form_assignment(form_assignment))
    subject_assignments = list(_subject_assignments_for_form_assignment(form_assignment))
    grade_rows = _build_grade_rows(form_assignment, subject_assignments, enrollments)

    attention_entries, guardian_contact_gaps = _build_student_attention_data(enrollments, grade_rows)
    subject_readiness = _build_subject_readiness(
        form_assignment,
        subject_assignments,
        enrollments,
        grade_rows,
    )

    student_preview = []
    male_count = 0
    female_count = 0

    for enrollment in enrollments:
        student = enrollment.student
        gender = student.get_gender_display() if student.gender else 'Not recorded'
        if student.gender == student.GenderChoices.MALE:
            male_count += 1
        elif student.gender == student.GenderChoices.FEMALE:
            female_count += 1

        student_preview.append(
            {
                'student': student,
                'student_name': _student_name(student),
                'admission_number': student.admission_number,
                'gender': gender,
                'guardian_phone': student.guardian_phone,
            }
        )

    ready_subject_count = sum(1 for row in subject_readiness if row['is_ready'])

    return {
        'form_assignment': form_assignment,
        'form': form_assignment.form,
        'department_name': (
            form_assignment.form.department.get_name_display()
            if form_assignment.form.department
            else 'No department'
        ),
        'term_label': _term_label(form_assignment.term),
        'academic_year_label': form_assignment.term.year.year if form_assignment.term.year_id else '',
        'class_teacher_name': form_assignment.teacher.user.get_full_name() or form_assignment.teacher.user.username,
        'student_count': len(enrollments),
        'male_count': male_count,
        'female_count': female_count,
        'subject_count': len(subject_assignments),
        'ready_subject_count': ready_subject_count,
        'incomplete_subject_count': max(len(subject_readiness) - ready_subject_count, 0),
        'attention_count': len(attention_entries),
        'contact_gap_count': len(guardian_contact_gaps),
        'student_preview': student_preview,
        'students_needing_attention': attention_entries,
        'guardian_contact_gaps': guardian_contact_gaps,
        'subject_readiness': subject_readiness,
    }


def build_class_students_context(form_assignment):
    enrollments = list(_active_enrollments_for_form_assignment(form_assignment))
    subject_assignments = list(_subject_assignments_for_form_assignment(form_assignment))
    grade_rows = _build_grade_rows(form_assignment, subject_assignments, enrollments)
    student_rows = _build_student_register_rows(enrollments, grade_rows)

    contact_gap_count = sum(1 for row in student_rows if row['contact_status_tone'] == 'danger')
    attention_count = sum(1 for row in student_rows if row['flags'])
    students_with_mark_follow_up_count = sum(
        1 for row in student_rows if row['mark_status_label'] == 'Needs Follow-up'
    )
    students_with_no_marks_count = sum(
        1 for row in student_rows if row['mark_status_label'] == 'No Marks Yet'
    )

    return {
        'form_assignment': form_assignment,
        'form': form_assignment.form,
        'department_name': (
            form_assignment.form.department.get_name_display()
            if form_assignment.form.department
            else 'No department'
        ),
        'term_label': _term_label(form_assignment.term),
        'academic_year_label': form_assignment.term.year.year if form_assignment.term.year_id else '',
        'student_count': len(student_rows),
        'contact_gap_count': contact_gap_count,
        'attention_count': attention_count,
        'students_with_mark_follow_up_count': students_with_mark_follow_up_count,
        'students_with_no_marks_count': students_with_no_marks_count,
        'student_rows': student_rows,
    }


def build_class_contacts_context(form_assignment):
    enrollments = list(_active_enrollments_for_form_assignment(form_assignment))
    contact_rows = _build_contact_rows(enrollments)

    complete_count = sum(1 for row in contact_rows if row['contact_status_label'] == 'Complete')
    incomplete_count = sum(1 for row in contact_rows if row['contact_status_label'] == 'Incomplete')
    critical_phone_gap_count = sum(1 for row in contact_rows if row['contact_status_label'] == 'Critical Gap')

    return {
        'form_assignment': form_assignment,
        'form': form_assignment.form,
        'department_name': (
            form_assignment.form.department.get_name_display()
            if form_assignment.form.department
            else 'No department'
        ),
        'term_label': _term_label(form_assignment.term),
        'academic_year_label': form_assignment.term.year.year if form_assignment.term.year_id else '',
        'student_count': len(contact_rows),
        'complete_count': complete_count,
        'incomplete_count': incomplete_count,
        'critical_phone_gap_count': critical_phone_gap_count,
        'contact_rows': contact_rows,
        'critical_gap_rows': [row for row in contact_rows if row['contact_status_label'] == 'Critical Gap'],
    }


def build_class_marks_context(form_assignment):
    enrollments = list(_active_enrollments_for_form_assignment(form_assignment))
    subject_assignments = list(_subject_assignments_for_form_assignment(form_assignment))
    grade_rows = _build_grade_rows(form_assignment, subject_assignments, enrollments)
    subject_readiness = _build_subject_readiness(
        form_assignment,
        subject_assignments,
        enrollments,
        grade_rows,
    )

    student_grade_status = _student_grade_status_map(grade_rows)
    student_follow_up_rows = []

    for enrollment in enrollments:
        student = enrollment.student
        grade_counts = student_grade_status.get(
            student.pk,
            {'completed_count': 0, 'in_progress_count': 0, 'empty_count': 0},
        )
        completed_count = grade_counts['completed_count']
        in_progress_count = grade_counts['in_progress_count']
        empty_count = grade_counts['empty_count']
        mark_status_label, mark_status_tone = _student_marks_status(
            completed_count,
            in_progress_count,
            empty_count,
        )

        if mark_status_label == 'Complete':
            continue

        student_follow_up_rows.append(
            {
                'student': student,
                'student_name': _student_name(student),
                'admission_number': student.admission_number,
                'completed_count': completed_count,
                'in_progress_count': in_progress_count,
                'empty_count': empty_count,
                'mark_status_label': mark_status_label,
                'mark_status_tone': mark_status_tone,
            }
        )

    ready_subject_count = sum(1 for row in subject_readiness if row['status_label'] == 'Ready')
    incomplete_subject_count = sum(
        1 for row in subject_readiness if row['status_label'] in {'In Progress', 'Not Started'}
    )
    not_started_subject_count = sum(1 for row in subject_readiness if row['status_label'] == 'Not Started')

    total_expected_rows = len(subject_assignments) * len(enrollments)
    completed_rows = sum(row['completed_rows'] for row in subject_readiness)

    return {
        'form_assignment': form_assignment,
        'form': form_assignment.form,
        'department_name': (
            form_assignment.form.department.get_name_display()
            if form_assignment.form.department
            else 'No department'
        ),
        'term_label': _term_label(form_assignment.term),
        'academic_year_label': form_assignment.term.year.year if form_assignment.term.year_id else '',
        'student_count': len(enrollments),
        'subject_count': len(subject_assignments),
        'ready_subject_count': ready_subject_count,
        'incomplete_subject_count': incomplete_subject_count,
        'not_started_subject_count': not_started_subject_count,
        'students_needing_follow_up_count': len(student_follow_up_rows),
        'total_expected_rows': total_expected_rows,
        'completed_rows': completed_rows,
        'subject_readiness': subject_readiness,
        'student_follow_up_rows': student_follow_up_rows,
    }


def build_class_remarks_context(form_assignment):
    enrollments = list(_active_enrollments_for_form_assignment(form_assignment))
    subject_assignments = list(_subject_assignments_for_form_assignment(form_assignment))
    grade_rows = _build_grade_rows(form_assignment, subject_assignments, enrollments)
    remark_rows = _build_remark_rows(form_assignment, enrollments, grade_rows)

    complete_count = sum(1 for row in remark_rows if row['remark_status'] == ClassTeacherRemark.EntryStatus.COMPLETE)
    draft_count = sum(1 for row in remark_rows if row['remark_status'] == ClassTeacherRemark.EntryStatus.DRAFT)
    empty_count = sum(1 for row in remark_rows if row['remark_status'] == ClassTeacherRemark.EntryStatus.EMPTY)
    missing_conduct_count = sum(1 for row in remark_rows if not row['conduct_rating'])

    return {
        'form_assignment': form_assignment,
        'form': form_assignment.form,
        'department_name': (
            form_assignment.form.department.get_name_display()
            if form_assignment.form.department
            else 'No department'
        ),
        'term_label': _term_label(form_assignment.term),
        'academic_year_label': form_assignment.term.year.year if form_assignment.term.year_id else '',
        'student_count': len(remark_rows),
        'complete_count': complete_count,
        'draft_count': draft_count,
        'empty_count': empty_count,
        'missing_conduct_count': missing_conduct_count,
        'remark_rows': remark_rows,
    }


def build_class_attendance_context(form_assignment, today=None):
    from .attendance import compute_attendance_stats
    
    today = today or timezone.localdate()
    enrollments = list(_active_enrollments_for_form_assignment(form_assignment))
    calendar_days = list(
        SchoolCalendarDay.objects.filter(term=form_assignment.term).order_by('date')
    )
    student_ids = [enrollment.student_id for enrollment in enrollments]

    # NEW: Compute operational intelligence
    attendance_stats = compute_attendance_stats(form_assignment)
    
    sessions = {
        session.calendar_day_id: session
        for session in ClassAttendanceSession.objects.filter(
            form_assignment=form_assignment,
            calendar_day__in=calendar_days,
        ).select_related('calendar_day')
    }
    record_map = {
        (record.student_id, record.session.calendar_day_id): record
        for record in StudentAttendanceRecord.objects.filter(
            session__form_assignment=form_assignment,
            session__calendar_day__in=calendar_days,
            student_id__in=student_ids,
        ).select_related('session__calendar_day')
    }

    grouped_days = defaultdict(list)
    for calendar_day in calendar_days:
        session = sessions.get(calendar_day.pk)
        grouped_days[calendar_day.week_number].append(
            {
                'calendar_day': calendar_day,
                'id': calendar_day.pk,
                'date': calendar_day.date,
                'weekday_code': calendar_day.date.strftime('%a')[0],
                'day_number': calendar_day.date.day,
                'day_status': calendar_day.day_status,
                'day_status_label': calendar_day.get_day_status_display(),
                'label': calendar_day.label,
                'is_open': calendar_day.day_status == SchoolCalendarDay.DayStatus.OPEN,
                'is_holiday': calendar_day.day_status == SchoolCalendarDay.DayStatus.HOLIDAY,
                'is_closed': calendar_day.day_status == SchoolCalendarDay.DayStatus.CLOSED,
                'is_editable': (
                    calendar_day.day_status == SchoolCalendarDay.DayStatus.OPEN
                    and calendar_day.date <= today
                    and not form_assignment.term.is_locked
                ),
                'is_future': calendar_day.date > today,
                'session_exists': session is not None,
                'is_submitted': session.is_submitted if session else False,
            }
        )

    weeks = []
    for week_number in sorted(grouped_days.keys()):
        day_entries = grouped_days[week_number]
        elapsed_active_days = sum(
            1
            for day in day_entries
            if day['is_open'] and day['date'] <= today
        )
        editable_day_count = sum(1 for day in day_entries if day['is_editable'])
        week_start = day_entries[0]['date']
        week_end = day_entries[-1]['date']
        weeks.append(
            {
                'week_number': week_number,
                'label': f'Week {week_number}',
                'range_label': f'{week_start.day} {week_start.strftime("%b")} - {week_end.day} {week_end.strftime("%b")}',
                'days': day_entries,
                'elapsed_active_days': elapsed_active_days,
                'editable_day_count': editable_day_count,
                'total_columns': len(day_entries) + 1,
            }
        )

    week_summary_map = {
        week['week_number']: {
            'present_count': 0,
            'absent_count': 0,
            'late_count': 0,
            'excused_count': 0,
            'attended_count': 0,
            'attendance_rate': None,
            'attendance_rate_label': '--',
            'total_expected_marks': week['elapsed_active_days'] * len(enrollments),
        }
        for week in weeks
    }

    student_rows = []
    # NEW: Track daily stats split by gender
    daily_stats = defaultdict(lambda: {'boys': 0, 'girls': 0, 'total': 0})
    
    for enrollment in enrollments:
        student = enrollment.student
        student_name = _student_name(student)
        weekly_rows = []
        present_total = 0
        absent_total = 0
        late_total = 0
        excused_total = 0

        for week in weeks:
            day_cells = []
            weekly_records = []
            summary = week_summary_map[week['week_number']]

            for day in week['days']:
                record = record_map.get((student.pk, day['id']))
                status = record.attendance_status if record else ''
                status_code, status_label, status_tone = _attendance_status_metadata(status)

                if status == StudentAttendanceRecord.AttendanceStatus.PRESENT:
                    present_total += 1
                    # NEW: Update daily gender stats
                    d_stat = daily_stats[day['id']]
                    if student.gender == 'MALE':
                        d_stat['boys'] += 1
                    elif student.gender == 'FEMALE':
                        d_stat['girls'] += 1
                    d_stat['total'] += 1
                elif status == StudentAttendanceRecord.AttendanceStatus.ABSENT:
                    absent_total += 1
                elif status == StudentAttendanceRecord.AttendanceStatus.LATE:
                    late_total += 1
                elif status == StudentAttendanceRecord.AttendanceStatus.EXCUSED:
                    excused_total += 1

                if day['is_open'] and day['date'] <= today:
                    if status == StudentAttendanceRecord.AttendanceStatus.PRESENT:
                        summary['present_count'] += 1
                    elif status == StudentAttendanceRecord.AttendanceStatus.ABSENT:
                        summary['absent_count'] += 1
                    elif status == StudentAttendanceRecord.AttendanceStatus.LATE:
                        summary['late_count'] += 1
                    elif status == StudentAttendanceRecord.AttendanceStatus.EXCUSED:
                        summary['excused_count'] += 1

                if day['is_open'] and day['date'] <= today and record:
                    weekly_records.append(record)

                day_cells.append(
                    {
                        'calendar_day': day['calendar_day'],
                        'input_name': f'attendance-{enrollment.pk}-{day["id"]}',
                        'status': status,
                        'status_code': status_code,
                        'status_label': status_label,
                        'status_tone': status_tone,
                        'is_editable': day['is_editable'],
                        'is_open': day['is_open'],
                        'is_holiday': day['is_holiday'],
                        'is_closed': day['is_closed'],
                        'is_future': day['is_future'],
                    }
                )

            weekly_rows.append(
                {
                    'week_number': week['week_number'],
                    'day_cells': day_cells,
                    'closing_value': calculate_weekly_closing(
                        weekly_records,
                        week['elapsed_active_days'],
                    ),
                }
            )

        student_rows.append(
            {
                'student': student,
                'enrollment': enrollment,
                'student_name': student_name,
                'student_initials': _student_initials(student_name),
                'admission_number': student.admission_number,
                'gender': student.gender,
                'gender_short': student.gender[0] if student.gender else '-',
                'weekly_rows': weekly_rows,
                'present_total': present_total,
                'absent_total': absent_total,
                'late_total': late_total,
                'excused_total': excused_total,
            }
        )

    editable_days = [
        day['calendar_day']
        for week in weeks
        for day in week['days']
        if day['is_editable']
    ]

    for week in weeks:
        summary = week_summary_map[week['week_number']]
        summary['attended_count'] = summary['present_count'] + summary['late_count']
        if summary['total_expected_marks'] > 0:
            summary['attendance_rate'] = round(
                (summary['attended_count'] / summary['total_expected_marks']) * 100
            )
            summary['attendance_rate_label'] = f'{summary["attendance_rate"]}%'
        week['summary'] = summary

    selected_week_number = None
    for week in weeks:
        if any(day['date'] == today for day in week['days']):
            selected_week_number = week['week_number']
            break
    if selected_week_number is None:
        editable_week = next((week for week in weeks if week['editable_day_count']), None)
        if editable_week:
            selected_week_number = editable_week['week_number']
    if selected_week_number is None:
        elapsed_weeks = [week for week in weeks if week['elapsed_active_days']]
        if elapsed_weeks:
            selected_week_number = elapsed_weeks[-1]['week_number']
    if selected_week_number is None and weeks:
        selected_week_number = weeks[0]['week_number']

    week_panels = []
    for week in weeks:
        week_panel_rows = []
        for row in student_rows:
            week_row = next(
                (
                    weekly_row
                    for weekly_row in row['weekly_rows']
                    if weekly_row['week_number'] == week['week_number']
                ),
                None,
            )
            week_panel_rows.append(
                {
                    'student': row['student'],
                    'enrollment': row['enrollment'],
                    'student_name': row['student_name'],
                    'student_initials': row['student_initials'],
                    'admission_number': row['admission_number'],
                    'day_cells': week_row['day_cells'] if week_row else [],
                    'closing_value': week_row['closing_value'] if week_row else '-',
                }
            )

        week_panels.append(
            {
                **week,
                'student_rows': week_panel_rows,
                'is_selected': week['week_number'] == selected_week_number,
                # NEW: Attach daily stats to the panel's copy of days
                'stats_days': [
                    {**d, 'stats': daily_stats[d['id']]}
                    for d in week['days']
                ]
            }
        )

    # NEW: Class enrollment stats
    class_enrollment = {
        'boys': sum(1 for e in enrollments if e.student.gender == 'MALE'),
        'girls': sum(1 for e in enrollments if e.student.gender == 'FEMALE'),
        'total': len(enrollments),
    }

    return {
        'form_assignment': form_assignment,
        'form': form_assignment.form,
        'department_name': (
            form_assignment.form.department.get_name_display()
            if form_assignment.form.department
            else 'No department'
        ),
        'term_label': _term_label(form_assignment.term),
        'academic_year_label': form_assignment.term.year.year if form_assignment.term.year_id else '',
        'student_count': len(student_rows),
        'week_count': len(weeks),
        'open_days_count': sum(
            1 for day in calendar_days if day.day_status == SchoolCalendarDay.DayStatus.OPEN
        ),
        'elapsed_open_days_count': sum(
            1
            for day in calendar_days
            if day.day_status == SchoolCalendarDay.DayStatus.OPEN and day.date <= today
        ),
        'exception_days_count': sum(
            1 for day in calendar_days if day.day_status != SchoolCalendarDay.DayStatus.OPEN
        ),
        'weeks': weeks,
        'week_panels': week_panels,
        'selected_week_number': selected_week_number,
        'student_rows': student_rows,
        'calendar_generated': bool(calendar_days),
        'editable_day_count': len(editable_days),
        'today': today,
        'attendance_choices': [
            {'value': '', 'code': '-', 'label': 'Not Marked'},
            {'value': StudentAttendanceRecord.AttendanceStatus.PRESENT, 'code': '/', 'label': 'Present'},
            {'value': StudentAttendanceRecord.AttendanceStatus.ABSENT, 'code': 'A', 'label': 'Absent'},
            {'value': StudentAttendanceRecord.AttendanceStatus.LATE, 'code': 'L', 'label': 'Late'},
            {'value': StudentAttendanceRecord.AttendanceStatus.EXCUSED, 'code': 'E', 'label': 'Excused'},
        ],
        # NEW: Pass through stats
        'term_summary': attendance_stats['term_summary'],
        'student_summaries': attendance_stats['student_summaries'],
        'weekly_trends': attendance_stats['weekly_trends'],
        'class_enrollment': class_enrollment,
    }
