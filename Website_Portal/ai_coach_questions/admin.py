from django.contrib import admin
from django.db.models import Count, Q, Avg, Sum

from .models import (
    QuestionGeneratorConfig,
    GeneratedQuestion,
    QuestionEditHistory,
    QuestionUsageLog,
    RateLimitTracker,
    SystemRateLimitTracker,
    PublicQuestionGeneration,
    PublicQuestionFeedback,
    PublicAnswerChallenge,
)


class SuperuserOnlyMetricsAdmin(admin.ModelAdmin):
    def has_module_permission(self, request):
        return request.user.is_superuser

    def has_view_permission(self, request, obj=None):
        return request.user.is_superuser

    def has_change_permission(self, request, obj=None):
        return request.user.is_superuser



class QuestionGeneratorConfigAdmin(admin.ModelAdmin):
    list_display = ('name', 'indicator', 'difficulty_level', 'question_type', 'quantity', 'bloom_level', 'created_by', 'created_at')
    list_filter = ('difficulty_level', 'question_type', 'bloom_level', 'created_at')
    search_fields = ('name', 'indicator__code', 'created_by__username')
    readonly_fields = ('id', 'created_at', 'updated_at')
    fieldsets = (
        ('Basic Info', {
            'fields': ('id', 'name', 'created_by', 'created_at', 'updated_at')
        }),
        ('Curriculum Link', {
            'fields': ('indicator',)
        }),
        ('Question Parameters', {
            'fields': ('difficulty_level', 'question_type', 'quantity', 'bloom_level')
        }),
    )


class GeneratedQuestionAdmin(admin.ModelAdmin):
    list_display = ('id', 'indicator', 'bloom_level', 'quality_score', 'critical_thinking_score', 'approval_status', 'created_at')
    list_filter = ('approval_status', 'bloom_level', 'created_at', 'indicator__code')
    search_fields = ('question_text', 'indicator__code', 'id')
    readonly_fields = ('id', 'created_at', 'updated_at', 'original_version')
    fieldsets = (
        ('Basic Info', {
            'fields': ('id', 'config', 'indicator', 'created_at', 'updated_at')
        }),
        ('Question Content', {
            'fields': ('question_text', 'options', 'correct_answer', 'explanation')
        }),
        ('Quality Metrics', {
            'fields': ('bloom_level', 'critical_thinking_score', 'quality_score')
        }),
        ('Approval & Editing', {
            'fields': ('approval_status', 'original_version', 'edited_by', 'edited_at', 'edit_reason')
        }),
        ('Metadata', {
            'fields': ('usage_count',)
        }),
    )

    actions = ['approve_questions', 'reject_questions']

    def approve_questions(self, request, queryset):
        updated = queryset.update(approval_status='approved')
        self.message_user(request, f'{updated} questions approved.')

    def reject_questions(self, request, queryset):
        updated = queryset.update(approval_status='rejected')
        self.message_user(request, f'{updated} questions rejected.')


class QuestionEditHistoryAdmin(admin.ModelAdmin):
    list_display = ('id', 'question', 'edited_by', 'created_at', 'reason')
    list_filter = ('created_at', 'edited_by')
    search_fields = ('question__id', 'edited_by__username', 'reason')
    readonly_fields = ('id', 'question', 'edited_by', 'created_at', 'changes')


class QuestionUsageLogAdmin(admin.ModelAdmin):
    list_display = ('id', 'question', 'used_in', 'reference_id', 'created_at')
    list_filter = ('used_in', 'created_at')
    search_fields = ('question__id', 'reference_id')
    readonly_fields = ('id', 'created_at')


class RateLimitTrackerAdmin(admin.ModelAdmin):
    list_display = ('user', 'questions_generated_day', 'is_rate_limited', 'rate_limit_reason', 'updated_at')
    list_filter = ('is_rate_limited', 'rate_limit_reason', 'updated_at')
    search_fields = ('user__username',)
    readonly_fields = ('id', 'created_at', 'updated_at')


