from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated
from .models import AcademicYear, AcademicTerm, Department, SchoolForm, Subject, GradingCriteria, Timetable
from .serializers import (
    AcademicYearSerializer, AcademicTermSerializer, DepartmentSerializer,
    SchoolFormSerializer, SubjectSerializer, GradingCriteriaSerializer,
    TimetableSerializer
)

class InternalAdminPermission(IsAuthenticated):
    """
    Temporary permission class. Will be linked properly to the 'ADMIN' role 
    once the authentication pipeline is fully refactored.
    """
    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        return is_authenticated and getattr(request.user, 'role', '') == 'ADMIN'


class AcademicYearViewSet(viewsets.ModelViewSet):
    queryset = AcademicYear.objects.all().order_by('-year')
    serializer_class = AcademicYearSerializer
    permission_classes = [InternalAdminPermission]

class AcademicTermViewSet(viewsets.ModelViewSet):
    queryset = AcademicTerm.objects.all().order_by('-year__year', '-id')
    serializer_class = AcademicTermSerializer
    permission_classes = [InternalAdminPermission]

class DepartmentViewSet(viewsets.ModelViewSet):
    queryset = Department.objects.all()
    serializer_class = DepartmentSerializer
    permission_classes = [InternalAdminPermission]

class SchoolFormViewSet(viewsets.ModelViewSet):
    queryset = SchoolForm.objects.all().order_by('department', 'name')
    serializer_class = SchoolFormSerializer
    permission_classes = [InternalAdminPermission]

class SubjectViewSet(viewsets.ModelViewSet):
    queryset = Subject.objects.all().order_by('department', 'name')
    serializer_class = SubjectSerializer

class TimetableViewSet(viewsets.ModelViewSet):
    queryset = Timetable.objects.all().order_by('term', 'form', 'day_of_week', 'start_time')
    serializer_class = TimetableSerializer
    permission_classes = [InternalAdminPermission]

class GradingCriteriaViewSet(viewsets.ModelViewSet):
    queryset = GradingCriteria.objects.all().order_by('-is_active', '-created_at')
    serializer_class = GradingCriteriaSerializer
    permission_classes = [InternalAdminPermission]
