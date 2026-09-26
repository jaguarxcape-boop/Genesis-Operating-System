from rest_framework import serializers
from .models import (
    AcademicYear, AcademicTerm, Department, SchoolForm, Subject, GradingCriteria,
    GradingWindow, Timetable, Period, Room, SubjectAllocation, ClassTeacherRemark,
    GradeResult, GradeAuditLog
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

class PeriodSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    """CRUD serializer for school teaching periods (tenant-scoped via the mixin)."""

    class Meta:
        model = Period
        fields = ['id', 'school', 'name', 'period_type', 'order', 'start_time', 'end_time']
        read_only_fields = ['school']

    def validate(self, attrs):
        attrs = super().validate(attrs)
        # Fall back to stored values so partial updates validate correctly.
        start_time = attrs.get('start_time') or getattr(self.instance, 'start_time', None)
        end_time = attrs.get('end_time') or getattr(self.instance, 'end_time', None)
        if start_time and end_time and start_time >= end_time:
            raise serializers.ValidationError(
                {'end_time': 'End time must be strictly after start time.'}
            )
        return attrs


class RoomSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    """CRUD serializer for school rooms/venues (tenant-scoped via the mixin)."""

    class Meta:
        model = Room
        fields = ['id', 'school', 'name', 'code', 'capacity']
        read_only_fields = ['school']


class SubjectAllocationSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    """CRUD serializer for weekly subject allocation rules (tenant-scoped via the mixin).

    The three FKs are declared explicitly (like ``TimetableSerializer``) so PK
    validation is not coupled to the request-scoped tenant contextvar; cross-school
    references are rejected by ``SubjectAllocation.clean()``.
    """

    term = serializers.PrimaryKeyRelatedField(queryset=AcademicTerm.unfiltered_objects.all())
    form = serializers.PrimaryKeyRelatedField(queryset=SchoolForm.unfiltered_objects.all())
    subject = serializers.PrimaryKeyRelatedField(queryset=Subject.unfiltered_objects.all())
    form_detail = SchoolFormSerializer(source='form', read_only=True)
    subject_detail = SubjectSerializer(source='subject', read_only=True)
    teacher = serializers.SerializerMethodField(
        help_text="Teacher resolved from the term's subject assignment, or null when unassigned."
    )

    class Meta:
        model = SubjectAllocation
        fields = [
            'id', 'school', 'term', 'form', 'form_detail', 'subject', 'subject_detail',
            'periods_per_week', 'allow_double_periods', 'teacher', 'created_at', 'updated_at',
        ]
        read_only_fields = ['school', 'created_at', 'updated_at']

    def get_teacher(self, obj):
        """Resolve the teacher who will deliver this rule, or None.

        Read-only mirror of the engine's own resolution so the UI never advertises
        a rule as generatable when no teacher has been assigned to the triple.
        """
        if not (obj.term_id and obj.form_id and obj.subject_id):
            return None
        from staff.models import SubjectAssignment
        assignment = SubjectAssignment.unfiltered_objects.filter(
            school_id=obj.school_id,
            term_id=obj.term_id,
            form_id=obj.form_id,
            subject_id=obj.subject_id,
            is_deleted=False,
        ).select_related('teacher__user').first()
        if assignment is None or assignment.teacher is None:
            return None
        teacher = assignment.teacher
        full_name = teacher.user.get_full_name().strip() if teacher.user_id else ''
        return {'id': teacher.id, 'name': full_name or f"Staff #{teacher.id}"}

    def validate(self, attrs):
        attrs = super().validate(attrs)
        instance = self.instance or SubjectAllocation()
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


class TimetableSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    term = serializers.PrimaryKeyRelatedField(queryset=AcademicTerm.unfiltered_objects.all())
    form = serializers.PrimaryKeyRelatedField(queryset=SchoolForm.unfiltered_objects.all())
    subject = serializers.PrimaryKeyRelatedField(queryset=Subject.unfiltered_objects.all())
    teacher = serializers.PrimaryKeyRelatedField(queryset=StaffProfile.unfiltered_objects.all())
    # Declared explicitly (like the FKs above) so PK validation is not coupled to the
    # request-scoped tenant contextvar. Cross-school references are rejected by
    # Timetable.clean(), which enforces the school match for both of these fields.
    period = serializers.PrimaryKeyRelatedField(
        queryset=Period.unfiltered_objects.all(), required=False, allow_null=True
    )
    room = serializers.PrimaryKeyRelatedField(
        queryset=Room.unfiltered_objects.all(), required=False, allow_null=True
    )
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

        # A selected period is authoritative for the time window: mirror it before
        # validation so the required-field, order and clash checks all see the final
        # values that save() will persist.
        instance.sync_period_times()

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
