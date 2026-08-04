from django.core.cache import cache
from django.db.models.signals import m2m_changed, post_save, pre_save
from django.dispatch import receiver
from django.utils import timezone

from .models import (
    AcademicTerm,
    AcademicYear,
    Department,
    GradeResult,
    SchoolForm,
    StudentEnrollment,
    StudentProfile,
    Subject,
    SubjectAssignment,
    StaffProfile,
    AdminProfile,
    User,
)


def _active_academic_year():
    active_years = AcademicYear.objects.filter(is_active=True)
    if active_years.count() != 1:
        return None
    return active_years.first()


def _enrollment_status_for_student(student_profile):
    if student_profile.is_alumnus:
        return StudentEnrollment.EnrollmentStatus.COMPLETED, False
    if not student_profile.is_active:
        return StudentEnrollment.EnrollmentStatus.WITHDRAWN, False
    return StudentEnrollment.EnrollmentStatus.ACTIVE, True


@receiver(post_save, sender=User)
def create_user_profile(sender, instance, created, **kwargs):
    """
    Automatically creates the appropriate profile when a User is created.
    """
    if created:
        if getattr(instance, '_skip_profile_create', False):
            return
            
        if instance.role == User.Role.STUDENT:
            StudentProfile.objects.create(user=instance, school=instance.school)
        elif instance.role == User.Role.STAFF:
            StaffProfile.objects.create(user=instance, school=instance.school)
        elif instance.role == User.Role.ADMIN:
            AdminProfile.objects.create(user=instance, school=instance.school)


@receiver(post_save, sender=User)
def save_user_profile(sender, instance, **kwargs):
    """
    Ensures the profile is saved when the User is saved.
    """
    if instance.role == User.Role.STUDENT and hasattr(instance, 'student_profile'):
        instance.student_profile.save()
    elif instance.role == User.Role.STAFF and hasattr(instance, 'staff_profile'):
        instance.staff_profile.save()
    elif instance.role == User.Role.ADMIN and hasattr(instance, 'admin_profile'):
        instance.admin_profile.save()


@receiver(pre_save, sender=StudentProfile)
def track_academic_change(sender, instance, **kwargs):
    """
    Tracks both academic placement changes and broader enrollment-state changes
    before saving the student profile.
    """
    if instance.pk:
        orig = StudentProfile.objects.filter(pk=instance.pk).first()
        academic_changed = bool(
            orig and (orig.form_id != instance.form_id or orig.department_id != instance.department_id)
        )
        enrollment_state_changed = bool(
            orig and (
                academic_changed
                or orig.is_active != instance.is_active
                or orig.is_alumnus != instance.is_alumnus
            )
        )
        instance._academic_info_changed = academic_changed
        instance._enrollment_state_changed = enrollment_state_changed
    else:
        instance._academic_info_changed = True
        instance._enrollment_state_changed = True


@receiver(post_save, sender=StudentProfile)
def sync_current_enrollment_from_student_profile(sender, instance, created, **kwargs):
    """
    Keeps the new historical enrollment table aligned with the student's current profile.
    For this transition phase, StudentProfile remains the editable current-state surface.
    """
    if getattr(instance, '_skip_enrollment_sync', False):
        return

    if not created and not getattr(instance, '_enrollment_state_changed', False):
        return

    if instance.form_id and instance.form.department_id:
        expected_department_id = instance.form.department_id
        if instance.department_id != expected_department_id:
            instance.department_id = expected_department_id
            instance._skip_enrollment_sync = True
            try:
                instance.save(update_fields=['department'])
            finally:
                instance._skip_enrollment_sync = False

    active_year = _active_academic_year()
    if active_year is None:
        return

    status, is_current = _enrollment_status_for_student(instance)
    enrollment = StudentEnrollment.objects.filter(
        student=instance,
        academic_year=active_year,
    ).first()

    if not instance.form_id or not instance.department_id:
        if enrollment:
            enrollment._skip_profile_sync = True
            enrollment.status = status
            enrollment.is_current = False
            if not enrollment.ended_at:
                enrollment.ended_at = timezone.now().date()
            enrollment.save()
        return

    if enrollment is None:
        enrollment = StudentEnrollment(
            school=instance.school,
            student=instance,
            academic_year=active_year,
        )

    enrollment.form = instance.form
    enrollment.department = instance.department
    enrollment.status = status
    enrollment.is_current = is_current
    enrollment.started_at = enrollment.started_at or instance.admission_date
    enrollment.ended_at = None if is_current else (enrollment.ended_at or timezone.now().date())
    enrollment._skip_profile_sync = True
    enrollment.save()


@receiver(post_save, sender=StudentProfile)
def assign_core_subjects_to_student(sender, instance, created, **kwargs):
    """
    Automatically syncs GradeResult records for the active term when a student
    is assigned to a form and there are matching teacher assignments.
    """
    if getattr(instance, '_academic_info_changed', True) and instance.form and instance.department:
        active_term = AcademicTerm.objects.filter(is_active=True).first()
        if active_term:
            from .grade_context import ensure_student_grade_rows_for_term

            ensure_student_grade_rows_for_term(instance, active_term)


@receiver(post_save, sender=StudentEnrollment)
def sync_student_profile_from_current_enrollment(sender, instance, **kwargs):
    """
    Mirrors the active enrollment back onto StudentProfile so existing code paths
    continue to function during the migration period.
    """
    if getattr(instance, '_skip_profile_sync', False) or not instance.is_current:
        return

    student = instance.student
    update_fields = []

    if student.form_id != instance.form_id:
        student.form = instance.form
        update_fields.append('form')

    if student.department_id != instance.department_id:
        student.department = instance.department
        update_fields.append('department')

    if update_fields:
        student._skip_enrollment_sync = True
        try:
            student.save(update_fields=update_fields)
        finally:
            student._skip_enrollment_sync = False


@receiver(post_save, sender=SubjectAssignment)
def assign_grade_rows_to_assignment(sender, instance, **kwargs):
    """
    Ensure every normalized teacher assignment owns grade rows for its current roster.
    """
    from .grade_context import ensure_assignment_grade_rows

    ensure_assignment_grade_rows(instance)


@receiver(m2m_changed, sender=StudentProfile.elective_subjects.through)
def assign_elective_subjects_to_student(sender, instance, action, pk_set, **kwargs):
    """
    Handles GradeResult creation when elective subjects are added to a student.
    Note: It does NOT delete grades if removed, as they might have data.
    """
    if action == "post_add":
        active_term = AcademicTerm.objects.filter(is_active=True).first()
        if active_term:
            from .grade_context import ensure_student_grade_rows_for_term

            ensure_student_grade_rows_for_term(instance, active_term, subject_ids=pk_set)


@receiver(post_save, sender=AcademicYear)
@receiver(post_save, sender=AcademicTerm)
@receiver(post_save, sender=Department)
@receiver(post_save, sender=SchoolForm)
@receiver(post_save, sender=Subject)
def invalidate_setup_cache(sender, **kwargs):
    """
    Invalidates the setup wizard cache when key administrative data changes.
    """
    cache.delete('portal_setup_complete')


from accounts.models import School

@receiver(post_save, sender=School)
def create_default_school_roles(sender, instance, created, **kwargs):
    """
    Default school role creation is disabled.
    Roles are now created manually by administrators as needed.
    """
    return None
