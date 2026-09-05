from rest_framework import viewsets, permissions, status
from rest_framework.response import Response
from portal.api.permissions import HasRequiredPermission

from finance.bank_models import BankAccount
from rest_framework import serializers

class BankAccountSerializer(serializers.ModelSerializer):
    class Meta:
        model = BankAccount
        fields = '__all__'
        read_only_fields = ('school', 'created_at', 'updated_at', 'created_by', 'updated_by')

class BankAccountViewSet(viewsets.ModelViewSet):
    """
    Manage Bank Accounts.
    """
    serializer_class = BankAccountSerializer
    permission_classes = [permissions.IsAuthenticated, HasRequiredPermission]
    required_permissions = {
        'list': 'finance.manage_accounting_reports',
        'retrieve': 'finance.manage_accounting_reports',
        'create': 'finance.manage_accounting_reports',
        'update': 'finance.manage_accounting_reports',
        'partial_update': 'finance.manage_accounting_reports',
        'destroy': 'finance.manage_accounting_reports',
    }

    def get_queryset(self):
        return BankAccount.objects.all().order_by('bank_name')

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    def perform_update(self, serializer):
        serializer.save(updated_by=self.request.user)


from rest_framework.views import APIView

class CashPositionAPIView(APIView):
    """
    Returns total cash across all active bank accounts.
    """
    permission_classes = [permissions.IsAuthenticated, HasRequiredPermission]
    required_permissions = {'GET': 'finance.manage_accounting_reports'}

    def get(self, request):
        accounts = BankAccount.objects.filter(status=BankAccount.Status.ACTIVE)
        total_cash = 0
        details = []
        for acc in accounts:
            bal = acc.current_balance
            total_cash += bal
            details.append({
                "bank_account_id": acc.id,
                "name": acc.name,
                "bank_name": acc.bank_name,
                "account_number": acc.account_number,
                "balance": bal
            })
            
        return Response({
            "total_cash": total_cash,
            "details": details
        })
