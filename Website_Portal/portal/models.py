from decimal import Decimal, ROUND_HALF_UP

from django.db import models
from django.contrib.auth.models import AbstractUser
from django.utils import timezone
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator, MaxValueValidator, RegexValidator

class User(AbstractUser):
    """
    Custom User model for St. Francis Portal.
    Uses email as the primary identifier and includes a role field.
    """
    class Role(models.TextChoices):
        ADMIN = 'ADMIN', 'Admin'
        TEACHER = 'TEACHER', 'Teacher'
        STUDENT = 'STUDENT', 'Student'

    # In West African school systems, 'surname' is the standard for 'last_name'.
    # AbstractUser already provides 'first_name' and 'last_name'.
    # We add 'other_names' for completeness.
    other_names = models.CharField(max_length=100, blank=True, null=True)
    
    role = models.CharField(
        max_length=10, 
        choices=Role.choices, 
        default=Role.STUDENT
    )
    
    # Overriding email to be unique and used for login

    is_approved = models.BooleanField(default=False)
    # Authentication Configuration
    REQUIRED_FIELDS = ['first_name', 'last_name']


    def __str__(self):
        full_name = f"{self.last_name}, {self.first_name}"
        if self.other_names:
            full_name += f" {self.other_names}"
        return f"{full_name} ({self.role})"
    
    def save(self, *args, **kwargs):
        # Superusers are always admins and approved. 
        # is_staff should NOT force the Role.ADMIN, allowing Teachers to hold staff permissions.
        if self.is_superuser:
            self.role = self.Role.ADMIN
            self.is_approved = True
        elif self.is_staff:
            self.is_approved = True
        super().save(*args, **kwargs)
        