class SystemRateLimitTrackerAdmin(admin.ModelAdmin):
    list_display = ('questions_generated_day', 'is_rate_limited', 'rate_limit_reason', 'updated_at')
    list_filter = ('is_rate_limited', 'rate_limit_reason', 'updated_at')
    readonly_fields = ('id', 'created_at', 'updated_at')


class PublicQuestionGenerationAdmin(SuperuserOnlyMetricsAdmin):
    list_display = (
        'id', 'created_at', 'visitor_id', 'subject', 'level',
        'question_format', 'quantity_requested', 'quantity_generated', 'total_marks', 'avg_quality_score', 'status',
        'launched_projection', 'exported_word_doc', 'duration_ms', 'ai_service_duration_ms',
        'client_request_duration_ms', 'client_save_duration_ms', 'provider',
    )
    list_filter = (
        'status', 'subject', 'level', 'question_format', 'launched_projection',
        'exported_word_doc', 'bloom_level', 'difficulty_level',
        'provider', 'is_regeneration', 'created_at',
    )
    search_fields = ('visitor_id', 'subject', 'level')
    readonly_fields = (
        'id', 'visitor_id', 'user', 'status', 'subject', 'level',
        'indicator_codes', 'bloom_level', 'difficulty_level',
        'quantity_requested', 'quantity_generated', 'avg_quality_score',
        'generation_feedback',
        'question_format', 'total_marks',
        'provider', 'duration_ms', 'ai_service_duration_ms',
        'client_request_duration_ms', 'client_save_duration_ms', 'http_status', 'is_regeneration',
        'error_message', 'launched_projection', 'exported_word_doc',
        'copied_to_clipboard', 'created_at', 'completed_at',
    )
    change_list_template = 'admin/ai_coach_questions/publicquestiongeneration/change_list.html'

    def has_add_permission(self, request):
        return False

    def changelist_view(self, request, extra_context=None):
        response = super().changelist_view(request, extra_context=extra_context)
        if hasattr(response, 'context_data') and 'cl' in response.context_data:
            filtered_rows = response.context_data['cl'].queryset
            agg = filtered_rows.aggregate(
                unique_browsers=Count('visitor_id', distinct=True),
                successful_browsers=Count(
                    'visitor_id',
                    filter=Q(status=PublicQuestionGeneration.STATUS_SUCCEEDED),
                    distinct=True,
                ),
                total_requests=Count('id'),
                successful_requests=Count(
                    'id',
                    filter=Q(status=PublicQuestionGeneration.STATUS_SUCCEEDED),
                ),
                failed_requests=Count(
                    'id',
                    filter=Q(status=PublicQuestionGeneration.STATUS_FAILED),
                ),
                rate_limited_requests=Count(
                    'id',
                    filter=Q(status=PublicQuestionGeneration.STATUS_RATE_LIMITED),
                ),
                total_questions=Sum(
                    'quantity_generated',
                    filter=Q(status=PublicQuestionGeneration.STATUS_SUCCEEDED),
                ),
                projection_sessions=Count(
                    'id',
                    filter=Q(launched_projection=True),
                ),
                word_exports=Count(
                    'id',
                    filter=Q(exported_word_doc=True),
                ),
                avg_quality=Avg(
                    'avg_quality_score',
                    filter=Q(status=PublicQuestionGeneration.STATUS_SUCCEEDED),
                ),
                avg_duration=Avg(
                    'duration_ms',
                    filter=Q(status=PublicQuestionGeneration.STATUS_SUCCEEDED),
                ),
                avg_ai_service_duration=Avg(
                    'ai_service_duration_ms',
                    filter=Q(status=PublicQuestionGeneration.STATUS_SUCCEEDED),
                ),
                avg_client_request_duration=Avg(
                    'client_request_duration_ms',
                    filter=Q(status=PublicQuestionGeneration.STATUS_SUCCEEDED),
                ),
                avg_client_save_duration=Avg(
                    'client_save_duration_ms',
                    filter=Q(status=PublicQuestionGeneration.STATUS_SUCCEEDED),
                ),
                feedback_responses=Count('feedback', distinct=True),
                helpful_feedbacks=Count(
                    'feedback',
                    filter=Q(feedback__helpful=True),
                    distinct=True,
                ),
            )
            agg['total_questions'] = agg['total_questions'] or 0
            agg['avg_quality'] = round(agg['avg_quality'], 1) if agg['avg_quality'] is not None else 0.0
            agg['avg_duration_sec'] = round((agg['avg_duration'] or 0) / 1000, 1)
            agg['avg_ai_service_duration_sec'] = round((agg['avg_ai_service_duration'] or 0) / 1000, 1)
            agg['avg_client_request_duration_sec'] = round((agg['avg_client_request_duration'] or 0) / 1000, 1)
            agg['avg_client_save_duration_sec'] = round((agg['avg_client_save_duration'] or 0) / 1000, 1)
            agg['projection_rate'] = (
                round(agg['projection_sessions'] * 100 / agg['successful_requests'], 1)
                if agg['successful_requests'] else 0
            )
            agg['feedback_rate'] = (
                round(agg['feedback_responses'] * 100 / agg['successful_requests'], 1)
                if agg['successful_requests'] else 0
            )
            agg['helpful_rate'] = (
                round(agg['helpful_feedbacks'] * 100 / agg['feedback_responses'], 1)
                if agg['feedback_responses'] else 0
            )
            response.context_data['question_metrics'] = agg
        return response


