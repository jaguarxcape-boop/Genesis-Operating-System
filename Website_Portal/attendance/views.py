from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated
from .models import SchoolCalendarDay, ClassAttendanceSession, StudentAttendanceRecord, AttendanceAuditLog
from portal.tenant_context import get_current_school_id
from .serializers import (
    SchoolCalendarDaySerializer, ClassAttendanceSessionSerializer,
    StudentAttendanceRecordSerializer, AttendanceAuditLogSerializer
)
from portal.api.permissions import IsAdminOrViceOfficialPermission

class InternalAdminPermission(IsAuthenticated):
    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        return is_authenticated and getattr(request.user, 'role', '') == 'ADMIN'

class SchoolCalendarDayViewSet(viewsets.ModelViewSet):
    queryset = SchoolCalendarDay.objects.all().order_by('date')
    serializer_class = SchoolCalendarDaySerializer
    permission_classes = [IsAdminOrViceOfficialPermission]

    def get_queryset(self):
        qs = SchoolCalendarDay.objects.all().order_by('date')
        # Prefer explicit tenant from request user, fallback to tenant context
        school_id = getattr(self.request.user, 'school_id', None) or get_current_school_id()
        if school_id:
            qs = qs.filter(school_id=school_id)

        # Allow optional filtering by term via query param
        term_param = self.request.query_params.get('term')
        if term_param:
            try:
                qs = qs.filter(term_id=int(term_param))
            except (ValueError, TypeError):
                pass

        return qs

class ClassAttendanceSessionViewSet(viewsets.ModelViewSet):
    queryset = ClassAttendanceSession.objects.all().order_by('-calendar_day__date')
    serializer_class = ClassAttendanceSessionSerializer
    permission_classes = [IsAdminOrViceOfficialPermission]

class StudentAttendanceRecordViewSet(viewsets.ModelViewSet):
    queryset = StudentAttendanceRecord.objects.all().filter(is_current=True)
    serializer_class = StudentAttendanceRecordSerializer
    permission_classes = [IsAdminOrViceOfficialPermission]

class AttendanceAuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = AttendanceAuditLog.objects.all().order_by('-changed_at')
    serializer_class = AttendanceAuditLogSerializer
    permission_classes = [IsAdminOrViceOfficialPermission]
