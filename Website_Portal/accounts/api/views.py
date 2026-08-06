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
        'list': ['accounts.manage_users_roles', 'students.manage_student_records', 'staff.manage_staff_records'],
        'retrieve': ['accounts.manage_users_roles', 'students.manage_student_records', 'staff.manage_staff_records'],
        'permissions': ['accounts.manage_users_roles'],
        'create': ['accounts.manage_users_roles'],
        'update': ['accounts.manage_users_roles'],
        'partial_update': ['accounts.manage_users_roles'],
        'destroy': ['accounts.manage_users_roles'],
    }

    def get_active_school_id(self):
        return getattr(self.request.user, 'school_id', None) or get_current_school_id()

    @action(detail=False, methods=['get'], url_path='permissions')
    def permissions(self, request):
        from django.apps import apps
        
        app_level_apps = [
            "accounts", "academics", "students", "staff", 
            "attendance", "finance", "exams",
        ]
        obsolete_codenames = [
            "manage_academic_calendar", "manage_curriculum", 
            "manage_staff_assignments", "manage_admissions",
        ]
        
        # Dynamically harvest custom permissions from Meta classes
        custom_codenames = []
        for app_label in app_level_apps:
            try:
                app_config = apps.get_app_config(app_label)
                for model in app_config.get_models():
                    if getattr(model._meta, 'permissions', None):
                        for codename, name in model._meta.permissions:
                            custom_codenames.append(codename)
            except LookupError:
                continue

        permissions = Permission.objects.filter(
            content_type__app_label__in=app_level_apps,
            codename__in=custom_codenames
        ).exclude(
            codename__in=obsolete_codenames
        ).select_related('content_type').order_by('content_type__app_label', 'codename')
        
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
