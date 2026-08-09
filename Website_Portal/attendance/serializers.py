from rest_framework import serializers
from .models import SchoolCalendarDay, ClassAttendanceSession, StudentAttendanceRecord, AttendanceAuditLog

class SchoolCalendarDaySerializer(serializers.ModelSerializer):
    class Meta:
        model = SchoolCalendarDay
        exclude = ['school', 'is_deleted', 'deleted_at']
        read_only_fields = ['term']

class ClassAttendanceSessionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ClassAttendanceSession
        exclude = ['school', 'is_deleted', 'deleted_at']
        read_only_fields = ['form_assignment', 'calendar_day', 'term', 'marked_by']

class StudentAttendanceRecordSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.user.get_full_name', read_only=True)
    admission_number = serializers.CharField(source='student.admission_number', read_only=True)
    
    class Meta:
        model = StudentAttendanceRecord
        exclude = ['school', 'is_deleted', 'deleted_at']
        read_only_fields = ['session', 'student', 'enrollment', 'marked_by']

class AttendanceAuditLogSerializer(serializers.ModelSerializer):
    changed_by_name = serializers.CharField(source='changed_by.get_full_name', read_only=True)
    
    class Meta:
        model = AttendanceAuditLog
        exclude = ['school', 'is_deleted', 'deleted_at']
        read_only_fields = ['attendance_record', 'changed_by']
