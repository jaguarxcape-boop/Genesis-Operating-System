from rest_framework import serializers
from academics.models import AcademicYear, GradeResult
from students.models import StudentEnrollment
from finance.models import Transaction


class ArchiveYearSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicYear
        fields = ["id", "year", "starts_at", "ended_at"]


class ArchiveSummaryMetricsSerializer(serializers.Serializer):
    total_students = serializers.IntegerField()
    total_terms = serializers.IntegerField()
    total_revenue = serializers.DecimalField(max_digits=12, decimal_places=2)


class ArchiveEnrollmentSerializer(serializers.ModelSerializer):
    student_id = serializers.IntegerField(source="student.id", read_only=True)
    student_name = serializers.CharField(
        source="student.user.get_full_name", read_only=True
    )
    admission_number = serializers.CharField(
        source="student.admission_number", read_only=True
    )
    form_name = serializers.CharField(source="form.name", read_only=True)

    enrollment_date = serializers.DateTimeField(source="created_at", read_only=True, format="%Y-%m-%d")

    class Meta:
        model = StudentEnrollment
        fields = [
            "id",
            "student_id",
            "student_name",
            "admission_number",
            "form_name",
            "enrollment_date",
            "status",
        ]


class ArchiveGradeSerializer(serializers.ModelSerializer):
    student_id = serializers.IntegerField(source="student.id", read_only=True)
    student_name = serializers.CharField(
        source="student.user.get_full_name", read_only=True
    )
    admission_number = serializers.CharField(
        source="student.admission_number", read_only=True
    )
    subject_name = serializers.CharField(source="subject.name", read_only=True)
    term_name = serializers.CharField(source="term.get_term_display", read_only=True)
    form_name = serializers.CharField(source="enrollment.form.name", read_only=True)

    class Meta:
        model = GradeResult
        fields = [
            "id",
            "student_id",
            "student_name",
            "admission_number",
            "subject_name",
            "term_name",
            "form_name",
            "test_1",
            "group_work",
            "test_2",
            "project_work",
            "exam_score",
            "total_score",
            "grade_letter",
        ]


class ArchiveTransactionSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(
        source="ledger.student.user.get_full_name", read_only=True
    )
    admission_number = serializers.CharField(
        source="ledger.student.admission_number", read_only=True
    )
    term_name = serializers.CharField(source="term.get_term_display", read_only=True)

    class Meta:
        model = Transaction
        fields = [
            "id",
            "transaction_type",
            "status",
            "amount",
            "payment_method",
            "reference_number",
            "description",
            "timestamp",
            "student_name",
            "admission_number",
            "term_name",
        ]


class ArchivePivotSubjectSerializer(serializers.Serializer):
    subject_id = serializers.IntegerField()
    subject_name = serializers.CharField()


class ArchivePivotStudentRowSerializer(serializers.Serializer):
    student_id = serializers.IntegerField()
    student_name = serializers.CharField()
    admission_number = serializers.CharField()
    form_name = serializers.CharField()
    average = serializers.DecimalField(max_digits=12, decimal_places=2)
    position = serializers.IntegerField()
    subjects = serializers.ListField(
        child=ArchivePivotSubjectSerializer(),
    )

    # each item in subjects should include:
    # { subject_id, subject_name, score, grade_letter }
    # We keep it flexible server-side; the frontend will use grade_letter + score.
    # (No strict validation of score/grade_letter here because we assemble dicts.)
    # If you want strict schema, we can expand this serializer later.


class ArchivePivotGradesResponseSerializer(serializers.Serializer):
    # dynamic per response: includes rows and the subject-column ordering
    subject_columns = serializers.ListField(
        child=ArchivePivotSubjectSerializer(),
    )
    rows = serializers.ListField(child=ArchivePivotStudentRowSerializer())
