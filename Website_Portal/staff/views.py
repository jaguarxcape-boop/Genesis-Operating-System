from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from .models import StaffProfile, SubjectAssignment, FormAssignment
from .serializers import (
    StaffProfileAdminSerializer, 
    SubjectAssignmentSerializer, 
    FormAssignmentSerializer
)
from portal.api_mixins import TenantAwareViewSetMixin
from portal.api.permissions import HasSchoolManagementPermission, HasRequiredPermission

class InternalAdminPermission(IsAuthenticated):
    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        return is_authenticated and getattr(request.user, 'role', '') == 'ADMIN'

class StaffProfileViewSet(TenantAwareViewSetMixin, viewsets.ModelViewSet):
    serializer_class = StaffProfileAdminSerializer
    permission_classes = [HasRequiredPermission]
    required_permissions = {
        'list': ['staff.view_staff_records', 'staff.manage_staff_records', 'staff.manage_staff'],
        'retrieve': ['staff.view_staff_records', 'staff.manage_staff_records', 'staff.manage_staff'],
        'create': ['staff.manage_staff_records', 'staff.manage_staff'],
        'update': ['staff.manage_staff_records', 'staff.manage_staff'],
        'partial_update': ['staff.manage_staff_records', 'staff.manage_staff'],
        'destroy': ['staff.manage_staff_records', 'staff.manage_staff'],
        'bulk_import': ['staff.manage_staff_records', 'staff.manage_staff'],
    }
    lookup_field = 'uuid'
    pagination_class = None

    def check_permissions(self, request):
        if request.method in ('GET', 'HEAD', 'OPTIONS'):
            if (
                not request.user.has_perm('staff.view_staff_records')
                and not request.user.has_perm('staff.manage_staff_records')
                and not request.user.has_perm('staff.manage_staff')
            ):
                self.permission_denied(request)
            return
        super().check_permissions(request)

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
        return StaffProfile.objects.all().select_related('user', 'department').order_by('-created_at')

    @action(detail=False, methods=['post'], url_path='bulk-import')
    def bulk_import(self, request):
        """
        Accepts a list of teacher profiles to register in bulk.
        Payload: { 'profiles': [...], 'send_credentials_email': false }
        
        Uniqueness constraint: Ghana Card (national_id) must be unique per school (tenant-aware).
        Usernames are auto-generated based on first_name.last_name for convenience.
        Collision handling: If username exists, append numeric suffix (john.doe1, john.doe2, etc.)
        """
        from django.db import transaction, IntegrityError
        from django.core.exceptions import ValidationError
        from accounts.models import User
        from django.contrib.auth.models import make_password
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
                        'specialization': 'Specialization/Subject',
                        'gender': 'Gender',
                        'date_of_birth': 'Date of Birth',
                        'national_id': 'Ghana Card / National ID',
                    }
                    label = field_labels.get(field, field.replace('_', ' ').title())
                    error_messages.append(f"{label}: {error_text}")
                else:
                    error_messages.append(error_text)
            
            return "; ".join(error_messages) if error_messages else "Validation error"
        
        def format_error_message(exc):
            """Format exception messages for user display."""
            exc_str = str(exc)
            
            # Handle IntegrityError (duplicate national_id, email, etc.)
            if isinstance(exc, IntegrityError):
                if 'national_id' in exc_str.lower() or 'ghana' in exc_str.lower():
                    return "Ghana Card (National ID) already exists in the system. Each teacher must have a unique Ghana Card."
                elif 'email' in exc_str.lower():
                    return "Email address already exists. Please use a unique email."
                elif 'unique' in exc_str.lower():
                    return "This record violates a unique constraint. Check Ghana Card and email fields."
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
        
        # STEP 1: Fetch all existing Ghana Cards for this school (tenant-aware uniqueness)
        existing_national_ids = set(
            StaffProfile.objects.filter(school=school).values_list('national_id', flat=True)
        )
        
        # STEP 2: Check for duplicate Ghana Cards in the current batch
        batch_national_ids = {}  # Maps national_id to index for duplicate detection
        
        for idx, item in enumerate(profiles_data):
            national_id = item.get('national_id', '').strip()
            
            if national_id:
                # Check if Ghana Card is already in system
                if national_id in existing_national_ids:
                    first_name = item.get('user_first_name', '')
                    last_name = item.get('user_last_name', '')
                    results.append({
                        'index': idx,
                        'success': False,
                        'name': f"{first_name} {last_name}",
                        'error': f"Ghana Card ({national_id}) already exists in the system. This teacher may already be registered."
                    })
                    continue
                
                # Check for duplicates within this batch
                if national_id in batch_national_ids:
                    first_name = item.get('user_first_name', '')
                    last_name = item.get('user_last_name', '')
                    prev_idx = batch_national_ids[national_id]
                    results.append({
                        'index': idx,
                        'success': False,
                        'name': f"{first_name} {last_name}",
                        'error': f"Ghana Card ({national_id}) is duplicated in this batch. Appears at rows {prev_idx + 2} and {idx + 2}. Each teacher needs a unique Ghana Card."
                    })
                    continue
                
                batch_national_ids[national_id] = idx
        
        # STEP 3: Generate usernames and passwords for all items with collision handling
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
        
        # STEP 4: Import profiles that passed uniqueness check in chunks to avoid DB locks and freezes
        warnings_out = []
        batch_size = 10
        
        for chunk_start in range(0, len(profiles_data), batch_size):
            chunk = profiles_data[chunk_start:chunk_start + batch_size]
            
            with transaction.atomic():
                for idx_offset, item in enumerate(chunk):
                    idx = chunk_start + idx_offset
                    # Skip if already marked as failed (duplicate Ghana Card)
                    if any(r.get('index') == idx and not r.get('success') for r in results):
                        continue
                    
                    item['send_credentials_email'] = send_email
                    first_name = item.get('user_first_name', '')
                    last_name = item.get('user_last_name', '')
                    
                    try:
                        serializer = self.get_serializer(data=item)
                        if serializer.is_valid():
                            profile = serializer.save(school=school)
                            # Append any soft specialization warnings generated by the serializer.
                            # Each warning entry is required to have: row, field, original_value, mapped_to, message.
                            for w in getattr(serializer, 'specialization_warnings', {}).get('specialization', []):
                                warnings_out.append({
                                    'row': idx + 2,
                                    'field': 'specialization',
                                    'original_value': w.get('original_value'),
                                    'mapped_to': w.get('mapped_to'),
                                    'message': w.get('message'),
                                })
                            
                            class_designation_id = item.get('class_designation')
                            from academics.models import AcademicYear, AcademicTerm
                            active_year = AcademicYear.objects.filter(school=school, is_active=True).first()
                            active_term = None
                            if active_year:
                                active_term = AcademicTerm.objects.filter(school=school, year=active_year, is_active=True).first()

                            if class_designation_id and profile.designation == 'CLASS_TEACHER':
                                if active_term:
                                    FormAssignment.objects.get_or_create(
                                        teacher=profile,
                                        form_id=class_designation_id,
                                        term=active_term,
                                        school=school,
                                        defaults={'is_active': True}
                                    )

                            teaching_assignments_raw = item.get('teaching_assignments', '')
                            if teaching_assignments_raw and active_term:
                                from academics.models import Subject, SchoolForm
                                import re
                                def clean_text(text):
                                    return re.sub(r'\s+', ' ', text.strip()) if text else ''

                                assignments_groups = [g.strip() for g in teaching_assignments_raw.split('|') if g.strip()]
                                for group in assignments_groups:
                                    if ':' in group:
                                        subject_part, forms_part = group.split(':', 1)
                                        subject_name = clean_text(subject_part)
                                        subject_obj = Subject.objects.filter(school=school, name__iexact=subject_name).first()
                                        
                                        if subject_obj:
                                            form_names = [clean_text(f) for f in forms_part.split(',') if f.strip()]
                                            for fname in form_names:
                                                form_obj = SchoolForm.objects.filter(school=school, name__iexact=fname).first()
                                                if form_obj:
                                                    SubjectAssignment.objects.get_or_create(
                                                        teacher=profile,
                                                        subject=subject_obj,
                                                        form=form_obj,
                                                        term=active_term,
                                                        school=school
                                                    )
                                                else:
                                                    warnings_out.append({
                                                        'row': idx + 2,
                                                        'field': 'teaching_assignments',
                                                        'original_value': group,
                                                        'mapped_to': 'N/A',
                                                        'message': f"Class '{fname}' not found for Subject '{subject_name}'."
                                                    })
                                        else:
                                            warnings_out.append({
                                                'row': idx + 2,
                                                'field': 'teaching_assignments',
                                                'original_value': group,
                                                'mapped_to': 'N/A',
                                                'message': f"Subject '{subject_name}' not found."
                                            })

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
        # Collect soft specialization warnings from the serializer instances (set during validation)
        warnings_out = []
        # Note: warnings are stored on serializer instances during validation; we can't access them after the loop
        # unless we propagate them. So we re-validate by scanning the batch items for saved OTHER mappings is not feasible.
        # Instead, we attach warnings during the import loop when the serializer is created.

        # If the serializer stored warnings on itself, include them.
        # In DRF, each row creates a new serializer instance; we capture the last serializer reference via closure below.

        results.sort(key=lambda x: x.get('index', 0))

        return Response({'results': results, 'warnings': warnings_out})

class SubjectAssignmentViewSet(TenantAwareViewSetMixin, viewsets.ModelViewSet):
    serializer_class = SubjectAssignmentSerializer
    permission_classes = [HasSchoolManagementPermission]

    def get_queryset(self):
        qs = SubjectAssignment.objects.all().select_related('subject', 'form', 'term')
        teacher_id = self.request.query_params.get('teacher')
        if teacher_id:
            qs = qs.filter(teacher_id=teacher_id)
        return qs

class FormAssignmentViewSet(TenantAwareViewSetMixin, viewsets.ModelViewSet):
    serializer_class = FormAssignmentSerializer
    permission_classes = [HasSchoolManagementPermission]

    def get_queryset(self):
        qs = FormAssignment.objects.all().select_related('form', 'term')
        teacher_id = self.request.query_params.get('teacher')
        if teacher_id:
            qs = qs.filter(teacher_id=teacher_id)
        return qs
