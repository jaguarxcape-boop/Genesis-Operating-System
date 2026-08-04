from rest_framework import viewsets, permissions, status
from rest_framework.response import Response
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser, FormParser

from django.core.exceptions import ValidationError
from django.db.models import Sum

from finance.bank_models import BankAccount, BankStatement, BankTransaction, ReconciliationSession, ReconciliationEntry
from finance.bank_engine import BankImportService, ReconciliationService
# In Genesis OS, we usually define serializers inline or in a separate serializers file.
# For simplicity, we'll define them here, as many modules do in this project.

from rest_framework import serializers
from finance.accounting_models import Account, AccountType, NormalBalance
import uuid

class BankAccountSerializer(serializers.ModelSerializer):
    ledger_account = serializers.PrimaryKeyRelatedField(
        queryset=Account.objects.all(),
        required=False,
        allow_null=True
    )
    ledger_account_code = serializers.CharField(source='ledger_account.account_code', read_only=True)
    ledger_account_name = serializers.CharField(source='ledger_account.name', read_only=True)
    
    class Meta:
        model = BankAccount
        fields = '__all__'
        read_only_fields = ('school', 'created_at', 'updated_at', 'created_by', 'updated_by')

class BankTransactionSerializer(serializers.ModelSerializer):
    class Meta:
        model = BankTransaction
        fields = '__all__'
        read_only_fields = ('school',)

class BankStatementSerializer(serializers.ModelSerializer):
    transactions_count = serializers.SerializerMethodField()
    
    class Meta:
        model = BankStatement
        fields = '__all__'
        read_only_fields = ('school', 'file_hash', 'upload_date', 'imported_by', 'start_date', 'end_date')

    def get_transactions_count(self, obj):
        return obj.transactions.count()

class ReconciliationSessionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReconciliationSession
        fields = '__all__'
        read_only_fields = ('school', 'started_by', 'completed_by', 'completed_at', 'status')


class BankAccountViewSet(viewsets.ModelViewSet):
    """
    Manage Bank Accounts.
    """
    serializer_class = BankAccountSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return BankAccount.objects.all().order_by('bank_name')

    def perform_create(self, serializer):
        ledger_account = serializer.validated_data.get('ledger_account')
        if not ledger_account:
            bank_name = serializer.validated_data.get('bank_name', 'Bank')
            account_num = serializer.validated_data.get('account_number', '')
            acc_name = f"{bank_name} - {account_num} (Auto GL)"
            code = f"1000-{str(uuid.uuid4())[:6].upper()}"
            account = Account.objects.create(
                school=self.request.user.school,
                account_code=code,
                name=acc_name,
                account_type=AccountType.ASSET,
                normal_balance=NormalBalance.DEBIT,
                description="Auto-generated GL Asset mapping for Bank Account in Simple Mode",
                created_by=self.request.user
            )
            serializer.save(created_by=self.request.user, ledger_account=account)
        else:
            serializer.save(created_by=self.request.user)

    def perform_update(self, serializer):
        serializer.save(updated_by=self.request.user)


class BankStatementViewSet(viewsets.ModelViewSet):
    """
    View and import bank statements.
    """
    serializer_class = BankStatementSerializer
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def get_queryset(self):
        return BankStatement.objects.all().order_by('-upload_date')

    @action(detail=False, methods=['post'])
    def upload_csv(self, request):
        bank_account_id = request.data.get('bank_account_id')
        file_obj = request.FILES.get('file')
        
        if not bank_account_id or not file_obj:
            return Response({"error": "bank_account_id and file are required."}, status=status.HTTP_400_BAD_REQUEST)
            
        try:
            bank_account = BankAccount.objects.get(id=bank_account_id)
        except BankAccount.DoesNotExist:
            return Response({"error": "Bank account not found."}, status=status.HTTP_404_NOT_FOUND)

        try:
            statement = BankImportService.import_statement(bank_account, file_obj, request.user)
            return Response(BankStatementSerializer(statement).data, status=status.HTTP_201_CREATED)
        except ValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"error": f"Import failed: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class BankTransactionViewSet(viewsets.ReadOnlyModelViewSet):
    """
    View parsed bank transactions.
    """
    serializer_class = BankTransactionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        qs = BankTransaction.objects.all().order_by('-date')
        statement_id = self.request.query_params.get('statement_id')
        reconciled = self.request.query_params.get('is_reconciled')
        bank_account_id = self.request.query_params.get('bank_account_id')
        
        if statement_id:
            qs = qs.filter(statement_id=statement_id)
        if reconciled is not None:
            is_rec = reconciled.lower() == 'true'
            qs = qs.filter(is_reconciled=is_rec)
        if bank_account_id:
            qs = qs.filter(statement__bank_account_id=bank_account_id)
            
        return qs


class ReconciliationSessionViewSet(viewsets.ModelViewSet):
    """
    Manage reconciliation sessions and perform matching.
    """
    serializer_class = ReconciliationSessionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return ReconciliationSession.objects.all().order_by('-statement_end_date')

    @action(detail=True, methods=['post'])
    def auto_match(self, request, pk=None):
        session = self.get_object()
        try:
            matches_created = ReconciliationService.auto_match(session, request.user)
            return Response({"message": f"Auto-match complete. {matches_created} matches created.", "matches": matches_created})
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'])
    def manual_match(self, request, pk=None):
        session = self.get_object()
        tx_id = request.data.get('bank_transaction_id')
        jl_id = request.data.get('journal_line_id')
        
        if not tx_id or not jl_id:
            return Response({"error": "bank_transaction_id and journal_line_id required."}, status=status.HTTP_400_BAD_REQUEST)
            
        try:
            ReconciliationService.manual_match(session, tx_id, jl_id, request.user)
            return Response({"message": "Successfully matched."})
        except ValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=True, methods=['post'])
    def complete(self, request, pk=None):
        session = self.get_object()
        try:
            ReconciliationService.complete_session(session, request.user)
            return Response({"message": "Session completed."})
        except ValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


from rest_framework.views import APIView
from finance.accounting_models import Account

class CashPositionAPIView(APIView):
    """
    Returns total cash across all active bank accounts.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        accounts = BankAccount.objects.filter(status=BankAccount.Status.ACTIVE)
        total_cash = 0
        details = []
        for acc in accounts:
            # Current GL Balance
            # Since asset account normal balance is DEBIT:
            res = acc.ledger_account.journal_lines.filter(entry__status='POSTED').aggregate(
                net=Sum('debit') - Sum('credit')
            )
            bal = res['net'] or 0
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
