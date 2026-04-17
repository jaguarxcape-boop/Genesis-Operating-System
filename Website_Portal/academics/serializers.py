from rest_framework import serializers
from .models import AcademicYear, AcademicTerm, Department, SchoolForm, Subject, GradingCriteria, Timetable

class AcademicYearSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicYear
        fields = '__all__'

class GradingCriteriaSerializer(serializers.ModelSerializer):
    class Meta:
        model = GradingCriteria
        fields = '__all__'

class AcademicTermSerializer(serializers.ModelSerializer):
    year_detail = AcademicYearSerializer(source='year', read_only=True)
    grading_criteria_detail = GradingCriteriaSerializer(source='grading_criteria', read_only=True)

    class Meta:
        model = AcademicTerm
        fields = '__all__'

class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = '__all__'

class SchoolFormSerializer(serializers.ModelSerializer):
    department_detail = DepartmentSerializer(source='department', read_only=True)
    
    class Meta:
        model = SchoolForm
        fields = '__all__'

class SubjectSerializer(serializers.ModelSerializer):
    department_detail = DepartmentSerializer(source='department', read_only=True)
    forms = SchoolFormSerializer(many=True, read_only=True)
    
    class Meta:
        model = Subject
        fields = '__all__'

class TimetableSerializer(serializers.ModelSerializer):
    form_detail = SchoolFormSerializer(source='form', read_only=True)
    subject_detail = SubjectSerializer(source='subject', read_only=True)
    class_teacher_name = serializers.CharField(source='teacher.user.get_full_name', read_only=True)
    
    class Meta:
        model = Timetable
        fields = '__all__'