class AcademicYear(models.Model):
    class AcademicYearStatus(models.TextChoices):
        ACTIVE = 'ACTIVE', 'Active'
        INACTIVE = 'INACTIVE', 'Inactive'
        ARCHIVED = 'ARCHIVED', 'Archived'

    year = models.CharField(
        max_length=9,
        validators=[RegexValidator(r'^\d{4}/\d{4}$')],
        help_text="Format: YYYY/YYYY (e.g., 2025/2026)",
        blank=True,
        null=True
    )
    starts_at = models.DateField(
        blank=False,
        null=True,
        help_text="Academic year start date"
    )
    year_status = models.CharField(choices=AcademicYearStatus.choices, max_length=20, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    ended_at = models.DateField(blank=True, null=True, help_text="Scheduled end date of the academic year")
    archived_at = models.DateTimeField(
        blank=True,
        null=True,
        help_text="Exact timestamp when the system definitively closed and archived this year. This triggers a total lock on all data."
    )
    is_active = models.BooleanField(default=False)

    # ------------------------------------------------------------------
    # Properties
    # ------------------------------------------------------------------

    @property
    def is_ended(self):
        """True if the ended_at date has passed (regardless of is_active flag)."""
        return bool(self.ended_at and self.ended_at < timezone.now().date())

    @property
    def days_until_end(self):
        """
        Number of calendar days until ended_at.
        Returns 0 if already ended, None if ended_at is not set.
        """
        if not self.ended_at:
            return None
        delta = (self.ended_at - timezone.now().date()).days
        return max(delta, 0)

    @property
    def warning_approaching(self):
        """True if year ends within 7 days and is still active."""
        days = self.days_until_end
        return self.is_active and days is not None and 0 < days <= 7

    # ------------------------------------------------------------------
    # Validation
    # ------------------------------------------------------------------

    def clean(self):
        errors = {}

        # Date ordering
        if self.starts_at and self.ended_at and self.starts_at > self.ended_at:
            errors['ended_at'] = 'Year end date must be after start date.'

        # Single-active constraint at validation level
        if self.is_active:
            conflict = AcademicYear.objects.filter(is_active=True).exclude(pk=self.pk)
            if conflict.exists():
                errors['is_active'] = (
                    f'Cannot activate this year: "{conflict.first()}" is already active. '
                    'Deactivate it first.'
                )

        # Overlap check
        if self.starts_at and self.ended_at:
            overlapping = AcademicYear.objects.filter(
                models.Q(starts_at__range=[self.starts_at, self.ended_at]) |
                models.Q(ended_at__range=[self.starts_at, self.ended_at]) |
                models.Q(starts_at__lt=self.starts_at, ended_at__gt=self.ended_at)
            ).exclude(pk=self.pk)
            if overlapping.exists():
                errors.setdefault('starts_at', 'This year overlaps with an existing academic year.')

        if errors:
            raise ValidationError(errors)

    # ------------------------------------------------------------------
    # Save lifecycle
    # ------------------------------------------------------------------

    def save(self, *args, **kwargs):
        from django.db import transaction
        with transaction.atomic():
            today = timezone.now().date()

            if self.is_active:
                # Enforce single-active: deactivate all other active years
                AcademicYear.objects.exclude(pk=self.pk).filter(is_active=True).update(
                    is_active=False,
                    year_status=self.AcademicYearStatus.INACTIVE,
                )
                self.year_status = self.AcademicYearStatus.ACTIVE
            else:
                if self.year_status != self.AcademicYearStatus.ARCHIVED:
                    self.year_status = self.AcademicYearStatus.INACTIVE

            # Auto-archive when past end date
            if self.ended_at and self.ended_at < today:
                if self.year_status != self.AcademicYearStatus.ARCHIVED:
                    self.year_status = self.AcademicYearStatus.ARCHIVED
                    self.archived_at = timezone.now()
                self.is_active = False

                # Atomically lock & deactivate all terms that belong to this year
                if self.pk:
                    AcademicTerm.objects.filter(year_id=self.pk).update(
                        is_active=False,
                        is_locked=True,
                        term_status=AcademicTerm.AcademicTermStatus.INACTIVE,
                    )

            self.full_clean()
            super().save(*args, **kwargs)

    @staticmethod
    def get_year_suggestions():
        """
        Dynamically generates academic year choices based on the current date.
        Returns a list of tuples (year_str, year_str) for the next 10 years.
        """
        from django.utils import timezone
        current_year = timezone.now().year
        start = current_year - 1
        choices = []
        for i in range(11):
            year_str = f"{start + i}/{start + i + 1}"
            choices.append((year_str, year_str))
        return choices

    def __str__(self):
        status = self.year_status or ('Active' if self.is_active else 'Inactive')
        return f"{self.year} ({status})"

    class Meta:
        verbose_name_plural = "Academic Years"
        ordering = ['-year']



class AcademicTerm(models.Model):
    class AcademicTermStatus(models.TextChoices):
        ACTIVE = 'ACTIVE', 'Active'
        INACTIVE = 'INACTIVE', 'Inactive'

    class AcademicTermChoices(models.TextChoices):
        FIRST_TERM = 'FIRST_TERM', 'First Term'
        SECOND_TERM = 'SECOND_TERM', 'Second Term'
        THIRD_TERM = 'THIRD_TERM', 'Third Term'
    year = models.ForeignKey(AcademicYear, on_delete=models.CASCADE, blank=True, null=True, related_name='terms')
    term = models.CharField(choices = AcademicTermChoices.choices, max_length=100, blank=True, null=True)
    term_status = models.CharField(choices=AcademicTermStatus.choices, max_length=20, blank=True, null=True)
    starts_on = models.DateField(
        blank=True,
        null=True,
        help_text="Inclusive first date covered by this term's attendance register.",
    )
    ends_on = models.DateField(
        blank=True,
        null=True,
        help_text="Inclusive last date covered by this term's attendance register.",
    )
    created_at = models.DateTimeField(auto_now_add=True) 
    updated_at = models.DateTimeField(auto_now=True)
    ended_at = models.DateField(
        blank=True,
        null=True,
        help_text="The actual date this term was formally closed/archived in the system. Once set, this term and all related data are locked."
    )
    is_active = models.BooleanField(default=False)
    is_locked = models.BooleanField(
        default=False,
        help_text="Admin-mandated freeze: prevents all grade edits (even for active terms)"
    )

    def clean(self):
        errors = {}

        if self.pk:
            orig = AcademicTerm.objects.filter(pk=self.pk).first()
            if orig and orig.ended_at and self.ended_at:
                raise ValidationError("This term has ended. No further changes can be made unless you reopen it by clearing the ended_at date.")

        if self.starts_on and self.ends_on and self.starts_on > self.ends_on:
            errors['ends_on'] = 'Term end date must be on or after the start date.'

        # Prevent duplicate terms for the same year at the validation level
        if self.year and self.term:
            duplicate = AcademicTerm.objects.filter(
                year=self.year, 
                term=self.term
            ).exclude(pk=self.pk)
            if duplicate.exists():
                errors['term'] = f"The {self.get_term_display()} already exists for the {self.year.year} academic year."

        # 1. Unique Start Dates constraint
        if self.starts_on:
            start_duplicate = AcademicTerm.objects.filter(starts_on=self.starts_on).exclude(pk=self.pk)
            if start_duplicate.exists():
                errors['starts_on'] = f"The start date {self.starts_on} is already assigned to another term ({start_duplicate.first()})."

        # 2. Unique End Dates constraint
        if self.ends_on:
            end_duplicate = AcademicTerm.objects.filter(ends_on=self.ends_on).exclude(pk=self.pk)
            if end_duplicate.exists():
                errors['ends_on'] = f"The end date {self.ends_on} is already assigned to another term ({end_duplicate.first()})."

        # 3. Cross-field check: Ensure start and end are not the same (optional but logical)
        if self.starts_on and self.ends_on and self.starts_on == self.ends_on:
            errors['ends_on'] = "A term cannot start and end on the same exact day."

        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        from django.db import transaction
        self.full_clean()
        with transaction.atomic():
            # SINGLE-ACTIVE CONSTRAINT: Only one AcademicTerm can be active at a time.
            # When this term is activated, deactivate all others.
            if self.is_active:
                AcademicTerm.objects.exclude(pk=self.pk).filter(is_active=True).update(
                    is_active=False, term_status=self.AcademicTermStatus.INACTIVE
                )
                self.term_status = self.AcademicTermStatus.ACTIVE
            else:
                self.term_status = self.AcademicTermStatus.INACTIVE
            
            # If locking, also deactivate (locked terms should not be current)
            if self.is_locked:
                self.is_active = False
                self.term_status = self.AcademicTermStatus.INACTIVE
            
            super().save(*args, **kwargs)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['year', 'term'],
                name='unique_term_per_year'
            ),
            models.UniqueConstraint(
                fields=['starts_on'],
                name='unique_term_start_date'
            ),
            models.UniqueConstraint(
                fields=['ends_on'],
                name='unique_term_end_date'
            )
        ]

    def __str__(self):
        return f"{self.term} ({self.term_status}) for the {self.year} academic year"


