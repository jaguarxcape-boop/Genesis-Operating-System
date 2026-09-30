"""
API Serializers for the GenesisOs Portal REST API.
Each serializer controls what data shape is sent to / accepted from the React frontend.
"""
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from ..models import User, StudentProfile, StaffProfile, AdminProfile


class UserSerializer(serializers.ModelSerializer):
    """
    Serializes the core User object.
    Returned after login and on /api/auth/me/ requests.
    """
    full_name = serializers.SerializerMethodField()
    role_display = serializers.CharField(source='get_role_display', read_only=True)

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'email',
            'first_name',
            'last_name',
            'other_names',
            'full_name',
            'role',
            'role_display',
            'is_approved',
            'is_staff',
        ]
        read_only_fields = fields  # All read-only; profile edits handled separately

    def get_full_name(self, obj):
        parts = [obj.first_name, obj.other_names, obj.last_name]
        return ' '.join(p for p in parts if p)


class StudentProfileSummarySerializer(serializers.ModelSerializer):
    """Lightweight student profile — included inside /api/auth/me/ for student users."""
    form_name = serializers.SerializerMethodField()
    department_name = serializers.SerializerMethodField()

    class Meta:
        model = StudentProfile
        fields = [
            'admission_number',
            'form_name',
            'department_name',
            'gender',
            'is_active',
        ]

    def get_form_name(self, obj):
        form = obj.current_form
        return form.name if form else None

    def get_department_name(self, obj):
        department = obj.current_department
        return department.name if department else None


class StaffProfileSummarySerializer(serializers.ModelSerializer):
    """Lightweight teacher profile — included inside /api/auth/me/ for teacher users."""
    department_name = serializers.CharField(source='department.name', read_only=True)
    is_hod = serializers.SerializerMethodField()

    class Meta:
        model = StaffProfile
        fields = [
            'employee_id',
            'department_name',
            'designation',
            'staff_category',
            'qualification',
            'specialization',
            'profile_picture',
            'status',
            'is_active',
            'is_hod',
        ]

    def get_is_hod(self, obj):
        return obj.department_headed.exists()


class AdminProfileSummarySerializer(serializers.ModelSerializer):
    """Lightweight admin profile — included inside /api/auth/me/ for admin users."""
    class Meta:
        model = AdminProfile
        fields = [
            'profile_picture',
            'phone_number',
            'bio',
        ]


class MeSerializer(serializers.ModelSerializer):
    """
    Full 'who am I?' response — returned by GET /api/auth/me/
    Includes the user's role-specific profile (student or teacher) if it exists.
    """
    full_name = serializers.SerializerMethodField()
    role_display = serializers.CharField(source='get_role_display', read_only=True)
    student_profile = StudentProfileSummarySerializer(read_only=True)
    staff_profile = StaffProfileSummarySerializer(read_only=True)
    admin_profile = AdminProfileSummarySerializer(read_only=True)
    permissions = serializers.SerializerMethodField()
    custom_roles = serializers.SerializerMethodField()
    subscription_features = serializers.SerializerMethodField()
    subscription_plan_name = serializers.SerializerMethodField()
    subscription_features_detailed = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id',
            'uuid',
            'username',
            'email',
            'first_name',
            'last_name',
            'other_names',
            'full_name',
            'role',
            'role_display',
            'is_approved',
            'is_staff',
            'is_superuser',
            'permissions',
            'custom_roles',
            'subscription_features',
            'subscription_plan_name',
            'subscription_features_detailed',
            'student_profile',
            'staff_profile',
            'admin_profile',
        ]
        read_only_fields = fields

    def get_full_name(self, obj):
        parts = [obj.first_name, obj.other_names, obj.last_name]
        return ' '.join(p for p in parts if p)

    def get_permissions(self, obj):
        # Returns a list of strings like 'accounts.manage_school_settings'
        return sorted(list(obj.get_all_permissions()))

    def get_custom_roles(self, obj):
        # Returns a list of custom role names assigned to the user
        return list(obj.roles.values_list('name', flat=True))

    def get_subscription_features(self, obj):
        school = getattr(obj, 'school', None)
        if school and hasattr(school, 'subscription') and school.subscription.plan:
            return list(school.subscription.plan.features.values_list('code', flat=True))
        return []

    def get_subscription_plan_name(self, obj):
        school = getattr(obj, 'school', None)
        if school and hasattr(school, 'subscription') and school.subscription.plan:
            return school.subscription.plan.name
        return "No Plan"

    def get_subscription_features_detailed(self, obj):
        school = getattr(obj, 'school', None)
        if school and hasattr(school, 'subscription') and school.subscription.plan:
            return list(school.subscription.plan.features.values('code', 'name', 'description'))
        return []

