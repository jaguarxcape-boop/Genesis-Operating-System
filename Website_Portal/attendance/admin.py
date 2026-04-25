from django.contrib import admin
from .models import SchoolCalendarDay, ClassAttendanceSession, StudentAttendanceRecord, AttendanceAuditLog
from portal.mixins import TenantAwareAdminMixin

def safe_register(model, admin_class):
    if admin.site.is_registered(model):
        admin.site.unregister(model)
    admin.site.register(model, admin_class)

class SchoolCalendarDayAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['date', 'term', 'day_status', 'label']
    list_filter = ['term', 'day_status']
safe_register(SchoolCalendarDay, SchoolCalendarDayAdmin)

class ClassAttendanceSessionAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['calendar_day', 'form_assignment', 'marked_by', 'is_submitted']
    list_filter = ['is_submitted', 'calendar_day__term']
safe_register(ClassAttendanceSession, ClassAttendanceSessionAdmin)

class StudentAttendanceRecordAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['student', 'session', 'attendance_status', 'is_current']
    list_filter = ['attendance_status', 'is_current']
    search_fields = ['student__user__last_name', 'student__admission_number']
safe_register(StudentAttendanceRecord, StudentAttendanceRecordAdmin)

class AttendanceAuditLogAdmin(admin.ModelAdmin):
    list_display = ['attendance_record', 'old_status', 'new_status', 'changed_by', 'changed_at']
    list_filter = ['changed_at']
safe_register(AttendanceAuditLog, AttendanceAuditLogAdmin)