class SchoolForm(models.Model):
    name = models.CharField(max_length=50, unique=True, help_text="e.g., Basic 7")
    code = models.CharField(max_length=10, unique=True, help_text="e.g., B7")
    department = models.ForeignKey('Department', on_delete=models.CASCADE, related_name='forms', null=True)

    def __str__(self):
        dept_code = self.department.name if self.department else "NO DEPT"
        return f"[{dept_code}] {self.name}"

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
    # We use 'user' instead of 'student' for clarity and remove 'parent_link'
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='student_profile')
    admission_number = models.CharField(max_length=20, unique=True, blank=True, null=True)
    admission_date = models.DateField(blank=True, null=True)
    form = models.ForeignKey(SchoolForm, on_delete=models.SET_NULL, blank=False, null=True, related_name='students')
    is_active = models.BooleanField(default=True)
    is_alumnus = models.BooleanField(default=False)
    department = models.ForeignKey('Department', on_delete=models.SET_NULL, blank=True, null=True, related_name='students')
    elective_subjects = models.ManyToManyField('Subject', help_text="Used for subjects like Twi vs. Ewe where students choose one.", blank=True, related_name='elective_students')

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

    def save(self, *args, **kwargs):
        if not self.admission_number:
            year = timezone.now().year
            # Find the highest admission number for this year to avoid duplicates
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
    department = models.ForeignKey('Department', on_delete=models.PROTECT, related_name='student_enrollments')
    status = models.CharField(
        max_length=20,
        choices=EnrollmentStatus.choices,
        default=EnrollmentStatus.ACTIVE,
    )
    is_current = models.BooleanField(default=False)
    started_at = models.DateField(blank=True, null=True)
    ended_at = models.DateField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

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

    class Meta:
        verbose_name = 'Assign Form to Student'
        verbose_name_plural = 'Assign Form to Student'
        ordering = ['-academic_year__year', '-is_current', 'student_id']
        constraints = [
            models.UniqueConstraint(
                fields=['student', 'academic_year'],
                name='unique_student_academic_year_enrollment',
            ),
            models.UniqueConstraint(
                fields=['student'],
                condition=models.Q(is_current=True),
                name='unique_current_enrollment_per_student',
            ),
        ]
        indexes = [
            models.Index(fields=['academic_year', 'form']),
            models.Index(fields=['student', 'is_current']),
        ]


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
        PRIMARY_EDUCATION = 'PRIMARY_EDUCATION','Primary Education',
        EARLY_CHILDHOOD_EDUCATION = 'EARLY_CHILDHOOD_EDUCATION', 'Early Childhood Education'
        OTHER = 'OTHER', 'Other'

    # --- Identity & Core ---
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='teacher_profile')
    employee_id = models.CharField(max_length=20, help_text='Leave Blank. It will be created upon saving the current teacher"s details', unique=True, blank=True, null=True)
    hire_date = models.DateField(blank=True, null=True)
    is_active = models.BooleanField(default=True)
    department = models.ForeignKey('Department', on_delete=models.SET_NULL, blank=False, null=True, related_name='teachers')

    # --- Professional Details ---
    qualification = models.CharField(choices=TeacherQualification.choices, max_length=200,  help_text="e.g., Diploma, Bachelor, Masters, PhD", blank=False, null=True)
    specialization = models.CharField(choices=TeacherSpecialization.choices, max_length=200, help_text="Primary subject area", blank=False, null=True) 
    
    # --- Contact ---
    phone_number = models.CharField(max_length=15, blank=True, null=True)
    address = models.TextField(blank=True, null=True)
    gps_address = models.CharField(max_length=100, blank=True, null=True, help_text="Ghana Post GPS Address")
    house_number = models.CharField(max_length=100, blank=True, null=True, help_text='House Number')
    profile_picture = models.ImageField(upload_to='images/teachers/profile_pictures/', blank=True, null=True)


    # salary_details
    account_provider_name = models.CharField(choices = BankPaymentChannel.choices, max_length=200, help_text="e.g., GCB, STANBIC, CALBANK, etc", blank=True, null=True)
    account_number = models.CharField(max_length=200, blank=True, null=True)
    account_holder_name = models.CharField(max_length=200, blank=True, null=True)


    # --- Metadata ---
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        if not self.employee_id:
            year = timezone.now().year
            # Find the highest employee ID for this year to avoid duplicates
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
        return f"{self.user.get_full_name()} ({self.employee_id})"

    


class Subject(models.Model):
    """
    Subject model with department-specific suffix enforcement.
    
    As part of the naming convention system, all subjects must include a department-based suffix.
    Format: "Subject Name (DEPT)" where DEPT is EG, LP, UP, or JHS
    Examples: "English Language (LP)", "Mathematics (JHS)", "RME (EG)"
    
    This replaces the previous SubjectName.choices enum to allow flexible naming
    while enforcing the new department suffix convention via model validation.
    """
    # ⬆️ BREAKING CHANGE: Removed SubjectName TextChoices enum
    # Now supports free-form subject names with department suffixes
    
    name = models.CharField(
        max_length=100,
        help_text="Subject name with department suffix. Format: 'Subject Name (DEPT)' e.g., 'Mathematics (LP)'"
    )
    code = models.CharField(max_length=20, help_text="e.g., MATH-LP, ENG-JHS (uppercase, no spaces, with department suffix)")
    description = models.TextField(blank=True)
    is_core = models.BooleanField(default=True)
    is_elective = models.BooleanField(default=False, help_text="If True, subject is optional; marked with [ELECTIVE] in name if True")
    
    # This is the "Lock" that connects the subject to the administrative block
    department = models.ForeignKey('Department', on_delete=models.CASCADE, related_name='subjects', blank=True, null=True)
    
    # Define which levels (Forms) study this subject
    forms = models.ManyToManyField(SchoolForm, related_name='subjects', blank=True)

    class Meta:
        unique_together = (('name', 'department'), ('code', 'department'))

    def __str__(self):
        # ⬆️ CHANGED: No longer uses get_name_display() since choices removed
        # Now returns the free-form name with department
        dept_name = self.department.name if self.department else "No Dept"
        return f"{self.name} ({dept_name})"

