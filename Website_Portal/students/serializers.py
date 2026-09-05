from rest_framework import serializers
from .models import StudentProfile, StudentEnrollment, DisciplinaryIncident, ConductTransaction, DisciplinaryAppealTask
from accounts.models import User
from portal.api_mixins import TenantAwareSerializerMixin
from academics.models import Subject
import secrets
import string
from django.utils import timezone
from django.db import IntegrityError

class StudentProfileAdminSerializer(serializers.ModelSerializer):
    user_email = serializers.EmailField(required=False)
    user_username = serializers.CharField(required=False)
    user_first_name = serializers.CharField(required=False)
    user_last_name = serializers.CharField(required=False)
    user_other_names = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    user_role = serializers.ChoiceField(choices=User.Role.choices, required=False)
    user_is_approved = serializers.BooleanField(required=False)
    
    user_password = serializers.CharField(write_only=True, required=False, allow_null=True, allow_blank=True)
    send_credentials_email = serializers.BooleanField(write_only=True, default=True)
    
    department_name = serializers.CharField(source='department.name', read_only=True)
    form_name = serializers.CharField(source='form.name', read_only=True)
    elective_subjects = serializers.PrimaryKeyRelatedField(many=True, queryset=Subject.unfiltered_objects.all(), required=False)

    class Meta:
        model = StudentProfile
        fields = [
            'id', 'uuid', 'user_id', 'admission_number', 'admission_date', 'form', 'department',
            'department_name', 'form_name', 'elective_subjects',
            'is_active', 'is_alumnus', 'enrollment_type', 'date_of_birth', 'gender', 'other_names', 'nationality', 'religion',
            'guardian_title', 'guardian_name', 'guardian_relationship', 'guardian_phone', 'guardian_email',
            'is_guardian_email_verified',
            'residential_address', 'previous_school',
            'birth_certificate', 'report_card', 'bece_result',
            'user_email', 'user_username', 'user_password', 'user_first_name', 'user_last_name', 'user_other_names',
            'user_role', 'user_is_approved',
            'created_at', 'updated_at', 'send_credentials_email'
        ]
        read_only_fields = ['user_id', 'admission_number', 'is_guardian_email_verified']

    def validate_elective_subjects(self, value):
        from portal.tenant_context import get_current_school_id
        school_id = get_current_school_id()
        if not school_id and 'request' in self.context and getattr(self.context['request'].user, 'school', None):
            school_id = self.context['request'].user.school.id
        if school_id:
            for subject in value:
                if subject.school_id and subject.school_id != school_id:
                    raise serializers.ValidationError(f"Subject '{subject.name}' does not belong to your school.")
        return value

    def validate_user_email(self, value):
        """
        Surfaces a meaningful, field-level error when the submitted email
        collides with the per-school unique constraint (unique_email_per_school).
        The database IntegrityError is still caught as a backstop in update()
        for race conditions, but this validator gives the UI a clean 400 early.
        """
        if not value:
            return value
        value = str(value).strip()

        request = self.context.get('request')
        school = getattr(getattr(request, 'user', None), 'school', None) if request else None
        if school is None:
            return value

        qs = User.objects.filter(school=school, email=value)
        if self.instance and getattr(self.instance, 'user_id', None):
            qs = qs.exclude(pk=self.instance.user_id)

        if qs.exists():
            raise serializers.ValidationError(
                'This email address is already in use by another account in this school. '
                'Please enter a unique email address.'
            )
        return value

    @staticmethod
    def propose_credentials(school, first_name, last_name, proposed_username=None, email=None):
        """
        Suggests a unique username and a default password.
        If proposed_username is given, checks if it is unique.
        """
        first_name = first_name.strip() if first_name else ""
        last_name = last_name.strip() if last_name else ""
        
        # 0. Handle Email Uniqueness
        is_email_taken = False
        if email:
            email = email.strip()
            if email:
                is_email_taken = User.objects.filter(email=email, school=school).exists()
        # 1. Handle Username
        if proposed_username:
            is_taken = User.objects.filter(username=proposed_username, school=school).exists()
            suggested = proposed_username
            if is_taken:
                # If taken, try to find a variation
                base = proposed_username
                counter = 1
                while User.objects.filter(username=f"{base}{counter}", school=school).exists():
                    counter += 1
                suggested = f"{base}{counter}"
            return {
                'username': suggested,
                'is_taken': is_taken,
                'is_email_taken': is_email_taken,
                'password': f"{last_name.split()[0].capitalize() if last_name else 'Student'}@{timezone.now().year}"
            }
        
        # 2. Auto-generate from names
        if first_name and last_name:
            base_username = f"{first_name.split()[0]}.{last_name.split()[0]}".lower()
            username = base_username
            counter = 1
            while User.objects.filter(username=username, school=school).exists():
                username = f"{base_username}{counter}"
                counter += 1
            
            return {
                'username': username,
                'is_taken': False,
                'is_email_taken': is_email_taken,
                'password': f"{last_name.split()[0].capitalize()}@{timezone.now().year}"
            }
        
        return {
            'username': '', 
            'is_taken': False, 
            'is_email_taken': is_email_taken,
            'password': ''
        }

    def create(self, validated_data):
        # 1. Harvest User fields
        user_data = {}
        for f in ['email', 'username', 'password', 'first_name', 'last_name', 'other_names', 'role', 'is_approved']:
            val = validated_data.pop(f'user_{f}', None)
            if val is not None:
                user_data[f] = val
        
        # 2. Add other_names from StudentProfile if it exists in validated_data
        if 'other_names' in validated_data and not user_data.get('other_names'):
            user_data['other_names'] = validated_data['other_names']
        
        # 3. Handle Credentials (ensure they exist and are unique)
        school = validated_data.get('school')
        first_name = user_data.get('first_name', '')
        last_name = user_data.get('last_name', '')
        username = user_data.get('username')
        password = user_data.get('password')
        
        proposals = self.propose_credentials(school, first_name, last_name, username)
        
        if not username:
            user_data['username'] = proposals['username']
        if not password:
            user_data['password'] = proposals['password']
        
        generated_password = user_data['password'] if not password else None

        # 4. Create or get User
        user_data.setdefault('role', User.Role.STUDENT)
        user_data.setdefault('is_approved', True)
        
        user = User.objects.create_user(
            username=user_data['username'],
            email=user_data.get('email'),
            password=user_data['password'],
            first_name=user_data.get('first_name', ''),
            last_name=user_data.get('last_name', ''),
            other_names=user_data.get('other_names', ''),
            role=user_data['role'],
            is_approved=user_data['is_approved'],
            school=school
        )

        # 5. Create/Update the Profile linked to this User
        # The User post_save signal might have already created a profile.
        # We use update_or_create to be signal-aware.
        elective_subjects = validated_data.pop('elective_subjects', None)
        send_email = validated_data.pop('send_credentials_email', True)
        instance, created = StudentProfile.objects.using('default').update_or_create(
            user=user,
            defaults=validated_data
        )
        if elective_subjects is not None:
            instance.elective_subjects.set(elective_subjects)
        
        # 6. Inject the password back into representation ONLY for the create response
        self._generated_password = user_data.get('password')
        
        # 7. Optional: Dispatch Credentials Email
        from portal.utils.emails import send_student_auth_credentials_email
        
        dispatch_status = {
            'credentials_email_status': 'skipped',
            'credentials_email_sent': False,
            'credentials_email_error': None,
            'credentials_email_recipient': user.email,
        }

        if send_email and self._generated_password and user.email:
             email_result = send_student_auth_credentials_email(user, self._generated_password)
             dispatch_status.update({
                'credentials_email_status': email_result.get('status', 'failed'),
                'credentials_email_sent': email_result.get('sent', False),
                'credentials_email_error': email_result.get('error'),
                'credentials_email_recipient': email_result.get('recipient'),
            })
        
        self.credentials_dispatch_status = dispatch_status
        return instance

    def to_representation(self, instance):
        data = super().to_representation(instance)
        user = instance.user
        if user:
            data['user_email'] = user.email
            data['user_username'] = user.username
            data['user_first_name'] = user.first_name
            data['user_last_name'] = user.last_name
            data['user_other_names'] = user.other_names
            data['user_role'] = user.role
            data['user_is_approved'] = user.is_approved
            data['user_uuid'] = str(user.uuid)
            # We don't return the password here for security reasons, 
            # but it will be in the response during 'create' if generated.
        
        if hasattr(self, '_generated_password') and self._generated_password:
            data['user_password'] = self._generated_password
            
        if hasattr(self, 'credentials_dispatch_status'):
            data.update(self.credentials_dispatch_status)
            
        if hasattr(instance, 'elective_subjects'):
            data['elective_subject_ids'] = list(instance.elective_subjects.values_list('id', flat=True))
            
        return data

    def update(self, instance, validated_data):
        # 1. Harvest User fields
        user_changes = {}
        elective_subjects = validated_data.pop('elective_subjects', None)
        for f in ['email', 'username', 'first_name', 'last_name', 'other_names', 'role', 'is_approved']:
            val = validated_data.pop(f'user_{f}', None)
            if val is not None:
                user_changes[f] = val

        # 2. If the guardian email is changing, invalidate any existing verification
        #    so a stale OTP or "verified" flag can never apply to the new address.
        if 'guardian_email' in validated_data and validated_data.get('guardian_email') != instance.guardian_email:
            validated_data['is_guardian_email_verified'] = False
            validated_data['guardian_email_verified_at'] = None
            validated_data['guardian_email_otp'] = None
            validated_data['guardian_email_token'] = None
            validated_data['guardian_email_otp_expires_at'] = None

        # 3. Update the User metadata. The (school, email) / (school, username)
        #    unique constraints are enforced at the DB level — translate any
        #    IntegrityError into a readable field error so the admin UI can
        #    surface the real message instead of a generic 500.
        if user_changes:
            user = instance.user
            for attr, value in user_changes.items():
                setattr(user, attr, value)
            try:
                user.save()
            except IntegrityError as exc:
                exc_str = str(exc).lower()
                if 'email' in exc_str:
                    raise serializers.ValidationError({
                        'user_email': 'This email address is already in use by another account in this school. '
                                      'Please enter a unique email address.'
                    })
                if 'username' in exc_str:
                    raise serializers.ValidationError({
                        'user_username': 'This username is already in use in this school. '
                                         'Please enter a unique username.'
                    })
                raise serializers.ValidationError({
                    'detail': f'Database constraint violation: {str(exc).splitlines()[0]}'
                })

        # 4. Update the Profile metadata
        instance = super().update(instance, validated_data)
        if elective_subjects is not None:
            instance.elective_subjects.set(elective_subjects)
        return instance

class StudentEnrollmentSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.user.get_full_name', read_only=True)
    admission_number = serializers.CharField(source='student.admission_number', read_only=True)
    gender = serializers.CharField(source='student.get_gender_display', read_only=True)
    form_name = serializers.CharField(source='form.name', read_only=True)
    academic_year_label = serializers.CharField(source='academic_year.year', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    department_name = serializers.CharField(source='department.name', read_only=True, allow_null=True)

    class Meta:
        model = StudentEnrollment
        fields = [
            'id', 'student', 'student_name', 'admission_number', 'gender',
            'form', 'form_name', 'academic_year', 'academic_year_label',
            'department', 'department_name', 'status', 'status_display',
            'is_current', 'created_at', 'updated_at'
        ]
        read_only_fields = ['school']


class DisciplinaryIncidentSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.user.get_full_name', read_only=True)
    admission_number = serializers.CharField(source='student.admission_number', read_only=True)
    reported_by_name = serializers.CharField(source='reported_by.get_full_name', read_only=True)
    assigned_investigator_name = serializers.CharField(source='assigned_investigator.get_full_name', read_only=True, allow_null=True)
    term_label = serializers.CharField(source='term.get_term_display', read_only=True)
    form_name = serializers.CharField(source='form.name', read_only=True)
    severity_display = serializers.CharField(source='get_severity_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    sanction_type_display = serializers.CharField(source='get_sanction_type_display', read_only=True)
    billing_status_display = serializers.CharField(source='get_billing_status_display', read_only=True)
    appeal_status = serializers.SerializerMethodField()

    class Meta:
        model = DisciplinaryIncident
        fields = [
            'id', 'student', 'student_name', 'admission_number', 'term', 'term_label', 'form', 'form_name',
            'title', 'description', 'incident_date', 'location', 'severity', 'severity_display',
            'status', 'status_display', 'reported_by', 'reported_by_name',
            'assigned_investigator', 'assigned_investigator_name',
            'sanction_type', 'sanction_type_display', 'sanction_start_date', 'sanction_end_date', 'is_served',
            'parent_notified', 'notification_date', 'parent_notes',
            'surcharge_amount', 'billing_status', 'billing_status_display', 'ledger_transaction_id',
            'infraction_type', 'override_justification', 'appeal_status'
        ]
        read_only_fields = ['school', 'ledger_transaction_id', 'reported_by']

    def get_appeal_status(self, obj):
        task = getattr(obj, 'appeal_task', None)
        return task.status if task else None


class ConductTransactionSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.user.get_full_name', read_only=True)
    admission_number = serializers.CharField(source='student.admission_number', read_only=True)
    term_label = serializers.CharField(source='term.get_term_display', read_only=True)
    recorded_by_name = serializers.CharField(source='recorded_by.get_full_name', read_only=True)

    class Meta:
        model = ConductTransaction
        fields = [
            'id', 'student', 'student_name', 'admission_number', 'term', 'term_label',
            'incident', 'points', 'reason', 'recorded_by', 'recorded_by_name',
            'justification', 'sanction', 'is_appealed', 'created_at'
        ]
        read_only_fields = ['school', 'recorded_by']


class DisciplinaryAppealTaskSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.user.get_full_name', read_only=True)
    admission_number = serializers.CharField(source='student.admission_number', read_only=True)
    term_label = serializers.CharField(source='term.get_term_display', read_only=True)
    incident_title = serializers.CharField(source='incident.title', read_only=True)
    resolved_by_name = serializers.CharField(source='resolved_by.get_full_name', read_only=True, allow_null=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = DisciplinaryAppealTask
        fields = [
            'id', 'incident', 'incident_title', 'student', 'student_name', 'admission_number',
            'term', 'term_label', 'appeal_reason', 'status', 'status_display',
            'committee_remarks', 'created_at', 'resolved_at', 'resolved_by', 'resolved_by_name'
        ]
        read_only_fields = ['school', 'resolved_by', 'resolved_at']

