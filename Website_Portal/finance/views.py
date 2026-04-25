from decimal import Decimal
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.shortcuts import get_object_or_404
from .models import (
    FeeCategory, FeeStructure, StudentLedgerAccount, 
    Transaction, StaffPayrollProfile, SalaryPayment
)
from .serializers import (
    FeeCategorySerializer, FeeStructureSerializer, StudentLedgerAccountSerializer,
    TransactionSerializer, StaffPayrollProfileSerializer, SalaryPaymentSerializer
)
from .engine import TransactionService, InvoiceGenerator
from academics.models import AcademicTerm

class InternalAdminPermission(IsAuthenticated):
    """
    Strictly for Administrators.
    """
    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        return is_authenticated and getattr(request.user, 'role', '') == 'ADMIN'

class FeeCategoryViewSet(viewsets.ModelViewSet):
    serializer_class = FeeCategorySerializer
    permission_classes = [InternalAdminPermission]

    def perform_create(self, serializer):
        serializer.save(school=self.request.user.school)

    def get_queryset(self):
        return FeeCategory.objects.all()

class FeeStructureViewSet(viewsets.ModelViewSet):
    serializer_class = FeeStructureSerializer
    permission_classes = [InternalAdminPermission]

    def perform_create(self, serializer):
        serializer.save(school=self.request.user.school)

    def get_queryset(self):
        return FeeStructure.objects.all().select_related('category', 'form', 'academic_year')

class StudentLedgerViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = StudentLedgerAccountSerializer
    permission_classes = [InternalAdminPermission]
    pagination_class = None

    def get_queryset(self):
        return StudentLedgerAccount.objects.all().select_related('student__user')

class TransactionViewSet(viewsets.ModelViewSet):
    serializer_class = TransactionSerializer
    permission_classes = [InternalAdminPermission]

    def get_queryset(self):
        return Transaction.objects.all().select_related('ledger__student__user', 'recorded_by')

    def perform_create(self, serializer):
        serializer.save(
            school=self.request.user.school,
            recorded_by=self.request.user
        )

    def create(self, request, *args, **kwargs):
        """
        Record a payment or invoice with automatic balance update.
        """
        ledger_id = request.data.get('ledger')
        ledger = get_object_or_404(StudentLedgerAccount, pk=ledger_id)
        
        amount = request.data.get('amount')
        tx_type = request.data.get('transaction_type')
        description = request.data.get('description')
        payment_method = request.data.get('payment_method')
        reference = request.data.get('reference_number')
        term_id = request.data.get('term')
        
        term = None
        if term_id:
            term = AcademicTerm.objects.get(pk=term_id)

        try:
            tx = TransactionService.process_transaction(
                ledger=ledger,
                amount=Decimal(str(amount)),
                transaction_type=tx_type,
                description=description,
                payment_method=payment_method,
                reference=reference,
                operator=request.user,
                term=term,
                category=request.data.get('category')
            )
            serializer = self.get_serializer(tx)
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        except Exception as e:
            return Response({'detail': str(e)}, status=status.HTTP_400_BAD_REQUEST)

class FinanceOperationsViewSet(viewsets.ViewSet):
    permission_classes = [InternalAdminPermission]

    @action(detail=False, methods=['post'], url_path='invoice-term/(?P<term_id>[^/.]+)')
    def invoice_term(self, request, term_id=None):
        """
        Triggers auto-invoicing for an entire term.
        Can optionally perform a rollover of old debts.
        """
        term = get_object_or_404(AcademicTerm, pk=term_id)
        perform_rollover = request.data.get('perform_rollover', False)
        
        count, total, rollover_count = InvoiceGenerator.generate_term_invoices(
            term, 
            operator=request.user, 
            perform_rollover=perform_rollover
        )
        
        return Response({
            'success': True,
            'students_invoiced': count,
            'debts_rolled_over': rollover_count,
            'total_billed': float(total),
            'currency': 'GH₵'
        })

    @action(detail=False, methods=['get'])
    def stats(self, request):
        """
        Aggregates high-level financial KPIs for the institutional dashboard.
        """
        from django.db.models import Sum
        school = request.user.school
        
        # Invoiced amounts (Debt created)
        total_invoiced = Transaction.objects.filter(
            school=school, 
            transaction_type=Transaction.TransactionType.INVOICE
        ).aggregate(Sum('amount'))['amount__sum'] or 0
        
        # Payment amounts (Debt reduced)
        total_collected = Transaction.objects.filter(
            school=school, 
            transaction_type=Transaction.TransactionType.PAYMENT
        ).aggregate(Sum('amount'))['amount__sum'] or 0
        
        # Ledger-level debt
        total_debt = StudentLedgerAccount.objects.filter(
            school=school, 
            balance__lt=0
        ).aggregate(Sum('balance'))['balance__sum'] or 0
        
        collection_rate = 0
        if total_invoiced > 0:
            collection_rate = (float(total_collected) / float(total_invoiced)) * 100

        # Category Breakdown for Overview
        category_stats = Transaction.objects.filter(
            school=school,
            transaction_type=Transaction.TransactionType.INVOICE,
            category__isnull=False
        ).values('category__id', 'category__name').annotate(total=Sum('amount')).order_by('-total')

        breakdown = [{
            'id': item['category__id'],
            'name': item['category__name'],
            'amount': float(item['total'])
        } for item in category_stats]

        return Response({
            'total_invoiced': float(total_invoiced),
            'total_collected': float(total_collected),
            'total_debt': abs(float(total_debt)),
            'collection_rate': round(collection_rate, 1),
            'revenue_gap': float(total_invoiced) - float(total_collected),
            'currency': 'GH₵',
            'category_breakdown': breakdown
        })
