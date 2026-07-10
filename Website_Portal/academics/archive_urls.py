from django.urls import path, include
from rest_framework.routers import DefaultRouter
from academics.archive_views import (
    ArchiveYearListView,
    ArchiveSummaryMetricsView,
    ArchiveEnrollmentListView,
    ArchiveGradesView,
    ArchivePivotGradesView,
    ArchiveTransactionsView,
    ArchiveStudentHistoryView,
    ArchiveAttendanceView,
    # Phase 1 — Secretary
    ArchiveSearchView,
    ArchiveAccessLogListView,
    SavedFilterViewSet,
)

router = DefaultRouter()
router.register(r'saved-filters', SavedFilterViewSet, basename='archive-saved-filters')

urlpatterns = [
    # ── existing ──────────────────────────────────────────────────────────────
    path("years/", ArchiveYearListView.as_view(), name="archive-years"),
    path(
        "<int:year_id>/summary/",
        ArchiveSummaryMetricsView.as_view(),
        name="archive-summary",
    ),
    path(
        "<int:year_id>/enrollments/",
        ArchiveEnrollmentListView.as_view(),
        name="archive-enrollments",
    ),
    path(
        "<int:year_id>/grades/",
        ArchiveGradesView.as_view(),
        name="archive-grades",
    ),
    path(
        "<int:year_id>/pivot-grades/",
        ArchivePivotGradesView.as_view(),
        name="archive-pivot-grades",
    ),
    path(
        "<int:year_id>/transactions/",
        ArchiveTransactionsView.as_view(),
        name="archive-transactions",
    ),
    path(
        "<int:year_id>/attendance/",
        ArchiveAttendanceView.as_view(),
        name="archive-attendance",
    ),
    path(
        "student-history/<int:student_id>/",
        ArchiveStudentHistoryView.as_view(),
        name="archive-student-history",
    ),

    # ── Phase 1 — Secretary ───────────────────────────────────────────────────
    path("search/", ArchiveSearchView.as_view(), name="archive-search"),
    path("access-log/", ArchiveAccessLogListView.as_view(), name="archive-access-log"),
    path("", include(router.urls)),
]
