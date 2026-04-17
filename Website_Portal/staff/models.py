from django.db import models
from django.utils import timezone
from django.core.exceptions import ValidationError
from accounts.models import User
from academics.models import AcademicYear, AcademicTerm, Department, SchoolForm, Subject


class TeacherProfile(models.Model):
    class BankPaymentChannel(models.TextChoices):
        GCB = 'GCB', 'GCB'
        STANBIC= 'STANBIC','Stanbic'
        GT_BANK = 'GT_BANK', 'GT Bank'
        CALBANK = 'CALBANK', 'CalBank'
        ZENITH = 'ZENITH', 'Zenith'

    class TeacherQualification(models.TextChoices):
        DIPLOMA = 'DIPLOMA', 'Diploma'
        BACHELOR = 'BACHELOR', 'Bachelor'
        MASTERS = 'MASTERS', 'Masters'
        PHD = 'PHD', 'PhD'

    class TeacherSpecialization(models.TextChoices):
        MATHEMATICS = 'MATHEMATICS', 'Mathematics'
        ENGLISH = 'ENGLISH', 'English'
        SCIENCE = 'SCIENCE', 'Science'
        SOCIAL_STUDIES = 'SOCIAL_STUDIES', 'Social Studies'
        FRENCH = 'FRENCH', 'French'
        ICT = 'ICT', 'ICT'
        HOME_ECONOMICS = 'HOME_ECONOMICS', 'Home Economics'
        PHYSICAL_EDUCATION = 'PHYSICAL_EDUCATION', 'Physical Education'
        VISUAL_ARTS = 'VISUAL_ARTS', 'Visual Arts'
        MUSIC = 'MUSIC', 'Music'
        RELIGIOUS_EDUCATION = 'RELIGIOUS_EDUCATION', 'Religious Education'
        PRIMARY_EDUCATION = 'PRIMARY_EDUCATION','Primary Education'
        EARLY_CHILDHOOD_EDUCATION = 'EARLY_CHILDHOOD_EDUCATION', 'Early Childhood Education'
        OTHER = 'OTHER', 'Other'

    # --- Identity & Core ---
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='teacher_profile')
    employee_id = models.CharField(max_length=20, help_text='Leave Blank. It will be created upon saving the current teacher"s details', unique=True, blank=True, null=True)
    hire_date = models.DateField(blank=True, null=True)
    is_active = models.BooleanField(default=True)
    department = models.ForeignKey(Department, on_delete=models.SET_NULL, blank=False, null=True, related_name='teachers')

    # --- Professional Details ---
    qualification = models.CharField(choices=TeacherQualification.choices, max_length=200, help_text="e.g., Diploma, Bachelor, Masters, PhD", blank=False, null=True)
    specialization = models.CharField(choices=TeacherSpecialization.choices, max_length=200, help_text="Primary subject area", blank=False, null=True) 
    
    # --- Contact ---
    phone_number = models.CharField(max_length=15, blank=True, null=True)
    address = models.TextField(blank=True, null=True)
    gps_address = models.CharField(max_length=100, blank=True, null=True, help_text="Ghana Post GPS Address")
    house_number = models.CharField(max_length=100, blank=True, null=True, help_text='House Number')
    profile_picture = models.ImageField(upload_to='images/teachers/profile_pictures/', blank=True, null=True)

    # salary_details
    account_provider_name = models.CharField(choices=BankPaymentChannel.choices, max_length=200, help_text="e.g., GCB, STANBIC, CALBANK, etc", blank=True, null=True)
    account_number = models.CharField(max_length=200, blank=True, null=True)
    account_holder_name = models.CharField(max_length=200, blank=True, null=True)

    # --- Metadata ---
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'portal_teacherprofile'

    def save(self, *args, **kwargs):
        if not self.employee_id:
            year = timezone.now().year
            prefix = f"SF/T/{year}/"
            last_teacher = TeacherProfile.objects.filter(
                employee_id__startswith=prefix
            ).order_by('-employee_id').first()
            
            if last_teacher:
                try:
                    last_num = int(last_teacher.employee_id.split('/')[-1])
                    new_num = last_num + 1
                except (ValueError, IndexError):
                    new_num = 1
            else:
                new_num = 1
            
            self.employee_id = f"{prefix}{new_num:04d}"
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.user.get_full_name()} ({self.employee_id}) -- DEPT {self.department}"


class SubjectAssignmentToTeacher(models.Model):
    teacher = models.ForeignKey(TeacherProfile, on_delete=models.CASCADE)
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE)
    form = models.ForeignKey(SchoolForm, on_delete=models.CASCADE, related_name='assignments')
    term = models.ForeignKey(AcademicTerm, on_delete=models.CASCADE)

    class Meta:
        db_table = 'portal_subjectassignmenttoteacher'
        verbose_name = 'Assign Subject to Teacher'
        verbose_name_plural = 'Assign Subject to Teacher'
        constraints = [
            models.UniqueConstraint(
                fields=['subject', 'form', 'term'],
                name='unique_subject_form_term_assignment_staff',
            ),
        ]

    def clean(self):
        errors = {}
        if self.term_id and self.term.ended_at:
            raise ValidationError("This term has ended. No further changes can be made to its records.")

        if self.subject_id and self.form_id:
            if not self.subject.forms.filter(pk=self.form_id).exists():
                errors['form'] = 'Selected form is not assigned to this subject.'

            if self.form.department_id and self.subject.department_id and self.form.department_id != self.subject.department_id:
                errors['form'] = 'Selected form does not belong to the same department as this subject.'

        if self.teacher_id and self.subject_id:
            if self.teacher.department_id and self.subject.department_id and self.teacher.department_id != self.subject.department_id:
                errors['teacher'] = 'Selected teacher does not belong to the same department as this subject.'

        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.teacher} - {self.subject} - {self.form} - {self.term}"


class FormAssignmentToTeacher(models.Model):
    """
    Form Tutor Assignment: Assigns a teacher as the class advisor/tutor for a whole form/class.
    """
    teacher = models.ForeignKey(TeacherProfile, on_delete=models.CASCADE, related_name='form_assignments')
    form = models.ForeignKey(SchoolForm, on_delete=models.CASCADE, related_name='form_tutors')
    term = models.ForeignKey(AcademicTerm, on_delete=models.CASCADE, related_name='form_assignments')
    
    is_active = models.BooleanField(default=True, help_text="Set to False when teacher leaves; don't delete for audit trail")
    assigned_date = models.DateTimeField(auto_now_add=True)
    removed_date = models.DateTimeField(null=True, blank=True, help_text="Date when removed from this form")

    class Meta:
        db_table = 'portal_formassignmenttoteacher'
        verbose_name = 'Assign Class to Teacher'
        verbose_name_plural = 'Assign Class to Teacher'
        constraints = [
            models.UniqueConstraint(
                fields=['form', 'term', 'is_active'],
                condition=models.Q(is_active=True),
                name='unique_active_form_tutor_per_term_staff',
            ),
        ]
        indexes = [
            models.Index(fields=['teacher', 'is_active']),
            models.Index(fields=['form', 'is_active']),
        ]

    def clean(self):
        errors = {}
        if self.term_id and self.term.ended_at:
            raise ValidationError("This term has ended. No further changes can be made to its records.")

        if self.teacher_id and self.form_id:
            if self.teacher.department_id and self.form.department_id and self.teacher.department_id != self.form.department_id:
                errors['teacher'] = 'Teacher and Form must be in the same department.'

        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        status = "Active" if self.is_active else "Inactive"
        return f"{self.teacher} - Form Tutor {self.form} ({self.term}) [{status}]"
