from rest_framework import viewsets, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.decorators import action
from django.contrib.auth.models import Permission

from accounts.models import Role
from .serializers import RoleSerializer, PermissionSerializer
from accounts.views import InternalAdminPermission, is_genesis_root_admin


class RoleViewSet(viewsets.ModelViewSet):
    """CRUD for tenant-scoped Roles with permission assignment."""
    queryset = Role.unfiltered_objects.all()
    serializer_class = RoleSerializer
    permission_classes = [InternalAdminPermission]

    @action(detail=False, methods=['get'], url_path='permissions')
    def permissions(self, request):
        app_level_apps = [
            "portal",
            "accounts",
            "academics",
            "students",
            "staff",
            "attendance",
            "finance",
            "marketing",
            "exams",
        ]
        permissions = Permission.objects.filter(
            content_type__app_label__in=app_level_apps
        ).select_related('content_type').order_by('content_type__app_label', 'codename')
        serializer = PermissionSerializer(permissions, many=True)
        return Response(serializer.data)

    def get_queryset(self):
        school_id = getattr(self.request.user, 'school_id', None)
        if not school_id:
            return Role.unfiltered_objects.none()

        return Role.unfiltered_objects.filter(school_id=school_id, is_deleted=False).order_by('name')

    def get_serializer(self, *args, **kwargs):
        if 'data' in kwargs:
            # QueryDicts are immutable, so we make a mutable copy
            if hasattr(kwargs['data'], 'copy'):
                data = kwargs['data'].copy()
            else:
                data = dict(kwargs['data'])

            # Inject school into request.data to satisfy DRF UniqueConstraint validators
            if not is_genesis_root_admin(self.request.user) and 'school' not in data:
                data['school'] = getattr(self.request.user, 'school_id', None)
            kwargs['data'] = data
        return super().get_serializer(*args, **kwargs)

    def perform_create(self, serializer):
        # The school is already validated, so we just save
        serializer.save()

