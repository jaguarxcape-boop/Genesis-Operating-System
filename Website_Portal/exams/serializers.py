from rest_framework import serializers
from .models import MockExamination, MockResult, MockGradingScale, MockGradingSystem
from academics.models import AcademicYear, Subject
from students.models import StudentProfile
from portal.api_mixins import TenantAwareSerializerMixin

class MockGradingSystemSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    scale_count = serializers.IntegerField(source='scales.count', read_only=True)
    
    class Meta:
        model = MockGradingSystem
        fields = '__all__'
        read_only_fields = ['school']

class MockGradingScaleSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    class Meta:
        model = MockGradingScale
        fields = '__all__'
        read_only_fields = ['school']

class MockExaminationSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    academic_year_label = serializers.ReadOnlyField(source='academic_year.year')
    grading_system_name = serializers.ReadOnlyField(source='grading_system.name')
    target_form_name = serializers.ReadOnlyField(source='target_form.name')
    
    class Meta:
        model = MockExamination
        fields = '__all__'
        read_only_fields = ['school']

class MockResultSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    student_name = serializers.ReadOnlyField(source='student.user.get_full_name')
    admission_number = serializers.ReadOnlyField(source='student.admission_number')
    subject_name = serializers.ReadOnlyField(source='subject.name')
    
    class Meta:
        model = MockResult
        fields = '__all__'
        read_only_fields = ['school']
