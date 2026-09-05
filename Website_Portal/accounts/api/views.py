from rest_framework import viewsets
from rest_framework.response import Response
from rest_framework.decorators import action
from django.contrib.auth.models import Permission

from accounts.models import Role
from .serializers import RoleSerializer, PermissionSerializer
from accounts.views import InternalAdminPermission
from portal.tenant_context import get_current_school_id


from portal.api.permissions import HasRequiredPermission

class RoleViewSet(viewsets.ModelViewSet):
    """CRUD for tenant-scoped Roles with permission assignment."""
    queryset = Role.unfiltered_objects.all()
    serializer_class = RoleSerializer
    permission_classes = [HasRequiredPermission]
    required_permissions = {
        'list': 'accounts.manage_roles_users',
        'retrieve': 'accounts.manage_roles_users',
        'permissions': 'accounts.manage_roles_users',
        'create': 'accounts.manage_roles_users',
        'update': 'accounts.manage_roles_users',
        'partial_update': 'accounts.manage_roles_users',
        'destroy': 'accounts.manage_roles_users',
    }

    def get_active_school_id(self):
        return getattr(self.request.user, 'school_id', None) or get_current_school_id()

    @action(detail=False, methods=['get'], url_path='permissions')
    def permissions(self, request):
        from portal.permissions_registry import CAPABILITY_REGISTRY

        permission_pairs = [
            (details['content_type'][0], details['content_type'][1], code.rsplit('.', 1)[1])
            for code, details in CAPABILITY_REGISTRY.items()
        ]
        permissions = Permission.objects.filter(
            content_type__app_label__in=[pair[0] for pair in permission_pairs],
            codename__in=[pair[2] for pair in permission_pairs],
        ).select_related('content_type')
        permissions = [
            permission for permission in permissions
            if (permission.content_type.app_label, permission.content_type.model, permission.codename) in permission_pairs
        ]
        permissions.sort(key=lambda permission: (
            CAPABILITY_REGISTRY[f'{permission.content_type.app_label}.{permission.codename}']['domain'],
            CAPABILITY_REGISTRY[f'{permission.content_type.app_label}.{permission.codename}']['label'],
        ))
        
        serializer = PermissionSerializer(permissions, many=True)
        return Response(serializer.data)

    def get_queryset(self):
        school_id = self.get_active_school_id()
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

            # Roles are tenant-owned only. The active tenant overrides payloads.
            data['school'] = self.get_active_school_id()
            kwargs['data'] = data
        return super().get_serializer(*args, **kwargs)

    def perform_create(self, serializer):
        school_id = self.get_active_school_id()
        serializer.save(school_id=school_id)
