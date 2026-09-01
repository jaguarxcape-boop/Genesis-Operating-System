from django.contrib import admin
from .models import (
    AcademicYear, AcademicTerm, Department, SchoolForm, Subject, 
    GradingCriteria, Timetable, GradeResult, GradeAuditLog, ClassTeacherRemark
)
from portal.mixins import TenantAwareAdminMixin

def safe_register(model, admin_class):
    if admin.site.is_registered(model):
        admin.site.unregister(model)
    admin.site.register(model, admin_class)

class AcademicYearAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['year', 'starts_at', 'is_active', 'year_status', 'student_population']
    list_filter = ['is_active', 'year_status']
    
    def student_population(self, obj):
        from students.models import StudentEnrollment
        count = StudentEnrollment.objects.filter(academic_year=obj, is_current=True).count()
        return f"{count} Enrolled"
    student_population.short_description = "Population"
safe_register(AcademicYear, AcademicYearAdmin)

class AcademicTermAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['term', 'year', 'starts_on', 'ends_on', 'is_active', 'is_locked']
    list_filter = ['is_active', 'is_locked']
safe_register(AcademicTerm, AcademicTermAdmin)

class DepartmentAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['name', 'head_of_department', 'form_count', 'subject_count']
    
    def form_count(self, obj):
        return obj.forms.count()
    form_count.short_description = "Forms/Classes"

    def subject_count(self, obj):
        return obj.subjects.count()
    subject_count.short_description = "Subjects"
safe_register(Department, DepartmentAdmin)

class SchoolFormAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['name', 'code', 'department', 'student_count', 'next_form']
    list_filter = ['department']

    def student_count(self, obj):
        return obj.student_enrollments.filter(is_current=True).count()
    student_count.short_description = "Students"
safe_register(SchoolForm, SchoolFormAdmin)

class SubjectAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['name', 'code', 'department', 'is_core', 'is_elective']
    list_filter = ['department', 'is_core', 'is_elective']
safe_register(Subject, SubjectAdmin)

class GradingCriteriaAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['name', 'is_active', 'ca_weightage', 'exam_weightage', 'pass_mark']
    list_filter = ['is_active']
safe_register(GradingCriteria, GradingCriteriaAdmin)

class TimetableAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['form', 'subject', 'teacher', 'day_of_week', 'start_time', 'end_time']
    list_filter = ['term', 'form', 'day_of_week', 'teacher']
safe_register(Timetable, TimetableAdmin)

class GradeResultAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['student', 'subject', 'term', 'total_score', 'grade_letter', 'entry_status']
    list_filter = ['term', 'subject', 'entry_status']
    search_fields = ['student__user__last_name', 'student__admission_number']
safe_register(GradeResult, GradeResultAdmin)

class GradeAuditLogAdmin(admin.ModelAdmin):
    list_display = ['teacher', 'field_name', 'old_value', 'new_value', 'changed_at']
    list_filter = ['changed_at', 'field_name']
safe_register(GradeAuditLog, GradeAuditLogAdmin)

class ClassTeacherRemarkAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['student', 'term', 'conduct_rating', 'status']
    list_filter = ['term', 'status', 'conduct_rating']
safe_register(ClassTeacherRemark, ClassTeacherRemarkAdmin)
