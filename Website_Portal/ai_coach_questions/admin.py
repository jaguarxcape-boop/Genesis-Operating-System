from django.contrib import admin
from .models import (
    QuestionGeneratorConfig,
    GeneratedQuestion,
    QuestionEditHistory,
    QuestionUsageLog,
    RateLimitTracker,
    SystemRateLimitTracker,
)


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


# Register models
try:
    admin.site.register(QuestionGeneratorConfig, QuestionGeneratorConfigAdmin)
    admin.site.register(GeneratedQuestion, GeneratedQuestionAdmin)
    admin.site.register(QuestionEditHistory, QuestionEditHistoryAdmin)
    admin.site.register(QuestionUsageLog, QuestionUsageLogAdmin)
    admin.site.register(RateLimitTracker, RateLimitTrackerAdmin)
    admin.site.register(SystemRateLimitTracker, SystemRateLimitTrackerAdmin)
except admin.sites.AlreadyRegistered:
    pass
