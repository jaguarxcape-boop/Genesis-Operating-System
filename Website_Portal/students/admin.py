from django.contrib import admin
from .models import StudentProfile, StudentEnrollment, PromotionDecision

@admin.register(StudentProfile)
class StudentProfileAdmin(admin.ModelAdmin):
    list_display = ['user', 'admission_number', 'form', 'department', 'is_active']
    list_filter = ['is_active', 'department', 'form']
    search_fields = ['admission_number', 'user__first_name', 'user__last_name']

@admin.register(StudentEnrollment)
class StudentEnrollmentAdmin(admin.ModelAdmin):
    list_display = ['student', 'form', 'academic_year', 'status', 'is_current']
    list_filter = ['is_current', 'academic_year', 'status', 'form']
    search_fields = ['student__admission_number', 'student__user__last_name']

@admin.register(PromotionDecision)
class PromotionDecisionAdmin(admin.ModelAdmin):
    list_display = ['student', 'from_form', 'to_form', 'decision', 'to_academic_year', 'is_applied']
    list_filter = ['decision', 'is_applied', 'to_academic_year']
