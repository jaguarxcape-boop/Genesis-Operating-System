from django.contrib import admin
from .models import StaffProfile, SubjectAssignment, FormAssignment
from portal.mixins import TenantAwareAdminMixin

def safe_register(model, admin_class):
    if admin.site.is_registered(model):
        admin.site.unregister(model)
    admin.site.register(model, admin_class)

class StaffProfileAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['user', 'employee_id', 'department', 'specialization', 'is_active', 'teaching_load']
    list_filter = ['is_active', 'department', 'specialization']
    search_fields = ['employee_id', 'user__first_name', 'user__last_name', 'specialization']
    
    def teaching_load(self, obj):
        from .models import SubjectAssignment
        count = SubjectAssignment.objects.filter(teacher=obj).count()
        return f"{count} Subjects"
    teaching_load.short_description = "Load"
safe_register(StaffProfile, StaffProfileAdmin)

class SubjectAssignmentAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['teacher', 'subject', 'form', 'term']
    list_filter = ['term', 'subject', 'form']
    search_fields = ['teacher__user__last_name']
safe_register(SubjectAssignment, SubjectAssignmentAdmin)

class FormAssignmentAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['teacher', 'form', 'term', 'is_active']
    list_filter = ['is_active', 'term', 'form']
    search_fields = ['teacher__user__last_name']
safe_register(FormAssignment, FormAssignmentAdmin)
