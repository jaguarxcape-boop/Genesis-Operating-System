from rest_framework import status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from .models import TeacherProfile, SubjectAssignmentToTeacher, FormAssignmentToTeacher
from .serializers import (
    TeacherProfileAdminSerializer, 
    SubjectAssignmentToTeacherSerializer, 
    FormAssignmentToTeacherSerializer
)

class InternalAdminPermission(IsAuthenticated):
    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        return is_authenticated and getattr(request.user, 'role', '') == 'ADMIN'

class TeacherProfileViewSet(viewsets.ModelViewSet):
    serializer_class = TeacherProfileAdminSerializer
    permission_classes = [InternalAdminPermission]
    lookup_field = 'uuid'

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        headers = self.get_success_headers(serializer.data)

        response_data = dict(serializer.data)
        response_data.update(getattr(serializer, 'credentials_dispatch_status', {}))

        return Response(response_data, status=status.HTTP_201_CREATED, headers=headers)

    def get_queryset(self):
        # Enforce Multi-Tenancy Sandbox
        user = self.request.user
        qs = TeacherProfile.objects.all().select_related('user', 'department').order_by('-created_at')
        if hasattr(user, 'school') and user.school:
            qs = qs.filter(school=user.school)
        return qs

    def perform_create(self, serializer):
        # Automatically link profile to the admin's school
        if hasattr(self.request.user, 'school'):
            serializer.save(school=self.request.user.school)
        else:
            serializer.save()

class SubjectAssignmentToTeacherViewSet(viewsets.ModelViewSet):
    serializer_class = SubjectAssignmentToTeacherSerializer
    permission_classes = [InternalAdminPermission]

    def get_queryset(self):
        qs = SubjectAssignmentToTeacher.objects.filter(school=self.request.user.school).select_related('subject', 'form', 'term')
        teacher_id = self.request.query_params.get('teacher')
        if teacher_id:
            qs = qs.filter(teacher_id=teacher_id)
        return qs

    def perform_create(self, serializer):
        serializer.save(school=self.request.user.school)

class FormAssignmentToTeacherViewSet(viewsets.ModelViewSet):
    serializer_class = FormAssignmentToTeacherSerializer
    permission_classes = [InternalAdminPermission]

    def get_queryset(self):
        qs = FormAssignmentToTeacher.objects.filter(school=self.request.user.school).select_related('form', 'term')
        teacher_id = self.request.query_params.get('teacher')
        if teacher_id:
            qs = qs.filter(teacher_id=teacher_id)
        return qs

    def perform_create(self, serializer):
        serializer.save(school=self.request.user.school)
