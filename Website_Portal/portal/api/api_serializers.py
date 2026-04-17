"""
API Serializers for the St. Francis Portal REST API.
Each serializer controls what data shape is sent to / accepted from the React frontend.
"""
from rest_framework import serializers
from ..models import User, StudentProfile, TeacherProfile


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
    form_name = serializers.CharField(source='form.name', read_only=True)
    department_name = serializers.CharField(source='department.name', read_only=True)

    class Meta:
        model = StudentProfile
        fields = [
            'admission_number',
            'form_name',
            'department_name',
            'gender',
            'is_active',
        ]


class TeacherProfileSummarySerializer(serializers.ModelSerializer):
    """Lightweight teacher profile — included inside /api/auth/me/ for teacher users."""
    department_name = serializers.CharField(source='department.name', read_only=True)

    class Meta:
        model = TeacherProfile
        fields = [
            'employee_id',
            'department_name',
            'qualification',
            'specialization',
            'is_active',
        ]


class MeSerializer(serializers.ModelSerializer):
    """
    Full 'who am I?' response — returned by GET /api/auth/me/
    Includes the user's role-specific profile (student or teacher) if it exists.
    """
    full_name = serializers.SerializerMethodField()
    role_display = serializers.CharField(source='get_role_display', read_only=True)
    student_profile = StudentProfileSummarySerializer(read_only=True)
    teacher_profile = TeacherProfileSummarySerializer(read_only=True)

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
            'is_superuser',
            'student_profile',
            'teacher_profile',
        ]

    def get_full_name(self, obj):
        parts = [obj.first_name, obj.other_names, obj.last_name]
        return ' '.join(p for p in parts if p)
