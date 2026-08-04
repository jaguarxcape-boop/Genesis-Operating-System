from rest_framework import serializers
from .models import StaffProfile, SubjectAssignment, FormAssignment
from accounts.models import User
from portal.api_mixins import TenantAwareSerializerMixin

# Canonical specialization choices are enforced by StaffProfile.StaffSpecialization choices.
# This alias table allows CSV/inputs to map common human labels to canonical codes.
STAFF_SPECIALIZATION_ALIASES = {
    # empty/unknown-like
    '': 'OTHER',
    'OTHER': 'OTHER',
    'OTHERS': 'OTHER',
    'NONE': 'OTHER',
    'N/A': 'OTHER',
    'NA': 'OTHER',

    # Mathematics
    'MATHS': 'MATHEMATICS',
    'MATH': 'MATHEMATICS',

    # Social Studies
    'SOCIAL STUDIES': 'SOCIAL_STUDIES',
    'SOCIALSTUDIES': 'SOCIAL_STUDIES',

    # English
    'ENGLISH LANGUAGE': 'ENGLISH',
    'ENGLISHLANGUAGE': 'ENGLISH',
    'ENG': 'ENGLISH',

    # Science
    'INTEGRATED SCIENCE': 'SCIENCE',
    'INTEGRATEDSCIENCE': 'SCIENCE',
    'BIOLOGY': 'SCIENCE',
    'PHYSICS': 'SCIENCE',
    'CHEMISTRY': 'SCIENCE',

    # Computing
    'ICT': 'COMPUTING',
    'IT': 'COMPUTING',
    'INFORMATION TECHNOLOGY': 'COMPUTING',
    'INFORMATIONTECHNOLOGY': 'COMPUTING',
    'INFO TECH': 'COMPUTING',
    'COMPUTING SCIENCE': 'COMPUTING',

    # RME
    'RELIGIOUS AND MORAL EDUCATION': 'RME',
    'RELIGIOUS EDUCATION': 'RME',
    'MORAL EDUCATION': 'RME',
    'RELIGIOUSEDUCATION': 'RME',

    # General / Primary
    'PRIMARY': 'GENERAL',
    'GENERAL EDUCATION': 'GENERAL',
    'GENERALEDUCATION': 'GENERAL',
}

class StaffProfileAdminSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    user_email = serializers.EmailField(required=False)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # Soft warning collector for specialization remapping.
        # Stored as: { field: [ {row/idx? , original_value, mapped_to} , ...] }
        if not hasattr(self, 'specialization_warnings'):
            self.specialization_warnings = {}

    def validate_specialization(self, value):
        original_value = value

        # Treat empty as OTHER
        if value is None or (isinstance(value, str) and value.strip() == ''):
            return 'OTHER'

        normalized = str(value)
        # Normalize whitespace and case
        normalized = normalized.strip()
        normalized = ' '.join(normalized.split())  # collapse internal whitespace
        normalized_up = normalized.upper()

        # Direct alias resolution
        mapped = STAFF_SPECIALIZATION_ALIASES.get(normalized_up)

        # Secondary alias attempt: remove spaces (e.g. SOCIAL STUDIES -> SOCIALSTUDIES)
        if mapped is None:
            no_space = normalized_up.replace(' ', '')
            mapped = (
                STAFF_SPECIALIZATION_ALIASES.get(no_space)
                or STAFF_SPECIALIZATION_ALIASES.get(normalized_up.replace('-', '').replace('.', ''))
            )

        if mapped is None:
            mapped = 'OTHER'

        canonical_keys = {c[0] for c in StaffProfile.StaffSpecialization.choices}

        # Store warnings only when we actually had a non-empty input that didn't resolve.
        # Canonical values shouldn't warn.
        if mapped == 'OTHER':
            input_up = str(original_value).strip().upper()
            if input_up and input_up not in {'OTHER', 'OTHERS', 'NONE', 'N/A', 'NA'} and input_up not in canonical_keys:
                self.specialization_warnings.setdefault('specialization', []).append({
                    'original_value': str(original_value),
                    'mapped_to': mapped,
                    'message': f"Unrecognised specialization '{original_value}' was saved as OTHER. Please review this teacher's profile."
                })

        if mapped in canonical_keys:
            return mapped

        return 'OTHER'

    user_username = serializers.CharField(required=False)
    user_first_name = serializers.CharField(required=False)
    user_last_name = serializers.CharField(required=False)
    user_other_names = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    user_role = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    user_is_approved = serializers.BooleanField(required=False)
    employee_id = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    department_name = serializers.CharField(source='department.name', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    nationality_display = serializers.CharField(source='get_nationality_display', read_only=True)
    gender_display = serializers.CharField(source='get_gender_display', read_only=True)
    marital_status_display = serializers.CharField(source='get_marital_status_display', read_only=True)
    designation_display = serializers.CharField(source='get_designation_display', read_only=True)
    employment_type_display = serializers.CharField(source='get_employment_type_display', read_only=True)
    assigned_form_names = serializers.SerializerMethodField()
    assigned_forms = serializers.SerializerMethodField()

    # Communication & Logic
    user_password = serializers.CharField(write_only=True, required=False, allow_null=True, allow_blank=True)
    send_credentials_email = serializers.BooleanField(write_only=True, default=True)

    class Meta:
        model = StaffProfile
        fields = [
            'id', 'uuid', 'user_id', 'employee_id', 'hire_date', 'department', 'department_name',
            'staff_category', 'status', 'status_display', 'date_of_birth',
            'nationality', 'nationality_display', 'national_id', 'gender', 'gender_display',
            'marital_status', 'marital_status_display',
            'designation', 'designation_display',
            'employment_type', 'employment_type_display',
            'qualification', 'specialization', 'is_active', 'phone_number',
            'emergency_contact_name', 'emergency_contact_phone', 'profile_picture',
            'user_email', 'user_username', 'user_password', 'user_first_name', 'user_last_name', 'user_other_names',
            'user_role', 'user_is_approved', 'send_credentials_email',
            'assigned_forms', 'assigned_form_names',
            'created_at', 'updated_at'
        ]
        validators = []  # Bypass strict UniqueTogetherValidator for auto-generated employee_id

    def get_assigned_forms(self, obj):
        # Fetch IDs of forms the teacher is assigned to in active terms
        assignments = FormAssignment.objects.filter(
            teacher=obj,
            term__is_active=True
        ).values_list('form_id', flat=True)
        return list(assignments)

    def get_assigned_form_names(self, obj):
        # Fetch names of forms the teacher is assigned to in active terms
        assignments = FormAssignment.objects.filter(
            teacher=obj,
            term__is_active=True
        ).select_related('form')
        names = [a.form.name for a in assignments if a.form]
        return ", ".join(names) if names else "Unassigned"

    def to_representation(self, instance):
        data = super().to_representation(instance)
        user = instance.user
        if user:
            data['user_email'] = user.email
            data['user_username'] = user.username
            data['user_first_name'] = user.first_name
            data['user_last_name'] = user.last_name
            data['user_other_names'] = user.other_names
            data['full_name'] = user.get_full_name()
            data['user_role'] = user.role
            data['user_is_approved'] = user.is_approved
            data['user_uuid'] = str(user.uuid)
            
        if hasattr(self, '_generated_password') and self._generated_password:
            data['user_password'] = self._generated_password
            
        if hasattr(self, 'credentials_dispatch_status'):
            data.update(self.credentials_dispatch_status)
            
        return data

    def create(self, validated_data):
        from portal.utils.emails import send_auth_credentials_email

        # 1. Harvest User fields
        user_data = {}
        for f in ['email', 'username', 'password', 'first_name', 'last_name', 'other_names', 'role', 'is_approved']:
            val = validated_data.pop(f'user_{f}', None)
            if val is not None:
                user_data[f] = val
        
        send_email = validated_data.pop('send_credentials_email', False)
        school = validated_data.get('school') # Tenant aware model will have this if injected by viewset

        # 2. Create User
        # We ensure role is TEACHER and handle defaults
        user_data.setdefault('role', User.Role.STAFF)
        user_data.setdefault('is_approved', True)
        
        password = user_data.get('password')
        user = User.objects.create_user(
            username=user_data['username'],
            email=user_data.get('email'),
            password=password,
            first_name=user_data.get('first_name', ''),
            last_name=user_data.get('last_name', ''),
            other_names=user_data.get('other_names', ''),
            role=user_data['role'],
            is_approved=user_data['is_approved'],
            school=school
        )

        # 3. Create or Update the Profile record
        # A background signal might have already created a profile; update_or_create handles this.
        instance, created = StaffProfile.objects.using('default').update_or_create(
            user=user,
            defaults=validated_data
        )

        dispatch_status = {
            'credentials_email_status': 'skipped',
            'credentials_email_sent': False,
            'credentials_email_error': None,
            'credentials_email_recipient': user.email,
        }

        # 4. Optional: Dispatch Credentials Email
        if send_email:
            if password and user.email:
                email_result = send_auth_credentials_email(user, password)
                dispatch_status.update({
                    'credentials_email_status': email_result.get('status', 'failed'),
                    'credentials_email_sent': email_result.get('sent', False),
                    'credentials_email_error': email_result.get('error'),
                    'credentials_email_recipient': email_result.get('recipient'),
                })
            else:
                missing_parts = []
                if not user.email:
                    missing_parts.append('recipient email')
                if not password:
                    missing_parts.append('temporary password')
                dispatch_status.update({
                    'credentials_email_status': 'failed',
                    'credentials_email_error': (
                        'Credential email could not be sent because '
                        + ' and '.join(missing_parts)
                        + ' was not provided.'
                    ),
                    'credentials_email_recipient': user.email,
                })

        self.credentials_dispatch_status = dispatch_status
        self._generated_password = password
            
        return instance

    def update(self, instance, validated_data):
        # 1. Harvest User fields
        user_changes = {}
        for f in ['email', 'username', 'first_name', 'last_name', 'other_names', 'role', 'is_approved']:
            # Re-adjust string because of template logic check
            val = validated_data.pop(f'user_{f}', None)
            if val is not None:
                user_changes[f] = val
        
        # 2. Update the Patient User metadata
        if user_changes:
            user = instance.user
            if 'role' in user_changes:
                target_role = user_changes['role']
                if target_role in ['ACCOUNTANT', 'TEACHER']:
                    user_changes['role'] = User.Role.STAFF
                    if target_role == 'ACCOUNTANT':
                        instance.designation = StaffProfile.Designation.ADMIN_STAFF
                        instance.staff_category = StaffProfile.StaffCategory.NON_TEACHING
                        instance.save()
            for attr, value in user_changes.items():
                setattr(user, attr, value)
            user.save()
            
        # 3. Update the Profile metadata
        return super().update(instance, validated_data)

class SubjectAssignmentSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    subject_name = serializers.SerializerMethodField()
    form_name = serializers.SerializerMethodField()
    teacher_name = serializers.SerializerMethodField()
    term_name = serializers.CharField(source='term.get_term_display', read_only=True)
    academic_year = serializers.CharField(source='term.year.year', read_only=True)
    
    class Meta:
        model = SubjectAssignment
        fields = [
            'id', 'teacher', 'teacher_name',
            'subject', 'subject_name',
            'form', 'form_name',
            'term', 'term_name', 'academic_year'
        ]

    def get_teacher_name(self, obj):
        if obj.teacher and obj.teacher.user:
            return obj.teacher.user.get_full_name()
        return "Not Assigned"

    def get_subject_name(self, obj):
        return obj.subject.name if obj.subject else "Unspecified Subject"

    def get_form_name(self, obj):
        return obj.form.name if obj.form else "Unspecified Class"

class FormAssignmentSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    form_name = serializers.SerializerMethodField()
    is_active = serializers.BooleanField(default=True)
    term_name = serializers.CharField(source='term.get_term_display', read_only=True)
    academic_year = serializers.CharField(source='term.year.year', read_only=True)

    class Meta:
        model = FormAssignment
        fields = [
            'id', 'teacher',
            'form', 'form_name',
            'term', 'term_name', 'academic_year',
            'is_active', 'assigned_date'
        ]

    def get_form_name(self, obj):
        return obj.form.name if obj.form else "Unspecified Class"
