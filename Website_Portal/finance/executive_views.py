from decimal import Decimal
from rest_framework import views, permissions
from rest_framework.response import Response
from django.db.models import Sum
from django.utils import timezone
from datetime import timedelta

from finance.payment_models import StudentPayment
from finance.profile_models import StudentFinancialProfile
from finance.billing_models import StudentCharge
from finance.bank_models import BankAccount
from finance.expense_models import Expense, ExpenseStatus


class ExecutiveDashboardAPIView(views.APIView):
    """
    Finance Dashboard — Basic School Edition.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, *args, **kwargs):
        school = getattr(request, 'tenant', None) or getattr(request.user, 'school', None)
        if not school:
            return Response({"error": "School context missing."}, status=400)

        today = timezone.now().date()

        # --- Revenue ---
        total_revenue = StudentPayment.objects.filter(
            school=school, status=StudentPayment.PaymentStatus.COMPLETED
        ).aggregate(total=Sum('amount'))['total'] or Decimal('0.00')

        # --- Today's Collections ---
        today_collections = StudentPayment.objects.filter(
            school=school, status=StudentPayment.PaymentStatus.COMPLETED, payment_date__date=today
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
            active_accounts = BankAccount.objects.filter(school=school, status=BankAccount.Status.ACTIVE)
            cash_position = sum((acc.current_balance for acc in active_accounts), Decimal('0.00'))
        except Exception:
            cash_position = Decimal('0.00')

        # --- Expenses ---
        total_expenses = Expense.objects.filter(
            school=school, status__in=[ExpenseStatus.APPROVED, ExpenseStatus.PAID]
        ).aggregate(total=Sum('amount'))['total'] or Decimal('0.00')

        today_expenses = Expense.objects.filter(
            school=school, status__in=[ExpenseStatus.APPROVED, ExpenseStatus.PAID], date=today
        ).aggregate(total=Sum('amount'))['total'] or Decimal('0.00')

        # --- Recent Transactions ---
        recent_payments = StudentPayment.objects.filter(
            school=school, status=StudentPayment.PaymentStatus.COMPLETED
        ).order_by('-payment_date')[:5]

        recent_expenses = Expense.objects.filter(
            school=school
        ).order_by('-date', '-created_at')[:5]

        # Formatting outputs
        data = {
            "kpis": {
                "total_revenue": total_revenue,
                "today_collections": today_collections,
                "outstanding_receivables": outstanding_receivables,
                "collection_rate": collection_rate,
                "cash_position": cash_position,
                "total_expenses": total_expenses,
                "today_expenses": today_expenses,
                "net_position": total_revenue - total_expenses
            },
            "recent_payments": [
                {
                    "receipt_number": p.receipt_number,
                    "amount": p.amount,
                    "date": p.payment_date,
                    "method": p.payment_method
                } for p in recent_payments
            ],
            "recent_expenses": [
                {
                    "id": e.id,
                    "category": e.get_category_display(),
                    "amount": e.amount,
                    "date": e.date,
                    "status": e.status
                } for e in recent_expenses
            ]
        }
        
        return Response(data)
