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

    @action(detail=False, methods=['post'], url_path='bulk-import')
    def bulk_import(self, request):
        """
        Accepts a list of teacher profiles to register in bulk.
        Payload: { 'profiles': [...], 'send_credentials_email': false }
        """
        from django.db import transaction
        profiles_data = request.data.get('profiles', [])
        send_email = request.data.get('send_credentials_email', False)
        
        results = []
        school = getattr(request.user, 'school', None)
        
        for idx, item in enumerate(profiles_data):
            item['send_credentials_email'] = send_email
            first_name = item.get('user_first_name', '')
            last_name = item.get('user_last_name', '')
            
            try:
                with transaction.atomic():
                    serializer = self.get_serializer(data=item)
                    if serializer.is_valid():
                        profile = serializer.save(school=school)
                        
                        rep = serializer.data
                        results.append({
                            'index': idx,
                            'success': True,
                            'name': f"{first_name} {last_name}",
                            'username': rep.get('user_username'),
                            'password': rep.get('user_password') or 'Already set',
                            'error': None
                        })
                    else:
                        errors = serializer.errors
                        err_msg = "; ".join([f"{k}: {v[0] if isinstance(v, list) else v}" for k, v in errors.items()])
                        results.append({
                            'index': idx,
                            'success': False,
                            'name': f"{first_name} {last_name}",
                            'error': err_msg
                        })
            except Exception as e:
                results.append({
                    'index': idx,
                    'success': False,
                    'name': f"{first_name} {last_name}",
                    'error': str(e)
                })
                
        return Response({'results': results})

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
