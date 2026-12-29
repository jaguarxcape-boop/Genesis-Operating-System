"""
Serializers for WAEC Question Generator API endpoints.

Provides REST serialization for:
- QuestionGeneratorConfig (creation, list, detail)
- GeneratedQuestion (list, detail, approve, edit)
- QuestionEditHistory (audit trail)
"""

from rest_framework import serializers
from decimal import Decimal
from django.utils.timezone import now
import re

from .models import (
    QuestionGeneratorConfig,
    GeneratedQuestion,
    QuestionEditHistory,
    QuestionUsageLog,
    PublicQuestionGeneration,
)
from .ghanaian_language import GHANAIAN_LANGUAGE_DIALECT_CHOICES
from .math_checker import is_math_subject
from .math_visual_policy import is_science_subject
from lessons.models import CurriculumIndicator


class QuestionGeneratorConfigSerializer(serializers.ModelSerializer):
    """Serializer for question generator configuration."""

    indicator_code = serializers.CharField(
        source='indicator.code',
        read_only=True
    )
    indicator_description = serializers.CharField(
        source='indicator.description',
        read_only=True
    )
    created_by_name = serializers.CharField(
        source='created_by.get_full_name',
        read_only=True
    )
    questions_count = serializers.SerializerMethodField()

    class Meta:
        model = QuestionGeneratorConfig
        fields = [
            'id', 'name', 'indicator', 'indicator_code', 'indicator_description',
            'difficulty_level', 'question_type', 'quantity', 'bloom_level',
            'include_negative_stems', 'min_option_length', 'max_option_length',
            'critical_thinking_required', 'created_by', 'created_by_name',
            'created_at', 'updated_at', 'questions_count',
        ]
        read_only_fields = ['id', 'created_by', 'created_at', 'updated_at']

    def get_questions_count(self, obj):
        """Return count of questions generated from this config."""
        return obj.generated_question.count()

    def validate_indicator(self, value):
        """Validate that indicator exists and is accessible."""
        if not isinstance(value, CurriculumIndicator):
            raise serializers.ValidationError('Invalid indicator.')
        return value

    def validate_quantity(self, value):
        """Quantity must be 1-40 (max batch size)."""
        if not (1 <= value <= 40):
            raise serializers.ValidationError(
                'Quantity must be between 1 and 40 questions per batch.'
            )
        return value

    def validate_bloom_level(self, value):
        """Bloom level must be 3-6 (Application or higher)."""
        if not (3 <= value <= 6):
            raise serializers.ValidationError(
                'Bloom level must be between 3 (Application) and 6 (Create). '
                'Recall and Understanding not supported.'
            )
        return value

    def create(self, validated_data):
        """Override create to set created_by from request context."""
        validated_data['created_by'] = self.context['request'].user
        return super().create(validated_data)


class GeneratedQuestionDetailSerializer(serializers.ModelSerializer):
    """Detailed serializer for a single generated question."""

    indicator_code = serializers.CharField(
        source='indicator.code',
        read_only=True
    )
    config_name = serializers.CharField(
        source='config.name',
        read_only=True
    )
    created_by_name = serializers.CharField(
        source='created_by.get_full_name',
        read_only=True
    )
    approval_display = serializers.CharField(
        source='get_approval_status_display',
        read_only=True
    )
    validation_breakdown = serializers.SerializerMethodField()

    class Meta:
        model = GeneratedQuestion
        fields = [
            'id', 'config', 'config_name', 'indicator', 'indicator_code',
            'question_text', 'options', 'correct_answer', 'explanation',
            'bloom_level', 'critical_thinking_score', 'quality_score',
            'approval_status', 'approval_display', 'validation_breakdown',
            'original_version', 'created_by', 'created_by_name',
            'created_at', 'updated_at',
        ]
        read_only_fields = [
            'id', 'config', 'indicator', 'quality_score', 'critical_thinking_score',
            'approval_status', 'created_by', 'created_at', 'updated_at', 'original_version',
        ]

    def get_validation_breakdown(self, obj):
        """Return validation breakdown details if available."""
        if obj.validation_breakdown:
            return obj.validation_breakdown
        return {}


class GeneratedQuestionListSerializer(serializers.ModelSerializer):
    """List serializer for generated questions (compact)."""

    indicator_code = serializers.CharField(
        source='indicator.code',
        read_only=True
    )
    approval_display = serializers.CharField(
        source='get_approval_status_display',
        read_only=True
    )

    class Meta:
        model = GeneratedQuestion
        fields = [
            'id', 'question_text', 'bloom_level', 'quality_score',
            'approval_status', 'approval_display', 'indicator_code',
            'created_at',
        ]
        read_only_fields = fields


