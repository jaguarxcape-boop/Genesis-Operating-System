from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db.models import Count, Q
from django.db.models.functions import TruncMonth
from .models import StudentProfile, StudentEnrollment
from .serializers import StudentProfileAdminSerializer, StudentEnrollmentSerializer
from academics.models import AcademicYear
from portal.api.permissions import IsAdminOrViceOfficialPermission, IsAdminOrVPReadOnly


class InternalAdminPermission(IsAuthenticated):
    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        return is_authenticated and getattr(request.user, 'role', '') == 'ADMIN'


class IsAdminOrTeacherReadOnly(IsAuthenticated):
    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        if not is_authenticated:
            return False
        role = getattr(request.user, 'role', '')
        if role == 'ADMIN':
            return True
        if role == 'TEACHER' and request.method in ('GET', 'HEAD', 'OPTIONS'):
            return True
        return False

class StudentProfileViewSet(viewsets.ModelViewSet):
    serializer_class = StudentProfileAdminSerializer
    permission_classes = [IsAdminOrViceOfficialPermission]
    lookup_field = 'uuid'
    pagination_class = None

    def get_queryset(self):
        # Enforce Multi-Tenancy Sandbox
        user = self.request.user
        qs = StudentProfile.objects.all().select_related('user', 'form', 'department').order_by('-created_at')
        if hasattr(user, 'school') and user.school:
            qs = qs.filter(school=user.school)
        return qs

    def perform_create(self, serializer):
        # 1. Save the profile (multi-tenant aware)
        school = getattr(self.request.user, 'school', None)
        profile = serializer.save(school=school)
        
        # 2. Automate Enrollment if form and department are provided
        if school:
            StudentProfile.automate_enrollment(profile, school)

    @action(detail=False, methods=['post'])
    def validate_credentials(self, request):
        """
        Takes names or a specific username and returns validation status.
        Payload: { first_name, last_name, username? }
        """
        school = getattr(request.user, 'school', None)
        first_name = request.data.get('first_name', '')
        last_name = request.data.get('last_name', '')
        proposed_username = request.data.get('username')
        email = request.data.get('email')
        
        proposals = StudentProfileAdminSerializer.propose_credentials(
            school=school,
            first_name=first_name,
            last_name=last_name,
            proposed_username=proposed_username,
            email=email
        )
        
        return Response(proposals)

    @action(detail=False, methods=['post'], url_path='bulk-import')
    def bulk_import(self, request):
        """
        Accepts a list of student profiles to register in bulk.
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
                        if school:
                            StudentProfile.automate_enrollment(profile, school)
                        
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

class StudentEnrollmentViewSet(viewsets.ModelViewSet):
    serializer_class = StudentEnrollmentSerializer
    permission_classes = [IsAdminOrVPReadOnly]
    pagination_class = None

    def get_queryset(self):
        user = self.request.user
        qs = StudentEnrollment.objects.all().select_related('student__user', 'academic_year', 'form', 'department')
        if hasattr(user, 'school') and user.school:
            qs = qs.filter(school=user.school)
            
        if getattr(user, 'role', '') == 'TEACHER':
            try:
                teacher_profile = user.teacher_profile
                teacher_dept = teacher_profile.department
                assigned_forms = list(
                    teacher_profile.form_assignments.filter(is_active=True).values_list('form_id', flat=True)
                ) + list(
                    teacher_profile.subjectassignmenttoteacher_set.values_list('form_id', flat=True)
                )
                
                # Teachers can only view enrollments in their assigned forms or within their department
                q_filter = Q(form_id__in=assigned_forms)
                if teacher_dept:
                    q_filter |= Q(form__department=teacher_dept)
                    
                qs = qs.filter(q_filter)
            except AttributeError:
                qs = qs.none()
            
        form_id = self.request.query_params.get('form_id')
        if form_id:
            qs = qs.filter(form_id=form_id)
            
        status_param = self.request.query_params.get('status')
        if status_param:
            qs = qs.filter(status=status_param)
            
        is_current = self.request.query_params.get('is_current')
        if is_current:
            qs = qs.filter(is_current=is_current == 'true')
            
        return qs

    def perform_create(self, serializer):
        if hasattr(self.request.user, 'school'):
            serializer.save(school=self.request.user.school)
        else:
            serializer.save()

    @action(detail=False, methods=['get'])
    def summary(self, request):
        """
        Returns enrollment analytics:
        - Totals (Active, Pending/Promoted, etc.)
        - Gender distribution
        - Form/Class distribution
        - Trend data (Enrollments per month)
        """
        user = self.request.user
        school = getattr(user, 'school', None)
        
        base_qs = StudentEnrollment.objects.all()
        if school:
            base_qs = base_qs.filter(school=school)
            
        # 1. Totals
        totals = base_qs.aggregate(
            total=Count('id'),
            active=Count('id', filter=Q(status=StudentEnrollment.EnrollmentStatus.ACTIVE)),
            withdrawn=Count('id', filter=Q(status=StudentEnrollment.EnrollmentStatus.WITHDRAWN)),
            completed=Count('id', filter=Q(status=StudentEnrollment.EnrollmentStatus.COMPLETED)),
        )

        # 2. Gender Distribution
        gender_data = base_qs.filter(
            status=StudentEnrollment.EnrollmentStatus.ACTIVE
        ).values('student__gender').annotate(count=Count('id'))
        
        # 3. Form/Class Distribution
        form_data = base_qs.filter(
            status=StudentEnrollment.EnrollmentStatus.ACTIVE,
            is_current=True
        ).values('form__name').annotate(count=Count('id')).order_by('form__name')

        # 4. Trend Data (Last 12 Months)
        trend_qs = base_qs.annotate(
            month=TruncMonth('created_at')
        ).values('month').annotate(
            count=Count('id')
        ).order_by('month')
        
        trend_data = [
            {
                'date': item['month'].strftime('%Y-%m-%d') if item['month'] else None,
                'count': item['count']
            }
            for item in trend_qs if item['month']
        ]

        return Response({
            'totals': totals,
            'gender_distribution': {item['student__gender']: item['count'] for item in gender_data if item['student__gender']},
            'form_distribution': {item['form__name']: item['count'] for item in form_data if item['form__name']},
            'trend_data': trend_data[-12:] # Last 12 months
        })
