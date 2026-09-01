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

        # Feature-flag enforcement (S3): the school administrator controls whether
        # cashier sessions are enabled at all. Opening a session is the single gate
        # for the whole module, so we enforce it here.
        from finance.settings_model import FinanceSettings
        settings = FinanceSettings.get_for_school(school)
        if not settings.enable_cashier_sessions:
            return None, "Cashier sessions are not enabled for this school. Contact your administrator."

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
        except IntegrityError as e:
            # Distinguish the two DB-level failure modes so we don't mislead users:
            #  1. Concurrent double-open for the same cashier (unique_open_session_per_cashier)
            #  2. A session_number collision within this school (unique_session_number_per_school)
            from django.db import DatabaseError
            constraint = getattr(e, '__cause__', None)
            cname = getattr(constraint, 'constraint', None) or getattr(constraint, 'name', '')
            if cname == 'unique_session_number_per_school':
                logger.warning(f"[CashierService] Session number collision for school {school.id}: {session_number}")
                return None, "Session number conflict. Please retry opening the session."
            # Default: concurrent open attempt (same cashier already has an OPEN session)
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
        total_cash = (payments.filter(payment_method=StudentPayment.PaymentMethod.CASH).aggregate(total=Sum('amount'))['total'] or Decimal('0.00')).quantize(Decimal('0.01'))
        
        # Mobile Money
        total_momo = (payments.filter(payment_method=StudentPayment.PaymentMethod.MOBILE_MONEY).aggregate(total=Sum('amount'))['total'] or Decimal('0.00')).quantize(Decimal('0.01'))
        
        # Bank (includes Bank Draft, a valid bank instrument a cashier collects)
        total_bank = (payments.filter(payment_method__in=[
            StudentPayment.PaymentMethod.BANK_TRANSFER,
            StudentPayment.PaymentMethod.BANK_DRAFT,
            StudentPayment.PaymentMethod.CHEQUE,
        ]).aggregate(total=Sum('amount'))['total'] or Decimal('0.00')).quantize(Decimal('0.01'))

        # Online gateway payments (display-only attribution bucket). These never
        # touch the physical till and therefore must NOT be part of expected_cash
        # or cash_variance. We surface them so the buckets sum to total_collected
        # and no recorded payment is invisible from the summary.
        total_online = (payments.filter(payment_method=StudentPayment.PaymentMethod.ONLINE).aggregate(total=Sum('amount'))['total'] or Decimal('0.00')).quantize(Decimal('0.01'))

        # Transactions stats
        total_transactions = payments.count()
        total_collected = (payments.aggregate(total=Sum('amount'))['total'] or Decimal('0.00')).quantize(Decimal('0.01'))

        expected_cash = (session.opening_float + total_cash).quantize(Decimal('0.01'))

        return {
            "session_number": session.session_number,
            "status": session.status,
            "opening_float": session.opening_float,
            "total_cash_collected": total_cash,
            "total_momo_collected": total_momo,
            "total_bank_collected": total_bank,
            "total_online_collected": total_online,
            "total_collected": total_collected,
            "expected_cash": expected_cash,
            "total_transactions": total_transactions,
            # Per-mode flat fields (for consumers that don't read reconciled_modes JSON)
            "actual_cash": session.actual_cash,
            "cash_variance": session.cash_variance,
            "actual_momo": session.actual_momo,
            "momo_variance": session.momo_variance,
            "actual_bank": session.actual_bank,
            "bank_variance": session.bank_variance,
            # Canonical reconciliation snapshot (populated on close, null for open sessions)
            "reconciled_modes": session.reconciled_modes,
            "opened_at": session.opened_at,
            "closed_at": session.closed_at
        }, None

    @staticmethod
    @transaction.atomic
    def close_session(school, session_id, user, actual_cash, actual_momo=None, actual_bank=None, notes=""):
        """
        Closes a session, calculates variance across all collection modes
        (cash, mobile money, bank), and sets status to BALANCED or DISCREPANCY.

        A session is BALANCED only when ALL three modes reconcile (variance == 0
        for cash, momo, and bank). Any mode showing a variance marks the
        session DISCREPANCY, even if cash itself is balanced.
        """
        actual_cash = Decimal(str(actual_cash))
        actual_momo = Decimal(str(actual_momo)) if actual_momo is not None else Decimal('0.00')
        actual_bank = Decimal(str(actual_bank)) if actual_bank is not None else Decimal('0.00')
        
        try:
            session = CashierSession.unfiltered_objects.select_for_update().get(
                school=school, id=session_id, status=CashierSession.SessionStatus.OPEN
            )
        except CashierSession.DoesNotExist:
            return None, "Session not found or already closed."

        if (session.cashier != user
                and not user.has_perm(f"finance.{FinancePermissions.MANAGE_COLLECTIONS}")
                and not user.has_perm(f"finance.{FinancePermissions.CLOSE_CASH_SESSION}")):
            return None, "You do not have permission to close this session."

        # Calculate expected cash
        summary, _ = CashierService.get_session_summary(school, session.id)
        
        expected_cash = summary["expected_cash"]
        cash_variance = actual_cash - expected_cash

        # MoMo and Bank: reconciled against the snapshot totals taken at open time.
        # (These are physical counts the cashier confirms, NOT till floats.)
        expected_momo = summary["total_momo_collected"]
        momo_variance = actual_momo - expected_momo

        expected_bank = summary["total_bank_collected"]
        bank_variance = actual_bank - expected_bank

        session.expected_cash = expected_cash
        session.actual_cash = actual_cash
        session.cash_variance = cash_variance
        session.actual_momo = actual_momo
        session.momo_variance = momo_variance
        session.actual_bank = actual_bank
        session.bank_variance = bank_variance
        session.total_mobile_money = summary["total_momo_collected"]
        session.total_bank = summary["total_bank_collected"]

        session.closed_at = timezone.now()
        session.closed_by = user
        session.notes = notes

        # BALANCED requires every collection mode to reconcile within tolerance.
        # Any single mode out of balance marks the whole session DISCREPANCY
        # so supervisors must review and resolve it.
        from finance.settings_model import FinanceSettings
        finance_settings = FinanceSettings.get_for_school(school)
        momo_tol = finance_settings.momo_variance_tolerance or Decimal('0.00')
        bank_tol = finance_settings.bank_variance_tolerance or Decimal('0.00')

        cash_is_balanced = cash_variance == Decimal('0.00')
        momo_is_balanced = abs(momo_variance) <= momo_tol
        bank_is_balanced = abs(bank_variance) <= bank_tol

        if cash_is_balanced and momo_is_balanced and bank_is_balanced:
            session.status = CashierSession.SessionStatus.BALANCED
        else:
            session.status = CashierSession.SessionStatus.DISCREPANCY

        # Build the per-mode reconciliation snapshot (canonical close-time truth).
        from finance.reconciliation import (
            build_mode_reconciliation,
            ReconciliationSnapshot,
        )
        snapshot = ReconciliationSnapshot(
            cash=build_mode_reconciliation(
                expected=expected_cash,
                actual=actual_cash,
                tolerance=Decimal("0.00"),       # cash is always exact
            ),
            momo=build_mode_reconciliation(
                expected=expected_momo,
                actual=actual_momo,
                tolerance=momo_tol,
            ),
            bank=build_mode_reconciliation(
                expected=expected_bank,
                actual=actual_bank,
                tolerance=bank_tol,
            ),
            online={
                "total": str(summary.get("total_online_collected", Decimal("0.00")).quantize(Decimal("0.01"))),
                "balanced": True,                # online is display-only — never affects status
            },
        )
        session.reconciled_modes = snapshot.to_dict()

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
                "actual_momo": str(actual_momo),
                "momo_variance": str(momo_variance),
                "actual_bank": str(actual_bank),
                "bank_variance": str(bank_variance),
                "status": session.status
            }
        )

        logger.info(f"[CashierService] Session {session.session_number} closed by {user.get_full_name()}. "
                    f"Cash variance: {cash_variance}, MoMo variance: {momo_variance}, Bank variance: {bank_variance}.")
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
