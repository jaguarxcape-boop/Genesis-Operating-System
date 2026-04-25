from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    AcademicYearViewSet, AcademicTermViewSet, DepartmentViewSet,
    SchoolFormViewSet, SubjectViewSet, GradingCriteriaViewSet,
    TimetableViewSet, GradeResultViewSet, GradeAuditLogViewSet,
    ClassTeacherRemarkViewSet, AcademicReportViewSet, FormPerformanceViewSet,
    AcademicLifecycleViewSet, OnboardingViewSet
)

router = DefaultRouter()
router.register(r'years', AcademicYearViewSet, basename='academic-year')
router.register(r'terms', AcademicTermViewSet, basename='academic-term')
router.register(r'departments', DepartmentViewSet, basename='department')
router.register(r'forms', SchoolFormViewSet, basename='school-form')
router.register(r'subjects', SubjectViewSet, basename='subject')
router.register(r'grading-criteria', GradingCriteriaViewSet, basename='grading-criteria')
router.register(r'timetables', TimetableViewSet, basename='timetable')
router.register(r'grades', GradeResultViewSet, basename='grade-result')
router.register(r'grade-audit', GradeAuditLogViewSet, basename='grade-audit')
router.register(r'remarks', ClassTeacherRemarkViewSet, basename='class-teacher-remark')
router.register(r'reports', AcademicReportViewSet, basename='academic-report')
router.register(r'performance', FormPerformanceViewSet, basename='form-performance')
router.register(r'lifecycle', AcademicLifecycleViewSet, basename='academic-lifecycle')
router.register(r'onboarding', OnboardingViewSet, basename='onboarding')

urlpatterns = [
    path('', include(router.urls)),
]
