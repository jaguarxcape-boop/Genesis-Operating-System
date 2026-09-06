from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.shortcuts import get_object_or_404
from rest_framework import serializers

from portal.api_mixins import TenantAwareViewSetMixin
from portal.api.permissions import HasRequiredPermission
from finance.payroll_models import (
    SalaryComponent, SalaryStructure, StaffSalaryAssignment, StatutoryDeductionRule,
    PayrollPeriod, PayrollRun, PayrollItem,
    PayGrade, SalaryScale, PayrollPolicy, PayrollApproval
)
from finance.payroll_engine import PayrollGenerationService, PayrollApprovalService

# --- Serializers ---

class PayGradeSerializer(serializers.ModelSerializer):
    class Meta:
        model = PayGrade
        fields = '__all__'
        read_only_fields = ('school', 'created_by', 'created_at', 'updated_at')

class SalaryScaleSerializer(serializers.ModelSerializer):
    class Meta:
        model = SalaryScale
        fields = '__all__'
        read_only_fields = ('school', 'created_by', 'created_at', 'updated_at')

class PayrollPolicySerializer(serializers.ModelSerializer):
    class Meta:
        model = PayrollPolicy
        fields = '__all__'
        read_only_fields = ('school', 'created_by', 'created_at', 'updated_at')

class PayrollApprovalSerializer(serializers.ModelSerializer):
    requested_by_name = serializers.CharField(source='requested_by.get_full_name', read_only=True)
    reviewed_by_name = serializers.CharField(source='reviewed_by.get_full_name', read_only=True)
    class Meta:
        model = PayrollApproval
        fields = '__all__'

class SalaryComponentSerializer(serializers.ModelSerializer):
    class Meta:
        model = SalaryComponent
        fields = '__all__'
        read_only_fields = ('school', 'created_by', 'created_at', 'updated_at')

class SalaryStructureSerializer(serializers.ModelSerializer):
    components = SalaryComponentSerializer(many=True, read_only=True)
    component_ids = serializers.PrimaryKeyRelatedField(
        many=True, write_only=True, queryset=SalaryComponent.objects.all(), source='components', required=False
    )
    class Meta:
        model = SalaryStructure
        fields = '__all__'
        read_only_fields = ('school', 'created_by', 'created_at', 'updated_at')

class StaffSalaryAssignmentSerializer(serializers.ModelSerializer):
    staff_name = serializers.CharField(source='staff.user.get_full_name', read_only=True)
    structure_name = serializers.CharField(source='structure.name', read_only=True)
    
    class Meta:
        model = StaffSalaryAssignment
        fields = '__all__'
        read_only_fields = ('school', 'created_by', 'created_at', 'updated_at')

class PayrollPeriodSerializer(serializers.ModelSerializer):
    month_name = serializers.CharField(source='get_month_display', read_only=True)
    class Meta:
        model = PayrollPeriod
        fields = '__all__'
        read_only_fields = ('school', 'created_by', 'created_at', 'updated_at', 'approved_by', 'approved_at', 'total_gross', 'total_net', 'total_deductions', 'total_employer_liabilities', 'status')

class PayrollItemSerializer(serializers.ModelSerializer):
    staff_name = serializers.CharField(source='staff.user.get_full_name', read_only=True)
    department = serializers.CharField(source='staff.department.name', read_only=True, default="N/A")
    period_month = serializers.CharField(source='run.period.get_month_display', read_only=True)
    period_year = serializers.IntegerField(source='run.period.year', read_only=True)
    
    class Meta:
        model = PayrollItem
        fields = '__all__'

# --- ViewSets ---

class PayGradeViewSet(TenantAwareViewSetMixin, viewsets.ModelViewSet):
    queryset = PayGrade.objects.all()
    serializer_class = PayGradeSerializer
    permission_classes = [permissions.IsAuthenticated, HasRequiredPermission]
    required_permissions = {action: 'finance.manage_payroll' for action in ('list', 'retrieve', 'create', 'update', 'partial_update', 'destroy')}

class SalaryScaleViewSet(TenantAwareViewSetMixin, viewsets.ModelViewSet):
    queryset = SalaryScale.objects.all()
    serializer_class = SalaryScaleSerializer
    permission_classes = [permissions.IsAuthenticated, HasRequiredPermission]
    required_permissions = {action: 'finance.manage_payroll' for action in ('list', 'retrieve', 'create', 'update', 'partial_update', 'destroy')}

