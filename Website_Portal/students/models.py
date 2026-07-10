from django.db import models
from django.utils import timezone
from django.core.exceptions import ValidationError
from accounts.models import User
from academics.models import AcademicYear, AcademicTerm, Department, SchoolForm
from portal.mixins import TenantAwareModel, tenant_directory_path
from portal.validators import validate_file_size

def student_profile_path(instance, filename):
    return tenant_directory_path(instance, filename, prefix='students/photos')

def student_document_path(instance, filename):
    return tenant_directory_path(instance, filename, prefix='students/documents')

import uuid

class StudentProfile(TenantAwareModel):
    uuid = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    # --- Choices ---
    class GenderChoices(models.TextChoices):
        MALE = 'MALE', 'Male'
        FEMALE = 'FEMALE', 'Female'

    class NationalityChoices(models.TextChoices):
        GHANAIAN = 'GHANAIAN', 'Ghanaian'
        OTHER = 'OTHER', 'Other'

    class EnrollmentTypeChoices(models.TextChoices):
        DAY = 'DAY', 'Day Student'
        BOARDING = 'BOARDING', 'Boarding Student'

    class ReligionChoices(models.TextChoices):
        CHRISTIAN = 'CHRISTIAN', 'Christian'
        MUSLIM = 'MUSLIM', 'Muslim'
        TRADITIONAL = 'TRADITIONAL', 'Traditional'
        OTHER = 'OTHER', 'Other'

    class BloodGroupChoices(models.TextChoices):
        A_PLUS = 'A+', 'A+'
        A_MINUS = 'A-', 'A-'
        B_PLUS = 'B+', 'B+'
        B_MINUS = 'B-', 'B-'
        AB_PLUS = 'AB+', 'AB+'
        AB_MINUS = 'AB-', 'AB-'
        O_PLUS = 'O+', 'O+'
        O_MINUS = 'O-', 'O-'

    class TitleChoices(models.TextChoices):
        MR = 'Mr.', 'Mr.'
        MRS = 'Mrs.', 'Mrs.'
        MS = 'Ms.', 'Ms.'
        MISS = 'Miss', 'Miss'
        DR = 'Dr.', 'Dr.'
        REV = 'Rev.', 'Rev.'

    class RelationshipChoices(models.TextChoices):
        FATHER = 'FATHER', 'Father'
        MOTHER = 'MOTHER', 'Mother'
        GUARDIAN = 'GUARDIAN', 'Guardian'
        OTHER = 'OTHER', 'Other'


    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='student_profile')
    admission_number = models.CharField(max_length=20, blank=True, null=True)
    admission_date = models.DateField(blank=True, null=True)
    form = models.ForeignKey(SchoolForm, on_delete=models.SET_NULL, blank=True, null=True, related_name='students')
    is_active = models.BooleanField(default=True)
    is_alumnus = models.BooleanField(default=False)
    department = models.ForeignKey(Department, on_delete=models.SET_NULL, blank=True, null=True, related_name='students')
    enrollment_type = models.CharField(max_length=20, choices=EnrollmentTypeChoices.choices, default=EnrollmentTypeChoices.DAY)
    elective_subjects = models.ManyToManyField('academics.Subject', help_text="Used for subjects like Twi vs. Ewe where students choose one.", blank=True, related_name='elective_students')

    # --- Personal & Demographics ---
    date_of_birth = models.DateField(blank=True, null=True)
    gender = models.CharField(max_length=10, choices=GenderChoices.choices, blank=True, null=True)
    other_names = models.CharField(max_length=100, blank=True, null=True)
    nationality = models.CharField(max_length=100, choices=NationalityChoices.choices, default=NationalityChoices.GHANAIAN)
    religion = models.CharField(max_length=100, choices=ReligionChoices.choices, default=ReligionChoices.CHRISTIAN)
    profile_picture = models.ImageField(upload_to=student_profile_path, blank=True, null=True)
    previous_school = models.CharField(max_length=200, blank=True, null=True)

    # --- Documents ---
    birth_certificate = models.FileField(
        upload_to=student_document_path, 
        blank=True, null=True, 
        validators=[validate_file_size],
        help_text="Upload a PDF or image of the birth certificate (Max 2MB)"
    )
    report_card = models.FileField(
        upload_to=student_document_path, 
        blank=True, null=True, 
        validators=[validate_file_size],
        help_text="Upload the latest report card (Max 2MB)"
    )
    bece_result = models.FileField(
        upload_to=student_document_path, 
        blank=True, null=True, 
        validators=[validate_file_size],
        help_text="Upload BECE result slip if applicable (Max 2MB)"
    )

    # --- Contact & Address ---
    residential_address = models.TextField(blank=True, null=True)
    gps_address = models.CharField(max_length=100, blank=True, null=True, help_text="Ghana Post GPS Address")
    guardian_email = models.EmailField(blank=True, null=True)
    guardian_title = models.CharField(max_length=10, choices=TitleChoices.choices, blank=True, null=True)
    guardian_name = models.CharField(max_length=200, blank=True, null=True) 
    guardian_phone = models.CharField(help_text ='More than one phone number is accepted', max_length=15, blank=True, null=True)
    guardian_relationship = models.CharField(max_length=20, choices=RelationshipChoices.choices, blank=True, null=True)
    guardian_occupation = models.CharField(max_length=100, blank=True, null=True)
    
    # --- Medical Records ---
    blood_group = models.CharField(max_length=5, choices=BloodGroupChoices.choices, blank=True, null=True)
    allergies = models.TextField(blank=True, null=True)
    medical_conditions = models.TextField(blank=True, null=True)

    # --- Legacy Migration ---
    legacy_id = models.CharField(max_length=50, blank=True, null=True, help_text="Legacy ID from old database")
    extra_data = models.JSONField(default=dict, blank=True, help_text="Extra data from legacy system")
    
    # --- Results Withholding ---
    manual_results_block = models.BooleanField(default=False, help_text="Manually block this student from seeing results.")
    withholding_message = models.TextField(blank=True, null=True, help_text="Reason shown to student when results are withheld.")

    # --- Metadata ---
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'portal_studentprofile'
        constraints = [
            models.UniqueConstraint(fields=['school', 'admission_number'], name='unique_admission_no_per_school')
        ]

    def save(self, *args, **kwargs):
        # 0. Synchronize institutional context to parent User
        if self.school_id and self.user_id:
            user_updated = False
            if self.user.school_id != self.school_id:
                self.user.school_id = self.school_id
                user_updated = True
            
            # Sync names to User model
            if self.other_names and self.user.other_names != self.other_names:
                self.user.other_names = self.other_names
                user_updated = True

            if user_updated:
                self.user.save(update_fields=['school', 'username_handle', 'other_names'])

        if not self.admission_number:
            from django.db import transaction
            with transaction.atomic():
                if self.school_id:
                    from accounts.models import School
                    # Lock the school to prevent concurrent admission number generation
                    School.objects.select_for_update().get(id=self.school_id)

                year = timezone.now().year
                
                # Resolve institutional prefix
                prefix_code = "GEN" # Platform fallback
                if self.school:
                    if self.school.abbreviation:
                        prefix_code = self.school.abbreviation.upper()
                    else:
                        # Generate initials from name (e.g. "St. Francis Complex" -> "SFC")
                        # Filters out small words and dots
                        name_parts = [w.strip('.').upper() for w in self.school.name.split() if len(w) > 1]
                        if not name_parts: name_parts = [w.upper() for w in self.school.name.split()]
                        prefix_code = "".join([p[0] for p in name_parts])

                prefix = f"{prefix_code}/S/{year}/"
                last_student = StudentProfile.unfiltered_objects.filter(
                    school=self.school, # Critical for multi-tenant isolation
                    admission_number__startswith=prefix
                ).order_by('-admission_number').first()
                
                if last_student:
                    try:
                        last_num = int(last_student.admission_number.split('/')[-1])
                        new_num = last_num + 1
                    except (ValueError, IndexError):
                        new_num = 1
                else:
                    new_num = 1
                
                self.admission_number = f"{prefix}{new_num:04d}"
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.user.get_full_name()} ({self.admission_number})"

    @property
    def current_enrollment(self):
        return self.enrollments.select_related(
            'academic_year',
            'form',
            'department',
        ).filter(is_current=True).first()

    @staticmethod
    def automate_enrollment(profile, school):
        """
        Links a student to the currently active academic year if a form is set, auto-inferring department if unset.
        """
        active_year = AcademicYear.objects.filter(school=school, is_active=True).first()
        if profile.form and not profile.department and getattr(profile.form, 'department', None):
            profile.department = profile.form.department
            StudentProfile.objects.filter(pk=profile.pk).update(department=profile.department)

        if active_year and profile.form:
            enrollment, _ = StudentEnrollment.objects.using('default').get_or_create(
                school=school,
                student=profile,
                academic_year=active_year,
                defaults={
                    'form': profile.form,
                    'department': profile.department or getattr(profile.form, 'department', None),
                    'is_current': True,
                    'status': StudentEnrollment.EnrollmentStatus.ACTIVE
                }
            )
            # Ensure existing enrollment inherits current status and department if missing
            updated_fields = []
            if not enrollment.is_current:
                enrollment.is_current = True
                updated_fields.append('is_current')
            if not enrollment.department and (profile.department or getattr(profile.form, 'department', None)):
                enrollment.department = profile.department or getattr(profile.form, 'department', None)
                updated_fields.append('department')
            if updated_fields:
                enrollment.save(update_fields=updated_fields)