class SubjectAssignmentToTeacher(models.Model):
    teacher = models.ForeignKey(TeacherProfile, on_delete=models.CASCADE)
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE)
    form = models.ForeignKey(SchoolForm, on_delete=models.CASCADE, related_name='assignments')
    term = models.ForeignKey(AcademicTerm, on_delete=models.CASCADE)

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

    class Meta:
        verbose_name = 'Assign Subject to Teacher'
        verbose_name_plural = 'Assign Subject to Teacher'
        constraints = [
            models.UniqueConstraint(
                fields=['subject', 'form', 'term'],
                name='unique_subject_form_term_assignment',
            ),
        ]


class FormAssignmentToTeacher(models.Model):
    """
    Form Tutor Assignment: Assigns a teacher as the class advisor/tutor for a whole form/class.
    
    This is distinct from SubjectAssignmentToTeacher:
    - Form Tutor: responsible for the ENTIRE class, pastoral care, attendance
    - Subject Teacher: teaches a specific SUBJECT to this class
    
    Permissions:
    - Form Tutor: Can VIEW all grades for their form (read-only)
    - Subject Teacher: Can VIEW + WRITE grades for their subject (read+write)
    
    If removed: set is_active=False (don't delete) to preserve audit trail and history.
    """
    teacher = models.ForeignKey(TeacherProfile, on_delete=models.CASCADE, related_name='form_assignments')
    form = models.ForeignKey(SchoolForm, on_delete=models.CASCADE, related_name='form_tutors')
    term = models.ForeignKey(AcademicTerm, on_delete=models.CASCADE, related_name='form_assignments')
    
    # Turnover handling
    is_active = models.BooleanField(default=True, help_text="Set to False when teacher leaves; don't delete for audit trail")
    assigned_date = models.DateTimeField(auto_now_add=True)
    removed_date = models.DateTimeField(null=True, blank=True, help_text="Date when removed from this form")

    def clean(self):
        """Validate form tutor assignment"""
        errors = {}

        if self.term_id and self.term.ended_at:
            raise ValidationError("This term has ended. No further changes can be made to its records.")

        # Check teacher and form are in same department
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

    class Meta:
        verbose_name = 'Assign Class to Teacher'
        verbose_name_plural = 'Assign Class to Teacher'
        # Only ONE active form tutor per form per term
        constraints = [
            models.UniqueConstraint(
                fields=['form', 'term', 'is_active'],
                condition=models.Q(is_active=True),
                name='unique_active_form_tutor_per_term',
            ),
        ]
        indexes = [
            models.Index(fields=['teacher', 'is_active']),
            models.Index(fields=['form', 'is_active']),
        ]


class ClassTeacherRemark(models.Model):
    class EntryStatus(models.TextChoices):
        EMPTY = 'EMPTY', 'Empty'
        DRAFT = 'DRAFT', 'Draft'
        COMPLETE = 'COMPLETE', 'Complete'

    class ConductRating(models.TextChoices):
        EXCELLENT = 'EXCELLENT', 'Excellent'
        VERY_GOOD = 'VERY_GOOD', 'Very Good'
        GOOD = 'GOOD', 'Good'
        FAIR = 'FAIR', 'Fair'
        NEEDS_IMPROVEMENT = 'NEEDS_IMPROVEMENT', 'Needs Improvement'

    student = models.ForeignKey(StudentProfile, on_delete=models.PROTECT, related_name='class_teacher_remarks')
    enrollment = models.ForeignKey(StudentEnrollment, on_delete=models.PROTECT, related_name='class_teacher_remarks')
    term = models.ForeignKey(AcademicTerm, on_delete=models.PROTECT, related_name='class_teacher_remarks')
    form_assignment = models.ForeignKey(
        FormAssignmentToTeacher,
        on_delete=models.PROTECT,
        related_name='class_teacher_remarks',
    )
    conduct_rating = models.CharField(
        max_length=20,
        choices=ConductRating.choices,
        blank=True,
        help_text='Structured conduct assessment for the student in this term.',
    )
    remark = models.TextField(
        blank=True,
        help_text='Narrative class teacher remark for the student in this term.',
    )
    status = models.CharField(
        max_length=20,
        choices=EntryStatus.choices,
        default=EntryStatus.EMPTY,
        editable=False,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def clean(self):
        errors = {}

        if getattr(self, 'term_id', None) and self.term.ended_at:
            raise ValidationError("This term has ended. No further changes can be made to its records.")

        if self.enrollment_id and self.student_id and self.enrollment.student_id != self.student_id:
            errors['enrollment'] = 'Selected enrollment does not belong to this student.'

        if self.form_assignment_id and self.term_id and self.form_assignment.term_id != self.term_id:
            errors['form_assignment'] = 'Form assignment term must match the selected term.'

        if self.enrollment_id and self.term_id and self.enrollment.academic_year_id != self.term.year_id:
            errors['enrollment'] = 'Enrollment academic year must match the selected term year.'

        if self.enrollment_id and self.form_assignment_id and self.enrollment.form_id != self.form_assignment.form_id:
            errors['form_assignment'] = 'Form assignment must match the student enrollment form.'

        if errors:
            raise ValidationError(errors)

    def recompute_status(self):
        remark_text = (self.remark or '').strip()
        has_remark = bool(remark_text)
        has_conduct = bool(self.conduct_rating)

        if has_remark and has_conduct:
            self.status = self.EntryStatus.COMPLETE
        elif has_remark or has_conduct:
            self.status = self.EntryStatus.DRAFT
        else:
            self.status = self.EntryStatus.EMPTY

        self.remark = remark_text

    def save(self, *args, **kwargs):
        self.recompute_status()
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.student} - Class Teacher Remark ({self.term})"

    class Meta:
        ordering = ['student__user__last_name', 'student__user__first_name', 'student__admission_number']
        constraints = [
            models.UniqueConstraint(
                fields=['student', 'term'],
                name='unique_class_teacher_remark_per_student_term',
            ),
        ]


