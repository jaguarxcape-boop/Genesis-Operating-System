from collections import defaultdict
from decimal import Decimal, ROUND_HALF_UP

from academics.models import (
    AcademicTerm,
    GradeResult,
    GradingCriteria,
    resolve_or_provision_grading_criteria,
)
from students.models import StudentEnrollment
from attendance.models import (
    SchoolCalendarDay,
    StudentAttendanceRecord,
)
from portal.grade_context import eligible_enrollments_for_assignment
from staff.models import FormAssignment, SubjectAssignment


ATTENDED_STATUSES = {
    StudentAttendanceRecord.AttendanceStatus.PRESENT,
    StudentAttendanceRecord.AttendanceStatus.LATE,
    StudentAttendanceRecord.AttendanceStatus.MEDICAL,
}
# Use canonical constant from GradeResult model. Local alias preserved for backward compatibility.
COMPLETE_GRADE_STATUSES = GradeResult.RELEASED_STATUSES
SCORE_FIELDS = ('test_1', 'test_2', 'group_work', 'project_work', 'exam_score')
COMPARISON_THRESHOLD = Decimal('5')


def _rounded(value, places=2):
    if value is None:
        return None
    quantum = Decimal('1') if places == 0 else Decimal('1').scaleb(-places)
    return float(Decimal(str(value)).quantize(quantum, rounding=ROUND_HALF_UP))


def _percentage(value, maximum):
    if value is None or not maximum:
        return None
    return _rounded((Decimal(str(value)) / Decimal(str(maximum))) * Decimal('100'), 2)


def _term_comparison(current_term):
    if not current_term or not current_term.year_id:
        return None
    previous_year = (
        current_term.year.__class__.objects.filter(
            school_id=current_term.school_id,
            starts_at__lt=current_term.year.starts_at,
        )
        .order_by('-starts_at', '-pk')
        .first()
    )
    if not previous_year:
        return None
    return AcademicTerm.objects.filter(
        school_id=current_term.school_id,
        year=previous_year,
        term=current_term.term,
    ).first()


def _change(current, previous):
    if current is None or previous is None:
        return None
    return _rounded(Decimal(str(current)) - Decimal(str(previous)), 2)


def _change_label(change):
    if change is None:
        return None
    change_decimal = Decimal(str(change))
    if change_decimal >= COMPARISON_THRESHOLD:
        return 'IMPROVING'
    if change_decimal <= -COMPARISON_THRESHOLD:
        return 'DECLINING'
    return 'STABLE'


def _active_enrollments(assignment):
    if isinstance(assignment, SubjectAssignment):
        return eligible_enrollments_for_assignment(assignment)
    if assignment.term.year.is_active:
        return StudentEnrollment.objects.filter(
            form=assignment.form,
            is_current=True,
            student__is_active=True,
            student__is_alumnus=False,
            status=StudentEnrollment.EnrollmentStatus.ACTIVE,
        )
    return StudentEnrollment.objects.filter(
        form=assignment.form,
        academic_year=assignment.term.year,
        student__is_active=True,
        student__is_alumnus=False,
        status=StudentEnrollment.EnrollmentStatus.ACTIVE,
    )


def _grade_queryset(assignment, student_ids, term=None):
    term = term or assignment.term
    query = GradeResult.objects.filter(
        school_id=assignment.school_id,
        term=term,
        student_id__in=student_ids,
    )
    if isinstance(assignment, SubjectAssignment):
        query = query.filter(subject_id=assignment.subject_id)
    else:
        query = query.filter(assignment__form_id=assignment.form_id)
    return query.select_related('student__user', 'subject')


def _subject_summary(grades, criteria):
    grouped = defaultdict(list)
    for grade in grades:
        if grade.total_score is not None and grade.entry_status in COMPLETE_GRADE_STATUSES:
            grouped[grade.subject_id].append(grade)

    summaries = []
    for subject_grades in grouped.values():
        subject = subject_grades[0].subject
        scores = [Decimal(str(grade.total_score)) for grade in subject_grades]
        average = sum(scores, Decimal('0')) / len(scores)
        summaries.append({
            'subject_id': subject.id,
            'subject': getattr(subject, 'name', str(subject)),
            'completed_students': len(scores),
            'average_percentage': _rounded(average, 2),
            'highest_percentage': _rounded(max(scores), 2),
            'lowest_percentage': _rounded(min(scores), 2),
            'pass_rate': _rounded(
                Decimal(sum(score >= Decimal(str(criteria.pass_mark)) for score in scores))
                / Decimal(len(scores)) * Decimal('100'),
                2,
            ),
        })
    return sorted(summaries, key=lambda row: row['average_percentage'], reverse=True)


