from .models import GradeAuditLog


def create_grade_audit_log(
    *,
    grade_result,
    assignment,
    term,
    teacher,
    field_name,
    old_value,
    new_value,
    ip_address=None,
    user_agent='',
    reason='',
):
    """
    Create a fully-snapshotted grade audit log entry.

    Snapshot fields make the log readable even if related live records later
    change labels or become unavailable for display.
    """
    student = grade_result.student
    subject = grade_result.subject
    form = assignment.form if assignment else None
    academic_year = term.year if term else None

    teacher_name = ''
    teacher_employee_id = ''
    if teacher:
        teacher_name = teacher.user.get_full_name() or teacher.user.username
        teacher_employee_id = teacher.employee_id or ''

    return GradeAuditLog.objects.create(
        grade_result=grade_result,
        assignment=assignment,
        term=term,
        teacher=teacher,
        form_snapshot=form,
        student_name_snapshot=student.user.get_full_name() or student.user.username,
        student_admission_number_snapshot=student.admission_number or '',
        subject_name_snapshot=subject.name,
        subject_code_snapshot=subject.code or '',
        teacher_name_snapshot=teacher_name,
        teacher_employee_id_snapshot=teacher_employee_id,
        form_name_snapshot=form.name if form else '',
        form_code_snapshot=form.code if form else '',
        term_name_snapshot=term.get_term_display() if term else '',
        academic_year_snapshot=academic_year.year if academic_year else '',
        field_name=field_name,
        old_value=old_value,
        new_value=new_value,
        ip_address=ip_address,
        user_agent=user_agent or '',
        reason=reason,
    )