class SchoolCalendarDay(models.Model):
    class DayStatus(models.TextChoices):
        OPEN = 'OPEN', 'Open'
        HOLIDAY = 'HOLIDAY', 'Holiday'
        CLOSED = 'CLOSED', 'Closed'

    term = models.ForeignKey(AcademicTerm, on_delete=models.PROTECT, related_name='calendar_days')
    date = models.DateField()
    week_number = models.PositiveIntegerField(
        editable=False,
        db_index=True,
        help_text='Auto-calculated sequential register week within the term.',
    )
    day_status = models.CharField(
        max_length=20,
        choices=DayStatus.choices,
        default=DayStatus.OPEN,
    )
    label = models.CharField(
        max_length=120,
        blank=True,
        help_text='Required for holidays or closure days. This is the vertical day label in the register.',
    )
    notes = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def _expected_week_number(self):
        if not self.term_id or not self.date or not self.term.starts_on:
            return None
        return ((self.date - self.term.starts_on).days // 7) + 1

    def clean(self):
        errors = {}

        if getattr(self, 'term_id', None) and self.term.ended_at:
            raise ValidationError("This term has ended. No further changes can be made to its records.")

        label = (self.label or '').strip()

        if self.term_id:
            if not self.term.starts_on or not self.term.ends_on:
                errors['term'] = 'Set both term start and end dates before creating attendance calendar days.'

        if self.date:
            if self.date.weekday() > 4:
                errors['date'] = 'Attendance register calendar currently supports Monday to Friday only.'

            if self.term_id and self.term.starts_on and self.date < self.term.starts_on:
                errors['date'] = 'Calendar day cannot be earlier than the term start date.'

            if self.term_id and self.term.ends_on and self.date > self.term.ends_on:
                errors['date'] = 'Calendar day cannot be later than the term end date.'

        if self.day_status in {self.DayStatus.HOLIDAY, self.DayStatus.CLOSED} and not label:
            errors['label'] = 'Holiday and closure days require a visible label.'

        if self.day_status == self.DayStatus.OPEN and label:
            errors['label'] = 'Leave the label blank for open school days.'

        if errors:
            raise ValidationError(errors)

        expected_week_number = self._expected_week_number()
        if expected_week_number is not None:
            self.week_number = expected_week_number

        self.label = label

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        suffix = self.label or self.get_day_status_display()
        return f"{self.date.isoformat()} - {suffix} ({self.term})"

    class Meta:
        ordering = ['date']
        constraints = [
            models.UniqueConstraint(
                fields=['term', 'date'],
                name='unique_calendar_day_per_term',
            ),
        ]
        indexes = [
            models.Index(fields=['term', 'week_number', 'date']),
            models.Index(fields=['term', 'day_status']),
        ]


class ClassAttendanceSession(models.Model):
    form_assignment = models.ForeignKey(
        FormAssignmentToTeacher,
        on_delete=models.PROTECT,
        related_name='attendance_sessions',
    )
    term = models.ForeignKey(
        AcademicTerm,
        on_delete=models.PROTECT,
        related_name='attendance_sessions',
    )
    calendar_day = models.ForeignKey(
        SchoolCalendarDay,
        on_delete=models.PROTECT,
        related_name='attendance_sessions',
    )
    marked_by = models.ForeignKey(
        TeacherProfile,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='attendance_sessions_marked',
    )
    is_submitted = models.BooleanField(default=False)
    submitted_at = models.DateTimeField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def clean(self):
        errors = {}

        if getattr(self, 'term_id', None) and self.term.ended_at:
            raise ValidationError("This term has ended. No further changes can be made to its records.")

        if self.form_assignment_id and self.term_id and self.form_assignment.term_id != self.term_id:
            errors['form_assignment'] = 'Attendance session term must match the class-teacher assignment term.'

        if self.calendar_day_id and self.term_id and self.calendar_day.term_id != self.term_id:
            errors['calendar_day'] = 'Attendance session term must match the selected calendar day term.'

        if self.calendar_day_id and self.calendar_day.day_status != SchoolCalendarDay.DayStatus.OPEN:
            errors['calendar_day'] = 'Attendance sessions can only be created for open school days.'

        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        if self.is_submitted and not self.submitted_at:
            self.submitted_at = timezone.now()
        elif not self.is_submitted:
            self.submitted_at = None

        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.form_assignment.form} attendance on {self.calendar_day.date}"

    class Meta:
        ordering = ['calendar_day__date', 'form_assignment__form__name']
        constraints = [
            models.UniqueConstraint(
                fields=['form_assignment', 'calendar_day'],
                name='unique_attendance_session_per_form_day',
            ),
        ]
        indexes = [
            models.Index(fields=['term', 'calendar_day']),
            models.Index(fields=['form_assignment', 'is_submitted']),
        ]


