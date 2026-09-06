from django.db import models
from django.db.models import Q
from django.core.exceptions import ValidationError
from django.utils import timezone
from django.db import transaction
from accounts.models import User
from academics.models import AcademicYear, AcademicTerm, Department, SchoolForm, Subject
from portal.mixins import TenantAwareModel, tenant_directory_path

def staff_profile_path(instance, filename):
    return tenant_directory_path(instance, filename, prefix='staff/photos')

# Legacy alias for migrations
teacher_profile_path = staff_profile_path

import uuid

class StaffProfile(TenantAwareModel):
    uuid = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    # --- Choices ---
    class EmploymentStatus(models.TextChoices):
        ACTIVE = 'ACTIVE', 'Active Duty'
        ON_LEAVE = 'ON_LEAVE', 'Study Leave'
        SABBATICAL = 'SABBATICAL', 'Sabbatical'
        RESIGNED = 'RESIGNED', 'Resigned / Terminated'

    class StaffQualification(models.TextChoices):
        CERTIFICATE = "CERTIFICATE", "Certificate"
        DIPLOMA = 'DIPLOMA', 'Diploma'
        HND = 'HND', 'Hnd'
        DEGREE = 'DEGREE', 'Bachelor Degree'
        MASTERS = 'MASTERS', 'Masters Degree'
        PHD = 'PHD', 'PhD'
        OTHER = 'OTHER', 'Other'

    class StaffSpecialization(models.TextChoices):
        MATHEMATICS = 'MATHEMATICS', 'Mathematics'
        ENGLISH = 'ENGLISH', 'English'
        SCIENCE = 'SCIENCE', 'Science'
        SOCIAL_STUDIES = 'SOCIAL_STUDIES', 'Social Studies'
        COMPUTING = 'COMPUTING', 'Computing'
        FRENCH = 'FRENCH', 'French'
        RME = 'RME', 'RME'
        GENERAL = 'GENERAL', 'General / Primary'
        OTHER = 'OTHER', 'Other'

    class BankPaymentChannel(models.TextChoices):
        GCB = 'GCB', 'GCB Bank'
        STANBIC = 'STANBIC', 'Stanbic Bank'
        ABSA = 'ABSA', 'Absa Bank'
        ECOBANK = 'ECOBANK', 'Ecobank'
        FIDELITY = 'FIDELITY', 'Fidelity Bank'
        CALBANK = 'CALBANK', 'CalBank'
        MOMO = 'MOMO', 'Mobile Money'
        OTHER = 'OTHER', 'Other'

    class MaritalStatus(models.TextChoices):
        SINGLE = 'SINGLE', 'Single'
        MARRIED = 'MARRIED', 'Married'
        DIVORCED = 'DIVORCED', 'Divorced'
        WIDOWED = 'WIDOWED', 'Widowed'

    class EmploymentType(models.TextChoices):
        FULL_TIME = 'FULL_TIME', 'Full-time'
        PART_TIME = 'PART_TIME', 'Part-time'
        CONTRACT = 'CONTRACT', 'Contract'
        INTERN = 'INTERN', 'Intern'

    class Designation(models.TextChoices):
        SUBJECT_TEACHER = 'SUBJECT_TEACHER', 'Subject Teacher'
        CLASS_TEACHER = 'CLASS_TEACHER', 'Class Teacher'
        HOD = 'HOD', 'Head of Department (HOD)'
        ADMIN_STAFF = 'ADMIN_STAFF', 'Administrative Staff'
        OTHER = 'OTHER', 'Other'

    class Nationality(models.TextChoices):
        GHANAIAN = 'GHANAIAN', 'Ghanaian'
        NIGERIAN = 'NIGERIAN', 'Nigerian'
        AMERICAN = 'AMERICAN', 'American'
        BRITISH = 'BRITISH', 'British'
        OTHER = 'OTHER', 'Other'

    class GenderChoices(models.TextChoices):
        MALE = 'MALE', 'Male'
        FEMALE = 'FEMALE', 'Female'

    class StaffCategory(models.TextChoices):
        TEACHING = 'TEACHING', 'Teaching Staff'
        NON_TEACHING = 'NON_TEACHING', 'Non-Teaching Staff'

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='staff_profile')

    employee_id = models.CharField(max_length=20, help_text='Leave Blank. It will be created upon saving the current staff details', blank=True, null=True)
    hire_date = models.DateField(blank=True, null=True)
    is_active = models.BooleanField(default=True)
    status = models.CharField(
        max_length=20, 
        choices=EmploymentStatus.choices, 
        default=EmploymentStatus.ACTIVE,
        help_text="Operational lifecycle state of the faculty member."
    )
    staff_category = models.CharField(
        max_length=20,
        choices=StaffCategory.choices,
        default=StaffCategory.TEACHING,
        help_text="Is this staff member involved in active teaching?"
    )
    department = models.ForeignKey(Department, on_delete=models.SET_NULL, blank=True, null=True, related_name='staff_members')
    
    # --- Personal & Legal ---
    date_of_birth = models.DateField(blank=True, null=True)
    nationality = models.CharField(max_length=50, choices=Nationality.choices, default=Nationality.GHANAIAN)
    national_id = models.CharField(max_length=50, blank=True, null=True, help_text="SSNIT, Ghana Card, or other National ID")
    gender = models.CharField(max_length=10, choices=GenderChoices.choices, blank=True, null=True)
    marital_status = models.CharField(max_length=20, choices=MaritalStatus.choices, default=MaritalStatus.SINGLE)
    
    # --- Professional Context ---
    designation = models.CharField(max_length=50, choices=Designation.choices, default=Designation.SUBJECT_TEACHER)
    employment_type = models.CharField(max_length=20, choices=EmploymentType.choices, default=EmploymentType.FULL_TIME)

    # --- Professional Details ---
    qualification = models.CharField(choices=StaffQualification.choices, max_length=200, help_text="e.g., Diploma, Bachelor, Masters, PhD", blank=True, null=True)
    specialization = models.CharField(choices=StaffSpecialization.choices, max_length=200, help_text="Primary subject area", blank=True, null=True) 
    
    # --- Contact ---
    phone_number = models.CharField(max_length=15, blank=True, null=True)
    address = models.TextField(blank=True, null=True)
    gps_address = models.CharField(max_length=100, blank=True, null=True, help_text="Ghana Post GPS Address")
    house_number = models.CharField(max_length=100, blank=True, null=True, help_text='House Number')
    profile_picture = models.ImageField(upload_to=staff_profile_path, blank=True, null=True)

    # --- Emergency Protocol ---
    emergency_contact_name = models.CharField(max_length=200, blank=True, null=True)
    emergency_contact_phone = models.CharField(max_length=15, blank=True, null=True)

    # salary_details
    account_provider_name = models.CharField(choices=BankPaymentChannel.choices, max_length=200, help_text="e.g., GCB, STANBIC, CALBANK, etc", blank=True, null=True)
    account_number = models.CharField(max_length=200, blank=True, null=True)
    account_holder_name = models.CharField(max_length=200, blank=True, null=True)


    # --- Legacy Migration ---
    extra_data = models.JSONField(default=dict, blank=True)

    # --- Metadata ---
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'portal_staffprofile'
        constraints = [
            models.UniqueConstraint(fields=['school', 'employee_id'], name='unique_employee_id_per_school'),
            models.UniqueConstraint(
                fields=['school', 'national_id'], 
                name='unique_national_id_per_school',
                condition=models.Q(national_id__isnull=False)
            )
        ]
        permissions = [
            ("view_staff_records", "Can view staff profiles"),
            ("manage_staff_records", "Can manage staff profiles"),
            ("manage_staff_assignments", "Can manage staff form and subject assignments"),
        ]

    def clean(self):
        from django.core.exceptions import ValidationError
        if self.department_id:
            from academics.models import Department
            try:
                dept = Department.unfiltered_objects.get(id=self.department_id)
                if self.school_id and dept.school_id and dept.school_id != self.school_id:
                    raise ValidationError("The selected department belongs to a different institution.")
                if self.staff_category == self.StaffCategory.TEACHING and dept.category == Department.DepartmentCategory.ADMINISTRATIVE:
                    raise ValidationError("Teaching staff cannot be assigned to an Administrative (Non-Teaching) department.")
            except Department.DoesNotExist:
                pass
        super().clean()

    def save(self, *args, **kwargs):
        # 0. Synchronize institutional context to parent User
        if self.school_id and self.user_id:
            if self.user.school_id != self.school_id:
                self.user.school_id = self.school_id
                self.user.save(update_fields=['school', 'username_handle'])

        # 1. Sync is_active with personnel status
        if self.status == self.EmploymentStatus.ACTIVE:
            self.is_active = True
        else:
            self.is_active = False

        # 2. Portal Access Circuit Breaker
        # ACTIVE, ON_LEAVE, SABBATICAL = Can sign in
        # RESIGNED, SUSPENDED, SACKED = Block sign in
        if self.user_id:
            allowed_login = [self.EmploymentStatus.ACTIVE, self.EmploymentStatus.ON_LEAVE, self.EmploymentStatus.SABBATICAL]
            is_login_allowed = self.status in allowed_login
            
            # We use .update() here to bypass the recursive save/full_clean loop 
            # that triggers the RecursionError in Django's query compiler.
            User.objects.filter(id=self.user_id).update(is_active=is_login_allowed)

        if not self.employee_id:
            from django.db import transaction
            with transaction.atomic():
                if self.school_id:
                    from accounts.models import School
                    # Lock the school to prevent concurrent employee ID generation
                    School.objects.select_for_update().get(id=self.school_id)

                year = timezone.now().year
                
                # Resolve institutional prefix
                prefix_code = "GEN" # Platform fallback
                if self.school:
                    if self.school.abbreviation:
                        prefix_code = self.school.abbreviation.upper()
                    else:
                        name_parts = [w.strip('.').upper() for w in self.school.name.split() if len(w) > 1]
                        if not name_parts: name_parts = [w.upper() for w in self.school.name.split()]
                        prefix_code = "".join([p[0] for p in name_parts])

                prefix = f"{prefix_code}/T/{year}/"
                last_teacher = StaffProfile.unfiltered_objects.filter(
                    school=self.school,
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


class SubjectAssignment(TenantAwareModel):
    teacher = models.ForeignKey(StaffProfile, on_delete=models.CASCADE)
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE)
    form = models.ForeignKey(SchoolForm, on_delete=models.CASCADE, related_name='assignments')
    term = models.ForeignKey(AcademicTerm, on_delete=models.CASCADE)

    class Meta:
        db_table = 'portal_subjectassignment'
        verbose_name = 'Assign Subject to Teacher'
        verbose_name_plural = 'Assign Subject to Teacher'
        constraints = [
            models.UniqueConstraint(
                fields=['school', 'subject', 'form', 'term'],
                condition=models.Q(is_deleted=False),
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

    def __str__(self):
        return f"{self.teacher} - {self.subject} - {self.form} - {self.term}"


class FormAssignment(TenantAwareModel):
    """
    Form Tutor Assignment: Assigns a teacher as the class advisor/tutor for a whole form/class.
    """
    teacher = models.ForeignKey(StaffProfile, on_delete=models.CASCADE, related_name='form_assignments')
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
                fields=['school', 'form', 'term', 'is_active'],
                condition=models.Q(is_active=True, is_deleted=False),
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

        if self.is_active and self.form_id and self.term_id:
            from portal.tenant_context import get_current_school_id
            existing = FormAssignment.unfiltered_objects.filter(
                school_id=getattr(self, 'school_id', None) or get_current_school_id(),
                form_id=self.form_id,
                term_id=self.term_id,
                is_active=True
            ).exclude(pk=self.pk)
            if existing.exists():
                errors['form'] = "This class already has an active tutor assigned for this term. Please deactivate the current assignment first."

        if errors:
            from rest_framework.exceptions import ValidationError as DRFValidationError
            raise DRFValidationError(errors)

    def __str__(self):
        status = "Active" if self.is_active else "Inactive"
        return f"{self.teacher} - Form Tutor {self.form} ({self.term}) [{status}]"
