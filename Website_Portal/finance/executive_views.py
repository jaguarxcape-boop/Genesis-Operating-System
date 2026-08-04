from decimal import Decimal
from rest_framework import views, permissions
from rest_framework.response import Response
from django.db.models import Sum, Count, Q
from django.utils import timezone
from datetime import timedelta

from finance.payment_models import StudentPayment
from finance.profile_models import StudentFinancialProfile
from finance.billing_models import StudentCharge
from finance.ap_models import AccountsPayable
from finance.budget_models import BudgetLine
from finance.asset_models import FixedAsset
from finance.grant_models import Grant, GrantAllocation
from finance.bank_models import BankAccount


class ExecutiveDashboardAPIView(views.APIView):
    """
    Executive Finance Dashboard — aggregates KPIs from across the entire
    finance platform. Optimized with .aggregate() calls for Render Free Tier.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, *args, **kwargs):
        school = getattr(request, 'tenant', None) or getattr(request.user, 'school', None)
        if not school:
            return Response({"error": "School context missing."}, status=400)

        today = timezone.now().date()
        six_months_ago = today - timedelta(days=180)

        # --- Revenue ---
        total_revenue = StudentPayment.objects.filter(
            school=school, status=StudentPayment.PaymentStatus.COMPLETED
        ).aggregate(total=Sum('amount'))['total'] or Decimal('0.00')

        # --- Outstanding Receivables ---
        outstanding_receivables = StudentFinancialProfile.objects.filter(
            school=school, outstanding_balance__gt=0
        ).aggregate(total=Sum('outstanding_balance'))['total'] or Decimal('0.00')

        # --- Collection Rate ---
        total_billed = StudentCharge.objects.filter(school=school).aggregate(
            total=Sum('amount')
        )['total'] or Decimal('0.00')
        total_paid = StudentCharge.objects.filter(school=school).aggregate(
            total=Sum('paid_amount')
        )['total'] or Decimal('0.00')
        collection_rate = round((total_paid / total_billed * 100), 2) if total_billed > 0 else Decimal('0.00')

        # --- Cash Position ---
        try:
            cash_position = BankAccount.objects.filter(
                school=school, is_active=True
            ).aggregate(total=Sum('current_balance'))['total'] or Decimal('0.00')
        except Exception:
            cash_position = Decimal('0.00')

        # --- Outstanding Payables ---
        try:
            outstanding_payables = AccountsPayable.objects.filter(
                school=school
            ).aggregate(
                total_invoiced=Sum('total_invoiced'),
                total_paid=Sum('total_paid')
            )
            payables_balance = (outstanding_payables['total_invoiced'] or Decimal('0.00')) - (outstanding_payables['total_paid'] or Decimal('0.00'))
        except Exception:
            payables_balance = Decimal('0.00')

        # --- Budget Utilization ---
        try:
            budget_agg = BudgetLine.objects.filter(school=school).aggregate(
                total_budgeted=Sum('budgeted_amount'),
                total_actual=Sum('actual_amount'),
                total_committed=Sum('committed_amount'),
            )
            total_budgeted = budget_agg['total_budgeted'] or Decimal('0.00')
            total_spent = (budget_agg['total_actual'] or Decimal('0.00')) + (budget_agg['total_committed'] or Decimal('0.00'))
            budget_utilization = round((total_spent / total_budgeted * 100), 2) if total_budgeted > 0 else Decimal('0.00')
        except Exception:
            total_budgeted = Decimal('0.00')
            total_spent = Decimal('0.00')
            budget_utilization = Decimal('0.00')

        # --- Asset Value ---
        try:
            asset_value = FixedAsset.objects.filter(
                school=school, status=FixedAsset.AssetStatus.ACTIVE
            ).aggregate(total=Sum('current_value'))['total'] or Decimal('0.00')
            asset_count = FixedAsset.objects.filter(
                school=school, status=FixedAsset.AssetStatus.ACTIVE
            ).count()
        except Exception:
            asset_value = Decimal('0.00')
            asset_count = 0

        # --- Grant Utilization ---
        try:
            grant_agg = GrantAllocation.objects.filter(school=school).aggregate(
                total_allocated=Sum('allocated_amount'),
                total_spent=Sum('spent_amount'),
            )
            grant_allocated = grant_agg['total_allocated'] or Decimal('0.00')
            grant_spent = grant_agg['total_spent'] or Decimal('0.00')
            grant_utilization = round((grant_spent / grant_allocated * 100), 2) if grant_allocated > 0 else Decimal('0.00')
        except Exception:
            grant_allocated = Decimal('0.00')
            grant_spent = Decimal('0.00')
            grant_utilization = Decimal('0.00')

        # --- Monthly Revenue Trends (last 6 months) ---
        monthly_trends = []
        for i in range(5, -1, -1):
            month_start = (today.replace(day=1) - timedelta(days=30 * i)).replace(day=1)
            if month_start.month == 12:
                month_end = month_start.replace(year=month_start.year + 1, month=1, day=1) - timedelta(days=1)
            else:
                month_end = month_start.replace(month=month_start.month + 1, day=1) - timedelta(days=1)

            month_revenue = StudentPayment.objects.filter(
                school=school,
                status=StudentPayment.PaymentStatus.COMPLETED,
                payment_date__gte=month_start,
                payment_date__lte=month_end,
            ).aggregate(total=Sum('amount'))['total'] or Decimal('0.00')

            monthly_trends.append({
                'month': month_start.strftime('%b %Y'),
                'revenue': str(month_revenue),
            })

        return Response({
            'total_revenue': str(total_revenue),
            'outstanding_receivables': str(outstanding_receivables),
            'collection_rate': str(collection_rate),
            'cash_position': str(cash_position),
            'outstanding_payables': str(payables_balance),
            'budget_total': str(total_budgeted),
            'budget_spent': str(total_spent),
            'budget_utilization': str(budget_utilization),
            'asset_value': str(asset_value),
            'asset_count': asset_count,
            'grant_allocated': str(grant_allocated),
            'grant_spent': str(grant_spent),
            'grant_utilization': str(grant_utilization),
            'monthly_trends': monthly_trends,
        })