class PublicQuestionFeedbackAdmin(SuperuserOnlyMetricsAdmin):
    list_display = ('id', 'created_at', 'generation', 'helpful', 'rating', 'reason')
    list_filter = ('helpful', 'rating', 'reason', 'created_at')
    search_fields = ('generation__subject', 'generation__level', 'comment')
    readonly_fields = ('generation', 'helpful', 'rating', 'reason', 'comment', 'created_at', 'updated_at')

    def has_add_permission(self, request):
        return False


class PublicAnswerChallengeAdmin(SuperuserOnlyMetricsAdmin):
    list_display = (
        'id',
        'created_at',
        'subject',
        'class_level',
        'original_answer',
        'learner_choice',
        'verdict',
        'confidence',
        'evidence_type',
        'source_count',
        'learner_accepted',
        'provider',
    )
    list_filter = ('verdict', 'confidence', 'evidence_type', 'learner_accepted', 'subject', 'created_at')
    search_fields = ('question_hash', 'subject', 'class_level')
    readonly_fields = (
        'generation',
        'question_hash',
        'subject',
        'class_level',
        'learner_choice',
        'original_answer',
        'verdict',
        'confidence',
        'source_count',
        'evidence_type',
        'provider',
        'duration_ms',
        'learner_accepted',
        'created_at',
        'updated_at',
    )

    def has_add_permission(self, request):
        return False


# Register models
try:
    admin.site.register(QuestionGeneratorConfig, QuestionGeneratorConfigAdmin)
    admin.site.register(GeneratedQuestion, GeneratedQuestionAdmin)
    admin.site.register(QuestionEditHistory, QuestionEditHistoryAdmin)
    admin.site.register(QuestionUsageLog, QuestionUsageLogAdmin)
    admin.site.register(RateLimitTracker, RateLimitTrackerAdmin)
    admin.site.register(SystemRateLimitTracker, SystemRateLimitTrackerAdmin)
    admin.site.register(PublicQuestionGeneration, PublicQuestionGenerationAdmin)
    admin.site.register(PublicQuestionFeedback, PublicQuestionFeedbackAdmin)
    admin.site.register(PublicAnswerChallenge, PublicAnswerChallengeAdmin)
except admin.sites.AlreadyRegistered:
    pass