class QuestionEditSerializer(serializers.Serializer):
    """Serializer for editing an existing question."""

    question_text = serializers.CharField(
        max_length=500,
        required=False,
        help_text='Updated stem/question'
    )
    options = serializers.JSONField(
        required=False,
        help_text='Updated options dict {A: ..., B: ..., C: ..., D: ...}'
    )
    correct_answer = serializers.CharField(
        max_length=1,
        required=False,
        help_text='Updated correct answer key (A-D)'
    )
    explanation = serializers.CharField(
        max_length=1000,
        required=False,
        help_text='Updated explanation'
    )
    reason = serializers.CharField(
        max_length=500,
        required=True,
        help_text='Reason for edit (for audit trail)'
    )

    def validate_correct_answer(self, value):
        """Validate correct_answer is A-D."""
        if value and value.upper() not in ['A', 'B', 'C', 'D']:
            raise serializers.ValidationError('Correct answer must be A, B, C, or D.')
        return value.upper() if value else value

    def validate_options(self, value):
        """Validate options format and count."""
        if value:
            if not isinstance(value, dict):
                raise serializers.ValidationError('Options must be a dictionary.')
            keys = set(value.keys())
            if keys != {'A', 'B', 'C', 'D'}:
                raise serializers.ValidationError(
                    'Options must have exactly keys A, B, C, D.'
                )
        return value

    def validate(self, data):
        """Ensure at least one field is being updated."""
        update_fields = [
            'question_text', 'options', 'correct_answer', 'explanation'
        ]
        if not any(field in data for field in update_fields):
            raise serializers.ValidationError(
                'At least one of question_text, options, correct_answer, '
                'or explanation must be provided.'
            )
        return data


class QuestionEditHistorySerializer(serializers.ModelSerializer):
    """Serializer for question edit history (audit trail)."""

    edited_by_name = serializers.CharField(
        source='edited_by.get_full_name',
        read_only=True
    )
    original_question_text = serializers.CharField(
        source='original_version.question_text',
        read_only=True
    )

    class Meta:
        model = QuestionEditHistory
        fields = [
            'id', 'question', 'original_version', 'edited_by', 'edited_by_name',
            'reason', 'field_changes', 'created_at',
        ]
        read_only_fields = fields


class QuestionApprovalSerializer(serializers.Serializer):
    """Serializer for manual question approval/rejection."""

    status = serializers.ChoiceField(
        choices=['approved', 'approved_with_warnings', 'needs_refinement', 'rejected'],
        required=True,
        help_text='New approval status'
    )
    notes = serializers.CharField(
        max_length=1000,
        required=False,
        allow_blank=True,
        help_text='Optional notes for why status changed'
    )


class QuestionLibraryFilterSerializer(serializers.Serializer):
    """Serializer for filtering questions in library view."""

    approval_status = serializers.MultipleChoiceField(
        choices=['pending', 'approved', 'approved_with_warnings', 'needs_refinement', 'rejected'],
        required=False,
        help_text='Filter by approval status'
    )
    bloom_level = serializers.MultipleChoiceField(
        choices=['3', '4', '5', '6'],
        required=False,
        help_text='Filter by Bloom level'
    )
    subject = serializers.CharField(
        required=False,
        help_text='Filter by subject (e.g., Science, Mathematics)'
    )
    quality_score_min = serializers.IntegerField(
        required=False,
        min_value=0,
        max_value=100,
        help_text='Minimum quality score'
    )
    quality_score_max = serializers.IntegerField(
        required=False,
        min_value=0,
        max_value=100,
        help_text='Maximum quality score'
    )
    created_after = serializers.DateTimeField(
        required=False,
        help_text='Questions created after this date'
    )
    created_before = serializers.DateTimeField(
        required=False,
        help_text='Questions created before this date'
    )
    search = serializers.CharField(
        required=False,
        max_length=100,
        help_text='Search in question text and explanation'
    )


class QuestionGenerationRequestSerializer(serializers.Serializer):
    """Serializer for async question generation request."""

    config_id = serializers.UUIDField(
        required=True,
        help_text='QuestionGeneratorConfig UUID'
    )
    skip_approval = serializers.BooleanField(
        required=False,
        default=False,
        help_text='Skip manual approval for all generated questions'
    )

    def validate_config_id(self, value):
        """Verify config exists."""
        try:
            QuestionGeneratorConfig.objects.get(id=value)
        except QuestionGeneratorConfig.DoesNotExist:
            raise serializers.ValidationError('Configuration does not exist.')
        return value


