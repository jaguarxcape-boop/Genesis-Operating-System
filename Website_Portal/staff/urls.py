from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    StaffProfileViewSet,
    SubjectAssignmentViewSet,
    FormAssignmentViewSet
)

router = DefaultRouter()
router.register(r'profiles', StaffProfileViewSet, basename='staff-profile')
router.register(r'subject-assignments', SubjectAssignmentViewSet, basename='subject-assignment')
router.register(r'form-assignments', FormAssignmentViewSet, basename='form-assignment')

urlpatterns = [
    path('', include(router.urls)),
]
