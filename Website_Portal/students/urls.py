from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    StudentProfileViewSet, StudentEnrollmentViewSet,
    DisciplinaryIncidentViewSet, ConductTransactionViewSet,
    DisciplinaryAppealTaskViewSet, SurchargeBillingView
)

router = DefaultRouter()
router.register(r'profiles', StudentProfileViewSet, basename='student-profile')
router.register(r'enrollments', StudentEnrollmentViewSet, basename='student-enrollment')
router.register(r'disciplinary', DisciplinaryIncidentViewSet, basename='disciplinary-incident')
router.register(r'conduct-transactions', ConductTransactionViewSet, basename='conduct-transaction')
router.register(r'appeal-tasks', DisciplinaryAppealTaskViewSet, basename='disciplinary-appeal-task')

urlpatterns = [
    path('disciplinary/surcharge-billing/', SurchargeBillingView.as_view(), name='surcharge-billing'),
    path('', include(router.urls)),
]
