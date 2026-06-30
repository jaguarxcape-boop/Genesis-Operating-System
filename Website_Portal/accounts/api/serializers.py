from rest_framework import serializers
from django.db import transaction
from accounts.models import User, School, Role as RoleModel
from django.contrib.auth.models import Permission
from students.models import StudentProfile
from staff.models import TeacherProfile

class SchoolSerializer(serializers.ModelSerializer):
    class Meta:
        model = School
        fields = ['id', 'name', 'subdomain', 'primary_color', 'results_withholding_threshold']

class UserSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=False, allow_null=True)
    profile_data = serializers.JSONField(write_only=True, required=False)
    email = serializers.EmailField(required=False, allow_null=True, allow_blank=True)
    school = serializers.PrimaryKeyRelatedField(
        queryset=School.objects.all(), required=False, allow_null=True
    )
    roles = serializers.PrimaryKeyRelatedField(many=True, queryset=RoleModel.unfiltered_objects.all(), required=False)
    
    def get_fields(self):
        """
        Dynamically scope the roles queryset to the current user's school.
        Uses unfiltered_objects to bypass TenantAwareManager's automatic
        tenant filtering — the explicit school_id filter provides isolation.
        """
        fields = super().get_fields()
        request = self.context.get('request')
        if request and hasattr(request, 'user'):
            school_id = getattr(request.user, 'school_id', None)
            if school_id:
                # Restrict roles to the current school
                fields['roles'].queryset = RoleModel.unfiltered_objects.filter(
                    school_id=school_id, is_deleted=False
                )
            else:
                # No school context - return empty queryset (fail-closed)
                fields['roles'].queryset = RoleModel.unfiltered_objects.none()
        return fields

    def validate_roles(self, roles):
        request = self.context.get('request')
        school_id = getattr(getattr(request, 'user', None), 'school_id', None)
        if not school_id:
            raise serializers.ValidationError('Assigned school roles require an active tenant.')

        invalid_roles = [role.id for role in roles if role.school_id != school_id]
        if invalid_roles:
            raise serializers.ValidationError('Assigned school roles must belong to the current tenant.')
        return roles
    
    class Meta:
        model = User
        fields = [
            'id', 'uuid', 'username', 'email', 'first_name', 'last_name', 'other_names', 
            'role', 'is_approved', 'password', 'profile_data', 'school', 'roles'
        ]
        read_only_fields = ['id']

    def update(self, instance, validated_data):
        request = self.context.get('request')
        can_reassign_school = bool(
            request
            and request.user.is_superuser
            and getattr(request.user, 'school_id', None) is None
        )
        if not can_reassign_school:
            validated_data.pop('school', None)

        password = validated_data.pop('password', None)
        roles = validated_data.pop('roles', None)
        # Update standard fields
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        
        # Securely set password if provided
        if password:
            instance.set_password(password)
        if roles is not None:
            # assign roles within tenant scope
            instance.roles.set(roles)
        
        instance.save()
        return instance

    def create(self, validated_data):
        from portal.tenant_context import get_current_school, set_current_school_id
        profile_data = validated_data.pop('profile_data', None)
        passed_school = validated_data.pop('school', None)
        roles = validated_data.pop('roles', None)
        
        # 1. Multi-Tier Institutional Discovery
        active_school = None
        request = self.context.get('request')
        
        # Tier A: Use the school of the authenticated administrator
        if request and hasattr(request.user, 'school') and request.user.school:
            active_school = request.user.school
            
        # Tier B: Fallback to payload explicit ID or subdomain-derived context
        if not active_school:
            active_school = passed_school or get_current_school()
        
        # Hard Stop: Prevent data corruption if school is still missing
        if not active_school:
            raise serializers.ValidationError({
                "school": "Institutional context could not be resolved. This endpoint requires an active school context (either via subdomain, header, or admin profile)."
            })
        
        # 2. Enforce Thread-Local Context
        # This is critical for nested profiles (Student/Teacher) being created 
        # within this transaction to satisfy their internal safety checks.
        import logging
        logger = logging.getLogger(__name__)
        logger.info(f"Institutional discovery resolved to: {active_school}")

        set_current_school_id(active_school.id)
        
        # Capture raw password for the welcome email before it is hashed/popped
        raw_password = validated_data.get('password')
        
        with transaction.atomic():
            password = validated_data.pop('password', None)
            user = User(**validated_data)
            user.school = active_school
            user._skip_profile_create = True
            if password:
                user.set_password(password)
            user.save()
            if roles is not None:
                user.roles.set(roles)
            if profile_data:
                if user.role == 'STUDENT':
                    profile = StudentProfile.objects.create(
                        school=active_school,
                        user=user,
                        gender=profile_data.get('gender', 'MALE'),
                        form_id=profile_data.get('form'),
                        department_id=profile_data.get('department'),
                        guardian_title=profile_data.get('guardian_title'),
                        guardian_name=profile_data.get('guardian_name'),
                        guardian_relationship=profile_data.get('guardian_relationship'),
                        guardian_phone=profile_data.get('guardian_phone'),
                        residential_address=profile_data.get('residential_address'),
                        previous_school=profile_data.get('previous_school'),
                        is_active=True
                    )
                    # Trigger enrollment automation
                    StudentProfile.automate_enrollment(profile, active_school)
                    
                    # 3. Institutional Onboarding Notification
                    # We only trigger this if it's a new student with a valid email/guardian email.
                    if raw_password:
                        from portal.services.email_service import send_student_enrollment_email
                        transaction.on_commit(lambda: send_student_enrollment_email(profile, raw_password))
                
                elif user.role == 'TEACHER':
                    TeacherProfile.objects.create(
                        school=active_school,
                        user=user,
                        department_id=profile_data.get('department'),
                        qualification=profile_data.get('qualification'),
                        specialization=profile_data.get('specialization'),
                        is_active=True
                    )
                
                elif user.role == 'ADMIN':
                    from accounts.models import AdminProfile
                    AdminProfile.objects.create(
                        school=active_school,
                        user=user,
                    )
            return user

