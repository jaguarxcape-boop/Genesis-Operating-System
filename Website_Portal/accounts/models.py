from django.db import models
from django.contrib.auth.models import AbstractUser

class User(AbstractUser):
    """
    Core User model for St. Francis Portal.
    Handles authentication and Role-Based Access Control (RBAC).
    """
    class Role(models.TextChoices):
        ADMIN = 'ADMIN', 'Admin'
        TEACHER = 'TEACHER', 'Teacher'
        ACCOUNTANT = 'ACCOUNTANT', 'Accountant'
        STUDENT = 'STUDENT', 'Student'
        PARENT = 'PARENT', 'Parent'

    # In West African school systems, 'surname' is the standard for 'last_name'.
    # AbstractUser already provides 'first_name' and 'last_name'.
    other_names = models.CharField(max_length=100, blank=True, null=True)
    
    role = models.CharField(
        max_length=20, 
        choices=Role.choices, 
        default=Role.STUDENT
    )
    
    # All users require approval by default.
    is_approved = models.BooleanField(default=False)
    
    # Authentication Configuration
    REQUIRED_FIELDS = ['first_name', 'last_name']

    def __str__(self):
        full_name = f"{self.last_name}, {self.first_name}"
        if self.other_names:
            full_name += f" {self.other_names}"
        return f"{full_name} ({self.get_role_display()})"
    
    def save(self, *args, **kwargs):
        # Superusers are automatically admins and approved
        if self.is_superuser:
            self.role = self.Role.ADMIN
            self.is_approved = True
        elif self.is_staff and self.role == self.Role.ADMIN:
            self.is_approved = True
        super().save(*args, **kwargs)

    class Meta:
        db_table = 'portal_user' # Preserve existing table mapping for migrations
