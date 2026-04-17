from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    AcademicYearViewSet, AcademicTermViewSet, DepartmentViewSet,
    SchoolFormViewSet, SubjectViewSet, GradingCriteriaViewSet,
    TimetableViewSet
)

router = DefaultRouter()
router.register(r'years', AcademicYearViewSet, basename='academic-year')
router.register(r'terms', AcademicTermViewSet, basename='academic-term')
router.register(r'departments', DepartmentViewSet, basename='department')
router.register(r'forms', SchoolFormViewSet, basename='school-form')
router.register(r'subjects', SubjectViewSet, basename='subject')
router.register(r'grading-criteria', GradingCriteriaViewSet, basename='grading-criteria')
router.register(r'timetables', TimetableViewSet, basename='timetable')

urlpatterns = [
    path('', include(router.urls)),
]
