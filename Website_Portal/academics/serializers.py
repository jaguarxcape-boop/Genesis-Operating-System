from rest_framework import serializers
from .models import (
    AcademicYear, AcademicTerm, Department, SchoolForm, Subject, GradingCriteria, 
    Timetable, ClassTeacherRemark, GradeResult, GradeAuditLog
)

class AcademicYearSerializer(serializers.ModelSerializer):
    year_status_display = serializers.CharField(source='get_year_status_display', read_only=True)
    class Meta:
        model = AcademicYear
        fields = '__all__'
        read_only_fields = ['school']

class GradingCriteriaSerializer(serializers.ModelSerializer):
    class Meta:
        model = GradingCriteria
        fields = '__all__'
        read_only_fields = ['school']

class AcademicTermSerializer(serializers.ModelSerializer):
    year_detail = AcademicYearSerializer(source='year', read_only=True)
    grading_criteria_detail = GradingCriteriaSerializer(source='grading_criteria', read_only=True)

    term_display = serializers.CharField(source='get_term_display', read_only=True)
    term_status_display = serializers.CharField(source='get_term_status_display', read_only=True)

    class Meta:
        model = AcademicTerm
        fields = '__all__'
        read_only_fields = ['school']

class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = '__all__'
        read_only_fields = ['school']

class SchoolFormSerializer(serializers.ModelSerializer):
    department_detail = DepartmentSerializer(source='department', read_only=True)
    
    class Meta:
        model = SchoolForm
        fields = '__all__'
        read_only_fields = ['school']

class SubjectSerializer(serializers.ModelSerializer):
    department_detail = DepartmentSerializer(source='department', read_only=True)
    forms = SchoolFormSerializer(many=True, read_only=True)
    
    class Meta:
        model = Subject
        fields = '__all__'
        read_only_fields = ['school']

class TimetableSerializer(serializers.ModelSerializer):
    form_detail = SchoolFormSerializer(source='form', read_only=True)
    subject_detail = SubjectSerializer(source='subject', read_only=True)
    class_teacher_name = serializers.CharField(source='teacher.user.get_full_name', read_only=True)
    
    class Meta:
        model = Timetable
        fields = '__all__'
        read_only_fields = ['school']

class ClassTeacherRemarkSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.user.get_full_name', read_only=True)
    
    class Meta:
        model = ClassTeacherRemark
        fields = '__all__'
        read_only_fields = ['school']

class GradeResultSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.user.get_full_name', read_only=True)
    subject_name = serializers.CharField(source='subject.name', read_only=True)
    
    class Meta:
        model = GradeResult
        fields = '__all__'
        read_only_fields = ['school']

class GradeAuditLogSerializer(serializers.ModelSerializer):
    teacher_name = serializers.CharField(source='teacher.user.get_full_name', read_only=True)
    
    class Meta:
        model = GradeAuditLog
        fields = '__all__'
