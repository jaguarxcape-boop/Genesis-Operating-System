from django.contrib import admin
from .models import (
    FeeCategory, FeeStructure, StudentLedgerAccount, 
    Transaction, StaffPayrollProfile, SalaryPayment
)
from portal.mixins import TenantAwareAdminMixin

def safe_register(model, admin_class):
    if admin.site.is_registered(model):
        admin.site.unregister(model)
    admin.site.register(model, admin_class)

class FeeCategoryAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['name', 'is_compulsory']
safe_register(FeeCategory, FeeCategoryAdmin)

class FeeStructureAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['category', 'form', 'academic_year', 'amount']
    list_filter = ['academic_year', 'form', 'category']
safe_register(FeeStructure, FeeStructureAdmin)

class StudentLedgerAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['student', 'balance', 'last_updated']
    search_fields = ['student__user__last_name', 'student__admission_number']
safe_register(StudentLedgerAccount, StudentLedgerAdmin)

class TransactionAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['ledger', 'transaction_type', 'amount', 'timestamp', 'recorded_by']
    list_filter = ['transaction_type', 'payment_method', 'timestamp']
    search_fields = ['ledger__student__user__last_name', 'reference_number']
safe_register(Transaction, TransactionAdmin)

class PayrollAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['staff', 'base_salary', 'is_active']
safe_register(StaffPayrollProfile, PayrollAdmin)

class SalaryPaymentAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['profile', 'month', 'net_salary', 'payment_date']
    list_filter = ['month', 'payment_date']
safe_register(SalaryPayment, SalaryPaymentAdmin)
