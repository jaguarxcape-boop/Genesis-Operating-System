from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import MockExaminationViewSet, MockResultViewSet, MockGradingScaleViewSet, MockGradingSystemViewSet

router = DefaultRouter()
router.register(r'mock-exams', MockExaminationViewSet, basename='mock-exams')
router.register(r'mock-results', MockResultViewSet, basename='mock-results')
router.register(r'mock-grading-systems', MockGradingSystemViewSet, basename='mock-grading-systems')
router.register(r'mock-grading-scales', MockGradingScaleViewSet, basename='mock-grading-scales')

urlpatterns = [
    path('', include(router.urls)),
]