class QuestionGenerationStatusSerializer(serializers.Serializer):
    """Serializer for question generation task status."""

    task_id = serializers.CharField(
        read_only=True,
        help_text='Celery task ID'
    )
    status = serializers.CharField(
        read_only=True,
        help_text='Task status (pending, started, success, failure)'
    )
    config_id = serializers.UUIDField(
        read_only=True,
        help_text='Associated config'
    )
    total_questions = serializers.IntegerField(
        read_only=True,
        help_text='Total questions to generate'
    )
    generated_count = serializers.IntegerField(
        read_only=True,
        help_text='Questions generated so far'
    )
    approved_count = serializers.IntegerField(
        read_only=True,
        help_text='Questions approved'
    )
    pending_count = serializers.IntegerField(
        read_only=True,
        help_text='Questions pending approval'
    )
    rejected_count = serializers.IntegerField(
        read_only=True,
        help_text='Questions rejected'
    )
    progress_percent = serializers.IntegerField(
        read_only=True,
        help_text='Progress percentage (0-100)'
    )
    error_message = serializers.CharField(
        read_only=True,
        required=False,
        help_text='Error message if task failed'
    )
    created_at = serializers.DateTimeField(
        read_only=True,
        help_text='When task was created'
    )
    completed_at = serializers.DateTimeField(
        read_only=True,
        required=False,
        help_text='When task completed'
    )


class CurriculumIndicatorSerializer(serializers.ModelSerializer):
    """Serializer for curriculum indicators (for question generation)."""

    subject = serializers.CharField(
        source='content_standard.sub_strand.strand.subject.name',
        read_only=True
    )
    level = serializers.CharField(
        source='content_standard.sub_strand.strand.level.name',
        read_only=True
    )
    strand = serializers.CharField(
        source='content_standard.sub_strand.strand.name',
        read_only=True
    )
    sub_strand = serializers.CharField(
        source='content_standard.sub_strand.name',
        read_only=True
    )
    content_standard_description = serializers.CharField(
        source='content_standard.description',
        read_only=True
    )

    class Meta:
        model = CurriculumIndicator
        fields = [
            'id', 'code', 'description', 'subject', 'level', 'strand',
            'sub_strand', 'content_standard_description', 'core_competencies',
            'subject_specific_practices', 'exemplars',
            'needs_diagram', 'diagram_types', 'allow_diagram_labels', 'diagram_note',
        ]
        read_only_fields = fields


class LearnerTopicGenerationSerializer(serializers.Serializer):
    topic = serializers.CharField(min_length=3, max_length=120, trim_whitespace=True)
    class_level = serializers.ChoiceField(choices=[
        *(f'Basic {grade}' for grade in range(1, 7)),
        *(f'JHS {grade}' for grade in range(1, 4)),
    ])
    goal = serializers.ChoiceField(choices=['understand', 'practice', 'exam', 'improve'])
    familiarity = serializers.ChoiceField(choices=['new', 'some', 'comfortable', 'unsure'])
    visitor_id = serializers.UUIDField(required=False, allow_null=True)

    def validate_topic(self, value):
        if (re.search(r'[\r\n]', value)
                or re.search(r'(?i)https?://|www\.|[\w.+-]+@[\w.-]+\.[a-z]{2,}', value)
                or re.search(r'\d{9,}', value)):
            raise serializers.ValidationError(
                'Enter a short learning topic without contact details or links.'
            )
        return value


class LearnerLessonRequestSerializer(LearnerTopicGenerationSerializer):
    source = serializers.ChoiceField(choices=['student', 'curriculum'])
    topic = serializers.CharField(min_length=3, max_length=120, required=False, trim_whitespace=True)
    class_level = serializers.ChoiceField(choices=[
        *(f'Basic {grade}' for grade in range(1, 7)),
        *(f'JHS {grade}' for grade in range(1, 4)),
    ], required=False)
    indicator = serializers.PrimaryKeyRelatedField(
        queryset=CurriculumIndicator.objects.select_related(
            'content_standard__sub_strand__strand__subject',
            'content_standard__sub_strand__strand__level',
        ), required=False,
    )
    focus_question = serializers.CharField(max_length=400, required=False, trim_whitespace=True)

    def validate_focus_question(self, value):
        return self.validate_topic(value)

    def validate(self, attrs):
        if attrs['source'] == 'student':
            if not attrs.get('topic') or not attrs.get('class_level') or 'indicator' in attrs:
                raise serializers.ValidationError('Choose a topic and class without a curriculum indicator.')
        elif 'indicator' not in attrs or 'topic' in attrs or 'class_level' in attrs:
            raise serializers.ValidationError('Choose one curriculum indicator without a separate topic or class.')
        return attrs