class StudentAttendanceRecord(models.Model):
    class AttendanceStatus(models.TextChoices):
        PRESENT = 'PRESENT', 'Present'
        ABSENT = 'ABSENT', 'Absent'
        LATE = 'LATE', 'Late'
        EXCUSED = 'EXCUSED', 'Excused'
        MEDICAL = 'MEDICAL', 'Medical'
        UNAUTHORIZED_ABSENT = 'UNAUTHORIZED_ABSENT', 'Unauthorized Absent'

    session = models.ForeignKey(
        ClassAttendanceSession,
        on_delete=models.PROTECT,
        related_name='student_records',
    )
    student = models.ForeignKey(
        StudentProfile,
        on_delete=models.PROTECT,
        related_name='attendance_records',
    )
    enrollment = models.ForeignKey(
        StudentEnrollment,
        on_delete=models.PROTECT,
        related_name='attendance_records',
    )
    attendance_status = models.CharField(
        max_length=20,
        choices=AttendanceStatus.choices,
    )
    marked_by = models.ForeignKey(
        'TeacherProfile',
        on_delete=models.SET_NULL,
        null=True,
        related_name='attendance_marks_created'
    )
    remark = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    # Bug 2.2: Optimistic Locking version
    version = models.PositiveIntegerField(default=1, editable=False)
    # Bug 3.1: Support for append-only "latest" lookup
    is_current = models.BooleanField(default=True, db_index=True)

    @property
    def counts_as_attended(self):
        return self.attendance_status in {
            self.AttendanceStatus.PRESENT,
            self.AttendanceStatus.LATE,
            self.AttendanceStatus.MEDICAL,
        }

    def clean(self):
        errors = {}

        if getattr(self, 'session_id', None) and getattr(self.session, 'term_id', None) and self.session.term.ended_at:
            raise ValidationError("This term has ended. No further changes can be made to its records.")

        if self.enrollment_id and self.student_id and self.enrollment.student_id != self.student_id:
            errors['enrollment'] = 'Attendance enrollment must belong to the selected student.'

        if self.session_id and self.enrollment_id and self.enrollment.academic_year_id != self.session.term.year_id:
            errors['enrollment'] = 'Attendance enrollment year must match the attendance session term year.'

        if self.session_id and self.enrollment_id and self.enrollment.form_id != self.session.form_assignment.form_id:
            errors['enrollment'] = 'Attendance enrollment form must match the class attendance session form.'

        if self.session_id and self.session.calendar_day.day_status != SchoolCalendarDay.DayStatus.OPEN:
            errors['session'] = 'Student attendance records can only exist for open school days.'

        # Bug 5.1: Ownership validation at model level
        if self.session_id and self.marked_by_id:
            if self.session.form_assignment.teacher_id != self.marked_by_id:
                errors['marked_by'] = 'Only the assigned teacher can mark attendance for this session.'

        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.remark = (self.remark or '').strip()
        if not self.pk:
            # Ensure new records for a student/session combo deprecate old ones
            StudentAttendanceRecord.objects.filter(
                session=self.session,
                student=self.student,
                is_current=True
            ).update(is_current=False)
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.student} - {self.session.calendar_day.date}: {self.get_attendance_status_display()}"

    class Meta:
        ordering = ['student__user__last_name', 'student__user__first_name', 'student__admission_number']
        indexes = [
            models.Index(fields=['session', 'attendance_status']),
            models.Index(fields=['student', 'attendance_status']),
            models.Index(fields=['session', 'student', 'is_current']),
        ]


