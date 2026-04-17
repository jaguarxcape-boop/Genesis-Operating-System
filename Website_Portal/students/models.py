from django.db import models
from django.utils import timezone
from django.core.exceptions import ValidationError
from accounts.models import User
from academics.models import AcademicYear, AcademicTerm, Department, SchoolForm


class StudentProfile(models.Model):
    # --- Choices ---
    class TitleChoices(models.TextChoices):
        MR = 'MR', 'Mr'
        MRS = 'MRS', 'Mrs'
        MS = 'MS', 'Ms'
        DR = 'DR', 'Dr'
        PROF = 'PROF', 'Prof'
        REV = 'REV', 'Rev'
        PASTOR = 'PASTOR', 'Pastor'
        ALHAJI = 'ALHAJI', 'Alhaji'
        ALHAJA = 'ALHAJA', 'Alhaja'
        SHEIKH = 'SHEIKH', 'Sheikh'
        OTHER = 'OTHER', 'Other'

    class NationalityChoices(models.TextChoices):
        GHANAIAN = 'GHANAIAN', 'Ghanaian'
        NIGERIAN = 'NIGERIAN', 'Nigerian'
        TOGOLESE = 'TOGOLESE', 'Togolese'
        IVORIAN = 'IVORIAN', 'Ivorian'
        OTHER = 'OTHER', 'Other'

    class ReligionChoices(models.TextChoices):
        CHRISTIAN = 'CHRISTIAN', 'Christian'
        MUSLIM = 'MUSLIM', 'Muslim'
        OTHER = 'OTHER', 'Other'

    class GenderChoices(models.TextChoices):
        MALE = 'MALE', 'Male'
        FEMALE = 'FEMALE', 'Female'

    class RelationshipChoices(models.TextChoices):
        FATHER = 'FATHER', 'Father'
        MOTHER = 'MOTHER', 'Mother'
        BROTHER = 'BROTHER', 'Brother'
        SISTER = 'SISTER', 'Sister'
        UNCLE = 'UNCLE', 'Uncle'
        AUNT = 'AUNT', 'Aunt'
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

    # --- Identity & Core ---
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='student_profile')
    admission_number = models.CharField(max_length=20, unique=True, blank=True, null=True)
    admission_date = models.DateField(blank=True, null=True)
    form = models.ForeignKey(SchoolForm, on_delete=models.SET_NULL, blank=False, null=True, related_name='students')
    is_active = models.BooleanField(default=True)
    is_alumnus = models.BooleanField(default=False)
    department = models.ForeignKey(Department, on_delete=models.SET_NULL, blank=True, null=True, related_name='students')
    elective_subjects = models.ManyToManyField('academics.Subject', help_text="Used for subjects like Twi vs. Ewe where students choose one.", blank=True, related_name='elective_students')

    # --- Personal & Demographics ---
    date_of_birth = models.DateField(blank=True, null=True)
    gender = models.CharField(max_length=10, choices=GenderChoices.choices, blank=True, null=True)
    nationality = models.CharField(max_length=100, choices=NationalityChoices.choices, default=NationalityChoices.GHANAIAN)
    religion = models.CharField(max_length=100, choices=ReligionChoices.choices, default=ReligionChoices.CHRISTIAN)
    profile_picture = models.ImageField(upload_to='images/students/profile_pictures/', blank=True, null=True)
    previous_school = models.CharField(max_length=200, blank=True, null=True)

    # --- Contact & Address ---
    residential_address = models.TextField(blank=True, null=True)
    gps_address = models.CharField(max_length=100, blank=True, null=True, help_text="Ghana Post GPS Address")
    guardian_email = models.EmailField(blank=True, null=True)
    guardian_title = models.CharField(max_length=10, choices=TitleChoices.choices, blank=False, null=True)
    guardian_name = models.CharField(max_length=200, blank=False, null=True) 
    guardian_phone = models.CharField(help_text ='More than one phone number is accepted', max_length=15, blank=True, null=True)
    guardian_relationship = models.CharField(max_length=20, choices=RelationshipChoices.choices, blank=False, null=True)
    guardian_occupation = models.CharField(max_length=100, blank=True, null=True)
    
    # --- Medical Records ---
    blood_group = models.CharField(max_length=5, choices=BloodGroupChoices.choices, blank=True, null=True)
    allergies = models.TextField(blank=True, null=True)
    medical_conditions = models.TextField(blank=True, null=True)

    # --- Metadata ---
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'portal_studentprofile'

    def save(self, *args, **kwargs):
        if not self.admission_number:
            year = timezone.now().year
            prefix = f"SF/S/{year}/"
            last_student = StudentProfile.objects.filter(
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


class StudentEnrollment(models.Model):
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
    department = models.ForeignKey(Department, on_delete=models.PROTECT, related_name='student_enrollments')
    status = models.CharField(max_length=20, choices=EnrollmentStatus.choices, default=EnrollmentStatus.ACTIVE)
    is_current = models.BooleanField(default=False)
    started_at = models.DateField(blank=True, null=True)
    ended_at = models.DateField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'portal_studentenrollment'
        verbose_name = 'Assign Form to Student'
        verbose_name_plural = 'Assign Form to Student'
        ordering = ['-academic_year__year', '-is_current', 'student_id']
        constraints = [
            models.UniqueConstraint(fields=['student', 'academic_year'], name='unique_student_academic_year_ent_students'),
            models.UniqueConstraint(fields=['student'], condition=models.Q(is_current=True), name='unique_current_ent_per_student_students'),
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


class PromotionDecision(models.Model):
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
            models.UniqueConstraint(fields=['from_enrollment', 'to_academic_year'], name='unique_promo_dec_per_ent_year_students'),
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
