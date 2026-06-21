from decimal import Decimal
from rest_framework import viewsets, status, filters
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django_filters.rest_framework import DjangoFilterBackend
from django.shortcuts import get_object_or_404
from .models import (
    FeeCategory, FeeStructure, StudentLedgerAccount, 
    Transaction, StaffPayrollProfile, SalaryPayment, BillingOperation
)
from .serializers import (
    FeeCategorySerializer, FeeStructureSerializer, StudentLedgerAccountSerializer,
    TransactionSerializer, StaffPayrollProfileSerializer, SalaryPaymentSerializer
)
from .engine import TransactionService, InvoiceGenerator, RolloverService, DebtAgingService
from academics.models import AcademicTerm
from rest_framework.pagination import PageNumberPagination
import threading
from portal.tenant_context import set_current_school_id
from django.db import connections

def run_billing_task(term_id, school_id, operator_id, billing_op_id):
    """
    Background worker for bulk invoicing. Ensures the process doesn't time out 
    the web request and correctly maintains institutional isolation.
    """
    try:
        # Re-establish institutional context in the new thread
        set_current_school_id(school_id)
        
        term = AcademicTerm.objects.get(pk=term_id)
        from accounts.models import User
        operator = User.objects.get(pk=operator_id)
        billing_op = BillingOperation.objects.get(pk=billing_op_id)
        
        InvoiceGenerator.generate_term_invoices(
            term=term,
            operator=operator,
            billing_op=billing_op
        )
    except Exception as e:
        try:
            # Attempt to record the failure if the DB is still responsive
            op = BillingOperation.objects.get(pk=billing_op_id)
            op.status = BillingOperation.Status.FAILED
            op.error_log = f"Critical background error: {str(e)}"
            op.save()
        except:
            pass
    finally:
        # Clean up DB connections for the thread
        connections.close_all()

class LargeResultsSetPagination(PageNumberPagination):
    page_size = 1000
    page_size_query_param = 'page_size'
    max_page_size = 5000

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
        return FeeCategory.objects.filter(school=self.request.user.school)

class FeeStructureViewSet(viewsets.ModelViewSet):
    serializer_class = FeeStructureSerializer
    permission_classes = [InternalAdminPermission]

    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ['academic_year', 'department', 'form', 'category']
    search_fields = ['category__name', 'department__name', 'form__name']

    def perform_create(self, serializer):
        serializer.save(school=self.request.user.school)

    def get_queryset(self):
        return FeeStructure.objects.filter(school=self.request.user.school).select_related('category', 'form', 'academic_year')

class StudentLedgerViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = StudentLedgerAccountSerializer
    permission_classes = [InternalAdminPermission]
    pagination_class = LargeResultsSetPagination

    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ['student__enrollment_type', 'student__is_active']
    search_fields = ['student__user__first_name', 'student__user__last_name', 'student__admission_number']

    def get_queryset(self):
        return StudentLedgerAccount.objects.filter(school=self.request.user.school).select_related('student__user')

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = self.get_serializer(instance)
        data = serializer.data
        
        # Get active term to calculate fee breakdown
        from academics.models import AcademicTerm
        from .engine import BillingService
        active_term = AcademicTerm.objects.filter(school=request.user.school, is_active=True).first()
        if active_term:
            data['fee_breakdown'] = BillingService.get_term_fee_breakdown(instance, active_term)
        else:
            data['fee_breakdown'] = None
            
        return Response(data)