class LearnerObjectivesSerializer(serializers.Serializer):
    objectives = serializers.ListField(
        child=serializers.CharField(max_length=240, trim_whitespace=True),
        min_length=1, max_length=5, allow_empty=False,
    )

    def validate_objectives(self, values):
        validator = LearnerTopicGenerationSerializer()
        try:
            return [validator.validate_topic(value) for value in values]
        except serializers.ValidationError as exc:
            raise serializers.ValidationError('Objectives must not contain links or contact details.') from exc


class LearnerLessonGenerationRequestSerializer(LearnerLessonRequestSerializer, LearnerObjectivesSerializer):
    objectives = serializers.ListField(
        child=serializers.CharField(max_length=240, trim_whitespace=True),
        min_length=1, max_length=1, allow_empty=False,
    )


class LearnerLessonCheckSerializer(serializers.Serializer):
    question = serializers.CharField(max_length=500)
    options = serializers.DictField(child=serializers.CharField(max_length=250))
    correct_answer = serializers.ChoiceField(choices=['A', 'B', 'C'])
    explanation = serializers.CharField(max_length=700)

    def validate_options(self, value):
        if set(value) != {'A', 'B', 'C'} or len({v.strip().casefold() for v in value.values()}) != 3:
            raise serializers.ValidationError('Provide three distinct options A, B and C.')
        return value


class LearnerLessonSectionSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=120)
    content = serializers.CharField(max_length=1800)
    example = serializers.CharField(max_length=1000)
    check = LearnerLessonCheckSerializer()


class LearnerLessonSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=150)
    objective = serializers.CharField(max_length=500)
    sections = LearnerLessonSectionSerializer(many=True, min_length=2, max_length=4)
    summary = serializers.CharField(max_length=1000)


class PublicQuestionSourceMaterialSerializer(serializers.Serializer):
    content = serializers.CharField(max_length=100_000, allow_blank=False, trim_whitespace=True)
    files = serializers.ListField(
        child=serializers.CharField(max_length=255, allow_blank=False, trim_whitespace=True),
        required=False,
        default=list,
        max_length=50,
    )
    subject = serializers.CharField(max_length=100, allow_blank=False, trim_whitespace=True)
    level = serializers.CharField(max_length=100, allow_blank=False, trim_whitespace=True)
    focus_note = serializers.CharField(
        max_length=300,
        required=False,
        allow_blank=True,
        default='',
        trim_whitespace=True,
    )


