from django.db.models import Q

from .models import GradeResult, StudentEnrollment, SubjectAssignmentToTeacher


def resolve_enrollment_for_grade(student, term):
    if not term or not getattr(term, "year_id", None):
        return None

    return (
        StudentEnrollment.objects.select_related(
            "student__user", "form", "department", "academic_year"
        )
        .filter(student=student, academic_year=term.year)
        .order_by("-is_current", "-updated_at", "-pk")
        .first()
    )


def eligible_enrollments_for_assignment(assignment):
    if not assignment.term_id or not assignment.term.year_id:
        return StudentEnrollment.objects.none()

    if assignment.term.year.is_active:
        queryset = StudentEnrollment.objects.filter(
            form=assignment.form,
            is_current=True,
            student__is_active=True,
            student__is_alumnus=False,
            status=StudentEnrollment.EnrollmentStatus.ACTIVE,
        )
    else:
        queryset = StudentEnrollment.objects.filter(
            academic_year=assignment.term.year,
            form=assignment.form,
            student__is_active=True,
            student__is_alumnus=False,
            status=StudentEnrollment.EnrollmentStatus.ACTIVE,
        )

    queryset = queryset.select_related(
        "student", "student__user", "form", "department", "academic_year"
    ).order_by(
        "student__user__last_name",
        "student__user__first_name",
        "student__admission_number",
    )

    if not assignment.subject.is_core or assignment.subject.is_elective:
        queryset = queryset.filter(
            student__elective_subjects=assignment.subject
        ).distinct()

    return queryset


def get_assignment_students(assignment):
    return [
        enrollment.student
        for enrollment in eligible_enrollments_for_assignment(assignment)
    ]


def sync_grade_context(grade_result, *, assignment=None, enrollment=None):
    updated_fields = []

    if assignment and grade_result.assignment_id is None:
        grade_result.assignment = assignment
        updated_fields.append("assignment")

    if enrollment and grade_result.enrollment_id is None:
        grade_result.enrollment = enrollment
        updated_fields.append("enrollment")

    return updated_fields


def get_or_create_grade_for_assignment_enrollment(assignment, enrollment):
    # IMPORTANT: Seed scripts / background jobs may not have tenant_context set,
    # so GradeResult.full_clean() would fail if `school` is not provided.
    # TenantAwareModel normally injects `school_id` during save(), but that
    # depends on request-scoped tenant_context. Here we always set it from
    # assignment/enrollment to make the operation deterministic.
    defaults = {
        "assignment": assignment,
        "enrollment": enrollment,
        "school": getattr(assignment, "school", None)
        or getattr(enrollment.student, "school", None),
    }
    grade_result, created = GradeResult.objects.get_or_create(
        student=enrollment.student,
        subject=assignment.subject,
        term=assignment.term,
        defaults=defaults,
    )

    updated_fields = sync_grade_context(
        grade_result,
        assignment=assignment,
        enrollment=enrollment,
    )

    if updated_fields and not created:
        grade_result.save(update_fields=updated_fields)

    return grade_result, created


def ensure_assignment_grade_rows(assignment):
    grade_rows = []
    for enrollment in eligible_enrollments_for_assignment(assignment):
        grade_result, _ = get_or_create_grade_for_assignment_enrollment(
            assignment, enrollment
        )
        grade_rows.append(grade_result)
    return grade_rows


def ensure_student_grade_rows_for_term(student_profile, term, *, subject_ids=None):
    enrollment = resolve_enrollment_for_grade(student_profile, term)
    if enrollment is None:
        return []

    assignments = (
        SubjectAssignmentToTeacher.objects.select_related(
            "subject", "form", "term__year"
        )
        .filter(form=enrollment.form, term=term)
        .order_by("subject__name", "pk")
    )

    if subject_ids:
        assignments = assignments.filter(subject_id__in=subject_ids)

    grade_rows = []
    elective_subject_ids = set(
        student_profile.elective_subjects.values_list("id", flat=True)
    )

    for assignment in assignments:
        if (
            (not assignment.subject.is_core or assignment.subject.is_elective)
            and assignment.subject_id not in elective_subject_ids
        ):
            continue

        grade_result, _ = get_or_create_grade_for_assignment_enrollment(
            assignment, enrollment
        )
        grade_rows.append(grade_result)

    return grade_rows


def form_grade_filter(form):
    return (
        Q(assignment__form=form)
        | Q(assignment__isnull=True, enrollment__form=form)
        | Q(assignment__isnull=True, enrollment__isnull=True, student__form=form)
    )


def department_grade_filter(department):
    return (
        Q(assignment__form__department=department)
        | Q(assignment__isnull=True, enrollment__department=department)
        | Q(
            assignment__isnull=True,
            enrollment__isnull=True,
            student__form__department=department,
        )
    )
