from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from .models import TeacherProfile, SubjectAssignmentToTeacher, FormAssignmentToTeacher
from .serializers import (
    TeacherProfileAdminSerializer, 
    SubjectAssignmentToTeacherSerializer, 
    FormAssignmentToTeacherSerializer
)
from portal.api_mixins import TenantAwareViewSetMixin
from portal.api.permissions import IsAdminOrViceOfficialPermission

class InternalAdminPermission(IsAuthenticated):
    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        return is_authenticated and getattr(request.user, 'role', '') == 'ADMIN'

class TeacherProfileViewSet(TenantAwareViewSetMixin, viewsets.ModelViewSet):
    serializer_class = TeacherProfileAdminSerializer
    permission_classes = [IsAdminOrViceOfficialPermission]
    lookup_field = 'uuid'
    pagination_class = None

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        headers = self.get_success_headers(serializer.data)

        response_data = dict(serializer.data)
        response_data.update(getattr(serializer, 'credentials_dispatch_status', {}))

        return Response(response_data, status=status.HTTP_201_CREATED, headers=headers)

    def get_queryset(self):
        # TenantAwareModel.objects.all() already filters by school
        return TeacherProfile.objects.all().select_related('user', 'department').order_by('-created_at')

    @action(detail=True, methods=['get', 'patch'], url_path='vp-permissions')
    def vp_permissions(self, request, uuid=None):
        """
        GET:   Returns the merged VP permissions (defaults + overrides).
        PATCH: Updates the VP permissions. Only the Headmaster (Admin) can do this.
        """
        teacher = self.get_object()

        # Only Admin can manage VP permissions
        if getattr(request.user, 'role', '') != 'ADMIN':
            return Response(
                {'detail': 'Only the Headmaster (Admin) can manage VP permissions.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        # Ensure the teacher is a Vice Principal
        if teacher.designation != TeacherProfile.Designation.VICE_PRINCIPAL:
            return Response(
                {'detail': 'VP permissions can only be managed for teachers with the Vice Principal designation.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if request.method == 'GET':
            return Response({
                'uuid': str(teacher.uuid),
                'name': teacher.user.get_full_name(),
                'designation': teacher.designation,
                'vp_permissions': teacher.get_all_vp_permissions(),
            })

        # PATCH — update permissions
        incoming = request.data
        if not isinstance(incoming, dict):
            return Response(
                {'detail': 'Expected a JSON object of permission keys.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        valid_keys = set(TeacherProfile.VP_PERMISSIONS_DEFAULT.keys())
        invalid_keys = set(incoming.keys()) - valid_keys
        if invalid_keys:
            return Response(
                {'detail': f'Unknown permission keys: {", ".join(sorted(invalid_keys))}'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Merge into existing
        current = dict(teacher.vp_permissions or {})
        for key, value in incoming.items():
            if isinstance(value, bool):
                current[key] = value

        teacher.vp_permissions = current
        teacher.save(update_fields=['vp_permissions', 'updated_at'])

        return Response({
            'uuid': str(teacher.uuid),
            'name': teacher.user.get_full_name(),
            'designation': teacher.designation,
            'vp_permissions': teacher.get_all_vp_permissions(),
        })

class SubjectAssignmentToTeacherViewSet(TenantAwareViewSetMixin, viewsets.ModelViewSet):
    serializer_class = SubjectAssignmentToTeacherSerializer
    permission_classes = [IsAdminOrViceOfficialPermission]

    def get_queryset(self):
        qs = SubjectAssignmentToTeacher.objects.all().select_related('subject', 'form', 'term')
        teacher_id = self.request.query_params.get('teacher')
        if teacher_id:
            qs = qs.filter(teacher_id=teacher_id)
        return qs

class FormAssignmentToTeacherViewSet(TenantAwareViewSetMixin, viewsets.ModelViewSet):
    serializer_class = FormAssignmentToTeacherSerializer
    permission_classes = [IsAdminOrViceOfficialPermission]

    def get_queryset(self):
        qs = FormAssignmentToTeacher.objects.all().select_related('form', 'term')
        teacher_id = self.request.query_params.get('teacher')
        if teacher_id:
            qs = qs.filter(teacher_id=teacher_id)
        return qs