class PublicQuestionGenerationSerializer(serializers.Serializer):
    visitor_id = serializers.UUIDField(required=False, allow_null=True)
    learner_visuals = serializers.BooleanField(required=False, default=False)
    visual_mode = serializers.ChoiceField(
        choices=['auto', 'more', 'none'],
        required=False,
        allow_null=True,
        default=None,
    )
    reading_level = serializers.ChoiceField(
        choices=['simple', 'medium', 'challenging'],
        required=False,
        allow_null=True,
        default=None,
    )
    is_regeneration = serializers.BooleanField(required=False, default=False)
    question_format = serializers.ChoiceField(choices=['multiple_choice', 'subjective'], required=False, default='multiple_choice')
    part_layout = serializers.ChoiceField(choices=['lettered', 'nested'], required=False, default='nested')
    subquestion_count = serializers.IntegerField(min_value=2, max_value=12, required=False, allow_null=True, default=None)
    indicator = serializers.PrimaryKeyRelatedField(
        queryset=CurriculumIndicator.objects.select_related(
            'content_standard__sub_strand__strand__subject',
            'content_standard__sub_strand__strand__level',
        ),
        required=False,
    )
    indicators = serializers.ListField(
        child=serializers.PrimaryKeyRelatedField(
            queryset=CurriculumIndicator.objects.select_related(
                'content_standard__sub_strand__strand__subject',
                'content_standard__sub_strand__strand__level',
            ),
        ),
        required=False,
        allow_empty=False,
        max_length=40,
    )
    source_material = PublicQuestionSourceMaterialSerializer(required=False)
    quantity = serializers.IntegerField(min_value=1, max_value=40)
    bloom_level = serializers.ChoiceField(choices=[3, 4, 5, 6], required=False)
    bloom_levels = serializers.ListField(
        child=serializers.ChoiceField(choices=[3, 4, 5, 6]),
        required=False,
        allow_empty=False,
        max_length=4,
    )
    difficulty_level = serializers.ChoiceField(choices=['foundation', 'core', 'extended'])
    language_dialect = serializers.ChoiceField(
        choices=GHANAIAN_LANGUAGE_DIALECT_CHOICES,
        required=False,
        allow_blank=True,
        allow_null=True,
        default='',
    )
    focus_note = serializers.CharField(
        max_length=500,
        required=False,
        allow_blank=True,
        allow_null=True,
        default='',
        trim_whitespace=True,
    )
    indicator_focus_notes = serializers.DictField(
        child=serializers.CharField(
            max_length=300,
            allow_blank=True,
            trim_whitespace=True,
        ),
        required=False,
        default=dict,
    )

    def validate(self, attrs):
        if 'bloom_levels' in attrs:
            levels = sorted({int(level) for level in attrs['bloom_levels']})
        elif 'bloom_level' in attrs:
            levels = [int(attrs['bloom_level'])]
        else:
            raise serializers.ValidationError({'bloom_levels': 'Select at least one thinking skill.'})
        attrs['bloom_levels'] = levels
        attrs['bloom_level'] = levels[0]

        has_indicator = 'indicator' in attrs
        has_indicators = 'indicators' in attrs
        has_source_material = 'source_material' in attrs

        attrs['focus_note'] = (attrs.get('focus_note') or '').strip()
        raw_indicator_focus = attrs.get('indicator_focus_notes') or {}
        if len(raw_indicator_focus) > 40:
            raise serializers.ValidationError({
                'indicator_focus_notes': 'Provide focus notes for at most 40 indicators.'
            })
        cleaned_indicator_focus = {
            str(key).strip(): value.strip()
            for key, value in raw_indicator_focus.items()
            if str(key).strip() and isinstance(value, str) and value.strip()
        }
        attrs['indicator_focus_notes'] = cleaned_indicator_focus

        if has_source_material:
            if has_indicator or has_indicators:
                raise serializers.ValidationError(
                    'Choose either curriculum indicators or uploaded source materials, not both.'
                )
            if attrs['question_format'] != 'multiple_choice':
                raise serializers.ValidationError({
                    'question_format': 'Written response generation is not yet available for uploaded materials. Choose multiple choice.'
                })
            attrs['indicators'] = []
            attrs['indicator_focus_notes'] = {}
            return attrs

        if has_indicator == has_indicators:
            raise serializers.ValidationError('Select either one indicator, a list of indicators, or upload source materials.')
        indicators = attrs.get('indicators', [attrs.get('indicator')])
        if len({item.pk for item in indicators}) != len(indicators):
            raise serializers.ValidationError({'indicators': 'Select each indicator only once.'})
        if attrs['question_format'] != 'subjective' and len(indicators) > attrs['quantity']:
            raise serializers.ValidationError({'indicators': 'Request at least one question per selected indicator.'})
        strands = [item.content_standard.sub_strand.strand for item in indicators]
        if len({(strand.subject_id, strand.level_id) for strand in strands}) != 1:
            raise serializers.ValidationError({'indicators': 'Indicators must belong to the same subject and class.'})
        if attrs['question_format'] == 'subjective':
            strand = strands[0]
            subject_name = (strand.subject.name if strand.subject else '').strip().casefold()
            level_name = (strand.level.name if strand.level else '').strip().casefold()
            primary_levels = {f'basic {grade}' for grade in range(1, 7)}
            if subject_name not in {'mathematics', 'maths', 'math'} or level_name not in primary_levels:
                raise serializers.ValidationError({
                    'question_format': 'Subjective generation is currently available for Primary Mathematics (Basic 1 to Basic 6) only.'
                })
        attrs['indicators'] = indicators
        selected_id_set = {str(item.pk) for item in indicators}
        invalid_focus_keys = [
            key for key in attrs['indicator_focus_notes']
            if key not in selected_id_set
        ]
        if invalid_focus_keys:
            raise serializers.ValidationError({
                'indicator_focus_notes': 'Each indicator focus note must match one of the selected indicators.'
            })
        return attrs


class PublicQuestionTutorTurnSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=['user', 'assistant'])
    content = serializers.CharField(max_length=500, allow_blank=False, trim_whitespace=True)


