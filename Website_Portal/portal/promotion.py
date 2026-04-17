from collections import Counter

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from .models import AcademicYear, PromotionDecision, SchoolForm, StudentEnrollment


CONTINUING_DECISIONS = {
    PromotionDecision.Decision.PROMOTE,
    PromotionDecision.Decision.REPEAT,
}

FINAL_DECISION_STATUS = {
    PromotionDecision.Decision.PROMOTE: StudentEnrollment.EnrollmentStatus.PROMOTED,
    PromotionDecision.Decision.REPEAT: StudentEnrollment.EnrollmentStatus.REPEATED,
    PromotionDecision.Decision.COMPLETE: StudentEnrollment.EnrollmentStatus.COMPLETED,
    PromotionDecision.Decision.WITHDRAW: StudentEnrollment.EnrollmentStatus.WITHDRAWN,
    PromotionDecision.Decision.TRANSFER_OUT: StudentEnrollment.EnrollmentStatus.TRANSFERRED_OUT,
}


def default_promotion_outcome(form):
    if form.next_form_id:
        return PromotionDecision.Decision.PROMOTE, form.next_form
    return PromotionDecision.Decision.COMPLETE, None


def default_source_academic_year():
    return (
        AcademicYear.objects.filter(is_active=False, student_enrollments__isnull=False)
        .distinct()
        .order_by('-starts_at', '-year', '-pk')
        .first()
    )


def default_destination_academic_year():
    active_years = AcademicYear.objects.filter(is_active=True).order_by('-starts_at', '-year', '-pk')
    if active_years.count() != 1:
        return None
    return active_years.first()


def validate_promotion_context(source_year, destination_year):
    if source_year is None:
        raise ValidationError('No completed academic year is available for promotion.')

    if destination_year is None:
        raise ValidationError('Create and activate exactly one destination academic year before promoting students.')

    if source_year.pk == destination_year.pk:
        raise ValidationError('The source and destination academic years must be different.')

    if source_year.is_active:
        raise ValidationError('Close the source academic year before promoting students.')

    if not destination_year.is_active:
        raise ValidationError('The destination academic year must be active before promoting students.')


def _candidate_enrollments(source_year, form):
    return (
        StudentEnrollment.objects.select_related(
            'student__user',
            'form__department',
            'department',
            'academic_year',
        )
        .filter(
            academic_year=source_year,
            form=form,
            is_current=True,
        )
        .order_by('student__user__last_name', 'student__user__first_name', 'student__admission_number')
    )


def build_promotion_candidates(source_year, form, destination_year):
    validate_promotion_context(source_year, destination_year)

    enrollments = list(_candidate_enrollments(source_year, form))
    decisions = {
        decision.from_enrollment_id: decision
        for decision in PromotionDecision.objects.select_related('to_form').filter(
            from_enrollment__in=enrollments,
            to_academic_year=destination_year,
        )
    }
    target_students = set(
        StudentEnrollment.objects.filter(
            academic_year=destination_year,
            student_id__in=[enrollment.student_id for enrollment in enrollments],
        ).values_list('student_id', flat=True)
    )

    rows = []
    for enrollment in enrollments:
        saved = decisions.get(enrollment.pk)
        default_decision, default_form = default_promotion_outcome(enrollment.form)
        rows.append(
            {
                'enrollment': enrollment,
                'student': enrollment.student,
                'default_decision': default_decision,
                'default_to_form': default_form,
                'saved_decision': saved,
                'decision': saved.decision if saved else default_decision,
                'to_form': saved.to_form if saved else default_form,
                'remarks': saved.remarks if saved else '',
                'is_applied': bool(saved and saved.is_applied),
                'already_enrolled': enrollment.student_id in target_students,
            }
        )

    return rows


def validate_decision_payload(*, decision, from_form, to_form):
    if decision in CONTINUING_DECISIONS and to_form is None:
        raise ValidationError('Destination form is required for promoted or repeated students.')

    if decision == PromotionDecision.Decision.REPEAT and to_form and to_form.pk != from_form.pk:
        raise ValidationError(f'Repeating students in {from_form.name} must remain in the same form.')

    if decision in {
        PromotionDecision.Decision.COMPLETE,
        PromotionDecision.Decision.WITHDRAW,
        PromotionDecision.Decision.TRANSFER_OUT,
    } and to_form is not None:
        raise ValidationError('Non-continuing students cannot receive a destination form.')


