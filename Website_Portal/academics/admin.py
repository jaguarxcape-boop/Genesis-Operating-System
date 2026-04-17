from django.contrib import admin
from .models import AcademicYear, AcademicTerm, Department, SchoolForm, Subject, GradingCriteria, Timetable

@admin.register(AcademicYear)
class AcademicYearAdmin(admin.ModelAdmin):
    list_display = ['year', 'starts_at', 'ended_at', 'is_active', 'year_status']
    list_filter = ['is_active', 'year_status']

@admin.register(AcademicTerm)
class AcademicTermAdmin(admin.ModelAdmin):
    list_display = ['term', 'year', 'starts_on', 'ends_on', 'is_active', 'is_locked']
    list_filter = ['is_active', 'is_locked']

@admin.register(Department)
class DepartmentAdmin(admin.ModelAdmin):
    list_display = ['name']

@admin.register(SchoolForm)
class SchoolFormAdmin(admin.ModelAdmin):
    list_display = ['name', 'code', 'department']
    list_filter = ['department']

@admin.register(Subject)
class SubjectAdmin(admin.ModelAdmin):
    list_display = ['name', 'code', 'department', 'is_core', 'is_elective']
    list_filter = ['department', 'is_core', 'is_elective']

@admin.register(GradingCriteria)
class GradingCriteriaAdmin(admin.ModelAdmin):
    list_display = ['name', 'is_active', 'ca_weightage', 'exam_weightage']
    list_filter = ['is_active']

@admin.register(Timetable)
class TimetableAdmin(admin.ModelAdmin):
    list_display = ['form', 'subject', 'teacher', 'day_of_week', 'start_time', 'end_time']
    list_filter = ['term', 'form', 'day_of_week', 'teacher']
