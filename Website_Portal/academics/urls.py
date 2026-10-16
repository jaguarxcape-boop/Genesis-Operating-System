from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    AcademicYearViewSet,
    AcademicTermViewSet,
    GradingWindowViewSet,
    DepartmentViewSet,
    SchoolFormViewSet,
    SubjectViewSet,
    GradingCriteriaViewSet,
    TimetableViewSet,
    GradeResultViewSet,
    GradeAuditLogViewSet,
    ClassTeacherRemarkViewSet,
    AcademicReportViewSet,
    FormPerformanceViewSet,
    AcademicLifecycleViewSet,
    OnboardingViewSet,
    PromotionDecisionViewSet,
    PeriodViewSet,
    RoomViewSet,
    SubjectAllocationViewSet,
)

router = DefaultRouter()
router.register(r"years", AcademicYearViewSet, basename="academic-year")
router.register(r"terms", AcademicTermViewSet, basename="academic-term")
router.register(r"departments", DepartmentViewSet, basename="department")
router.register(r"forms", SchoolFormViewSet, basename="school-form")
router.register(r"subjects", SubjectViewSet, basename="subject")
router.register(
    r"grading-criteria", GradingCriteriaViewSet, basename="grading-criteria"
)
router.register(r"timetables", TimetableViewSet, basename="timetable")
router.register(r"periods", PeriodViewSet, basename="period")
router.register(r"rooms", RoomViewSet, basename="room")
router.register(
    r"subject-allocations", SubjectAllocationViewSet, basename="subject-allocation"
)
router.register(r"grading-windows", GradingWindowViewSet, basename="grading-window")
router.register(r"grades", GradeResultViewSet, basename="grade-result")
router.register(r"grade-audit", GradeAuditLogViewSet, basename="grade-audit")
router.register(r"remarks", ClassTeacherRemarkViewSet, basename="class-teacher-remark")
router.register(r"promotions", PromotionDecisionViewSet, basename="promotion-decision")
router.register(r"reports", AcademicReportViewSet, basename="academic-report")
router.register(r"performance", FormPerformanceViewSet, basename="form-performance")
router.register(r"lifecycle", AcademicLifecycleViewSet, basename="academic-lifecycle")
router.register(r"onboarding", OnboardingViewSet, basename="onboarding")

from .daily_assessment_views import DailyAssessmentViewSet
router.register(r"daily-assessments", DailyAssessmentViewSet, basename="daily-assessment")

# Custom endpoints that don’t fit DRF ViewSet routes cleanly
from portal.api.ensure_next_year_for_third_term_views import (
    EnsureNextAcademicYearForThirdTermView,
)
 
urlpatterns = [
    path("", include(router.urls)),
    path(
        "lifecycle/ensure-next-year-for-third-term/",
        EnsureNextAcademicYearForThirdTermView.as_view(),
        name="ensure-next-year-for-third-term",
    ),
    path("archives/", include("academics.archive_urls")),
]
