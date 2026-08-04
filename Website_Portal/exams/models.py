from django.db import models
from django.core.validators import MinValueValidator, MaxValueValidator
from portal.mixins import TenantAwareModel
from academics.models import AcademicYear, Subject
from students.models import StudentProfile

class MockGradingSystem(TenantAwareModel):
    """
    A container for a set of grading boundaries.
    Allows admins to have multiple schemes (e.g. 'BECE Standard', 'Internal Mock').
    """
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True, null=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'exams_mockgradingsystem'
        verbose_name = "Mock Grading System"
        constraints = [
            models.UniqueConstraint(fields=['school', 'name'], name='unique_system_name_per_school')
        ]

    def __str__(self):
        return self.name


class MockGradingScale(TenantAwareModel):
    """
    Custom grading boundaries tied to a specific Grading System.
    """
    system = models.ForeignKey(MockGradingSystem, on_delete=models.CASCADE, related_name='scales', null=True, blank=True)
    min_score = models.DecimalField(max_digits=5, decimal_places=2)
    max_score = models.DecimalField(max_digits=5, decimal_places=2)
    grade_label = models.CharField(max_length=10, help_text="e.g. 1, 2, A, B")
    remark = models.CharField(max_length=50, blank=True, null=True)

    class Meta:
        db_table = 'exams_mockgradingscale'
        ordering = ['-min_score']

    def __str__(self):
        system_name = self.system.name if self.system else "Unassigned System"
        return f"{self.grade_label} ({self.min_score}-{self.max_score}) in {system_name}"


class MockExamination(TenantAwareModel):
    """
    An independent mock examination session.
    Links to a specific grading system for result interpretation.
    """
    name = models.CharField(max_length=200)
    academic_year = models.ForeignKey(AcademicYear, on_delete=models.CASCADE, related_name='mock_exams')
    target_form = models.ForeignKey('academics.SchoolForm', on_delete=models.CASCADE, related_name='mock_exams', null=True) # Temporarily null for migration
    grading_system = models.ForeignKey(
        MockGradingSystem, 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True,
        related_name='mock_exams'
    )
    date_conducted = models.DateField(null=True, blank=True)
    description = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'exams_mockexamination'
        ordering = ['-date_conducted', '-created_at']
        constraints = [
            models.UniqueConstraint(
                fields=['school', 'academic_year', 'target_form', 'name'], 
                name='unique_mock_name_per_year_and_class'
            )
        ]
        permissions = [
            ("manage_mock_exams", "Can manage and configure mock examinations"),
        ]

    def __str__(self):
        return f"{self.name} ({self.academic_year})"


class MockResult(TenantAwareModel):
    """
    Individual scores for a student in a specific subject for a mock exam.
    """
    mock_exam = models.ForeignKey(MockExamination, on_delete=models.CASCADE, related_name='results')
    student = models.ForeignKey(StudentProfile, on_delete=models.CASCADE, related_name='mock_results')
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name='mock_results')
    
    score = models.DecimalField(
        max_digits=5, 
        decimal_places=2, 
        validators=[MinValueValidator(0), MaxValueValidator(100)]
    )
    
    grade = models.CharField(max_length=10, blank=True, null=True)
    
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'exams_mockresult'
        constraints = [
            models.UniqueConstraint(
                fields=['mock_exam', 'student', 'subject'], 
                name='unique_mock_result_per_student_subject'
            )
        ]

    def save(self, *args, **kwargs):
        # Auto-calculate grade based on the system linked to the mock exam
        if not self.grade and self.mock_exam.grading_system:
            scale = MockGradingScale.unfiltered_objects.filter(
                system=self.mock_exam.grading_system,
                min_score__lte=self.score,
                max_score__gte=self.score
            ).first()
            if scale:
                self.grade = scale.grade_label
        
        super().save(*args, **kwargs)
