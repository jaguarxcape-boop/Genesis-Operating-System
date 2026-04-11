from collections import Counter

from .grade_context import department_grade_filter, form_grade_filter
from .models import GradeResult, SubjectAssignmentToTeacher


CATEGORY_LABELS = {
    'assignment_form_not_in_subject_forms': 'Assignment form no longer linked to subject',
    'assignment_subject_department_mismatch': 'Assignment subject department mismatches form department',
    'assignment_teacher_department_mismatch': 'Assignment teacher department mismatches subject department',
    'grade_subject_not_in_student_form': 'Grade subject no longer linked to grade form',
    'grade_subject_department_mismatch': 'Grade subject department mismatches grade form department',
    'grade_without_valid_assignment': 'Grade row has no valid assignment for subject/form/term',
    'grade_missing_enrollment': 'Grade row is missing enrollment ownership',
    'grade_assignment_form_enrollment_form_mismatch': 'Grade assignment form mismatches enrollment form',
    'grade_term_year_enrollment_year_mismatch': 'Grade term year mismatches enrollment academic year',
}

RECORD_TYPE_LABELS = {
    'assignment': 'Assignment',
    'grade': 'Grade Row',
}


def _assignment_scope(term=None, department=None, form=None):
    queryset = (
        SubjectAssignmentToTeacher.objects.select_related(
            'teacher__user',
            'teacher__department',
            'subject__department',
            'form__department',
            'term__year',
        )
        .prefetch_related('subject__forms')
        .order_by('term_id', 'form__name', 'subject__name')
    )

    if term:
        queryset = queryset.filter(term=term)
    if form:
        queryset = queryset.filter(form=form)
    elif department:
        queryset = queryset.filter(form__department=department)

    return queryset


def _grade_scope(term=None, department=None, form=None):
    queryset = (
        GradeResult.objects.select_related(
            'student__user',
            'student__form__department',
            'student__department',
            'subject__department',
            'term__year',
            'assignment__teacher__user',
            'assignment__form__department',
            'assignment__term__year',
            'enrollment__form__department',
            'enrollment__academic_year',
        )
        .prefetch_related('subject__forms')
        .order_by('term_id', 'subject__name', 'student__user__last_name')
    )

    if term:
        queryset = queryset.filter(term=term)
    if form:
        queryset = queryset.filter(form_grade_filter(form))
    elif department:
        queryset = queryset.filter(department_grade_filter(department))

    return queryset


def _grade_form(grade):
    if grade.assignment_id and grade.assignment and grade.assignment.form_id:
        return grade.assignment.form
    if grade.enrollment_id and grade.enrollment and grade.enrollment.form_id:
        return grade.enrollment.form
    return grade.student.form


def _grade_department(grade):
    grade_form = _grade_form(grade)
    if grade_form and grade_form.department_id:
        return grade_form.department
    if grade.enrollment_id and grade.enrollment and grade.enrollment.department_id:
        return grade.enrollment.department
    return grade.subject.department


def _message_for_assignment(category, assignment):
    teacher_department = assignment.teacher.department.get_name_display() if assignment.teacher.department else 'No department'
    subject_department = assignment.subject.department.get_name_display() if assignment.subject.department else 'No department'
    form_department = assignment.form.department.get_name_display() if assignment.form.department else 'No department'

    if category == 'assignment_form_not_in_subject_forms':
        return (
            f'{assignment.subject.name} is assigned to {assignment.form.name}, '
            'but the subject is no longer linked to that form.'
        )
    if category == 'assignment_subject_department_mismatch':
        return (
            f'{assignment.subject.name} belongs to {subject_department}, '
            f'while {assignment.form.name} belongs to {form_department}.'
        )
    if category == 'assignment_teacher_department_mismatch':
        return (
            f'{assignment.teacher.user.get_full_name() or assignment.teacher.user.username} belongs to {teacher_department}, '
            f'while {assignment.subject.name} belongs to {subject_department}.'
        )
    return 'Assignment integrity issue detected.'


def _message_for_grade(category, grade):
    form = _grade_form(grade)
    form_name = form.name if form else 'No form'
    form_department = form.department.get_name_display() if form and form.department else 'No department'
    subject_department = grade.subject.department.get_name_display() if grade.subject.department else 'No department'

    if category == 'grade_subject_not_in_student_form':
        return (
            f'{grade.subject.name} has grades for {form_name}, '
            'but the subject is no longer linked to that form.'
        )
    if category == 'grade_subject_department_mismatch':
        return (
            f'{grade.subject.name} belongs to {subject_department}, '
            f'while student form {form_name} belongs to {form_department}.'
        )
    if category == 'grade_without_valid_assignment':
        return (
            f'No valid teacher assignment exists for {grade.subject.name} '
            f'in {form_name} for this term.'
        )
    if category == 'grade_missing_enrollment':
        return (
            f'{grade.subject.name} grade for {grade.student.user.get_full_name() or grade.student.user.username} '
            'is missing enrollment ownership for the term year.'
        )
    if category == 'grade_assignment_form_enrollment_form_mismatch':
        enrollment_form = grade.enrollment.form.name if grade.enrollment_id and grade.enrollment.form_id else 'No enrollment form'
        assignment_form = grade.assignment.form.name if grade.assignment_id and grade.assignment.form_id else 'No assignment form'
        return (
            f'Grade assignment uses {assignment_form}, but the attached enrollment uses {enrollment_form}.'
        )
    if category == 'grade_term_year_enrollment_year_mismatch':
        enrollment_year = grade.enrollment.academic_year.year if grade.enrollment_id and grade.enrollment.academic_year_id else 'No academic year'
        return (
            f'Grade term belongs to {grade.term.year.year if grade.term and grade.term.year_id else "No academic year"}, '
            f'but the attached enrollment belongs to {enrollment_year}.'
        )
    return 'Grade integrity issue detected.'