class StudentEnrollment(TenantAwareModel):
    class EnrollmentStatus(models.TextChoices):
        ACTIVE = 'ACTIVE', 'Active'
        PROMOTED = 'PROMOTED', 'Promoted'
        REPEATED = 'REPEATED', 'Repeated'
        TRANSFERRED_OUT = 'TRANSFERRED_OUT', 'Transferred Out'
        WITHDRAWN = 'WITHDRAWN', 'Withdrawn'
        COMPLETED = 'COMPLETED', 'Completed'

    student = models.ForeignKey(StudentProfile, on_delete=models.PROTECT, related_name='enrollments')
    academic_year = models.ForeignKey(AcademicYear, on_delete=models.PROTECT, related_name='student_enrollments')
    form = models.ForeignKey(SchoolForm, on_delete=models.PROTECT, related_name='student_enrollments')
    department = models.ForeignKey(Department, on_delete=models.PROTECT, related_name='student_enrollments', blank=True, null=True)
    status = models.CharField(max_length=20, choices=EnrollmentStatus.choices, default=EnrollmentStatus.ACTIVE)
    is_current = models.BooleanField(default=False)
    started_at = models.DateField(blank=True, null=True)
    ended_at = models.DateField(blank=True, null=True)
    extra_data = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'portal_studentenrollment'
        verbose_name = 'Assign Form to Student'
        verbose_name_plural = 'Assign Form to Student'
        ordering = ['-academic_year__year', '-is_current', 'student_id']
        constraints = [
            models.UniqueConstraint(fields=['school', 'student', 'academic_year'], name='unique_student_academic_year_ent_students'),
            models.UniqueConstraint(fields=['school', 'student'], condition=models.Q(is_current=True), name='unique_current_ent_per_student_students'),
        ]
        indexes = [
            models.Index(fields=['academic_year', 'form']),
            models.Index(fields=['student', 'is_current']),
        ]

    def clean(self):
        errors = {}
        if self.form_id and self.department_id and self.form.department_id != self.department_id:
            errors['department'] = 'Enrollment department must match the selected form department.'
        if self.is_current and self.ended_at:
            errors['ended_at'] = 'A current enrollment cannot have an end date.'
        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        if self.is_current and self.student_id:
            StudentEnrollment.objects.filter(
                student_id=self.student_id,
                is_current=True,
            ).exclude(pk=self.pk).update(is_current=False)
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.student} - {self.form} ({self.academic_year})"


