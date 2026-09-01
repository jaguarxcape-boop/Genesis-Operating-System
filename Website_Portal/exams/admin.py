from django.contrib import admin
from .models import MockGradingSystem, MockGradingScale, MockExamination, MockResult


def safe_register(model, admin_class):
    if admin.site.is_registered(model):
        admin.site.unregister(model)
    admin.site.register(model, admin_class)


class MockGradingSystemAdmin(admin.ModelAdmin):
    list_display = ('name', 'school', 'is_active', 'created_at')
    list_filter = ('school', 'is_active')
    search_fields = ('name',)

safe_register(MockGradingSystem, MockGradingSystemAdmin)


class MockGradingScaleAdmin(admin.ModelAdmin):
    list_display = ('grade_label', 'system', 'min_score', 'max_score', 'school')
    list_filter = ('system', 'school')
    search_fields = ('grade_label', 'remark')

safe_register(MockGradingScale, MockGradingScaleAdmin)


class MockExaminationAdmin(admin.ModelAdmin):
    list_display = ('name', 'academic_year', 'grading_system', 'school', 'date_conducted')
    list_filter = ('academic_year', 'school', 'grading_system')
    search_fields = ('name', 'description')

safe_register(MockExamination, MockExaminationAdmin)


class MockResultAdmin(admin.ModelAdmin):
    list_display = ('student', 'subject', 'mock_exam', 'score', 'grade', 'school')
    list_filter = ('mock_exam', 'subject', 'school', 'grade')
    search_fields = ('student__first_name', 'student__last_name', 'student__admission_number')
    raw_id_fields = ('student',)

safe_register(MockResult, MockResultAdmin)