class PublicQuestionTutorSerializer(serializers.Serializer):
    projection_mode = serializers.ChoiceField(choices=['interactive'])
    stage = serializers.ChoiceField(choices=['before_reveal', 'after_reveal'])
    help_intent = serializers.ChoiceField(
        choices=[
            'conversation',
            'explain_question',
            'explain_selection',
            'simplify_selection',
            'context_selection',
            'example_selection',
        ],
        required=False,
        default='conversation',
    )
    selected_text = serializers.CharField(max_length=200, required=False, allow_blank=False, trim_whitespace=True)
    subject = serializers.CharField(max_length=100, trim_whitespace=True)
    class_level = serializers.CharField(max_length=60, trim_whitespace=True)
    indicator_code = serializers.CharField(max_length=80, required=False, allow_blank=True)
    indicator_description = serializers.CharField(max_length=1500, required=False, allow_blank=True)
    question_text = serializers.CharField(max_length=3000, trim_whitespace=True)
    options = serializers.DictField(
        child=serializers.CharField(max_length=500, trim_whitespace=True),
        required=False,
    )
    selected_option = serializers.ChoiceField(
        choices=['A', 'B', 'C', 'D'], required=False, allow_null=True,
    )
    correct_answer = serializers.ChoiceField(
        choices=['A', 'B', 'C', 'D'], required=False,
    )
    explanation = serializers.CharField(max_length=2000, required=False, allow_blank=True)
    learner_message = serializers.CharField(max_length=600, trim_whitespace=True)
    history = serializers.ListField(
        child=PublicQuestionTutorTurnSerializer(), required=False,
        allow_empty=True, max_length=6,
    )

    def validate_options(self, value):
        if set(value) not in ({'A', 'B', 'C'}, {'A', 'B', 'C', 'D'}):
            raise serializers.ValidationError('Provide exactly options A, B, and C, with optional D.')
        return value

    def validate(self, attrs):
        selection_intents = {
            'explain_selection',
            'simplify_selection',
            'context_selection',
            'example_selection',
        }
        selected_text = attrs.get('selected_text')
        if attrs['help_intent'] in selection_intents:
            if not selected_text:
                raise serializers.ValidationError({
                    'selected_text': 'Select a word or phrase from the question to explain.'
                })
            normalized_question = ' '.join(attrs['question_text'].casefold().split())
            normalized_selection = ' '.join(selected_text.casefold().split())
            if normalized_selection not in normalized_question:
                raise serializers.ValidationError({
                    'selected_text': 'The selected text must appear in the question.'
                })
        if attrs.get('options') is not None and set(attrs['options']) not in ({'A', 'B', 'C'}, {'A', 'B', 'C', 'D'}):
            raise serializers.ValidationError({'options': 'Provide exactly options A, B, and C, with optional D.'})
        if attrs['stage'] == 'after_reveal' and not attrs.get('options'):
            raise serializers.ValidationError({'options': 'Options are required for post-reveal tutoring.'})
        if attrs['stage'] == 'after_reveal' and attrs.get('correct_answer') and attrs['correct_answer'] not in attrs.get('options', {}):
            raise serializers.ValidationError({
                'correct_answer': 'The revealed answer must match one of the supplied options.'
            })
        if attrs['stage'] == 'after_reveal' and not attrs.get('correct_answer'):
            raise serializers.ValidationError({
                'correct_answer': 'The revealed answer is required for post-reveal tutoring.'
            })
        if attrs['stage'] == 'before_reveal':
            # Do not forward answer-key material to the model before the learner
            # explicitly reveals it in Interactive Stage.
            attrs.pop('correct_answer', None)
            attrs.pop('explanation', None)
            attrs.pop('options', None)
            attrs.pop('selected_option', None)
        return attrs


class PublicAnswerChallengeSerializer(serializers.Serializer):
    """Request payload for challenging a revealed objective answer."""
    subject = serializers.CharField(max_length=100, trim_whitespace=True)
    class_level = serializers.CharField(
        max_length=60, trim_whitespace=True, required=False, allow_blank=True, default='',
    )
    indicator_code = serializers.CharField(
        max_length=80, required=False, allow_blank=True, default='',
    )
    indicator_description = serializers.CharField(
        max_length=1500, required=False, allow_blank=True, default='',
    )
    question_text = serializers.CharField(max_length=3000, trim_whitespace=True)
    options = serializers.DictField(
        child=serializers.CharField(max_length=500, trim_whitespace=True),
    )
    selected_option = serializers.ChoiceField(choices=['A', 'B', 'C', 'D'])
    correct_answer = serializers.ChoiceField(choices=['A', 'B', 'C', 'D'])
    explanation = serializers.CharField(
        max_length=2000, required=False, allow_blank=True, default='',
    )
    learner_reason = serializers.CharField(
        max_length=400, required=False, allow_blank=True, default='', trim_whitespace=True,
    )
    generation_id = serializers.IntegerField(min_value=1, required=False, allow_null=True)

    def validate_options(self, value):
        if set(value) not in ({'A', 'B', 'C'}, {'A', 'B', 'C', 'D'}):
            raise serializers.ValidationError('Provide exactly options A, B, and C, with optional D.')
        return value

    def validate(self, attrs):
        options = attrs.get('options') or {}
        if attrs['selected_option'] not in options:
            raise serializers.ValidationError({
                'selected_option': 'Selected option must match one of the supplied options.'
            })
        if attrs['correct_answer'] not in options:
            raise serializers.ValidationError({
                'correct_answer': 'The revealed answer must match one of the supplied options.'
            })
        return attrs


