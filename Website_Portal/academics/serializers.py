from rest_framework import serializers
from .models import (
    AcademicYear, AcademicTerm, Department, SchoolForm, Subject, GradingCriteria,
    GradingWindow, Timetable, ClassTeacherRemark, GradeResult, GradeAuditLog
)
from staff.models import StaffProfile
from portal.api_mixins import TenantAwareSerializerMixin

class AcademicYearSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    year_status_display = serializers.CharField(source='get_year_status_display', read_only=True)
    class Meta:
        model = AcademicYear
        fields = '__all__'
        read_only_fields = ['school']

class GradingWindowSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    """Serializer for admin CRUD of GradingWindow records."""
    is_active = serializers.SerializerMethodField(help_text="True if the window is currently open.")

    class Meta:
        model = GradingWindow
        fields = [
            'id', 'term', 'name', 'starts_at', 'ends_at',
            'ca_editing_allowed', 'exam_editing_allowed', 'is_active',
        ]
        read_only_fields = ['school']

    def get_is_active(self, obj):
        from django.utils import timezone
        now = timezone.now()
        return obj.starts_at <= now <= obj.ends_at


class GradingCriteriaSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    class Meta:
        model = GradingCriteria
        fields = '__all__'
        read_only_fields = ['school']

class AcademicTermSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    year_detail = AcademicYearSerializer(source='year', read_only=True)
    grading_criteria_detail = GradingCriteriaSerializer(source='grading_criteria', read_only=True)

    term_display = serializers.CharField(source='get_term_display', read_only=True)
    name = serializers.CharField(source='get_term_display', read_only=True)

    class Meta:
        model = AcademicTerm
        fields = '__all__'
        read_only_fields = ['school']

    def validate(self, attrs):
        # Determine target active state and starts_on (consider partial updates)
        target_is_active = attrs.get('is_active', getattr(self.instance, 'is_active', False))
        starts_on = attrs.get('starts_on', getattr(self.instance, 'starts_on', None))

        if target_is_active and not starts_on:
            raise serializers.ValidationError({'starts_on': 'Active academic terms must have a start date.'})

        return super().validate(attrs)

class DepartmentSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    head_of_department_name = serializers.SerializerMethodField()
    student_count = serializers.IntegerField(read_only=True, required=False)
    staff_count = serializers.IntegerField(read_only=True, required=False)
    category_display = serializers.CharField(source='get_category_display', read_only=True)

    class Meta:
        model = Department
        fields = '__all__'
        read_only_fields = ['school']

    def get_head_of_department_name(self, obj):
        if obj.head_of_department and obj.head_of_department.user:
            return obj.head_of_department.user.get_full_name()
        return "Unassigned"

class SchoolFormSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    department_detail = DepartmentSerializer(source='department', read_only=True)
    student_count = serializers.IntegerField(read_only=True, required=False)
    
    class Meta:
        model = SchoolForm
        fields = '__all__'
        read_only_fields = ['school']

class SubjectSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    department_detail = DepartmentSerializer(source='department', read_only=True)
    forms_detail = SchoolFormSerializer(source='forms', many=True, read_only=True)
    forms = serializers.PrimaryKeyRelatedField(
        many=True, 
        queryset=SchoolForm.unfiltered_objects.all(),
        required=False
    )
    
    class Meta:
        model = Subject
        fields = '__all__'
        read_only_fields = ['school']

class TimetableSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    term = serializers.PrimaryKeyRelatedField(queryset=AcademicTerm.unfiltered_objects.all())
    form = serializers.PrimaryKeyRelatedField(queryset=SchoolForm.unfiltered_objects.all())
    subject = serializers.PrimaryKeyRelatedField(queryset=Subject.unfiltered_objects.all())
    teacher = serializers.PrimaryKeyRelatedField(queryset=StaffProfile.unfiltered_objects.all())
    form_detail = SchoolFormSerializer(source='form', read_only=True)
    subject_detail = SubjectSerializer(source='subject', read_only=True)
    class_teacher_name = serializers.CharField(source='teacher.user.get_full_name', read_only=True)
    
    class Meta:
        model = Timetable
        fields = '__all__'
        read_only_fields = ['school']

    def validate(self, attrs):
        attrs = super().validate(attrs)
        instance = self.instance or Timetable()
        for field, value in attrs.items():
            setattr(instance, field, value)

        request = self.context.get('request')
        school = getattr(getattr(request, 'user', None), 'school', None)
        if school:
            instance.school = school

        try:
            instance.full_clean()
        except Exception as exc:
            if hasattr(exc, 'message_dict'):
                raise serializers.ValidationError(exc.message_dict)
            raise serializers.ValidationError({'non_field_errors': [str(exc)]})
        return attrs

class ClassTeacherRemarkSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.user.get_full_name', read_only=True)
    
    class Meta:
        model = ClassTeacherRemark
        fields = '__all__'
        read_only_fields = ['school']

class GradeResultSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.user.get_full_name', read_only=True)
    subject_name = serializers.CharField(source='subject.name', read_only=True)
    
    class Meta:
        model = GradeResult
        fields = '__all__'
        read_only_fields = ['school']

class GradeAuditLogSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    teacher_name = serializers.CharField(source='teacher.user.get_full_name', read_only=True)
    
    class Meta:
        model = GradeAuditLog
        fields = '__all__'

class PromotionDecisionSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.user.get_full_name', read_only=True)
    admission_number = serializers.CharField(source='student.admission_number', read_only=True)
    from_form_name = serializers.CharField(source='from_form.name', read_only=True)
    to_form_name = serializers.CharField(source='to_form.name', read_only=True)

    class Meta:
        from students.models import PromotionDecision
        model = PromotionDecision
        fields = '__all__'
        read_only_fields = ['school', 'decided_by', 'decision_date']
