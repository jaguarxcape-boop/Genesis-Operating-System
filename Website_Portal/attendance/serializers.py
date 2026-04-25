from rest_framework import serializers
from .models import SchoolCalendarDay, ClassAttendanceSession, StudentAttendanceRecord, AttendanceAuditLog

class SchoolCalendarDaySerializer(serializers.ModelSerializer):
    class Meta:
        model = SchoolCalendarDay
        fields = '__all__'

class ClassAttendanceSessionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ClassAttendanceSession
        fields = '__all__'

class StudentAttendanceRecordSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.user.get_full_name', read_only=True)
    admission_number = serializers.CharField(source='student.admission_number', read_only=True)
    
    class Meta:
        model = StudentAttendanceRecord
        fields = '__all__'

class AttendanceAuditLogSerializer(serializers.ModelSerializer):
    changed_by_name = serializers.CharField(source='changed_by.get_full_name', read_only=True)
    
    class Meta:
        model = AttendanceAuditLog
        fields = '__all__'
