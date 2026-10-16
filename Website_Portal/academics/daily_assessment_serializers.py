from rest_framework import serializers
from decimal import Decimal
from portal.api_mixins import TenantAwareSerializerMixin
from academics.models import DailyAssessment, DailyAssessmentScore, GradeResult, AcademicTerm


class DailyAssessmentScoreSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    student_name = serializers.SerializerMethodField()
    admission_number = serializers.CharField(source='student.admission_number', read_only=True)
    roll_number = serializers.CharField(source='student.roll_number', read_only=True, default='')

    class Meta:
        model = DailyAssessmentScore
        fields = [
            'id', 'assessment', 'student', 'student_name', 'admission_number',
            'roll_number', 'score', 'is_absent', 'quick_note', 'created_at', 'updated_at'
        ]
        read_only_fields = ['school', 'created_at', 'updated_at']

    def get_student_name(self, obj):
        if hasattr(obj.student, 'user') and obj.student.user:
            return f"{obj.student.user.first_name} {obj.student.user.last_name}".strip()
        return str(obj.student)


class DailyAssessmentSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    term = serializers.PrimaryKeyRelatedField(
        queryset=AcademicTerm.unfiltered_objects.all(),
        required=False,
        allow_null=True
    )
    scores_count = serializers.SerializerMethodField()
    average_score = serializers.SerializerMethodField()
    highest_score = serializers.SerializerMethodField()
    lowest_score = serializers.SerializerMethodField()
    subject_name = serializers.CharField(source='subject_assignment.subject.name', read_only=True)
    form_name = serializers.CharField(source='subject_assignment.form.name', read_only=True)

    class Meta:
        model = DailyAssessment
        fields = [
            'id', 'subject_assignment', 'term', 'title', 'assessment_type',
            'topic', 'date_administered', 'max_score', 'target_sba_component',
            'scores_count', 'average_score', 'highest_score', 'lowest_score',
            'subject_name', 'form_name', 'created_at', 'updated_at'
        ]
        read_only_fields = ['school', 'created_at', 'updated_at']

    def get_scores_count(self, obj):
        # `obj.scores` is prefetched by the viewset (DailyAssessmentViewSet
        # .get_queryset), so count in Python. `.filter()` would bypass the prefetch
        # cache and issue one extra query per assessment in the list.
        return sum(1 for s in obj.scores.all() if not s.is_absent and s.score is not None)

    def get_average_score(self, obj):
        valid_scores = [s.score for s in obj.scores.all() if not s.is_absent and s.score is not None]
        if not valid_scores:
            return None
        avg = sum(valid_scores) / Decimal(len(valid_scores))
        return round(float(avg), 2)

    def get_highest_score(self, obj):
        valid_scores = [s.score for s in obj.scores.all() if not s.is_absent and s.score is not None]
        return float(max(valid_scores)) if valid_scores else None

    def get_lowest_score(self, obj):
        valid_scores = [s.score for s in obj.scores.all() if not s.is_absent and s.score is not None]
        return float(min(valid_scores)) if valid_scores else None


class DailyAssessmentBulkScoreItemSerializer(serializers.Serializer):
    student_id = serializers.IntegerField()
    score = serializers.DecimalField(max_digits=5, decimal_places=1, required=False, allow_null=True)
    is_absent = serializers.BooleanField(default=False)
    quick_note = serializers.CharField(max_length=120, required=False, allow_blank=True, default='')


class DailyAssessmentBulkScoreRequestSerializer(serializers.Serializer):
    scores = serializers.ListField(child=DailyAssessmentBulkScoreItemSerializer())


class DailyAssessmentRollupRequestSerializer(serializers.Serializer):
    assessment_ids = serializers.ListField(child=serializers.IntegerField(), min_length=1)
    target_component = serializers.ChoiceField(choices=['test_1', 'test_2', 'group_work', 'project_work'])
    method = serializers.ChoiceField(choices=['AVERAGE', 'BEST_N'], default='AVERAGE')
    best_n_count = serializers.IntegerField(required=False, default=3, min_value=1)
    target_max_weight = serializers.DecimalField(max_digits=5, decimal_places=1, required=False, default=Decimal('20.0'))
