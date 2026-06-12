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
        
        Usernames are auto-generated based on first_name.last_name for convenience.
        Collision handling: If username exists, append numeric suffix (john.doe1, john.doe2, etc.)
        """
        from django.db import transaction, IntegrityError
        from django.core.exceptions import ValidationError
        from accounts.models import User
        import secrets
        import string
        
        def generate_unique_username(first_name, last_name, school, existing_usernames=None):
            """
            Generate a unique username per school.
            If collision occurs, append numeric suffix: john.doe, john.doe1, john.doe2, etc.
            """
            base = f"{first_name.lower().strip()}.{last_name.lower().strip()}"
            base = base.replace(' ', '')  # Remove spaces if any
            
            if existing_usernames is None:
                existing_usernames = set(
                    User.objects.filter(school=school).values_list('username', flat=True)
                )
            
            # Check if base username is available
            if base not in existing_usernames:
                return base
            
            # Append numeric suffix until we find an available one
            counter = 1
            while True:
                candidate = f"{base}{counter}"
                if candidate not in existing_usernames:
                    return candidate
                counter += 1
        
        def generate_temporary_password(length=12):
            """Generate a secure temporary password."""
            characters = string.ascii_letters + string.digits + string.punctuation.replace("'", "").replace('"', '')
            password = ''.join(secrets.choice(characters) for _ in range(length))
            return password
        
        def format_serializer_errors(errors_dict):
            """Format serializer validation errors for user display."""
            error_messages = []
            
            for field, errors in errors_dict.items():
                error_text = errors[0] if isinstance(errors, list) else errors
                error_text = str(error_text).strip("'\"")
                
                # Add field context if not already in error message
                if field.lower() not in error_text.lower():
                    # Map field names to user-friendly labels
                    field_labels = {
                        'user_username': 'Username',
                        'user_email': 'Email',
                        'user_first_name': 'First Name',
                        'user_last_name': 'Last Name',
                        'department': 'Department',
                        'form': 'Form/Class',
                        'gender': 'Gender',
                        'date_of_birth': 'Date of Birth',
                    }
                    label = field_labels.get(field, field.replace('_', ' ').title())
                    error_messages.append(f"{label}: {error_text}")
                else:
                    error_messages.append(error_text)
            
            return "; ".join(error_messages) if error_messages else "Validation error"
        
        def format_error_message(exc):
            """Format exception messages for user display."""
            exc_str = str(exc)
            
            # Handle IntegrityError (duplicate email, etc.)
            if isinstance(exc, IntegrityError):
                if 'email' in exc_str.lower():
                    return "Email address already exists. Please use a unique email."
                elif 'unique' in exc_str.lower():
                    return "This record violates a unique constraint. Check email and other unique fields."
                return f"Database constraint violation: {exc_str}"
            
            # Handle ValidationError
            if isinstance(exc, ValidationError):
                if hasattr(exc, 'message_dict'):
                    return format_serializer_errors(exc.message_dict)
                return exc_str
            
            # Generic error with length limit
            if len(exc_str) > 200:
                return exc_str[:200] + "..."
            return exc_str if exc_str else "Unknown error occurred"
        
        profiles_data = request.data.get('profiles', [])
        send_email = request.data.get('send_credentials_email', False)
        
        results = []
        school = getattr(request.user, 'school', None)
        
        # Pre-fetch all existing usernames for this school (for collision detection)
        existing_usernames = set(
            User.objects.filter(school=school).values_list('username', flat=True)
        )
        
        # STEP 1: Generate usernames and passwords for all items with collision handling
        for idx, item in enumerate(profiles_data):
            first_name = item.get('user_first_name', '').strip()
            last_name = item.get('user_last_name', '').strip()
            
            # Auto-generate username if not provided, with collision resolution
            if not item.get('user_username', '').strip():
                username = generate_unique_username(first_name, last_name, school, existing_usernames)
                item['user_username'] = username
                existing_usernames.add(username)  # Track for within-batch collisions
            
            # Auto-generate temporary password if not provided
            if not item.get('user_password', '').strip():
                password = generate_temporary_password()
                item['user_password'] = password
        
        # STEP 2: Import profiles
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
                        
                        # Get password from serializer instance (stored during create)
                        password = getattr(serializer, '_generated_password', None) or 'Already set'
                        
                        results.append({
                            'index': idx,
                            'success': True,
                            'name': f"{first_name} {last_name}",
                            'username': serializer.data.get('user_username') or item.get('user_username'),
                            'password': password,
                            'error': None
                        })
                    else:
                        errors = serializer.errors
                        err_msg = format_serializer_errors(errors)
                        results.append({
                            'index': idx,
                            'success': False,
                            'name': f"{first_name} {last_name}",
                            'error': err_msg
                        })
            except Exception as e:
                formatted_error = format_error_message(e)
                results.append({
                    'index': idx,
                    'success': False,
                    'name': f"{first_name} {last_name}",
                    'error': formatted_error
                })
        
        # Sort results by index to maintain order
        results.sort(key=lambda x: x.get('index', 0))
        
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
