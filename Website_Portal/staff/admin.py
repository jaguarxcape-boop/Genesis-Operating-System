from django.contrib import admin
from .models import TeacherProfile, SubjectAssignmentToTeacher, FormAssignmentToTeacher
from portal.mixins import TenantAwareAdminMixin

def safe_register(model, admin_class):
    if admin.site.is_registered(model):
        admin.site.unregister(model)
    admin.site.register(model, admin_class)

class TeacherProfileAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['user', 'employee_id', 'department', 'specialization', 'is_active', 'teaching_load']
    list_filter = ['is_active', 'department', 'specialization']
    search_fields = ['employee_id', 'user__first_name', 'user__last_name', 'specialization']
    
    def teaching_load(self, obj):
        from .models import SubjectAssignmentToTeacher
        count = SubjectAssignmentToTeacher.objects.filter(teacher=obj).count()
        return f"{count} Subjects"
    teaching_load.short_description = "Load"
safe_register(TeacherProfile, TeacherProfileAdmin)

class SubjectAssignmentToTeacherAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['teacher', 'subject', 'form', 'term']
    list_filter = ['term', 'subject', 'form']
    search_fields = ['teacher__user__last_name']
safe_register(SubjectAssignmentToTeacher, SubjectAssignmentToTeacherAdmin)

class FormAssignmentToTeacherAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['teacher', 'form', 'term', 'is_active']
    list_filter = ['is_active', 'term', 'form']
    search_fields = ['teacher__user__last_name']
safe_register(FormAssignmentToTeacher, FormAssignmentToTeacherAdmin)
