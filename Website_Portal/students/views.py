from decimal import Decimal
from rest_framework import viewsets, status
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db.models import Count, Q, OuterRef, Subquery, Sum, Avg, Value
from django.db.models.functions import TruncMonth, Coalesce
from django.shortcuts import get_object_or_404
from django.db import transaction
from django.utils import timezone
from .models import StudentProfile, StudentEnrollment, DisciplinaryIncident, ConductTransaction, DisciplinaryAppealTask
from .serializers import (
    StudentProfileAdminSerializer, StudentEnrollmentSerializer,
    DisciplinaryIncidentSerializer, ConductTransactionSerializer,
    DisciplinaryAppealTaskSerializer
)
from academics.models import AcademicYear, AcademicTerm
from portal.api.permissions import HasSchoolManagementPermission, IsAdminOrManagerReadOnly, HasRequiredPermission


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
    permission_classes = [HasRequiredPermission]
    required_permissions = {
        'list': 'students.manage_admissions_records',
        'retrieve': 'students.manage_admissions_records',
        'create': 'students.manage_admissions_records',
        'update': 'students.manage_admissions_records',
        'partial_update': 'students.manage_admissions_records',
        'destroy': 'students.manage_admissions_records',
    }
    lookup_field = 'uuid'
    pagination_class = None

    def get_queryset(self):
        # Enforce Multi-Tenancy Sandbox
        user = self.request.user
        qs = StudentProfile.objects.all().select_related('user', 'form', 'department').prefetch_related('elective_subjects').order_by('-created_at')
        if hasattr(user, 'school') and user.school:
            qs = qs.filter(school=user.school)
        
        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(
                Q(user__first_name__icontains=search) |
                Q(user__last_name__icontains=search) |
                Q(user__username__icontains=search) |
                Q(admission_number__icontains=search)
            )
            qs = qs[:20]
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
        
        # STEP 2: Import profiles in chunks to avoid DB locks and freezes
        batch_size = 10
        for chunk_start in range(0, len(profiles_data), batch_size):
            chunk = profiles_data[chunk_start:chunk_start + batch_size]
            
            with transaction.atomic():
                for idx_offset, item in enumerate(chunk):
                    idx = chunk_start + idx_offset
                    item['send_credentials_email'] = send_email
                    first_name = item.get('user_first_name', '')
                    last_name = item.get('user_last_name', '')
                    
                    try:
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
    permission_classes = [IsAuthenticated, HasRequiredPermission]
    required_permissions = {
        'list': 'students.manage_admissions_records',
        'retrieve': 'students.manage_admissions_records',
        'create': 'students.manage_admissions_records',
        'update': 'students.manage_admissions_records',
        'partial_update': 'students.manage_admissions_records',
        'destroy': 'students.manage_admissions_records',
        'summary': 'students.manage_admissions_records',
    }
    pagination_class = None

    def get_queryset(self):
        user = self.request.user
        qs = StudentEnrollment.objects.all().select_related('student__user', 'academic_year', 'form', 'department')
        if hasattr(user, 'school') and user.school:
            qs = qs.filter(school=user.school)
            
        if getattr(user, 'role', '') == 'TEACHER':
            try:
                staff_profile = user.staff_profile
                teacher_dept = staff_profile.department
                assigned_forms = list(
                    staff_profile.form_assignments.filter(is_active=True).values_list('form_id', flat=True)
                ) + list(
                    staff_profile.subjectassignmenttoteacher_set.values_list('form_id', flat=True)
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


class DisciplinaryIncidentViewSet(viewsets.ModelViewSet):
    serializer_class = DisciplinaryIncidentSerializer
    permission_classes = [IsAuthenticated, HasRequiredPermission]
    required_permissions = {
        'list': 'students.manage_discipline',
        'retrieve': 'students.manage_discipline',
        'create': 'students.manage_discipline',
        'update': 'students.manage_discipline',
        'partial_update': 'students.manage_discipline',
        'destroy': 'students.manage_discipline',
        'bulk_log': 'students.manage_discipline',
        'resolve_incident': 'students.manage_discipline',
        'analytics': 'students.manage_discipline',
        'export_report': 'students.manage_discipline',
    }

    def get_permissions(self):
        if getattr(self, 'action', None) == 'appeal_incident':
            return [IsAuthenticated()]
        return super().get_permissions()

    def get_queryset(self):
        user = self.request.user
        qs = DisciplinaryIncident.objects.all().select_related(
            'student__user', 'term', 'form', 'reported_by', 'assigned_investigator'
        )
        
        # When appealing an incident, return full tenant qs so appeal_incident can inspect
        # the incident and return appropriate error codes (400 for non-resolved/appealed, 403 for unauthorized)
        if getattr(self, 'action', None) == 'appeal_incident':
            return qs

        # Non-admins only see resolved incidents, or those they reported or investigate
        # EXCEPT for Disciplinary Masters who can see all incidents.
        if user.role not in ('ADMIN', 'ACCOUNTANT'):
            if not user.has_perm('students.manage_discipline'):
                qs = qs.filter(Q(status='RESOLVED') | Q(reported_by=user) | Q(assigned_investigator=user))
        
        student_id = self.request.query_params.get('student_id')
        if student_id:
            qs = qs.filter(student_id=student_id)
            
        term_id = self.request.query_params.get('term_id')
        if term_id:
            qs = qs.filter(term_id=term_id)

        billing_status = self.request.query_params.get('billing_status')
        if billing_status:
            qs = qs.filter(billing_status=billing_status)
            
        severity = self.request.query_params.get('severity')
        if severity and severity != 'ALL':
            qs = qs.filter(severity=severity)

        status_param = self.request.query_params.get('status')
        if status_param and status_param != 'ALL':
            qs = qs.filter(status=status_param)

        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(
                Q(student__user__first_name__icontains=search) |
                Q(student__user__last_name__icontains=search) |
                Q(student__admission_number__icontains=search) |
                Q(title__icontains=search)
            )
            
        return qs.order_by('-incident_date', '-created_at')

    def perform_create(self, serializer):
        serializer.save(reported_by=self.request.user)

    @action(detail=False, methods=['post'], url_path='bulk-log')
    def bulk_log(self, request):
        student_ids = request.data.get('students', [])
        if not student_ids:
            return Response({'detail': 'Please provide a list of student IDs.'}, status=status.HTTP_400_BAD_REQUEST)
            
        title = request.data.get('title')
        description = request.data.get('description', '')
        severity = request.data.get('severity', 'MINOR')
        location = request.data.get('location', '')
        incident_date = request.data.get('incident_date')
        term_id = request.data.get('term')
        form_id = request.data.get('form')
        
        if not title:
            return Response({'detail': 'Please provide an incident title.'}, status=status.HTTP_400_BAD_REQUEST)
        if not term_id or not form_id:
            return Response({'detail': 'Please provide term and form associations.'}, status=status.HTTP_400_BAD_REQUEST)
            
        school = getattr(request.user, 'school', None)
        
        students = StudentProfile.objects.filter(id__in=student_ids)
        if school:
            students = students.filter(school=school)
            
        if len(students) != len(student_ids):
            return Response({'detail': 'Some student profiles are invalid or do not belong to this school.'}, status=status.HTTP_400_BAD_REQUEST)
            
        created_incidents = []
        with transaction.atomic():
            for student in students:
                incident = DisciplinaryIncident(
                    school=school,
                    student=student,
                    term_id=term_id,
                    form_id=form_id,
                    title=title,
                    description=description,
                    severity=severity,
                    location=location,
                    incident_date=incident_date,
                    reported_by=request.user
                )
                incident.save()
                created_incidents.append(incident)
                
        serializer = self.get_serializer(created_incidents, many=True)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path='resolve')
    def resolve_incident(self, request, pk=None):
        incident = self.get_object()
        
        demerits = request.data.get('demerits')
        surcharge = request.data.get('surcharge', 0.0)
        sanction = request.data.get('sanction', DisciplinaryIncident.SanctionType.NONE)
        override_justification = request.data.get('override_justification', '').strip()

        # 1. Validate Demerit Range for the Infraction Type
        infraction_type = getattr(incident, 'infraction_type', 'CUSTOM')
        range_map = {
            'LATENESS': (1, 3),
            'UNIFORM': (1, 3),
            'PHONE_USE': (4, 8),
            'DISRUPTION': (4, 8),
            'TRUANCY': (9, 15),
            'FIGHTING': (16, 30),
            'THEFT': (16, 30),
            'ASSAULT': (31, 100),
        }
        
        demerits_val = int(demerits or 0)
        if infraction_type in range_map:
            min_val, max_val = range_map[infraction_type]
            if not (min_val <= demerits_val <= max_val):
                if not override_justification:
                    return Response({
                        'detail': f"Demerits for {infraction_type} must be between {min_val} and {max_val} demerit points. An override justification is required if assigning outside this range."
                    }, status=status.HTTP_400_BAD_REQUEST)

        # 2. Progressive Sanction Check based on projected cumulative points
        current_term_score = ConductTransaction.objects.filter(
            student=incident.student,
            term=incident.term
        ).aggregate(total=Sum('points'))['total'] or 0
        
        projected_score = current_term_score - demerits_val
        
        if projected_score <= -40:
            triggered_sanction = DisciplinaryIncident.SanctionType.COMMITTEE_REVIEW
        elif projected_score <= -25:
            triggered_sanction = DisciplinaryIncident.SanctionType.INTERNAL_SUSPENSION
        elif projected_score <= -10:
            triggered_sanction = DisciplinaryIncident.SanctionType.DETENTION
        else:
            triggered_sanction = DisciplinaryIncident.SanctionType.NONE
            
        if triggered_sanction != DisciplinaryIncident.SanctionType.NONE and sanction != triggered_sanction:
            if not override_justification:
                return Response({
                    'detail': f"Progressive sanction '{triggered_sanction}' triggered for cumulative score {projected_score}. An override justification is required if applying '{sanction}' instead."
                }, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            incident.status = DisciplinaryIncident.Status.RESOLVED
            incident.is_served = request.data.get('is_served', False)
            incident.sanction_type = sanction
            incident.surcharge_amount = Decimal(str(surcharge))
            incident.override_justification = override_justification or None
            
            if incident.surcharge_amount > 0:
                incident.billing_status = DisciplinaryIncident.BillingStatus.PENDING_INVOICE
            else:
                incident.billing_status = DisciplinaryIncident.BillingStatus.NO_SURCHARGE
                
            incident.save()

            if demerits_val > 0:
                points_val = -demerits_val
                ConductTransaction.objects.create(
                    school=incident.school,
                    student=incident.student,
                    term=incident.term,
                    incident=incident,
                    points=points_val,
                    reason=f"Resolved Incident: {incident.title} (Severity: {incident.get_severity_display()})",
                    recorded_by=request.user,
                    justification=override_justification or f"Demerits for {infraction_type}",
                    sanction=sanction,
                    is_appealed=False
                )

        return Response({'success': True, 'status': incident.status})

    @action(detail=True, methods=['post'], url_path='appeal')
    def appeal_incident(self, request, pk=None):
        incident = self.get_object()
        user = request.user
        is_authorized = False
        
        if getattr(user, 'role', None) == 'ADMIN' or user.has_perm('students.manage_discipline'):
            is_authorized = True
        elif getattr(user, 'role', None) == 'STUDENT':
            if hasattr(user, 'student_profile') and incident.student_id == user.student_profile.id:
                is_authorized = True
            elif incident.student.user_id == user.id:
                is_authorized = True
        elif getattr(user, 'role', None) == 'PARENT':
            parent_email = (getattr(user, 'email', '') or '').strip().lower()
            ward_guardian_email = (getattr(incident.student, 'guardian_email', '') or '').strip().lower()
            if parent_email and ward_guardian_email and parent_email == ward_guardian_email:
                is_authorized = True
                
        if not is_authorized:
            return Response(
                {'detail': 'Permission denied. You can only appeal your own or your child\'s incidents.'},
                status=status.HTTP_403_FORBIDDEN
            )
            
        appeal_reason = request.data.get('appeal_reason', '').strip()
        if not appeal_reason:
            return Response(
                {'detail': 'Please provide a reason for the appeal.'},
                status=status.HTTP_400_BAD_REQUEST
            )
            
        if incident.status == DisciplinaryIncident.Status.APPEALED or hasattr(incident, 'appeal_task'):
            return Response(
                {'detail': 'An appeal has already been submitted for this incident.'},
                status=status.HTTP_400_BAD_REQUEST
            )
            
        if incident.status != DisciplinaryIncident.Status.RESOLVED:
            return Response(
                {'detail': 'Only resolved incidents can be appealed.'},
                status=status.HTTP_400_BAD_REQUEST
            )
            
        with transaction.atomic():
            incident.status = DisciplinaryIncident.Status.APPEALED
            incident.save()
            
            appeal_task = DisciplinaryAppealTask.objects.create(
                school=incident.school,
                incident=incident,
                student=incident.student,
                term=incident.term,
                appeal_reason=appeal_reason,
                status=DisciplinaryAppealTask.Status.PENDING
            )
            
            ConductTransaction.objects.filter(incident=incident).update(is_appealed=True)
            
        return Response(DisciplinaryAppealTaskSerializer(appeal_task).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['get'], url_path='analytics')
    def analytics(self, request):
        school = request.user.school
        active_term = AcademicTerm.objects.filter(school=school, is_active=True).first()
        if not active_term:
            return Response({'detail': 'No active term found.'}, status=status.HTTP_400_BAD_REQUEST)
            
        # 1. Top 5 most common offenses per term
        top_offenses = DisciplinaryIncident.objects.filter(
            term=active_term
        ).values('infraction_type').annotate(count=Count('id')).order_by('-count')[:5]
        
        # 2. Average conduct score per class/form
        student_points = ConductTransaction.objects.filter(
            student=OuterRef('student'),
            term=active_term
        ).values('student').annotate(total_points=Sum('points')).values('total_points')
        
        form_averages = StudentEnrollment.objects.filter(
            school=school,
            academic_year=active_term.year,
            status='ACTIVE'
        ).annotate(
            student_score=Coalesce(Subquery(student_points), Value(0))
        ).values('form__name').annotate(
            avg_score=Avg('student_score')
        ).order_by('-avg_score')
        
        # 3. Distribution of sanctions applied
        sanctions_dist = DisciplinaryIncident.objects.filter(
            term=active_term
        ).values('sanction_type').annotate(count=Count('id')).order_by('-count')
        
        return Response({
            'top_offenses': list(top_offenses),
            'form_averages': list(form_averages),
            'sanctions_distribution': list(sanctions_dist)
        })

    @action(detail=False, methods=['get'], url_path='export-report')
    def export_report(self, request):
        import csv
        from django.http import HttpResponse
        
        school = request.user.school
        term_id = request.query_params.get('term_id')
        
        qs = DisciplinaryIncident.objects.filter(school=school)
        if term_id:
            qs = qs.filter(term_id=term_id)
            
        qs = qs.select_related('student__user', 'term', 'form', 'reported_by')
        
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = 'attachment; filename="disciplinary_report.csv"'
        
        writer = csv.writer(response)
        writer.writerow([
            'ID', 'Student Name', 'Admission Number', 'Form', 'Term',
            'Infraction Type', 'Title', 'Severity', 'Status',
            'Reported By', 'Incident Date', 'Sanction Type',
            'Is Served', 'Surcharge Amount', 'Billing Status', 'Override Justification'
        ])
        
        for inc in qs:
            writer.writerow([
                inc.id,
                inc.student.user.get_full_name(),
                inc.student.admission_number,
                inc.form.name if inc.form else 'N/A',
                inc.term.get_term_display() if inc.term else 'N/A',
                inc.infraction_type,
                inc.title,
                inc.get_severity_display(),
                inc.get_status_display(),
                inc.reported_by.get_full_name() if inc.reported_by else 'N/A',
                inc.incident_date,
                inc.get_sanction_type_display(),
                inc.is_served,
                inc.surcharge_amount,
                inc.get_billing_status_display(),
                inc.override_justification or ''
            ])
            
        return response


class ConductTransactionViewSet(viewsets.ModelViewSet):
    serializer_class = ConductTransactionSerializer
    permission_classes = [IsAuthenticated, HasRequiredPermission]
    required_permissions = {
        'list': 'students.manage_discipline',
        'retrieve': 'students.manage_discipline',
        'create': 'students.manage_discipline',
        'update': 'students.manage_discipline',
        'partial_update': 'students.manage_discipline',
        'destroy': 'students.manage_discipline',
        'log_merit': 'students.manage_discipline',
    }

    def get_queryset(self):
        user = self.request.user
        qs = ConductTransaction.objects.all().select_related('student__user', 'term', 'recorded_by')
        
        if user.role not in ('ADMIN', 'ACCOUNTANT'):
            if not user.has_perm('students.manage_discipline'):
                qs = qs.filter(student__user=user)
            
        student_id = self.request.query_params.get('student_id')
        if student_id:
            qs = qs.filter(student_id=student_id)
            
        term_id = self.request.query_params.get('term_id')
        if term_id:
            qs = qs.filter(term_id=term_id)
            
        return qs.order_by('-created_at')

    def perform_create(self, serializer):
        serializer.save(recorded_by=self.request.user)

    @action(detail=False, methods=['post'], url_path='log-merit')
    def log_merit(self, request):
        student_id = request.data.get('student')
        points = request.data.get('points')
        reason = request.data.get('reason')
        term_id = request.data.get('term')
        
        if not student_id or not points or not reason or not term_id:
            return Response({'detail': 'Missing required fields.'}, status=status.HTTP_400_BAD_REQUEST)
            
        try:
            points_val = int(points)
            if not (1 <= points_val <= 10):
                return Response({'detail': 'Merit points must be between +1 and +10.'}, status=status.HTTP_400_BAD_REQUEST)
        except ValueError:
            return Response({'detail': 'Invalid points value.'}, status=status.HTTP_400_BAD_REQUEST)
            
        student = get_object_or_404(StudentProfile, id=student_id, school=request.user.school)
        term = get_object_or_404(AcademicTerm, id=term_id, school=request.user.school)
        
        with transaction.atomic():
            tx = ConductTransaction.objects.create(
                school=request.user.school,
                student=student,
                term=term,
                points=points_val,
                reason=reason,
                recorded_by=request.user,
                justification=f"Logged merit: {reason}"
            )
            
        return Response(ConductTransactionSerializer(tx, context=self.get_serializer_context()).data, status=status.HTTP_201_CREATED)


class DisciplinaryAppealTaskViewSet(viewsets.ModelViewSet):
    serializer_class = DisciplinaryAppealTaskSerializer
    permission_classes = [IsAuthenticated, HasRequiredPermission]
    required_permissions = {
        'list': 'students.manage_discipline',
        'retrieve': 'students.manage_discipline',
        'create': 'students.manage_discipline',
        'update': 'students.manage_discipline',
        'partial_update': 'students.manage_discipline',
        'destroy': 'students.manage_discipline',
        'resolve_appeal': 'students.manage_discipline',
    }

    def get_queryset(self):
        user = self.request.user
        qs = DisciplinaryAppealTask.objects.all().select_related('incident', 'student__user', 'term', 'resolved_by')
        
        if user.role not in ('ADMIN', 'ACCOUNTANT'):
            if user.has_perm('students.manage_discipline'):
                pass
            elif user.role == 'STUDENT':
                qs = qs.filter(student__user=user)
            elif user.role == 'PARENT':
                qs = qs.filter(student__guardian_email=user.email)
            else:
                qs = qs.none()
                
        return qs.order_by('-created_at')

    @action(detail=True, methods=['post'], url_path='resolve')
    def resolve_appeal(self, request, pk=None):
        task = self.get_object()
        
        appeal_status = request.data.get('status')
        committee_remarks = request.data.get('committee_remarks', '')
        
        if appeal_status not in (DisciplinaryAppealTask.Status.APPROVED, DisciplinaryAppealTask.Status.REJECTED):
            return Response({'detail': 'Invalid status. Must be APPROVED or REJECTED.'}, status=status.HTTP_400_BAD_REQUEST)
            
        with transaction.atomic():
            task.status = appeal_status
            task.committee_remarks = committee_remarks
            task.resolved_at = timezone.now()
            task.resolved_by = request.user
            task.save()
            
            incident = task.incident
            if appeal_status == DisciplinaryAppealTask.Status.APPROVED:
                incident.status = DisciplinaryIncident.Status.DISMISSED
                incident.is_served = True
                incident.save()
                ConductTransaction.objects.filter(incident=incident).update(points=0, is_appealed=False)
            else:
                incident.status = DisciplinaryIncident.Status.RESOLVED
                incident.save()
                ConductTransaction.objects.filter(incident=incident).update(is_appealed=False)
                
        return Response(DisciplinaryAppealTaskSerializer(task, context=self.get_serializer_context()).data)


class SurchargeBillingView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        return Response({'detail': 'Finance module is disabled.'}, status=400)
