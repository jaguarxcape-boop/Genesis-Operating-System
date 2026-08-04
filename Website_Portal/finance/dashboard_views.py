from decimal import Decimal
from rest_framework import views, permissions
from rest_framework.response import Response
from django.db.models import Sum
from django.utils import timezone

from finance.payment_models import StudentPayment
from finance.profile_models import StudentFinancialProfile
from finance.cashier_models import CashierSession
from finance.billing_models import StudentCharge
from finance.adjustment_models import FinancialAdjustment
from finance.permissions import FinancePermissions
from finance.accounting_models import Account
from finance.bank_models import BankAccount
from finance.billing_models import FeeStructure
from finance.payroll_models import PayrollPeriod

class FinanceSetupStatusView(views.APIView):
    """
    Returns the completion status of the core finance onboarding tasks.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, *args, **kwargs):
        school = request.user.school

        has_accounts = Account.objects.filter(school=school).exists()
        has_bank = BankAccount.objects.filter(school=school).exists()
        has_fee_structure = FeeStructure.objects.filter(school=school).exists()
        has_payroll = PayrollPeriod.objects.filter(school=school).exists()

        is_advanced = getattr(school, 'is_advanced_finance_enabled', False)
        
        if is_advanced:
            tasks = [has_accounts, has_bank, has_fee_structure, has_payroll]
        else:
            tasks = [has_bank, has_fee_structure, has_payroll]
            
        completed = sum(1 for task in tasks if task)
        percentage = int((completed / len(tasks)) * 100) if tasks else 0

        return Response({
            "is_advanced_finance_enabled": is_advanced,
            "has_chart_of_accounts": has_accounts,
            "has_bank_accounts": has_bank,
            "has_fee_structure": has_fee_structure,
            "has_payroll_periods": has_payroll,
            "completion_percentage": percentage
        })



class FinanceDashboardWidgetsAPIView(views.APIView):
    """
    Lightweight endpoints for finance dashboard widgets.
    Query optimization is critical here for Render Free tier.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, *args, **kwargs):
        if not request.user.has_perm(f"finance.{FinancePermissions.VIEW_DASHBOARD}"):
            return Response({"error": "Permission denied"}, status=403)

        school = request.user.school
        today = timezone.now().date()
        start_of_week = today - timezone.timedelta(days=today.weekday())

        # Collections: Today
        todays_payments = StudentPayment.objects.filter(
            school=school, 
            status=StudentPayment.PaymentStatus.COMPLETED,
            payment_date=today
        )
        total_collected_today = todays_payments.aggregate(Sum('amount'))['amount__sum'] or Decimal('0.00')

        # Collections This Week (optimized aggregate)
        collections_this_week = StudentPayment.objects.filter(
            school=school,
            payment_date__gte=start_of_week,
            status=StudentPayment.PaymentStatus.COMPLETED
        ).aggregate(total=Sum('amount'))['total'] or Decimal('0.00')


        # Cash vs MoMo vs Bank
        cash_collected = todays_payments.filter(payment_method=StudentPayment.PaymentMethod.CASH).aggregate(Sum('amount'))['amount__sum'] or Decimal('0.00')
        momo_collected = todays_payments.filter(payment_method=StudentPayment.PaymentMethod.MOBILE_MONEY).aggregate(Sum('amount'))['amount__sum'] or Decimal('0.00')

        # Open Cashier Sessions
        open_sessions_count = CashierSession.objects.filter(school=school, status=CashierSession.SessionStatus.OPEN).count()
        sessions_needing_review = CashierSession.objects.filter(school=school, status=CashierSession.SessionStatus.DISCREPANCY).count()

        # Outstanding Balances (School-wide)
        total_outstanding = StudentFinancialProfile.objects.filter(
            school=school, 
            outstanding_balance__gt=0
        ).aggregate(Sum('outstanding_balance'))['outstanding_balance__sum'] or Decimal('0.00')

        # Recent 5 payments (optimized selective fetch)
        recent_payments_qs = StudentPayment.objects.select_related(
            'student_profile__student__user'
        ).filter(
            school=school,
            status=StudentPayment.PaymentStatus.COMPLETED
        ).order_by('-created_at')[:5]

        recent_payments = []
        for p in recent_payments_qs:
            recent_payments.append({
                "id": str(p.id),
                "receipt_number": p.receipt_number,
                "student_name": p.student_profile.student.user.get_full_name(),
                "amount": str(p.amount),
                "date": p.payment_date.isoformat(),
                "method": p.payment_method
            })

        # Phase 6 Metrics
        total_expected = StudentCharge.objects.filter(school=school).aggregate(Sum('amount'))['amount__sum'] or Decimal('0.00')
        total_adjusted = StudentCharge.objects.filter(school=school).aggregate(Sum('adjusted_amount'))['adjusted_amount__sum'] or Decimal('0.00')
        net_billed = total_expected - total_adjusted
        
        total_paid_all_time = StudentCharge.objects.filter(school=school).aggregate(Sum('paid_amount'))['paid_amount__sum'] or Decimal('0.00')
        
        collection_rate = 0
        if net_billed > 0:
            collection_rate = round((total_paid_all_time / net_billed) * 100, 2)
            
        pending_approvals = FinancialAdjustment.objects.filter(school=school, status=FinancialAdjustment.AdjustmentStatus.PENDING_APPROVAL).count()

        return Response({
            "payments_today": str(total_collected_today),
            "cash_collected_today": str(cash_collected),
            "momo_collected_today": str(momo_collected),
            "collections_this_week": str(collections_this_week),
            "total_outstanding": str(total_outstanding),
            "open_cashier_sessions": open_sessions_count,
            "sessions_needing_review": sessions_needing_review,
            "recent_payments": recent_payments,
            # Phase 6 Additions
            "total_billed": str(net_billed),
            "collection_rate": collection_rate,
            "pending_approvals": pending_approvals
        })