class AttendanceAuditLog(models.Model):
    """
    Immutable log for attendance changes to satisfy GES inspections.
    """
    attendance_record = models.ForeignKey(
        StudentAttendanceRecord, on_delete=models.CASCADE, related_name='audit_logs'
    )
    old_status = models.CharField(max_length=20, choices=StudentAttendanceRecord.AttendanceStatus.choices, null=True)
    new_status = models.CharField(max_length=20, choices=StudentAttendanceRecord.AttendanceStatus.choices)
    changed_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    changed_at = models.DateTimeField(auto_now_add=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.TextField(blank=True)

    class Meta:
        ordering = ['-changed_at']


class Department(models.Model):
    class DepartmentChoices(models.TextChoices):
        EARLY_GRADE = 'EARLY_GRADE', 'Early Grade'
        LOWER_PRIMARY = 'LOWER_PRIMARY', 'Lower Primary'
        UPPER_PRIMARY = 'UPPER_PRIMARY', 'Upper Primary'
        JHS = 'JHS', 'Jhs'
    name = models.CharField(choices=DepartmentChoices.choices, unique=True, max_length=50)
    head_of_department = models.ForeignKey(TeacherProfile, on_delete=models.SET_NULL, blank=True, null=True, related_name='department_headed')
    
    def __str__(self):
        return self.get_name_display()

class GradeResult(models.Model):
    class EntryStatus(models.TextChoices):
        EMPTY = 'EMPTY', 'Empty'
        IN_PROGRESS = 'IN_PROGRESS', 'In Progress'
        COMPLETE = 'COMPLETE', 'Complete'

    RAW_SCORE_FIELDS = ('test_1', 'group_work', 'test_2', 'project_work', 'exam_score')

    student = models.ForeignKey(StudentProfile, on_delete=models.PROTECT, related_name='grades')
    subject = models.ForeignKey(Subject, on_delete=models.PROTECT)
    term = models.ForeignKey(AcademicTerm, on_delete=models.PROTECT)
    assignment = models.ForeignKey(
        SubjectAssignmentToTeacher,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='grade_results',
    )
    enrollment = models.ForeignKey(
        StudentEnrollment,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='grade_results',
    )
    
    # --- Raw CA Components (Max 15 each with Guardrails) ---
    test_1 = models.DecimalField(
        verbose_name="Test 1 (15)", max_digits=4, decimal_places=1, default=None, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(15)],
        help_text="Max: 15"
    )
    group_work = models.DecimalField(
        verbose_name="Group Work (15)", max_digits=4, decimal_places=1, default=None, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(15)],
        help_text="Max: 15"
    )
    test_2 = models.DecimalField(
        verbose_name="Test 2 (15)", max_digits=4, decimal_places=1, default=None, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(15)],
        help_text="Max: 15"
    )
    project_work = models.DecimalField(
        verbose_name="Project Work (15)", max_digits=4, decimal_places=1, default=None, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(15)],
        help_text="Max: 15"
    )
    
    # --- Raw Exam (Max 100 with Guardrail) ---
    exam_score = models.DecimalField(
        verbose_name="Exam Score (100)", max_digits=4, decimal_places=1, default=None, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
        help_text="Max: 100"
    )

    entry_status = models.CharField(
        max_length=20,
        choices=EntryStatus.choices,
        default=EntryStatus.EMPTY,
        db_index=True,
        help_text="Lifecycle state for this grade row: empty, in progress, or complete."
    )
    
    @property
    def ca_subtotal(self):
        return sum(
            (self.get_decimal_score(field) or Decimal('0') for field in self.RAW_SCORE_FIELDS[:4]),
            Decimal('0')
        )

    def get_decimal_score(self, field_name):
        value = getattr(self, field_name)
        if value is None:
            return None
        if isinstance(value, Decimal):
            return value
        return Decimal(str(value))

    @property
    def entered_component_count(self):
        return sum(1 for field in self.RAW_SCORE_FIELDS if getattr(self, field) is not None)

    @property
    def has_any_scores(self):
        return self.entered_component_count > 0

    @property
    def is_complete(self):
        return self.entry_status == self.EntryStatus.COMPLETE

    @property
    def completion_percentage(self):
        return round((self.entered_component_count / len(self.RAW_SCORE_FIELDS)) * 100)

    # --- Weighted Results (Stored for Performance) ---
    ca_weighted = models.DecimalField(max_digits=5, decimal_places=2, editable=False, default=None, null=True, blank=True)
    exam_weighted = models.DecimalField(max_digits=5, decimal_places=2, editable=False, default=None, null=True, blank=True)
    total_score = models.DecimalField(max_digits=5, decimal_places=2, editable=False, default=None, null=True, blank=True)
    grade_letter = models.CharField(max_length=5, editable=False, blank=True)

    def __str__(self):
        return f"{self.subject} Grade"

    def clear_calculated_fields(self):
        self.ca_weighted = None
        self.exam_weighted = None
        self.total_score = None
        self.grade_letter = ''

    def recalculate_totals(self):
        """
        SERVER-SIDE CALCULATION MANDATE.
        Keeps lifecycle state and computed results in sync before save.
        
        Lifecycle:
        - EMPTY: no score component entered yet
        - IN_PROGRESS: some components entered, but not all
        - COMPLETE: all five components entered, including legitimate zeroes
        """
        entered_count = self.entered_component_count

        if entered_count == 0:
            self.entry_status = self.EntryStatus.EMPTY
            self.clear_calculated_fields()
            return

        if entered_count < len(self.RAW_SCORE_FIELDS):
            self.entry_status = self.EntryStatus.IN_PROGRESS
            self.clear_calculated_fields()
            return

        self.entry_status = self.EntryStatus.COMPLETE
        self.ca_weighted = ((self.ca_subtotal / Decimal('60')) * Decimal('50')).quantize(
            Decimal('0.01'),
            rounding=ROUND_HALF_UP,
        )
        self.exam_weighted = ((self.get_decimal_score('exam_score') / Decimal('100')) * Decimal('50')).quantize(
            Decimal('0.01'),
            rounding=ROUND_HALF_UP,
        )
        self.total_score = (self.ca_weighted + self.exam_weighted).quantize(
            Decimal('1'),
            rounding=ROUND_HALF_UP,
        )
        self.grade_letter = self.get_grade_letter(self.total_score)

    def clean(self):
        errors = {}

        if getattr(self, 'term_id', None) and getattr(self, 'term', None) and self.term.ended_at:
            raise ValidationError("This term has ended. No further changes can be made to its records.")

        if self.assignment_id:
            if self.subject_id and self.assignment.subject_id != self.subject_id:
                errors['assignment'] = 'Grade assignment subject must match the selected subject.'
            if self.term_id and self.assignment.term_id != self.term_id:
                errors['assignment'] = 'Grade assignment term must match the selected term.'

        if self.enrollment_id:
            if self.student_id and self.enrollment.student_id != self.student_id:
                errors['enrollment'] = 'Grade enrollment student must match the selected student.'
            if self.term_id and self.term.year_id and self.enrollment.academic_year_id != self.term.year_id:
                errors['enrollment'] = 'Grade enrollment must belong to the same academic year as the selected term.'

        if self.assignment_id and self.enrollment_id:
            if self.assignment.form_id != self.enrollment.form_id:
                errors['assignment'] = 'Grade assignment form must match the enrollment form.'
            if self.assignment.term.year_id and self.assignment.term.year_id != self.enrollment.academic_year_id:
                errors['enrollment'] = 'Grade enrollment year must match the assignment term year.'
            if (
                self.assignment.form.department_id
                and self.enrollment.department_id
                and self.assignment.form.department_id != self.enrollment.department_id
            ):
                errors['enrollment'] = 'Grade enrollment department must match the assignment form department.'

        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.recalculate_totals()
        self.full_clean()
        super().save(*args, **kwargs)

    def get_grade_letter(self, score):
        if score >= 80: return "A1"
        if score >= 70: return "B2"
        if score >= 60: return "B3"
        if score >= 55: return "C4"
        if score >= 50: return "C5"
        if score >= 45: return "C6"
        if score >= 40: return "D7"
        if score >= 35: return "E8"
        return "F9"

    class Meta:
        unique_together = ('student', 'subject', 'term')
        indexes = [
            models.Index(fields=['assignment', 'student']),
        ]


