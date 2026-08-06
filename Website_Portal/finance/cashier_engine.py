import logging
from decimal import Decimal
from django.db import transaction, IntegrityError
from django.db.models import Sum
from django.utils import timezone

from finance.cashier_models import CashierSession
from finance.payment_models import StudentPayment
from finance.numbering import FinanceNumberingService, DocumentType
from finance.profile_models import FinancialAuditLog
from django.core.exceptions import ValidationError
from finance.permissions import FinancePermissions

logger = logging.getLogger('genesis_os_audit')

class CashierService:
    """
    Service layer for Cashier Operations & Cash Management.
    """

    @staticmethod
    @transaction.atomic
    def open_session(school, cashier, opening_float=Decimal('0.00')):
        """
        Opens a new cashier session. 
        Only one active session allowed per cashier.
        """
        opening_float = Decimal(str(opening_float))
        
        # Check if they already have an open session
        existing_session = CashierSession.unfiltered_objects.filter(
            school=school, cashier=cashier, status=CashierSession.SessionStatus.OPEN
        ).first()

        if existing_session:
            return None, "You already have an open cashier session."

        session_number = FinanceNumberingService.generate_number(school, DocumentType.CASH_SESSION)

        try:
            session = CashierSession.objects.create(
                school=school,
                cashier=cashier,
                session_number=session_number,
                opening_float=opening_float,
                status=CashierSession.SessionStatus.OPEN
            )
        except IntegrityError:
            # Fallback for concurrent open attempts (caught by DB constraint)
            return None, "A session is already open for this cashier."

        FinancialAuditLog.objects.create(
            school=school,
            user=cashier,
            action="Cashier Session Opened",
            previous_values={},
            new_values={
                "session_id": str(session.id),
                "session_number": session.session_number,
                "opening_float": str(session.opening_float)
            }
        )
        
        logger.info(f"[CashierService] Session {session.session_number} opened by {cashier.get_full_name()}.")
        return session, None

    @staticmethod
    def get_active_session(school, cashier):
        """
        Returns the active session for the given cashier, or None.
        """
        return CashierSession.unfiltered_objects.filter(
            school=school, cashier=cashier, status=CashierSession.SessionStatus.OPEN
        ).first()

    @staticmethod
    def get_session_summary(school, session_id):
        """
        Calculates the real-time or historical summary of a session.
        Uses optimized aggregate queries.
        """
        try:
            session = CashierSession.unfiltered_objects.get(school=school, id=session_id)
        except CashierSession.DoesNotExist:
            return None, "Session not found."

        # Aggregate payments belonging to this session
        payments = StudentPayment.unfiltered_objects.filter(
            cashier_session=session, 
            status=StudentPayment.PaymentStatus.COMPLETED,
            is_deleted=False
        )
        
        # Cash
        total_cash = payments.filter(payment_method=StudentPayment.PaymentMethod.CASH).aggregate(total=Sum('amount'))['total'] or Decimal('0.00')
        
        # Mobile Money
        total_momo = payments.filter(payment_method=StudentPayment.PaymentMethod.MOBILE_MONEY).aggregate(total=Sum('amount'))['total'] or Decimal('0.00')
        
        # Bank
        total_bank = payments.filter(payment_method__in=[StudentPayment.PaymentMethod.BANK_TRANSFER, StudentPayment.PaymentMethod.CHEQUE]).aggregate(total=Sum('amount'))['total'] or Decimal('0.00')
        
        # Transactions stats
        total_transactions = payments.count()
        total_collected = payments.aggregate(total=Sum('amount'))['total'] or Decimal('0.00')
        
        expected_cash = session.opening_float + total_cash

        return {
            "session_number": session.session_number,
            "status": session.status,
            "opening_float": session.opening_float,
            "total_cash_collected": total_cash,
            "total_momo_collected": total_momo,
            "total_bank_collected": total_bank,
            "total_collected": total_collected,
            "expected_cash": expected_cash,
            "total_transactions": total_transactions,
            "actual_cash": session.actual_cash,
            "cash_variance": session.cash_variance,
            "opened_at": session.opened_at,
            "closed_at": session.closed_at
        }, None

    @staticmethod
    @transaction.atomic
    def close_session(school, session_id, user, actual_cash, notes=""):
        """
        Closes a session, calculates variance, and sets status to BALANCED or DISCREPANCY.
        """
        actual_cash = Decimal(str(actual_cash))
        
        try:
            session = CashierSession.unfiltered_objects.select_for_update().get(
                school=school, id=session_id, status=CashierSession.SessionStatus.OPEN
            )
        except CashierSession.DoesNotExist:
            return None, "Session not found or already closed."

        if session.cashier != user and not user.has_perm(f"finance.{FinancePermissions.MANAGE_COLLECTIONS}"):
            return None, "You do not have permission to close this session."

        # Calculate expected cash
        summary, _ = CashierService.get_session_summary(school, session.id)
        
        expected_cash = summary["expected_cash"]
        cash_variance = actual_cash - expected_cash
        
        session.expected_cash = expected_cash
        session.actual_cash = actual_cash
        session.cash_variance = cash_variance
        session.total_mobile_money = summary["total_momo_collected"]
        session.total_bank = summary["total_bank_collected"]
        
        session.closed_at = timezone.now()
        session.closed_by = user
        session.notes = notes
        
        if cash_variance == Decimal('0.00'):
            session.status = CashierSession.SessionStatus.BALANCED
        else:
            session.status = CashierSession.SessionStatus.DISCREPANCY
            
        try:
            session.save()
        except ValidationError as e:
            return None, f"Invalid value: {', '.join(e.messages)}"

        FinancialAuditLog.objects.create(
            school=school,
            user=user,
            action="Cashier Session Closed",
            previous_values={
                "status": CashierSession.SessionStatus.OPEN
            },
            new_values={
                "session_id": str(session.id),
                "session_number": session.session_number,
                "expected_cash": str(expected_cash),
                "actual_cash": str(actual_cash),
                "cash_variance": str(cash_variance),
                "status": session.status
            }
        )
        
        logger.info(f"[CashierService] Session {session.session_number} closed by {user.get_full_name()}. Variance: {cash_variance}.")
        return session, None

    @staticmethod
    @transaction.atomic
    def review_session(school, session_id, reviewer, resolution_notes):
        """
        Supervisor reviews a session with a discrepancy and marks it as resolved.
        """
        try:
            session = CashierSession.unfiltered_objects.select_for_update().get(
                school=school, id=session_id, status=CashierSession.SessionStatus.DISCREPANCY
            )
        except CashierSession.DoesNotExist:
            return None, "Session not found or not in discrepancy state."
            
        session.status = CashierSession.SessionStatus.REVIEWED
        session.reviewed_by = reviewer
        session.review_notes = resolution_notes
        session.save(update_fields=['status', 'reviewed_by', 'review_notes'])

        FinancialAuditLog.objects.create(
            school=school,
            user=reviewer,
            action="Cashier Session Reviewed",
            previous_values={
                "status": CashierSession.SessionStatus.DISCREPANCY
            },
            new_values={
                "session_id": str(session.id),
                "session_number": session.session_number,
                "status": session.status,
                "review_notes": resolution_notes
            }
        )

        return session, None