def _attendance_context(assignment, enrollments, term):
    student_ids = [enrollment.student_id for enrollment in enrollments]
    expected_days = SchoolCalendarDay.objects.filter(
        school_id=assignment.school_id,
        term=term,
        day_status=SchoolCalendarDay.DayStatus.OPEN,
    ).count()
    records = StudentAttendanceRecord.objects.filter(
        school_id=assignment.school_id,
        enrollment_id__in=[enrollment.id for enrollment in enrollments],
        session__term=term,
        student_id__in=student_ids,
        is_current=True,
    )
    by_student = defaultdict(list)
    for record in records:
        by_student[record.student_id].append(record)

    summaries = []
    attended_total = 0
    for enrollment in enrollments:
        student_records = by_student.get(enrollment.student_id, [])
        attended = sum(record.attendance_status in ATTENDED_STATUSES for record in student_records)
        attended_total += attended
        summaries.append({
            'student_id': enrollment.student_id,
            'attended_days': attended,
            'expected_days': expected_days,
            'attendance_percentage': _percentage(attended, expected_days),
            'recorded_days': len(student_records),
        })

    percentages = [row['attendance_percentage'] for row in summaries if row['attendance_percentage'] is not None]
    class_average = sum(percentages, 0) / len(percentages) if percentages else None
    return {
        'expected_open_days': expected_days,
        'attended_days_total': attended_total,
        'class_average_percentage': _rounded(class_average, 2),
        'student_summaries': summaries,
    }