class PublicAnswerChallengeResponseSerializer(serializers.Serializer):
    """Learner follow-up recording acceptance or continued disagreement with a verdict."""
    accepted = serializers.BooleanField()
    comment = serializers.CharField(max_length=1000, required=False, allow_blank=True, default='')


class PublicQuestionTranscriptionSerializer(serializers.Serializer):
    MAX_AUDIO_BYTES = 8 * 1024 * 1024
    AUDIO_FORMATS = {
        'audio/aac': 'aac',
        'audio/flac': 'flac',
        'audio/mp3': 'mp3',
        'audio/mp4': 'm4a',
        'audio/mpeg': 'mp3',
        'audio/ogg': 'ogg',
        'audio/wav': 'wav',
        'audio/webm': 'webm',
        'audio/x-m4a': 'm4a',
        'audio/x-wav': 'wav',
    }

    audio = serializers.FileField()

    def validate_audio(self, audio):
        if audio.size == 0:
            raise serializers.ValidationError('The recording is empty. Record it again before submitting.')
        if audio.size > self.MAX_AUDIO_BYTES:
            raise serializers.ValidationError('The recording is too large. Record a shorter clip and try again.')
        mime_type = (audio.content_type or '').split(';', 1)[0].strip().lower()
        if mime_type not in self.AUDIO_FORMATS:
            raise serializers.ValidationError('This recording format is not supported. Try a different browser.')
        return audio


class PublicQuestionSpeechSerializer(serializers.Serializer):
    """Bounded speech request for the optional AI read-aloud voice."""
    input = serializers.CharField(max_length=6000, trim_whitespace=True)
    voice = serializers.ChoiceField(choices=[
        'Aoede', 'Charon', 'Kore', 'Puck', 'Zephyr',
    ], default='Kore')


class PublicQuestionEventSerializer(serializers.Serializer):
    EVENT_CHOICES = [
        ('launched_projection', 'Launched QuestionProjection'),
        ('exported_word_doc', 'Exported Word Document'),
        ('copied_to_clipboard', 'Copied to Clipboard'),
    ]
    generation_id = serializers.IntegerField(min_value=1)
    event = serializers.ChoiceField(choices=EVENT_CHOICES)


class PublicQuestionTimingSerializer(serializers.Serializer):
    generation_id = serializers.IntegerField(min_value=1)
    visitor_id = serializers.UUIDField()
    client_request_duration_ms = serializers.IntegerField(min_value=0, max_value=600000)
    client_save_duration_ms = serializers.IntegerField(min_value=0, max_value=600000)


class PublicQuestionFeedbackSerializer(serializers.Serializer):
    generation_id = serializers.IntegerField(min_value=1)
    helpful = serializers.BooleanField()
    rating = serializers.IntegerField(min_value=1, max_value=5, required=False, allow_null=True)
    reason = serializers.CharField(max_length=30, required=False, allow_blank=True)
    comment = serializers.CharField(max_length=1000, required=False, allow_blank=True)


class PublicQuestionRecentItemSerializer(serializers.ModelSerializer):
    """Summarized item for visitor recent generations history."""
    class Meta:
        model = PublicQuestionGeneration
        fields = [
            'id',
            'status',
            'subject',
            'level',
            'indicator_codes',
            'bloom_level',
            'difficulty_level',
            'question_format',
            'quantity_requested',
            'total_marks',
            'quantity_generated',
            'launched_projection',
            'exported_word_doc',
            'created_at',
        ]


MATH_DIAGRAM_TYPE_CHOICES = [
    'any',
    'mensuration_shape',
    'triangle_diagram',
    'angle_diagram',
    'coordinate_graph',
    'venn_diagram',
    'pie_chart',
    'line_graph',
    'function_graph',
    'shaded_grid',
    'number_line',
    'bar_chart',
    'table',
    'sequence',
]

PROVIDER_OVERRIDE_CHOICES = ['auto', 'openrouter', 'gemini', 'groq', 'nvidia']


