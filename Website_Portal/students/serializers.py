from rest_framework import serializers
from .models import StudentProfile, StudentEnrollment
from accounts.models import User
import secrets
import string
from django.utils import timezone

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
    
    department_name = serializers.CharField(source='department.get_name_display', read_only=True)
    form_name = serializers.CharField(source='form.name', read_only=True)

    class Meta:
        model = StudentProfile
        fields = [
            'id', 'uuid', 'user_id', 'admission_number', 'admission_date', 'form', 'department',
            'department_name', 'form_name',
            'is_active', 'is_alumnus', 'enrollment_type', 'date_of_birth', 'gender', 'other_names', 'nationality', 'religion',
            'guardian_title', 'guardian_name', 'guardian_relationship', 'guardian_phone', 
            'residential_address', 'previous_school',
            'birth_certificate', 'report_card', 'bece_result',
            'user_email', 'user_username', 'user_password', 'user_first_name', 'user_last_name', 'user_other_names',
            'user_role', 'user_is_approved',
            'created_at', 'updated_at', 'send_credentials_email'
        ]
        read_only_fields = ['user_id', 'admission_number']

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
        instance, created = StudentProfile.objects.update_or_create(
            user=user,
            defaults=validated_data
        )
        
        # 6. Inject the password back into representation ONLY for the create response
        self._generated_password = user_data.get('password')
        
        # 7. Optional: Dispatch Credentials Email
        from portal.utils.emails import send_student_auth_credentials_email
        send_email = validated_data.pop('send_credentials_email', True)
        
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
            
        return data

    def update(self, instance, validated_data):
        # 1. Harvest User fields
        user_changes = {}
        for f in ['email', 'username', 'first_name', 'last_name', 'other_names', 'role', 'is_approved']:
            val = validated_data.pop(f'user_{f}', None)
            if val is not None:
                user_changes[f] = val
        
        # 2. Update the Patient User metadata
        if user_changes:
            user = instance.user
            for attr, value in user_changes.items():
                setattr(user, attr, value)
            user.save()
            
        # 3. Update the Profile metadata
        return super().update(instance, validated_data)

class StudentEnrollmentSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.user.get_full_name', read_only=True)
    admission_number = serializers.CharField(source='student.admission_number', read_only=True)
    gender = serializers.CharField(source='student.get_gender_display', read_only=True)
    form_name = serializers.CharField(source='form.name', read_only=True)
    academic_year_label = serializers.CharField(source='academic_year.year', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    department_name = serializers.CharField(source='department.get_name_display', read_only=True, allow_null=True)

    class Meta:
        model = StudentEnrollment
        fields = [
            'id', 'student', 'student_name', 'admission_number', 'gender',
            'form', 'form_name', 'academic_year', 'academic_year_label',
            'department', 'department_name', 'status', 'status_display',
            'is_current', 'created_at', 'updated_at'
        ]
        read_only_fields = ['school']