class GradeAnalyticsService:
    """Builds verified, read-only analytics context for an authorized assignment."""

    @classmethod
    def build_context(cls, assignment):
        if not isinstance(assignment, (SubjectAssignment, FormAssignment)):
            raise TypeError('assignment must be a SubjectAssignment or FormAssignment')

        enrollments = list(_active_enrollments(assignment))
        student_ids = [enrollment.student_id for enrollment in enrollments]
        criteria = resolve_or_provision_grading_criteria(assignment.school, assignment.term)
        criteria = criteria or GradingCriteria(
            test_1_max=15,
            test_2_max=15,
            group_work_max=15,
            project_work_max=15,
            exam_max=100,
            pass_mark=50,
        )
        grades = list(_grade_queryset(assignment, student_ids))
        complete_grades = [
            grade for grade in grades
            if grade.entry_status in COMPLETE_GRADE_STATUSES and grade.total_score is not None
        ]
        totals = [Decimal(str(grade.total_score)) for grade in complete_grades]
        cumulative_score = sum(totals, Decimal('0'))
        if isinstance(assignment, SubjectAssignment):
            expected_record_count = len(enrollments)
        else:
            expected_record_count = len(enrollments) * SubjectAssignment.objects.filter(
                school_id=assignment.school_id,
                form_id=assignment.form_id,
                term=assignment.term,
            ).count()
        expected_score = Decimal(expected_record_count) * Decimal('100')
        overall_percentage = _percentage(cumulative_score, expected_score)
        pass_mark = Decimal(str(criteria.pass_mark))
        limitations = []
        if len(complete_grades) < len(grades):
            limitations.append('Some academic records are incomplete.')
        if not grades:
            limitations.append('No academic records are available for this scope.')

        attendance = _attendance_context(assignment, enrollments, assignment.term)
        previous_term = _term_comparison(assignment.term)
        previous_percentage = None
        previous_attendance = None
        if previous_term:
            previous_grades = list(_grade_queryset(assignment, student_ids, previous_term))
            previous_complete = [
                grade for grade in previous_grades
                if grade.entry_status in COMPLETE_GRADE_STATUSES and grade.total_score is not None
            ]
            previous_totals = [Decimal(str(grade.total_score)) for grade in previous_complete]
            previous_percentage = _percentage(
                sum(previous_totals, Decimal('0')),
                Decimal(len(previous_totals)) * Decimal('100'),
            ) if previous_totals else None
            previous_attendance = _attendance_context(assignment, enrollments, previous_term)['class_average_percentage']
        else:
            limitations.append('No comparable previous term is available.')

        return {
            'scope': {
                'assignment_id': assignment.id,
                'assignment_type': 'SUBJECT' if isinstance(assignment, SubjectAssignment) else 'FORM',
                'form': str(assignment.form),
                'subject': str(assignment.subject) if isinstance(assignment, SubjectAssignment) else None,
                'term': assignment.term.term,
                'academic_year': assignment.term.year.year,
                'comparison_term': previous_term.term if previous_term else None,
            },
            'coverage': {
                'roster_count': len(enrollments),
                'academic_records_complete': len(complete_grades),
                'academic_records_incomplete': len(grades) - len(complete_grades),
                'attendance_records_complete': sum(
                    row['recorded_days'] >= attendance['expected_open_days']
                    for row in attendance['student_summaries']
                    if attendance['expected_open_days']
                ),
                'limitations': limitations,
            },
            'academic': {
                'cumulative_score': _rounded(cumulative_score, 2),
                'total_expected_score': _rounded(expected_score, 2),
                'overall_percentage': overall_percentage,
                'class_average': _rounded(
                    sum(totals, Decimal('0')) / len(totals) if totals else None,
                    2,
                ),
                'previous_class_average': previous_percentage,
                'change_from_previous': _change(overall_percentage, previous_percentage),
                'trend': _change_label(_change(overall_percentage, previous_percentage)),
                'pass_rate': _rounded(
                    Decimal(sum(total >= pass_mark for total in totals)) / Decimal(len(totals)) * Decimal('100'),
                    2,
                ) if totals else None,
                'subject_summary': _subject_summary(grades, criteria),
            },
            'attendance': {
                key: value for key, value in attendance.items() if key != 'student_summaries'
            } | {
                'previous_class_average_percentage': previous_attendance,
                'change_from_previous': _change(attendance['class_average_percentage'], previous_attendance),
                'trend': _change_label(_change(attendance['class_average_percentage'], previous_attendance)),
            },
            'grading_criteria': {
                'test_1_max': float(criteria.test_1_max),
                'test_2_max': float(criteria.test_2_max),
                'group_work_max': float(criteria.group_work_max),
                'project_work_max': float(criteria.project_work_max),
                'exam_max': float(criteria.exam_max),
                'pass_mark': float(criteria.pass_mark),
            },
            'student_details': [
                {
                    'name': enrollment.student.user.get_full_name(),
                    'academic_percentage': _percentage(
                        sum(
                            (Decimal(str(grade.total_score)) for grade in complete_grades if grade.student_id == enrollment.student_id),
                            Decimal('0'),
                        ),
                        Decimal(sum(grade.student_id == enrollment.student_id for grade in complete_grades)) * Decimal('100'),
                    ) if any(grade.student_id == enrollment.student_id for grade in complete_grades) else None,
                    'attendance_percentage': next(
                        (row['attendance_percentage'] for row in attendance['student_summaries'] if row['student_id'] == enrollment.student_id),
                        None,
                    ),
                    'components': [
                        {
                            'subject': getattr(grade.subject, 'name', str(grade.subject)),
                            'test_1': float(grade.test_1) if grade.test_1 is not None else None,
                            'test_2': float(grade.test_2) if grade.test_2 is not None else None,
                            'group_work': float(grade.group_work) if grade.group_work is not None else None,
                            'project_work': float(grade.project_work) if grade.project_work is not None else None,
                            'exam_score': float(grade.exam_score) if grade.exam_score is not None else None,
                            'total': float(grade.total_score) if grade.total_score is not None else None,
                        }
                        for grade in grades
                        if grade.student_id == enrollment.student_id
                           and grade.entry_status in COMPLETE_GRADE_STATUSES
                    ],
                }
                for enrollment in enrollments
            ],
        }