class PromotionDecision(TenantAwareModel):
    class Decision(models.TextChoices):
        PROMOTE = 'PROMOTE', 'Promote'
        REPEAT = 'REPEAT', 'Repeat'
        COMPLETE = 'COMPLETE', 'Complete'
        WITHDRAW = 'WITHDRAW', 'Withdraw'
        TRANSFER_OUT = 'TRANSFER_OUT', 'Transfer Out'

    student = models.ForeignKey(StudentProfile, on_delete=models.PROTECT, related_name='promotion_decisions')
    from_enrollment = models.ForeignKey(StudentEnrollment, on_delete=models.PROTECT, related_name='promotion_decisions')
    from_form = models.ForeignKey(SchoolForm, on_delete=models.PROTECT, related_name='promotion_decisions_from')
    to_academic_year = models.ForeignKey(AcademicYear, on_delete=models.PROTECT, related_name='promotion_decisions')
    to_form = models.ForeignKey(SchoolForm, on_delete=models.PROTECT, blank=True, null=True, related_name='promotion_decisions_to')
    decision = models.CharField(max_length=20, choices=Decision.choices)
    decided_by = models.ForeignKey(User, on_delete=models.SET_NULL, blank=True, null=True, related_name='promotion_decisions_made')
    decision_date = models.DateField(blank=True, null=True)
    remarks = models.CharField(max_length=255, blank=True)
    is_applied = models.BooleanField(default=False)
    applied_at = models.DateTimeField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'portal_promotiondecision'
        ordering = ['from_form__name', 'student__user__last_name', 'student__user__first_name']
        constraints = [
            models.UniqueConstraint(fields=['school', 'from_enrollment', 'to_academic_year'], name='unique_promo_dec_per_ent_year_students'),
        ]

    def clean(self):
        errors = {}
        if self.from_enrollment_id and self.student_id and self.from_enrollment.student_id != self.student_id:
            errors['student'] = 'Promotion decision student must match the selected enrollment.'
        if self.from_enrollment_id and self.from_form_id and self.from_enrollment.form_id != self.from_form_id:
            errors['from_form'] = 'Promotion decision source form must match the selected enrollment.'
        if self.from_enrollment_id and self.to_academic_year_id:
            if self.from_enrollment.academic_year_id == self.to_academic_year_id:
                errors['to_academic_year'] = 'Promotion destination year must be different from the source year.'

        continuing = {self.Decision.PROMOTE, self.Decision.REPEAT}
        closing = {self.Decision.COMPLETE, self.Decision.WITHDRAW, self.Decision.TRANSFER_OUT}

        if self.decision in continuing and not self.to_form_id:
            errors['to_form'] = 'Select the destination form for promoted or repeated students.'
        if self.decision == self.Decision.REPEAT and self.to_form_id and self.to_form_id != self.from_form_id:
            errors['to_form'] = 'Repeated students must stay in the same form.'
        if self.decision in closing and self.to_form_id:
            errors['to_form'] = 'Do not set a destination form for completed, withdrawn, or transferred students.'
        if self.to_form_id and self.to_form.department_id is None:
            errors['to_form'] = 'Destination form must belong to a department.'

        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.remarks = (self.remarks or '').strip()
        if not self.decision_date:
            self.decision_date = timezone.localdate()
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.student} -> {self.get_decision_display()} ({self.to_academic_year})"