def save_promotion_decisions(*, form, source_year, destination_year, rows, decided_by):
    validate_promotion_context(source_year, destination_year)

    enrollments = {
        enrollment.pk: enrollment
        for enrollment in _candidate_enrollments(source_year, form)
    }
    form_lookup = {
        school_form.pk: school_form
        for school_form in SchoolForm.objects.select_related('department').all()
    }

    saved_count = 0
    for row in rows:
        enrollment = enrollments.get(int(row['enrollment_id']))
        if enrollment is None:
            raise ValidationError('One or more promotion rows refer to an invalid enrollment.')

        decision_value = row['decision']
        to_form_id = row.get('to_form_id')
        to_form = form_lookup.get(int(to_form_id)) if to_form_id not in {None, '', 'None'} else None

        validate_decision_payload(decision=decision_value, from_form=enrollment.form, to_form=to_form)

        existing_decision = PromotionDecision.objects.filter(
            from_enrollment=enrollment,
            to_academic_year=destination_year,
        ).first()
        if existing_decision and existing_decision.is_applied:
            raise ValidationError(
                f'Promotion has already been applied for {enrollment.student}. Create a manual correction instead of overwriting it here.'
            )

        PromotionDecision.objects.update_or_create(
            from_enrollment=enrollment,
            to_academic_year=destination_year,
            defaults={
                'student': enrollment.student,
                'from_form': enrollment.form,
                'to_form': to_form,
                'decision': decision_value,
                'decided_by': decided_by,
                'decision_date': timezone.localdate(),
                'remarks': row.get('remarks', ''),
                'is_applied': False,
                'applied_at': None,
            },
        )
        saved_count += 1

    return saved_count


def _deactivate_student_profile(student, *, alumnus, active):
    student._skip_enrollment_sync = True
    try:
        student.is_alumnus = alumnus
        student.is_active = active
        student.form = None
        student.department = None
        student.save(update_fields=['is_alumnus', 'is_active', 'form', 'department'])
    finally:
        student._skip_enrollment_sync = False


def _reactivate_student_profile(student):
    fields = []
    student._skip_enrollment_sync = True
    try:
        if student.is_alumnus:
            student.is_alumnus = False
            fields.append('is_alumnus')
        if not student.is_active:
            student.is_active = True
            fields.append('is_active')
        if fields:
            student.save(update_fields=fields)
    finally:
        student._skip_enrollment_sync = False


def apply_promotion_decisions(*, form, source_year, destination_year, decided_by):
    validate_promotion_context(source_year, destination_year)

    decisions = list(
        PromotionDecision.objects.select_related(
            'student',
            'from_enrollment',
            'from_form',
            'to_form__department',
        ).filter(
            from_enrollment__academic_year=source_year,
            from_form=form,
            to_academic_year=destination_year,
        )
    )

    if not decisions:
        raise ValidationError(f'No promotion decisions have been saved yet for {form.name}.')

    summary = Counter()
    today = timezone.localdate()

    with transaction.atomic():
        for decision in decisions:
            if decision.is_applied:
                summary['already_applied'] += 1
                continue

            source_enrollment = StudentEnrollment.objects.select_for_update().select_related('student').get(
                pk=decision.from_enrollment_id
            )
            student = source_enrollment.student

            if StudentEnrollment.objects.filter(
                student=student,
                academic_year=destination_year,
            ).exists():
                raise ValidationError(
                    f'{student} already has an enrollment for {destination_year.year}.'
                )

            source_enrollment.status = FINAL_DECISION_STATUS[decision.decision]
            source_enrollment.is_current = False
            source_enrollment.ended_at = source_enrollment.ended_at or today
            source_enrollment.save()

            if decision.decision in CONTINUING_DECISIONS:
                _reactivate_student_profile(student)
                StudentEnrollment.objects.create(
                    student=student,
                    academic_year=destination_year,
                    form=decision.to_form,
                    department=decision.to_form.department,
                    status=StudentEnrollment.EnrollmentStatus.ACTIVE,
                    is_current=True,
                    started_at=destination_year.starts_at or today,
                )
            elif decision.decision == PromotionDecision.Decision.COMPLETE:
                _deactivate_student_profile(student, alumnus=True, active=True)
            else:
                _deactivate_student_profile(student, alumnus=False, active=False)

            decision.is_applied = True
            decision.decided_by = decided_by
            decision.applied_at = timezone.now()
            decision.save(update_fields=['is_applied', 'decided_by', 'applied_at', 'updated_at'])
            summary[decision.decision] += 1

    return dict(summary)
