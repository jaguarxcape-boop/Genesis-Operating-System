from django.contrib import admin
from django.db.models import Count, Q

from portal.mixins import TenantAwareAdminMixin

from .models import (
    CurriculumSubject,
    CurriculumLevel,
    CurriculumStrand,
    CurriculumSubStrand,
    CurriculumContentStandard,
    CurriculumIndicator,
    GeneratedLessonPlan,
    LessonSupportNote,
    PublicPlanFeedback,
    PublicPlanGeneration,
)
from .curriculum_cache import bump_curriculum_version


class CurriculumAdminMixin:
    def save_model(self, request, obj, form, change):
        super().save_model(request, obj, form, change)
        bump_curriculum_version()

    def delete_model(self, request, obj):
        super().delete_model(request, obj)
        bump_curriculum_version()

    def delete_queryset(self, request, queryset):
        super().delete_queryset(request, queryset)
        bump_curriculum_version()


def safe_register(model, admin_class):
    if admin.site.is_registered(model):
        admin.site.unregister(model)
    admin.site.register(model, admin_class)


class CurriculumSubjectAdmin(CurriculumAdminMixin, admin.ModelAdmin):
    list_display = ('name', 'code', 'country', 'framework')
    search_fields = ('name', 'code')

safe_register(CurriculumSubject, CurriculumSubjectAdmin)


class CurriculumLevelAdmin(CurriculumAdminMixin, admin.ModelAdmin):
    list_display = ('name', 'code')
    search_fields = ('name', 'code')

safe_register(CurriculumLevel, CurriculumLevelAdmin)


class CurriculumStrandAdmin(CurriculumAdminMixin, admin.ModelAdmin):
    list_display = ('code', 'name', 'subject', 'level')
    list_filter = ('subject', 'level')
    search_fields = ('code', 'name')

safe_register(CurriculumStrand, CurriculumStrandAdmin)


class CurriculumSubStrandAdmin(CurriculumAdminMixin, admin.ModelAdmin):
    list_display = ('code', 'name', 'strand')
    list_filter = ('strand__subject', 'strand__level')
    search_fields = ('code', 'name')

safe_register(CurriculumSubStrand, CurriculumSubStrandAdmin)


class CurriculumContentStandardAdmin(CurriculumAdminMixin, admin.ModelAdmin):
    list_display = ('code', 'description_preview', 'sub_strand')
    search_fields = ('code', 'description')

    def description_preview(self, obj):
        return obj.description[:80] + '...' if len(obj.description) > 80 else obj.description
    description_preview.short_description = 'Description'

safe_register(CurriculumContentStandard, CurriculumContentStandardAdmin)


class CurriculumIndicatorAdmin(CurriculumAdminMixin, admin.ModelAdmin):
    list_display = ('code', 'description_preview', 'content_standard', 'needs_diagram')
    list_filter = ('needs_diagram',)
    search_fields = ('code', 'description')

    def description_preview(self, obj):
        return obj.description[:80] + '...' if len(obj.description) > 80 else obj.description
    description_preview.short_description = 'Description'

safe_register(CurriculumIndicator, CurriculumIndicatorAdmin)


class GeneratedLessonPlanAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    """
    Tenant-scoped admin: a plan belongs to a school, so the list and the FK
    dropdowns are filtered to the admin's school (superusers see everything).
    """
    list_display = ('id', 'indicator', 'doc_type', 'teacher', 'class_duration', 'class_size', 'created_at')
    list_filter = ('doc_type', 'created_at', 'class_duration')
    search_fields = ('indicator__code', 'teacher__username')

safe_register(GeneratedLessonPlan, GeneratedLessonPlanAdmin)


class LessonSupportNoteAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ('id', 'lesson_plan', 'lesson_key', 'note_type', 'source_version', 'version', 'updated_at')
    list_filter = ('note_type', 'lesson_key', 'created_at')
    search_fields = ('lesson_plan__indicator__code', 'generated_by__username')


safe_register(LessonSupportNote, LessonSupportNoteAdmin)


class SuperuserOnlyMetricsAdmin(admin.ModelAdmin):
    def has_module_permission(self, request):
        return request.user.is_superuser

    def has_view_permission(self, request, obj=None):
        return request.user.is_superuser

    def has_change_permission(self, request, obj=None):
        return request.user.is_superuser


class PublicPlanGenerationAdmin(SuperuserOnlyMetricsAdmin):
    list_display = (
        'id', 'created_at', 'visitor_id', 'subject', 'level', 'doc_type',
        'status', 'duration_ms', 'used_fallback', 'is_regeneration',
    )
    list_filter = ('status', 'subject', 'level', 'doc_type', 'is_regeneration', 'created_at')
    search_fields = ('indicator_code', 'subject', 'level')
    readonly_fields = (
        'visitor_id', 'status', 'indicator_code', 'subject', 'level', 'doc_type',
        'is_regeneration', 'duration_ms', 'http_status', 'used_fallback',
        'created_at', 'completed_at',
    )
    change_list_template = 'admin/lessons/publicplangeneration/change_list.html'

    def has_add_permission(self, request):
        return False

    def changelist_view(self, request, extra_context=None):
        response = super().changelist_view(request, extra_context=extra_context)
        if hasattr(response, 'context_data'):
            filtered_rows = response.context_data['cl'].queryset
            response.context_data['usage_metrics'] = filtered_rows.aggregate(
                unique_browsers=Count('visitor_id', distinct=True),
                successful_browsers=Count(
                    'visitor_id',
                    filter=Q(status=PublicPlanGeneration.STATUS_SUCCEEDED),
                    distinct=True,
                ),
                successful_requests=Count(
                    'id',
                    filter=Q(status=PublicPlanGeneration.STATUS_SUCCEEDED),
                ),
                generated_plans=Count(
                    'id',
                    filter=Q(
                        status=PublicPlanGeneration.STATUS_SUCCEEDED,
                        is_regeneration=False,
                    ),
                ),
                regeneration_requests=Count(
                    'id',
                    filter=Q(
                        status=PublicPlanGeneration.STATUS_SUCCEEDED,
                        is_regeneration=True,
                    ),
                ),
                failed_generations=Count('id', filter=Q(status=PublicPlanGeneration.STATUS_FAILED)),
                feedback_responses=Count('feedback', distinct=True),
            )
            metrics = response.context_data['usage_metrics']
            metrics['feedback_rate'] = (
                round(metrics['feedback_responses'] * 100 / metrics['successful_requests'], 1)
                if metrics['successful_requests']
                else 0
            )
        return response


safe_register(PublicPlanGeneration, PublicPlanGenerationAdmin)


class PublicPlanFeedbackAdmin(SuperuserOnlyMetricsAdmin):
    list_display = ('id', 'created_at', 'generation', 'helpful', 'reason')
    list_filter = ('helpful', 'reason', 'created_at')
    search_fields = ('generation__indicator_code',)
    readonly_fields = ('generation', 'helpful', 'reason', 'comment', 'created_at', 'updated_at')

    def has_add_permission(self, request):
        return False


safe_register(PublicPlanFeedback, PublicPlanFeedbackAdmin)
