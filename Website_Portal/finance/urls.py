from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    FeeStructureViewSet, StudentLedgerViewSet, 
    TransactionViewSet, FinanceOperationsViewSet,
    FeeCategoryViewSet
)
from .views_student import StudentFinanceViewSet

router = DefaultRouter()
router.register(r'structures', FeeStructureViewSet, basename='fee-structure')
router.register(r'categories', FeeCategoryViewSet, basename='fee-category')
router.register(r'ledgers', StudentLedgerViewSet, basename='student-ledger')
router.register(r'transactions', TransactionViewSet, basename='transaction')
router.register(r'ops', FinanceOperationsViewSet, basename='finance-operations')
router.register(r'student-portal', StudentFinanceViewSet, basename='student-finance')

urlpatterns = [
    path('', include(router.urls)),
]
