from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    SchoolCalendarDayViewSet, ClassAttendanceSessionViewSet,
    StudentAttendanceRecordViewSet, AttendanceAuditLogViewSet
)

router = DefaultRouter()
router.register(r'calendar', SchoolCalendarDayViewSet, basename='calendar-day')
router.register(r'sessions', ClassAttendanceSessionViewSet, basename='attendance-session')
router.register(r'records', StudentAttendanceRecordViewSet, basename='attendance-record')
router.register(r'audit', AttendanceAuditLogViewSet, basename='attendance-audit')

urlpatterns = [
    path('', include(router.urls)),
]
