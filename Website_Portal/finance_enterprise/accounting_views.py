from rest_framework import viewsets, serializers, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView
from django.core.exceptions import ValidationError
from django.db import transaction

from finance_enterprise.accounting_models import (
    Account, AccountingPeriod, JournalEntry, JournalLine,
    AccountingPeriodStatus, JournalEntryStatus,
    FiscalYear, FiscalYearStatus
)
from finance.accounting_engine import JournalPostingService, LedgerBalanceService
from finance.numbering import FinanceNumberingService, DocumentType
from finance.fiscal_engine import FiscalCalendarService, PeriodClosingService

def _get_school(request):
    school = getattr(request, "school", None) or getattr(getattr(request, "user", None), "school", None)
    if not school:
        school_id = getattr(request, "school_id", None) or getattr(getattr(request, "user", None), "school_id", None)
        if school_id:
            from accounts.models import School
            school = School.objects.filter(id=school_id).first()
    return school

# ==========================================
# Serializers
# ==========================================

class AccountSerializer(serializers.ModelSerializer):
    children = serializers.SerializerMethodField()

    class Meta:
        model = Account
        fields = [
            'id', 'account_code', 'name', 'parent', 'account_type',
            'normal_balance', 'description', 'is_active', 'level',
            'display_order', 'children'
        ]
        read_only_fields = ['level']

    def get_children(self, obj):
        if obj.children.exists():
            return AccountSerializer(obj.children.all(), many=True).data
        return []

class AccountingPeriodSerializer(serializers.ModelSerializer):
    class Meta:
        model = AccountingPeriod
        fields = [
            'id', 'name', 'start_date', 'end_date', 'academic_year',
            'fiscal_year', 'term', 'status'
        ]
        read_only_fields = ['status']

class FiscalYearSerializer(serializers.ModelSerializer):
    class Meta:
        model = FiscalYear
        fields = ['id', 'name', 'start_date', 'end_date', 'status']
        read_only_fields = ['status']

class JournalLineSerializer(serializers.ModelSerializer):
    account_code = serializers.CharField(source='account.account_code', read_only=True)
    account_name = serializers.CharField(source='account.name', read_only=True)

    class Meta:
        model = JournalLine
        fields = ['id', 'entry', 'account', 'account_code', 'account_name', 'description', 'debit', 'credit']

class JournalEntrySerializer(serializers.ModelSerializer):
    lines = JournalLineSerializer(many=True, read_only=True)
    period_name = serializers.CharField(source='period.name', read_only=True)
    posted_by_name = serializers.CharField(source='posted_by.get_full_name', read_only=True)

    class Meta:
        model = JournalEntry
        fields = [
            'id', 'journal_number', 'date', 'description', 'reference',
            'period', 'period_name', 'status', 'posted_by', 'posted_by_name',
            'posted_at', 'lines'
        ]
        read_only_fields = ['journal_number', 'status', 'posted_by', 'posted_at']

# ==========================================
# ViewSets
# ==========================================

class AccountViewSet(viewsets.ModelViewSet):
    """
    CRUD for Chart of Accounts.
    """
    serializer_class = AccountSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        # Allow filtering by top-level only to build tree, and by account_type
        qs = Account.objects.all()
        
        top_level = self.request.query_params.get('top_level')
        account_type = self.request.query_params.get('account_type')
        
        if top_level == 'true':
            qs = qs.filter(parent__isnull=True)
            
        if account_type:
            qs = qs.filter(account_type=account_type)
            
        return qs