class GradeAuditLog(models.Model):
    """
    Immutable, contextual log of all grade changes.
    Tracks: who changed what, when, from where, on which device.
    
    Purpose:
    - Accountability: Answer "Who changed this grade?"
    - Dispute resolution: Prove grade changes with IP + device + timestamp
    - Compliance: Maintain audit trail for school audits
    - Investigation: Query by teacher, term, assignment, timestamp
    
    This model is READ-ONLY in production. Audit logs are never edited or deleted.
    """
    
    grade_result = models.ForeignKey(
        GradeResult,
        on_delete=models.PROTECT,
        related_name='audit_logs',
        help_text="The grade record that was changed"
    )
    
    # Denormalized for efficient querying
    assignment = models.ForeignKey(
        SubjectAssignmentToTeacher,
        on_delete=models.PROTECT,
        help_text="Assignment (teacher-subject-form-term) for filtering"
    )
    term = models.ForeignKey(
        AcademicTerm,
        on_delete=models.PROTECT,
        help_text="Term for filtering by period"
    )
    
    teacher = models.ForeignKey(
        TeacherProfile,
        on_delete=models.SET_NULL,
        null=True,
        help_text="Teacher who made the change (SET_NULL if deleted)"
    )
    form_snapshot = models.ForeignKey(
        SchoolForm,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='grade_audit_logs',
        help_text="Class/form captured at the time of the grade change for stable audit reporting."
    )

    student_name_snapshot = models.CharField(
        max_length=255,
        blank=True,
        help_text="Student full name captured at the time of the grade change."
    )
    student_admission_number_snapshot = models.CharField(
        max_length=20,
        blank=True,
        help_text="Student admission number captured at the time of the grade change."
    )
    subject_name_snapshot = models.CharField(
        max_length=100,
        blank=True,
        help_text="Subject display name captured at the time of the grade change."
    )
    subject_code_snapshot = models.CharField(
        max_length=20,
        blank=True,
        help_text="Subject code captured at the time of the grade change."
    )
    teacher_name_snapshot = models.CharField(
        max_length=255,
        blank=True,
        help_text="Teacher full name captured at the time of the grade change."
    )
    teacher_employee_id_snapshot = models.CharField(
        max_length=20,
        blank=True,
        help_text="Teacher employee ID captured at the time of the grade change."
    )
    form_name_snapshot = models.CharField(
        max_length=50,
        blank=True,
        help_text="Form name captured at the time of the grade change."
    )
    form_code_snapshot = models.CharField(
        max_length=10,
        blank=True,
        help_text="Form code captured at the time of the grade change."
    )
    term_name_snapshot = models.CharField(
        max_length=100,
        blank=True,
        help_text="Term label captured at the time of the grade change."
    )
    academic_year_snapshot = models.CharField(
        max_length=9,
        blank=True,
        help_text="Academic year label captured at the time of the grade change."
    )
    
    # What changed?
    FIELD_CHOICES = [
        ('test_1', 'Test 1'),
        ('group_work', 'Group Work'),
        ('test_2', 'Test 2'),
        ('project_work', 'Project Work'),
        ('exam_score', 'Exam Score'),
    ]
    field_name = models.CharField(
        max_length=50,
        choices=FIELD_CHOICES,
        help_text="Which grade component changed"
    )
    
    old_value = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        null=True,
        blank=True,
        help_text="Previous value (null if creating new record)"
    )
    new_value = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        null=True,
        blank=True,
        help_text="New value after change"
    )
    
    # Device context
    ip_address = models.GenericIPAddressField(
        null=True,
        blank=True,
        help_text="Request IP address for device identification"
    )
    user_agent = models.TextField(
        blank=True,
        help_text="Browser/device user agent string"
    )
    
    # Optional context
    reason = models.CharField(
        max_length=200,
        blank=True,
        help_text="Optional: Why was this changed? (e.g., 'Marking error', 'Student appeal')"
    )
    
    changed_at = models.DateTimeField(
        auto_now_add=True,
        help_text="When the change occurred (auto-set)"
    )
    
    class Meta:
        ordering = ['-changed_at']
        verbose_name = "Grade Audit Log"
        verbose_name_plural = "Grade Audit Logs"
        # Index for efficient filtering by (assignment, term) and (teacher, changed_at)
        indexes = [
            models.Index(fields=['assignment', 'term']),
            models.Index(fields=['teacher', 'changed_at']),
            models.Index(fields=['term', 'changed_at']),
            models.Index(fields=['form_snapshot', 'changed_at']),
        ]
    
    def __str__(self):
        return f"{self.teacher} → {self.field_name}: {self.old_value} → {self.new_value} ({self.changed_at.strftime('%Y-%m-%d %H:%M')})"
