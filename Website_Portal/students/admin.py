from django.contrib import admin
from .models import StudentProfile, StudentEnrollment, PromotionDecision
from portal.mixins import TenantAwareAdminMixin

def safe_register(model, admin_class):
    if admin.site.is_registered(model):
        admin.site.unregister(model)
    admin.site.register(model, admin_class)

class StudentProfileAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['user', 'admission_number', 'form', 'department', 'is_active']
    list_filter = ['is_active', 'department', 'form']
    search_fields = ['admission_number', 'user__first_name', 'user__last_name', 'user__email']
    ordering = ['user__last_name', 'user__first_name']
safe_register(StudentProfile, StudentProfileAdmin)

class StudentEnrollmentAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['student', 'form', 'academic_year', 'status', 'is_current']
    list_filter = ['is_current', 'academic_year', 'status', 'form']
    search_fields = ['student__admission_number', 'student__user__last_name']
safe_register(StudentEnrollment, StudentEnrollmentAdmin)

class PromotionDecisionAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['student', 'from_form', 'to_form', 'decision', 'to_academic_year', 'is_applied']
    list_filter = ['decision', 'is_applied', 'to_academic_year']
safe_register(PromotionDecision, PromotionDecisionAdmin)