class StudentProfileSerializer(serializers.ModelSerializer):
    user_first_name = serializers.CharField(source='user.first_name', read_only=True)
    user_last_name = serializers.CharField(source='user.last_name', read_only=True)
    user_email = serializers.CharField(source='user.email', read_only=True)

    class Meta:
        model = StudentProfile
        fields = [
            'id', 'user', 'user_first_name', 'user_last_name', 'user_email', 
            'admission_number', 'gender', 'is_active', 'date_of_birth',
            'manual_results_block', 'withholding_message'
        ]
        read_only_fields = ['id']


class PermissionSerializer(serializers.ModelSerializer):
    content_type = serializers.CharField(source='content_type.app_label', read_only=True)
    model = serializers.CharField(source='content_type.model', read_only=True)

    class Meta:
        model = Permission
        fields = ['id', 'content_type', 'model', 'codename', 'name']


class RoleSerializer(serializers.ModelSerializer):
    permissions = serializers.PrimaryKeyRelatedField(
        many=True, queryset=Permission.objects.all(), required=False
    )
    school = serializers.PrimaryKeyRelatedField(queryset=School.objects.all(), required=False)

    def get_fields(self):
        fields = super().get_fields()
        request = self.context.get('request')
        school_id = getattr(getattr(request, 'user', None), 'school_id', None)
        if school_id:
            fields['school'].queryset = School.objects.filter(id=school_id)
        else:
            fields['school'].queryset = School.objects.none()
        return fields

    def validate(self, attrs):
        request = self.context.get('request')
        school_id = getattr(getattr(request, 'user', None), 'school_id', None)
        school = attrs.get('school') or getattr(self.instance, 'school', None)

        if not school_id:
            raise serializers.ValidationError({
                'school': 'Permission roles must be created inside an active tenant.'
            })
        if school and school.id != school_id:
            raise serializers.ValidationError({
                'school': 'Permission roles can only belong to the current tenant.'
            })

        attrs['school_id'] = school_id
        attrs.pop('school', None)
        return attrs

    class Meta:
        model = None  # set dynamically below to avoid import cycles
        fields = ['id', 'name', 'slug', 'description', 'permissions', 'school', 'created_at']
        read_only_fields = ['id', 'created_at']


# Import Role model here to avoid circular imports at module load time
from accounts.models import Role as RoleModel
RoleSerializer.Meta.model = RoleModel