class AccountingPeriodViewSet(viewsets.ModelViewSet):
    """
    CRUD for Accounting Periods.
    """
    serializer_class = AccountingPeriodSerializer
    permission_classes = [IsAuthenticated]
    queryset = AccountingPeriod.objects.all()

    @action(detail=True, methods=['post'])
    def close(self, request, pk=None):
        period = self.get_object()
        reason = request.data.get('reason', '')
        success, msg = PeriodClosingService.close_period(period, request.user, reason)
        if success:
            return Response({"status": "Success", "message": msg, "period": self.get_serializer(period).data})
        return Response({"error": msg}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'])
    def reopen(self, request, pk=None):
        period = self.get_object()
        reason = request.data.get('reason')
        success, msg = PeriodClosingService.reopen_period(period, request.user, reason)
        if success:
            return Response({"status": "Success", "message": msg, "period": self.get_serializer(period).data})
        return Response({"error": msg}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'])
    def lock(self, request, pk=None):
        period = self.get_object()
        reason = request.data.get('reason', '')
        success, msg = PeriodClosingService.lock_period(period, request.user, reason)
        if success:
            return Response({"status": "Success", "message": msg, "period": self.get_serializer(period).data})
        return Response({"error": msg}, status=status.HTTP_400_BAD_REQUEST)

class FiscalYearViewSet(viewsets.ModelViewSet):
    """
    CRUD for Fiscal Years.
    """
    serializer_class = FiscalYearSerializer
    permission_classes = [IsAuthenticated]
    queryset = FiscalYear.objects.all()

    @action(detail=True, methods=['post'])
    def close(self, request, pk=None):
        fiscal_year = self.get_object()
        reason = request.data.get('reason', '')
        success, msg = FiscalCalendarService.close_fiscal_year(fiscal_year, request.user, reason)
        if success:
            return Response({"status": "Success", "message": msg, "fiscal_year": self.get_serializer(fiscal_year).data})
        return Response({"error": msg}, status=status.HTTP_400_BAD_REQUEST)

class JournalEntryViewSet(viewsets.ModelViewSet):
    """
    CRUD for Journal Entries.
    """
    serializer_class = JournalEntrySerializer
    permission_classes = [IsAuthenticated]
    queryset = JournalEntry.objects.all()

    def perform_create(self, serializer):
        school = _get_school(self.request)
        journal_number = FinanceNumberingService.generate_number(
            school=school,
            document_type=DocumentType.JOURNAL_ENTRY
        )
        serializer.save(journal_number=journal_number)

class JournalLineViewSet(viewsets.ModelViewSet):
    """
    CRUD for Journal Lines.
    """
    serializer_class = JournalLineSerializer
    permission_classes = [IsAuthenticated]
    queryset = JournalLine.objects.all()

    def perform_create(self, serializer):
        entry = serializer.validated_data.get('entry')
        if entry.status != JournalEntryStatus.DRAFT:
            raise ValidationError("Cannot add lines to a posted journal entry.")
        serializer.save()
        
    def perform_update(self, serializer):
        if serializer.instance.entry.status != JournalEntryStatus.DRAFT:
            raise ValidationError("Cannot edit lines on a posted journal entry.")
        serializer.save()
        
    def perform_destroy(self, instance):
        if instance.entry.status != JournalEntryStatus.DRAFT:
            raise ValidationError("Cannot delete lines on a posted journal entry.")
        instance.delete()

# ==========================================
# Specialized APIs
# ==========================================

class JournalPostingAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        try:
            journal = JournalPostingService.post_journal(
                journal_entry_id=pk,
                posted_by_user=request.user
            )
            return Response(JournalEntrySerializer(journal).data, status=status.HTTP_200_OK)
        except ValidationError as e:
            # e.messages if it's a django ValidationError, else just str(e)
            msg = e.messages[0] if hasattr(e, 'messages') else str(e)
            return Response({"error": msg}, status=status.HTTP_400_BAD_REQUEST)

class GeneralLedgerAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        account_id = request.query_params.get('account_id')
        period_id = request.query_params.get('period_id')
        
        if not account_id:
            return Response({"error": "account_id is required."}, status=status.HTTP_400_BAD_REQUEST)

        # 1. Fetch balance
        balance_data = LedgerBalanceService.get_account_balance(
            account_id=account_id,
            period_id=period_id
        )

        # 2. Fetch posted lines for this account/period (with pagination ideally, but returning list here)
        qs = JournalLine.objects.filter(
            account_id=account_id,
            entry__status=JournalEntryStatus.POSTED
        ).select_related('entry')

        if period_id:
            qs = qs.filter(entry__period_id=period_id)
            
        qs = qs.order_by('entry__date', 'entry__journal_number', 'id')

        # Limit to 500 for safety on Render Free tier without full drf pagination
        lines = []
        for line in qs[:500]:
            lines.append({
                "id": line.id,
                "journal_number": line.entry.journal_number,
                "date": line.entry.date,
                "description": line.description or line.entry.description,
                "reference": line.entry.reference,
                "debit": str(line.debit),
                "credit": str(line.credit)
            })

        return Response({
            "account_id": account_id,
            "period_id": period_id,
            "balance": balance_data,
            "lines": lines
        }, status=status.HTTP_200_OK)