def _assignment_issue_categories(assignment):
    categories = []
    subject_form_ids = {form.pk for form in assignment.subject.forms.all()}

    if assignment.form_id not in subject_form_ids:
        categories.append('assignment_form_not_in_subject_forms')

    if (
        assignment.form.department_id
        and assignment.subject.department_id
        and assignment.form.department_id != assignment.subject.department_id
    ):
        categories.append('assignment_subject_department_mismatch')

    if (
        assignment.teacher.department_id
        and assignment.subject.department_id
        and assignment.teacher.department_id != assignment.subject.department_id
    ):
        categories.append('assignment_teacher_department_mismatch')

    return categories


def _grade_issue_categories(grade, valid_assignment_keys):
    categories = []
    grade_form = _grade_form(grade)

    if not grade.enrollment_id:
        categories.append('grade_missing_enrollment')

    if grade.enrollment_id and grade.term and grade.term.year_id and grade.enrollment.academic_year_id != grade.term.year_id:
        categories.append('grade_term_year_enrollment_year_mismatch')

    if grade.assignment_id and grade.enrollment_id and grade.assignment.form_id != grade.enrollment.form_id:
        categories.append('grade_assignment_form_enrollment_form_mismatch')

    if grade_form:
        subject_form_ids = {form.pk for form in grade.subject.forms.all()}
        if grade_form.pk not in subject_form_ids:
            categories.append('grade_subject_not_in_student_form')

        if (
            grade_form.department_id
            and grade.subject.department_id
            and grade_form.department_id != grade.subject.department_id
        ):
            categories.append('grade_subject_department_mismatch')

        if not grade.assignment_id:
            if (grade.subject_id, grade_form.pk, grade.term_id) not in valid_assignment_keys:
                categories.append('grade_without_valid_assignment')
        elif (grade.assignment.subject_id, grade.assignment.form_id, grade.assignment.term_id) not in valid_assignment_keys:
            categories.append('grade_without_valid_assignment')

    return categories


def _issue_payload(*, category, record_type, message, assignment=None, grade=None):
    subject = assignment.subject if assignment else grade.subject
    form = assignment.form if assignment else _grade_form(grade)
    term = assignment.term if assignment else grade.term
    teacher = assignment.teacher if assignment else (grade.assignment.teacher if grade and grade.assignment_id else None)
    student = grade.student if grade else None
    department = form.department if form else (assignment.subject.department if assignment else _grade_department(grade))

    return {
        'category': category,
        'category_label': CATEGORY_LABELS[category],
        'record_type': record_type,
        'record_type_label': RECORD_TYPE_LABELS[record_type],
        'message': message,
        'assignment': assignment,
        'grade_result': grade,
        'teacher': teacher,
        'student': student,
        'subject': subject,
        'form': form,
        'department': department,
        'term': term,
    }


def build_integrity_report(*, term=None, department=None, form=None, limit=None):
    issues = []
    category_counter = Counter()
    record_type_counter = Counter()
    affected_assignment_ids = set()
    affected_grade_ids = set()
    valid_assignment_keys = set()

    assignments = list(_assignment_scope(term=term, department=department, form=form))
    for assignment in assignments:
        categories = _assignment_issue_categories(assignment)
        if not categories:
            valid_assignment_keys.add((assignment.subject_id, assignment.form_id, assignment.term_id))
            continue

        affected_assignment_ids.add(assignment.pk)
        for category in categories:
            issues.append(
                _issue_payload(
                    category=category,
                    record_type='assignment',
                    message=_message_for_assignment(category, assignment),
                    assignment=assignment,
                )
            )
            category_counter[category] += 1
            record_type_counter['assignment'] += 1

    grades = list(_grade_scope(term=term, department=department, form=form))
    for grade in grades:
        categories = _grade_issue_categories(grade, valid_assignment_keys)
        if not categories:
            continue

        affected_grade_ids.add(grade.pk)
        for category in categories:
            issues.append(
                _issue_payload(
                    category=category,
                    record_type='grade',
                    message=_message_for_grade(category, grade),
                    grade=grade,
                )
            )
            category_counter[category] += 1
            record_type_counter['grade'] += 1

    display_issues = issues[:limit] if limit else issues

    return {
        'issues': display_issues,
        'total_issue_count': len(issues),
        'displayed_issue_count': len(display_issues),
        'limited': bool(limit and len(issues) > limit),
        'category_counts': [
            {
                'category': category,
                'label': CATEGORY_LABELS[category],
                'count': count,
            }
            for category, count in category_counter.most_common()
        ],
        'record_type_counts': {
            'assignment': record_type_counter['assignment'],
            'grade': record_type_counter['grade'],
        },
        'affected_assignment_count': len(affected_assignment_ids),
        'affected_grade_count': len(affected_grade_ids),
    }
