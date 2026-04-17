from django.contrib import admin
from .models import TeacherProfile, SubjectAssignmentToTeacher, FormAssignmentToTeacher

@admin.register(TeacherProfile)
class TeacherProfileAdmin(admin.ModelAdmin):
    list_display = ['user', 'employee_id', 'department', 'specialization', 'is_active']
    list_filter = ['is_active', 'department', 'specialization']
    search_fields = ['employee_id', 'user__first_name', 'user__last_name']

@admin.register(SubjectAssignmentToTeacher)
class SubjectAssignmentToTeacherAdmin(admin.ModelAdmin):
    list_display = ['teacher', 'subject', 'form', 'term']
    list_filter = ['term', 'subject', 'form']
    search_fields = ['teacher__user__last_name']

@admin.register(FormAssignmentToTeacher)
class FormAssignmentToTeacherAdmin(admin.ModelAdmin):
    list_display = ['teacher', 'form', 'term', 'is_active']
    list_filter = ['is_active', 'term', 'form']
    search_fields = ['teacher__user__last_name']
