from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated
from .models import SchoolCalendarDay, ClassAttendanceSession, StudentAttendanceRecord, AttendanceAuditLog
from .serializers import (
    SchoolCalendarDaySerializer, ClassAttendanceSessionSerializer,
    StudentAttendanceRecordSerializer, AttendanceAuditLogSerializer
)

class InternalAdminPermission(IsAuthenticated):
    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        return is_authenticated and getattr(request.user, 'role', '') == 'ADMIN'

class SchoolCalendarDayViewSet(viewsets.ModelViewSet):
    queryset = SchoolCalendarDay.objects.all().order_by('date')
    serializer_class = SchoolCalendarDaySerializer
    permission_classes = [InternalAdminPermission]

class ClassAttendanceSessionViewSet(viewsets.ModelViewSet):
    queryset = ClassAttendanceSession.objects.all().order_by('-calendar_day__date')
    serializer_class = ClassAttendanceSessionSerializer
    permission_classes = [InternalAdminPermission]

class StudentAttendanceRecordViewSet(viewsets.ModelViewSet):
    queryset = StudentAttendanceRecord.objects.all().filter(is_current=True)
    serializer_class = StudentAttendanceRecordSerializer
    permission_classes = [InternalAdminPermission]

class AttendanceAuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = AttendanceAuditLog.objects.all().order_by('-changed_at')
    serializer_class = AttendanceAuditLogSerializer
    permission_classes = [InternalAdminPermission]