# FINANCIAL INTEGRITY: Transactions are append-only. Update and delete are
# intentionally disabled. Corrections must be made via reversing transactions
# through TransactionService. Do not re-enable these actions.
class TransactionViewSet(viewsets.ModelViewSet):
    http_method_names = ['get', 'post', 'head', 'options']
    serializer_class = TransactionSerializer
    permission_classes = [InternalAdminPermission]

    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['transaction_type', 'status', 'payment_method', 'term', 'category']
    search_fields = ['reference_number', 'description', 'ledger__student__user__last_name', 'ledger__student__admission_number']
    ordering_fields = ['timestamp', 'amount']
    ordering = ['-timestamp']

    def get_queryset(self):
        return Transaction.objects.filter(school=self.request.user.school).select_related('ledger__student__user', 'recorded_by')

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
        ledger = get_object_or_404(StudentLedgerAccount, pk=ledger_id, school=request.user.school)
        
        amount = request.data.get('amount')
        tx_type = request.data.get('transaction_type')
        description = request.data.get('description')
        payment_method = request.data.get('payment_method')
        reference = request.data.get('reference_number')
        term_id = request.data.get('term')
        category_id = request.data.get('category')
        
        term = None
        if term_id:
            try:
                term = AcademicTerm.objects.get(pk=term_id)
            except (AcademicTerm.DoesNotExist, ValueError):
                pass
        
        category = None
        if category_id:
            try:
                category = FeeCategory.objects.get(pk=category_id)
            except (FeeCategory.DoesNotExist, ValueError):
                pass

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
                category=category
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
        """
        term = get_object_or_404(AcademicTerm, pk=term_id, school=request.user.school)
        
        # Concurrency Protection: Prevent multiple deployments from running simultaneously
        existing_op = BillingOperation.objects.filter(
            school=request.user.school,
            status__in=[BillingOperation.Status.PENDING, BillingOperation.Status.PROCESSING]
        ).exists()
        
        if existing_op:
            return Response(
                {'error': 'A billing deployment is already in progress. Please wait for it to complete.'},
                status=status.HTTP_409_CONFLICT
            )
        
        # Initialize tracking
        billing_op = BillingOperation.objects.create(
            school=request.user.school,
            term=term,
            performed_by=request.user,
            status=BillingOperation.Status.PENDING
        )
        
        try:
            # Offload to background thread to prevent Gunicorn timeouts
            thread = threading.Thread(
                target=run_billing_task,
                args=(term.id, request.user.school_id, request.user.id, billing_op.id)
            )
            thread.daemon = True  # Ensure it doesn't block process exit
            thread.start()

            return Response({
                'message': 'Billing operation started in the background.',
                'status': 'PROCESSING',
                'operation_id': billing_op.id
            }, status=status.HTTP_202_ACCEPTED)
        except Exception as e:
            billing_op.status = BillingOperation.Status.FAILED
            billing_op.error_log = str(e)
            billing_op.save()
            return Response({'error': f'Failed to start billing: {str(e)}'}, status=500)

    @action(detail=False, methods=['post'], url_path='close_year')
    def close_year(self, request):
        """
        Executes a formal Financial Year Rollover.
        Carries forward all active balances (debts and credits) into the next academic year.
        """
        from academics.models import AcademicYear
        year_id = request.data.get('year_id')
        if not year_id:
            return Response({'error': 'year_id is required.'}, status=400)
            
        year = get_object_or_404(AcademicYear, pk=year_id, school=request.user.school)
        
        try:
            count = InvoiceGenerator.close_financial_year(year, operator=request.user)
            return Response({
                'message': f'Financial year closed successfully. Rolled over balances for {count} students.',
                'count': count
            })
        except Exception as e:
            return Response({'error': str(e)}, status=400)

    @action(detail=False, methods=['get'], url_path='latest-billing')
    def latest_billing_operation(self, request):
        """
        Returns the most recent billing task for the school.
        """
        op = BillingOperation.objects.filter(school=request.user.school).first()
        if not op:
            return Response({'detail': 'No billing history found.'}, status=404)
            
        return Response({
            'id': op.id,
            'status': op.status,
            'processed': op.processed_students,
            'total': op.total_students,
            'billed': float(op.total_billed),
            'timestamp': op.created_at,
            'errors': op.error_log
        })

    @action(detail=False, methods=['get'])
    def stats(self, request):
        """
        Aggregates high-level financial KPIs for the institutional dashboard.
        Supports filtering by term_id query parameter for term-specific stats.
        """
        from django.db.models import Sum
        school = request.user.school
        term_id = request.query_params.get('term_id')
        
        # Build query filters
        tx_filters = {'school': school}
        if term_id:
            tx_filters['term_id'] = term_id
        
        ledger_filters = {'school': school}
        # Note: Ledger balance reflects lifetime outstanding debt.
        # Term-specific debt aging is handled separately; here we show total debt.
        
        # Invoiced amounts (Debt created during this specific term context)
        total_invoiced = Transaction.objects.filter(
            **tx_filters,
            transaction_type=Transaction.TransactionType.INVOICE
        ).aggregate(Sum('amount'))['amount__sum'] or 0
        
        # Payment amounts (Payments collected during this specific term context)
        total_collected = Transaction.objects.filter(
            **tx_filters,
            transaction_type=Transaction.TransactionType.PAYMENT
        ).aggregate(Sum('amount'))['amount__sum'] or 0
        
        # Ledger-level debt (Always global/lifetime)
        debt_filters = ledger_filters.copy()
        debt_filters['balance__lt'] = 0
        total_debt = StudentLedgerAccount.objects.filter(
            **debt_filters
        ).aggregate(Sum('balance'))['balance__sum'] or 0
        
        collection_rate = 0
        if total_invoiced > 0:
            collection_rate = (float(total_collected) / float(total_invoiced)) * 100

        # Category Breakdown for Overview
        category_filters = tx_filters.copy()
        category_filters['transaction_type'] = Transaction.TransactionType.INVOICE
        category_filters['category__isnull'] = False
        
        category_stats = Transaction.objects.filter(
            **category_filters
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
            'category_breakdown': breakdown,
            'term_id': term_id  # Echo back the requested term for client validation
        })

    @action(detail=False, methods=['get'])
    def reports(self, request):
        """
        Intelligence reports for audit and financial management.
        """
        from django.db.models import Sum, Count
        from django.db.models.functions import TruncDate
        from django.utils import timezone
        import datetime
        
        school = request.user.school
        now = timezone.now()
        
        # 1. Collection Trend (Last 30 Days)
        thirty_days_ago = now - datetime.timedelta(days=30)
        daily_collections = Transaction.objects.filter(
            school=school,
            transaction_type=Transaction.TransactionType.PAYMENT,
            timestamp__gte=thirty_days_ago
        ).annotate(date=TruncDate('timestamp')).values('date').annotate(
            total=Sum('amount')
        ).order_by('date')
        
        trend = [{
            'date': item['date'].strftime('%b %d'),
            'amount': float(item['total'])
        } for item in daily_collections]

        # 2. Revenue Breakdown (Category-wise)
        category_mix = Transaction.objects.filter(
            school=school,
            transaction_type=Transaction.TransactionType.INVOICE
        ).values('category__name').annotate(
            value=Sum('amount')
        ).order_by('-value')
        
        mix = [{
            'name': item['category__name'] or 'General',
            'value': float(item['value'])
        } for item in category_mix]

        # 3. Debt Aging
        aging_data = DebtAgingService.calculate_school_aging(school, as_of=now)
        ledgers = StudentLedgerAccount.objects.filter(school=school, balance__lt=0)

        return Response({
            'collection_trend': trend,
            'revenue_mix': mix,
            'debt_aging': aging_data['aggregate'],
            'debt_aging_students': aging_data['students'],
            'total_ledgers': ledgers.count()
        })

    @action(detail=False, methods=['get'], url_path='term-progression')
    def term_progression(self, request):
        """
        Returns financial stats for all terms in the active academic year.
        Used to build the Term Progression Widget showing Term 1, 2, 3 breakdown.
        """
        from django.db.models import Sum
        from academics.models import AcademicYear
        
        school = request.user.school
        active_year = AcademicYear.objects.filter(school=school, is_active=True).first()
        
        if not active_year:
            return Response({'error': 'No active academic year.'}, status=400)
        
        # Get all terms in the active year
        terms = active_year.terms.all().order_by('term')
        
        term_stats = []
        for term in terms:
            invoiced = Transaction.objects.filter(
                school=school,
                term=term,
                transaction_type=Transaction.TransactionType.INVOICE
            ).aggregate(Sum('amount'))['amount__sum'] or 0
            
            collected = Transaction.objects.filter(
                school=school,
                term=term,
                transaction_type=Transaction.TransactionType.PAYMENT
            ).aggregate(Sum('amount'))['amount__sum'] or 0
            
            collection_rate = 0
            if invoiced > 0:
                collection_rate = (float(collected) / float(invoiced)) * 100
            
            term_stats.append({
                'id': term.id,
                'name': term.get_term_display(),
                'status': 'ACTIVE' if term.is_active else ('CLOSED' if term.is_locked else 'NOT_STARTED'),
                'total_invoiced': float(invoiced),
                'total_collected': float(collected),
                'collection_rate': round(collection_rate, 1),
                'outstanding': float(invoiced) - float(collected)
            })
        
        return Response({
            'academic_year': active_year.year,
            'terms': term_stats
        })

    @action(detail=False, methods=['get'], url_path='year-comparison')
    def year_comparison(self, request):
        """
        Compares financial metrics between current and previous academic year.
        Returns stats for both years to enable year-over-year analysis.
        """
        from django.db.models import Sum
        from academics.models import AcademicYear
        
        school = request.user.school
        active_year = AcademicYear.objects.filter(school=school, is_active=True).first()
        
        if not active_year:
            return Response({'error': 'No active academic year.'}, status=400)
        
        # Find previous year
        previous_year = AcademicYear.objects.filter(
            school=school,
            starts_at__lt=active_year.starts_at
        ).order_by('-starts_at').first()
        
        def get_year_stats(year):
            invoiced = Transaction.objects.filter(
                school=school,
                term__year=year,
                transaction_type=Transaction.TransactionType.INVOICE
            ).aggregate(Sum('amount'))['amount__sum'] or 0
            
            collected = Transaction.objects.filter(
                school=school,
                term__year=year,
                transaction_type=Transaction.TransactionType.PAYMENT
            ).aggregate(Sum('amount'))['amount__sum'] or 0
            
            collection_rate = 0
            if invoiced > 0:
                collection_rate = (float(collected) / float(invoiced)) * 100
            
            return {
                'year': year.year,
                'total_invoiced': float(invoiced),
                'total_collected': float(collected),
                'collection_rate': round(collection_rate, 1),
                'outstanding': float(invoiced) - float(collected)
            }
        
        current_stats = get_year_stats(active_year)
        previous_stats = get_year_stats(previous_year) if previous_year else None
        
        # Calculate deltas
        comparison = {
            'current_year': current_stats,
            'previous_year': previous_stats,
            'deltas': None
        }
        
        if previous_stats:
            comparison['deltas'] = {
                'invoiced_delta': current_stats['total_invoiced'] - previous_stats['total_invoiced'],
                'collected_delta': current_stats['total_collected'] - previous_stats['total_collected'],
                'collection_rate_delta': current_stats['collection_rate'] - previous_stats['collection_rate']
            }
        
        return Response(comparison)

    @action(detail=False, methods=['post'])
    def close_year(self, request):
        """
        Closes an academic year, locks financial records, and rolls over balances.
        """
        from django.db import transaction as db_transaction
        from django.db.models import F
        from academics.models import AcademicYear, AcademicTerm
        from django.utils import timezone
        
        school = request.user.school
        year_id = request.data.get('year_id')
        
        if not year_id:
            return Response({'error': 'No academic year specified.'}, status=400)
            
        try:
            prev_year = AcademicYear.objects.get(id=year_id, school=request.user.school)
        except AcademicYear.DoesNotExist:
            return Response({'error': 'Invalid academic year.'}, status=404)
            
        if prev_year.year_status == AcademicYear.AcademicYearStatus.ARCHIVED:
            return Response({'error': 'This year is already archived and locked.'}, status=400)

        rollover_reference_prefix = f"YEAR-CLOSE:{prev_year.id}:"
        if Transaction.objects.filter(
            school=school,
            reference_number__startswith=rollover_reference_prefix,
        ).exists():
            return Response({'error': 'This year already has rollover transactions posted.'}, status=400)

        # 1. Ensure a "Next Year" exists to receive the rollover
        next_year = AcademicYear.objects.filter(
            school=school, 
            starts_at__gt=prev_year.ended_at
        ).order_by('starts_at').first()
        
        if not next_year:
            return Response({
                'error': 'Cannot close year: No subsequent academic year found. Please create the next year first.'
            }, status=400)

        # 1b. Get the closing and opening terms for the carry-forward pair
        last_term_prev_year = AcademicTerm.objects.filter(
            year=prev_year
        ).order_by(
            F('starts_on').desc(nulls_last=True),
            F('ends_on').desc(nulls_last=True),
            '-id',
        ).first()

        first_term_next_year = AcademicTerm.objects.filter(
            year=next_year
        ).order_by(
            F('starts_on').asc(nulls_last=True),
            F('ends_on').asc(nulls_last=True),
            'id',
        ).first()

        if not last_term_prev_year:
            return Response({'error': 'Cannot close year: No term found in the year being closed.'}, status=400)

        if not first_term_next_year:
            return Response({'error': 'Cannot close year: No opening term found in the next academic year.'}, status=400)

        with db_transaction.atomic():
            # 2. Identify balances for rollover
            ledgers_to_roll = StudentLedgerAccount.objects.filter(school=school).exclude(balance=0)
            
            rollover_count = 0
            for ledger in ledgers_to_roll:
                posted = RolloverService.carry_forward_balance(
                    ledger=ledger,
                    closing_term=last_term_prev_year,
                    opening_term=first_term_next_year,
                    source_label=prev_year.year,
                    target_label=next_year.year,
                    reference_base=f"YEAR-CLOSE:{prev_year.id}:LEDGER:{ledger.id}",
                    operator=request.user,
                )
                if posted:
                    rollover_count += 1

            # 3. Permanently Lock the Previous Year
            prev_year.year_status = AcademicYear.AcademicYearStatus.ARCHIVED
            prev_year.is_active = False
            prev_year.archived_at = timezone.now()
            prev_year._archiving_in_progress = True
            prev_year.save()

        return Response({
            'message': f'Year {prev_year.year} closed successfully.',
            'rolled_over': rollover_count,
            'next_year': next_year.year
        })
