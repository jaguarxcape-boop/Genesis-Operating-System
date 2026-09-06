from rest_framework import serializers
from django.db import transaction
from accounts.models import User, School, Role as RoleModel
from django.contrib.auth.models import Permission
from students.models import StudentProfile
from staff.models import StaffProfile

class SchoolSerializer(serializers.ModelSerializer):
    class Meta:
        model = School
        fields = ['id', 'name', 'subdomain', 'primary_color', 'results_withholding_threshold', 'is_advanced_finance_enabled']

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
                
                elif user.role == 'STAFF':
                    StaffProfile.objects.create(
                        school=active_school,
                        user=user,
                        department_id=profile_data.get('department') if profile_data else None,
                        qualification=profile_data.get('qualification') if profile_data else None,
                        specialization=profile_data.get('specialization', 'OTHER') if profile_data else 'OTHER',
                        designation=profile_data.get('designation', 'SUBJECT_TEACHER') if profile_data else 'SUBJECT_TEACHER',
                        is_active=True
                    )
                
                elif user.role == 'ACCOUNTANT':
                    StaffProfile.objects.create(
                        school=active_school,
                        user=user,
                        designation='ADMIN_STAFF',
                        department_id=profile_data.get('department') if profile_data else None,
                        qualification=profile_data.get('qualification') if profile_data else None,
                        specialization='OTHER',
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
    category = serializers.SerializerMethodField()
    capability_label = serializers.SerializerMethodField()
    capability_description = serializers.SerializerMethodField()
    content_type = serializers.CharField(source='content_type.app_label', read_only=True)
    model = serializers.CharField(source='content_type.model', read_only=True)

    def get_capability(self, obj):
        from portal.permissions_registry import CAPABILITY_REGISTRY
        return CAPABILITY_REGISTRY.get(f'{obj.content_type.app_label}.{obj.codename}')

    def get_category(self, obj):
        return (self.get_capability(obj) or {}).get('domain')

    def get_capability_label(self, obj):
        return (self.get_capability(obj) or {}).get('label')

    def get_capability_description(self, obj):
        return (self.get_capability(obj) or {}).get('description')

    class Meta:
        model = Permission
        fields = ['id', 'content_type', 'model', 'codename', 'name', 'category', 'capability_label', 'capability_description']


class RoleSerializer(serializers.ModelSerializer):
    permissions = serializers.PrimaryKeyRelatedField(
        many=True, queryset=Permission.objects.all(), required=False
    )
    permissions_detail = PermissionSerializer(source='permissions', many=True, read_only=True)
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

    def validate_name(self, value):
        reserved_names = {'teacher', 'staff', 'student', 'admin', 'administrator', 'system', 'parent'}
        if value.strip().lower() in reserved_names:
            raise serializers.ValidationError(
                f"'{value}' is a reserved system keyword. Please use a more specific title (e.g. 'Head of Department' or 'Pedagogical Facilitator')."
            )
        return value

    def validate_permissions(self, permissions):
        from portal.permissions_registry import get_allowed_permission_codenames
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        allowed_codenames = get_allowed_permission_codenames()
        unknown = [
            f'{p.content_type.app_label}.{p.codename}'
            for p in permissions
            if f'{p.content_type.app_label}.{p.codename}' not in allowed_codenames
        ]
        if unknown:
            raise serializers.ValidationError(
                f'Only canonical delegated capabilities may be assigned: {", ".join(unknown)}.'
            )
        if user and not (getattr(user, 'role', None) == 'ADMIN' or user.is_superuser):
            user_perms = user.get_all_permissions()
            for p in permissions:
                perm_string = f"{p.content_type.app_label}.{p.codename}"
                if perm_string not in user_perms:
                    raise serializers.ValidationError(
                        f"Permission Ceiling Violation: You cannot grant '{perm_string}' because you do not possess this clearance."
                    )
        return permissions

    def create(self, validated_data):
        from portal.permissions_registry import expand_permissions_with_grants
        permissions = validated_data.pop('permissions', None)
        instance = super().create(validated_data)
        if permissions is not None:
            expanded = expand_permissions_with_grants(permissions)
            instance.permissions.set(expanded)
        return instance

    def update(self, instance, validated_data):
        from portal.permissions_registry import expand_permissions_with_grants
        permissions = validated_data.pop('permissions', None)
        instance = super().update(instance, validated_data)
        if permissions is not None:
            expanded = expand_permissions_with_grants(permissions)
            instance.permissions.set(expanded)
        return instance

    def validate(self, attrs):
        request = self.context.get('request')
        school_id = getattr(getattr(request, 'user', None), 'school_id', None)
        school = attrs.get('school') or getattr(self.instance, 'school', None)

        if self.instance and self.instance.slug in {'admin', 'teacher', 'student', 'system'}:
            request_user = getattr(request, 'user', None)
            if request_user and not (getattr(request_user, 'role', None) == 'ADMIN' or request_user.is_superuser):
                raise serializers.ValidationError("Built-in system roles cannot be modified.")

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
        fields = ['id', 'name', 'slug', 'description', 'permissions', 'permissions_detail', 'school', 'created_at']
        read_only_fields = ['id', 'created_at']


# Import Role model here to avoid circular imports at module load time
from accounts.models import Role as RoleModel
RoleSerializer.Meta.model = RoleModel