class PasswordChangeSerializer(serializers.Serializer):
    """
    Serializer for password change requests.
    Validates the old password before allowing the new one to be set.
    """
    old_password = serializers.CharField(required=True)
    new_password = serializers.CharField(required=True, min_length=8)
    confirm_password = serializers.CharField(required=True)

    def validate(self, data):
        if data['new_password'] != data['confirm_password']:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
        validate_password(data['new_password'], self.context['request'].user)
        return data


class UserUpdateSerializer(serializers.ModelSerializer):
    """
    Serializer for updating core User fields and their associated Profile details.
    """
    phone_number = serializers.CharField(required=False, allow_blank=True)
    bio = serializers.CharField(required=False, allow_blank=True)
    profile_picture = serializers.ImageField(required=False, allow_null=True)
    current_password = serializers.CharField(required=False, write_only=True, trim_whitespace=False)

    class Meta:
        model = User
        fields = [
            'first_name',
            'last_name',
            'other_names',
            'email',
            'username',
            'phone_number',
            'bio',
            'profile_picture',
            'current_password',
        ]

    def validate(self, attrs):
        instance = self.instance
        sensitive_fields = ('email', 'username')
        sensitive_change_requested = any(
            field in attrs and attrs[field] != getattr(instance, field)
            for field in sensitive_fields
        )

        if sensitive_change_requested:
            current_password = attrs.get('current_password')
            if not current_password:
                raise serializers.ValidationError({
                    'current_password': 'Current password is required to change email or username.'
                })
            if not instance.check_password(current_password):
                raise serializers.ValidationError({
                    'current_password': 'Current password is incorrect.'
                })

        # --- Student Restriction ---
        if instance.role == User.Role.STUDENT:
            # Students are not allowed to edit their profile fields via this API
            # List of fields students might try to change
            restricted_fields = ['first_name', 'last_name', 'other_names', 'email', 'username', 'phone_number', 'bio', 'profile_picture']
            for field in restricted_fields:
                if field in attrs and attrs[field] != getattr(instance, field, None):
                     raise serializers.ValidationError({
                        field: 'Students are not permitted to modify their profile details. Please contact the administration for corrections.'
                    })

        return attrs

    def update(self, instance, validated_data):
        validated_data.pop('current_password', None)
        # 1. Update Profile Fields (if applicable)
        profile_data = {}
        for field in ['phone_number', 'bio', 'profile_picture']:
            if field in validated_data:
                profile_data[field] = validated_data.pop(field)
        
        # Determine which profile to update
        profile = None
        if instance.role == User.Role.ADMIN:
            profile = getattr(instance, 'admin_profile', None)
        elif instance.role == User.Role.STAFF:
            profile = getattr(instance, 'staff_profile', None)
        elif instance.role == User.Role.STUDENT:
            profile = getattr(instance, 'student_profile', None)

        if profile and profile_data:
            for attr, value in profile_data.items():
                setattr(profile, attr, value)
            try:
                profile.save()
            except Exception as e:
                # Catch Cloudinary/Networking errors (DNS failure, timeouts)
                error_str = str(e).lower()
                if 'cloudinary' in error_str or 'getaddrinfo' in error_str or 'socket' in error_str:
                    raise serializers.ValidationError({
                        "profile_picture": "Institutional storage is currently unreachable (DNS/Network failure). Please check your internet connection and try again."
                    })
                raise e

        # 2. Update Core User Fields
        return super().update(instance, validated_data)