class MathDiagramQuestionGenerationSerializer(serializers.Serializer):
    """Request payload for the tentative Mathematics diagram-only diagnostic endpoint."""

    indicator = serializers.PrimaryKeyRelatedField(
        queryset=CurriculumIndicator.objects.select_related(
            'content_standard__sub_strand__strand__subject',
            'content_standard__sub_strand__strand__level',
        ),
        required=False,
        allow_null=True,
    )
    topic = serializers.CharField(
        min_length=3,
        max_length=160,
        required=False,
        allow_blank=True,
        trim_whitespace=True,
    )
    class_level = serializers.CharField(
        max_length=40,
        required=False,
        default='Basic 5',
        trim_whitespace=True,
    )
    quantity = serializers.IntegerField(min_value=1, max_value=10, default=5)
    bloom_level = serializers.ChoiceField(choices=[3, 4, 5, 6], default=3)
    difficulty_level = serializers.ChoiceField(
        choices=['foundation', 'core', 'extended'],
        default='core',
    )
    reading_level = serializers.ChoiceField(
        choices=['simple', 'medium', 'challenging'],
        required=False,
        allow_null=True,
        default=None,
    )
    diagram_type = serializers.ChoiceField(
        choices=MATH_DIAGRAM_TYPE_CHOICES,
        default='any',
    )
    provider_override = serializers.ChoiceField(
        choices=PROVIDER_OVERRIDE_CHOICES,
        default='auto',
    )

    def validate(self, attrs):
        indicator = attrs.get('indicator')
        topic = (attrs.get('topic') or '').strip()
        has_indicator = indicator is not None
        has_topic = bool(topic)

        if has_indicator == has_topic:
            raise serializers.ValidationError(
                'Provide either a Mathematics curriculum indicator or a topic, not both.'
            )

        if has_indicator:
            strand = indicator.content_standard.sub_strand.strand
            subject_name = strand.subject.name if strand and strand.subject else ''
            if not is_math_subject(subject_name):
                raise serializers.ValidationError({
                    'indicator': 'This endpoint only supports Mathematics curriculum indicators.'
                })
            attrs['topic'] = ''
        else:
            attrs['topic'] = topic

        return attrs


SCIENCE_DIAGRAM_TYPE_CHOICES = [
    'any',
    'table',
    'sequence',
    'bar_chart',
    'line_graph',
    'pie_chart',
    'number_line',
    'cycle_diagram',
    'circuit_diagram',
    'force_diagram',
    'solar_system_diagram',
    'optics_ray_diagram',
    'food_web_pyramid',
    'atom_bohr_diagram',
    'particle_model',
    'labeled_diagram',
]


class ScienceDiagramQuestionGenerationSerializer(serializers.Serializer):
    """Request payload for the Science diagram-only diagnostic endpoint."""

    indicator = serializers.PrimaryKeyRelatedField(
        queryset=CurriculumIndicator.objects.select_related(
            'content_standard__sub_strand__strand__subject',
            'content_standard__sub_strand__strand__level',
        ),
        required=False,
        allow_null=True,
    )
    topic = serializers.CharField(
        min_length=3,
        max_length=160,
        required=False,
        allow_blank=True,
        trim_whitespace=True,
    )
    class_level = serializers.CharField(
        max_length=40,
        required=False,
        default='Basic 5',
        trim_whitespace=True,
    )
    quantity = serializers.IntegerField(min_value=1, max_value=10, default=5)
    bloom_level = serializers.ChoiceField(choices=[3, 4, 5, 6], default=3)
    difficulty_level = serializers.ChoiceField(
        choices=['foundation', 'core', 'extended'],
        default='core',
    )
    reading_level = serializers.ChoiceField(
        choices=['simple', 'medium', 'challenging'],
        required=False,
        allow_null=True,
        default=None,
    )
    diagram_type = serializers.ChoiceField(
        choices=SCIENCE_DIAGRAM_TYPE_CHOICES,
        default='any',
    )
    provider_override = serializers.ChoiceField(
        choices=PROVIDER_OVERRIDE_CHOICES,
        default='auto',
    )

    def validate(self, attrs):
        indicator = attrs.get('indicator')
        topic = (attrs.get('topic') or '').strip()
        has_indicator = indicator is not None
        has_topic = bool(topic)

        if has_indicator == has_topic:
            raise serializers.ValidationError(
                'Provide either a Science curriculum indicator or a topic, not both.'
            )

        if has_indicator:
            strand = indicator.content_standard.sub_strand.strand
            subject_name = strand.subject.name if strand and strand.subject else ''
            if not is_science_subject(subject_name):
                raise serializers.ValidationError({
                    'indicator': 'This endpoint only supports Science curriculum indicators.'
                })
            attrs['topic'] = ''
        else:
            attrs['topic'] = topic

        return attrs
