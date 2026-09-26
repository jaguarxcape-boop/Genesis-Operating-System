from django.contrib import admin

from portal.mixins import TenantAwareAdminMixin

from .models import (
    CurriculumSubject,
    CurriculumLevel,
    CurriculumStrand,
    CurriculumSubStrand,
    CurriculumContentStandard,
    CurriculumIndicator,
    GeneratedLessonPlan,
)


def safe_register(model, admin_class):
    if admin.site.is_registered(model):
        admin.site.unregister(model)
    admin.site.register(model, admin_class)


class CurriculumSubjectAdmin(admin.ModelAdmin):
    list_display = ('name', 'code', 'country', 'framework')
    search_fields = ('name', 'code')

safe_register(CurriculumSubject, CurriculumSubjectAdmin)


class CurriculumLevelAdmin(admin.ModelAdmin):
    list_display = ('name', 'code')
    search_fields = ('name', 'code')

safe_register(CurriculumLevel, CurriculumLevelAdmin)


class CurriculumStrandAdmin(admin.ModelAdmin):
    list_display = ('code', 'name', 'subject', 'level')
    list_filter = ('subject', 'level')
    search_fields = ('code', 'name')

safe_register(CurriculumStrand, CurriculumStrandAdmin)


class CurriculumSubStrandAdmin(admin.ModelAdmin):
    list_display = ('code', 'name', 'strand')
    list_filter = ('strand__subject', 'strand__level')
    search_fields = ('code', 'name')

safe_register(CurriculumSubStrand, CurriculumSubStrandAdmin)


class CurriculumContentStandardAdmin(admin.ModelAdmin):
    list_display = ('code', 'description_preview', 'sub_strand')
    search_fields = ('code', 'description')

    def description_preview(self, obj):
        return obj.description[:80] + '...' if len(obj.description) > 80 else obj.description
    description_preview.short_description = 'Description'

safe_register(CurriculumContentStandard, CurriculumContentStandardAdmin)


class CurriculumIndicatorAdmin(admin.ModelAdmin):
    list_display = ('code', 'description_preview', 'content_standard')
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
