from rest_framework import serializers
from .models import (
    FeeCategory, FeeStructure, StudentLedgerAccount, 
    Transaction, StaffPayrollProfile, SalaryPayment
)
from portal.api_mixins import TenantAwareSerializerMixin

class FeeCategorySerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    class Meta:
        model = FeeCategory
        fields = '__all__'
        read_only_fields = ['school']

class FeeStructureSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    form_name = serializers.CharField(source='form.name', read_only=True)
    department_name = serializers.CharField(source='department.name', read_only=True)
    
    class Meta:
        model = FeeStructure
        fields = '__all__'
        read_only_fields = ['school']

class TransactionSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    recorded_by_name = serializers.CharField(source='recorded_by.get_full_name', read_only=True)
    term_name = serializers.CharField(source='term.get_term_display', read_only=True)
    transaction_type_display = serializers.CharField(source='get_transaction_type_display', read_only=True)
    payment_method_display = serializers.CharField(source='get_payment_method_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    category_name = serializers.CharField(source='category.name', read_only=True)
    student_name = serializers.CharField(source='ledger.student.user.get_full_name', read_only=True)

    class Meta:
        model = Transaction
        fields = '__all__'
        read_only_fields = ['school', 'recorded_by']

class StudentLedgerAccountSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.user.get_full_name', read_only=True)
    admission_number = serializers.CharField(source='student.admission_number', read_only=True)
    student_form = serializers.IntegerField(source='student.form_id', read_only=True, allow_null=True)
    currency = serializers.SerializerMethodField()

    class Meta:
        model = StudentLedgerAccount
        fields = '__all__'
        read_only_fields = ['school', 'student']

    def get_currency(self, obj):
        return "GHS"

class StaffPayrollProfileSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    staff_name = serializers.CharField(source='staff.user.get_full_name', read_only=True)
    
    class Meta:
        model = StaffPayrollProfile
        fields = '__all__'
        read_only_fields = ['school', 'staff']

class SalaryPaymentSerializer(TenantAwareSerializerMixin, serializers.ModelSerializer):
    class Meta:
        model = SalaryPayment
        fields = '__all__'
        read_only_fields = ['school', 'profile', 'month']