class PayrollPolicyViewSet(TenantAwareViewSetMixin, viewsets.ModelViewSet):
    queryset = PayrollPolicy.objects.all()
    serializer_class = PayrollPolicySerializer
    permission_classes = [permissions.IsAuthenticated, HasRequiredPermission]
    required_permissions = {action: 'finance.manage_payroll' for action in ('list', 'retrieve', 'create', 'update', 'partial_update', 'destroy')}

class SalaryComponentViewSet(TenantAwareViewSetMixin, viewsets.ModelViewSet):
    queryset = SalaryComponent.objects.all()
    serializer_class = SalaryComponentSerializer
    permission_classes = [permissions.IsAuthenticated, HasRequiredPermission]
    required_permissions = {action: 'finance.manage_payroll' for action in ('list', 'retrieve', 'create', 'update', 'partial_update', 'destroy')}

class SalaryStructureViewSet(TenantAwareViewSetMixin, viewsets.ModelViewSet):
    queryset = SalaryStructure.objects.all()
    serializer_class = SalaryStructureSerializer
    permission_classes = [permissions.IsAuthenticated, HasRequiredPermission]
    required_permissions = {action: 'finance.manage_payroll' for action in ('list', 'retrieve', 'create', 'update', 'partial_update', 'destroy')}

class StaffSalaryAssignmentViewSet(TenantAwareViewSetMixin, viewsets.ModelViewSet):
    queryset = StaffSalaryAssignment.objects.all()
    serializer_class = StaffSalaryAssignmentSerializer
    permission_classes = [permissions.IsAuthenticated, HasRequiredPermission]
    required_permissions = {action: 'finance.manage_payroll' for action in ('list', 'retrieve', 'create', 'update', 'partial_update', 'destroy')}

class PayrollPeriodViewSet(TenantAwareViewSetMixin, viewsets.ModelViewSet):
    queryset = PayrollPeriod.objects.all()
    serializer_class = PayrollPeriodSerializer
    permission_classes = [permissions.IsAuthenticated, HasRequiredPermission]
    required_permissions = {
        action: 'finance.manage_payroll'
        for action in (
            'list', 'retrieve', 'create', 'update', 'partial_update', 'destroy',
            'generate', 'request_approval', 'approve', 'reject',
        )
    }

    @action(detail=True, methods=['post'], required_permissions=['finance.process_payroll'])
    def generate(self, request, pk=None):
        period = self.get_object()
        try:
            PayrollGenerationService.generate_draft_payroll(period)
            return Response({"status": "Payroll generated successfully."})
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'], required_permissions=['finance.process_payroll'])
    def request_approval(self, request, pk=None):
        period = self.get_object()
        comments = request.data.get('comments', '')
        try:
            approval = PayrollApprovalService.request_approval(period, request.user, comments)
            return Response({"status": "Payroll approval requested.", "approval_status": approval.status})
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'], required_permissions=['finance.approve_payroll'])
    def approve(self, request, pk=None):
        period = self.get_object()
        comments = request.data.get('comments', '')
        try:
            PayrollApprovalService.approve_and_post(period, request.user, comments)
            return Response({"status": "Payroll approved and posted."})
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'], required_permissions=['finance.approve_payroll'])
    def reject(self, request, pk=None):
        period = self.get_object()
        comments = request.data.get('comments', '')
        if not comments:
            return Response({"error": "Comments are required for rejection."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            PayrollApprovalService.reject_approval(period, request.user, comments)
            return Response({"status": "Payroll rejected."})
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

class PayrollItemViewSet(TenantAwareViewSetMixin, viewsets.ReadOnlyModelViewSet):
    """
    Read-only view for payslips.
    Admins can see all in their tenant (handled by TenantAwareViewSetMixin).
    Staff can only see their own payslips (unless they have hr/finance permissions).
    """
    serializer_class = PayrollItemSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        qs = PayrollItem.objects.all()
        user = self.request.user
        
        # If user is admin/HR/Finance with permission to view all, return all tenant items.
        if user.is_superuser or user.role == 'ADMIN' or user.has_permission('finance.view_payroll'):
            return qs
            
        # Otherwise, restrict to their own staff profile
        if hasattr(user, 'staff_profile'):
            return qs.filter(staff=user.staff_profile)
            
        return qs.none()
