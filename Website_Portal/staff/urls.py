from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    TeacherProfileViewSet,
    SubjectAssignmentToTeacherViewSet,
    FormAssignmentToTeacherViewSet
)

router = DefaultRouter()
router.register(r'profiles', TeacherProfileViewSet, basename='teacher-profile')
router.register(r'subject-assignments', SubjectAssignmentToTeacherViewSet, basename='subject-assignment')
router.register(r'form-assignments', FormAssignmentToTeacherViewSet, basename='form-assignment')

urlpatterns = [
    path('', include(router.urls)),
]
