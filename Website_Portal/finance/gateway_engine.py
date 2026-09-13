import uuid
import hashlib
import hmac
from decimal import Decimal
from django.utils import timezone
from django.db import transaction, models
from django.core.exceptions import ValidationError
from django.conf import settings
from rest_framework.exceptions import PermissionDenied

from finance.gateway_models import PaymentGateway, PaymentTransaction, WebhookLog
from finance.payment_models import StudentPayment, PaymentAllocation
from finance.billing_models import StudentCharge
from finance.cashbook_models import CashbookEntry, CashbookEntrySource
from finance.numbering import FinanceNumberingService

class PaymentProvider:
    """
    Abstract interface for payment providers.
    """
    def __init__(self, gateway_config):
        self.config = gateway_config

    def initialize_payment(self, transaction_obj, callback_url):
        """
        Takes a PaymentTransaction and returns a dict with checkout_url or reference.
        """
        raise NotImplementedError

    def verify_payment(self, reference):
        """
        Verifies payment status directly with the provider.
        Returns (is_successful, amount, provider_transaction_id, metadata)
        """
        raise NotImplementedError

    def handle_webhook(self, payload, signature):
        """
        Validates webhook signature and returns (event_id, event_type, reference, status, amount).
        """
        raise NotImplementedError


class PaystackProvider(PaymentProvider):
    def initialize_payment(self, transaction_obj, callback_url):
        pk = self.config.get('public_key') or settings.PAYSTACK_PUBLIC_KEY
        amount_pesewas = int(transaction_obj.amount * 100)
        email = transaction_obj.paid_by.email if transaction_obj.paid_by and transaction_obj.paid_by.email else "finance@genesisos.com"
        return {
            "inline": True,
            "public_key": pk,
            "email": email,
            "amount": amount_pesewas,
            "reference": transaction_obj.reference
        }

    def verify_payment(self, reference):
        sk = self.config.get('secret_key', '')
        if not sk:
            sk = getattr(settings, 'PAYSTACK_SECRET_KEY', '')
        if not sk:
            return False, Decimal('0.00'), '', {}

        import requests
        try:
            res = requests.get(
                f"https://api.paystack.co/transaction/verify/{reference}",
                headers={"Authorization": f"Bearer {sk}"},
                timeout=10
            )
            if res.status_code == 200:
                data = res.json().get('data', {})
                status = data.get('status')
                amount = Decimal(data.get('amount', 0)) / 100
                provider_id = str(data.get('id', ''))
                if status == 'success':
                    return True, amount, f"PAYSTACK_{provider_id}", data
        except Exception as e:
            import logging
            logging.getLogger('finance').error(f"Paystack verification error for {reference}: {str(e)}")
            
        return False, Decimal('0.00'), '', {}

    def handle_webhook(self, payload, signature, raw_body: bytes = b''):
        # --- SECURITY: Verify Paystack HMAC-SHA512 signature ---
        # Paystack signs the raw request body with the school's secret key.
        # We must validate this before processing any payload data.
        sk = self.config.get('secret_key', '') if self.config else ''
        if not sk:
            # Fall back to the global settings key (Genesis Managed integration)
            sk = getattr(settings, 'PAYSTACK_SECRET_KEY', '')
        if not sk:
            raise ValidationError("Paystack secret key is not configured.")
        computed = hmac.new(
            sk.encode('utf-8'), raw_body, hashlib.sha512
        ).hexdigest()
        if not hmac.compare_digest(computed, signature or ''):
            raise ValidationError("Invalid Paystack webhook signature. Request rejected.")
        # --- END SIGNATURE VALIDATION ---

        event = payload.get('event', '')
        data = payload.get('data', {})
        reference = data.get('reference', '')
        amount = Decimal(data.get('amount', 0)) / 100  # Paystack amounts are in pesewas/kobo
        status = data.get('status', '')

        # event_id: paystack doesn't always send a top-level ID,
        # so we use reference + status as a stable composite key
        event_id = f"{reference}_{status}"

        return event_id, event, reference, status, amount


class HubtelProvider(PaymentProvider):
    def initialize_payment(self, transaction_obj, callback_url):
        # Similar simulation
        return {
            "checkout_url": f"https://pay.hubtel.com/{transaction_obj.reference}",
            "reference": transaction_obj.reference
        }

    def verify_payment(self, reference):
        return True, Decimal('0.00'), f"HUBTEL_{uuid.uuid4().hex[:8]}", {}

    def handle_webhook(self, payload, signature, raw_body: bytes = b''):
        # TODO: Implement Hubtel HMAC signature validation before go-live.
        # Until then, reject all Hubtel webhook calls defensively.
        raise ValidationError(
            "Hubtel webhook signature validation is not yet implemented. "
            "Configure validation before enabling Hubtel webhooks in production."
        )


class GenesisManagedProvider(PaymentProvider):
    """
    Managed provider where Genesis acts as the master merchant.
    """
    def initialize_payment(self, transaction_obj, callback_url):
        amount_pesewas = int(transaction_obj.amount * 100)
        email = transaction_obj.paid_by.email if transaction_obj.paid_by and transaction_obj.paid_by.email else "finance@genesisos.com"
        return {
            "inline": True,
            "public_key": settings.PAYSTACK_PUBLIC_KEY,
            "email": email,
            "amount": amount_pesewas,
            "reference": transaction_obj.reference
        }

    def verify_payment(self, reference):
        return True, Decimal('0.00'), f"GENESIS_{uuid.uuid4().hex[:8]}", {}

    def handle_webhook(self, payload, signature, raw_body: bytes = b''):
        # Genesis Managed webhooks are validated via Paystack HMAC (same infrastructure)
        sk = getattr(settings, 'PAYSTACK_SECRET_KEY', '')
        if not sk:
            raise ValidationError("Genesis Managed secret key is not configured.")
        computed = hmac.new(
            sk.encode('utf-8'), raw_body, hashlib.sha512
        ).hexdigest()
        if not hmac.compare_digest(computed, signature or ''):
            raise ValidationError("Invalid Genesis Managed webhook signature. Request rejected.")

        reference = payload.get('reference', '')
        status = payload.get('status', '')
        amount = Decimal(payload.get('amount', 0))
        event_id = payload.get('event_id', uuid.uuid4().hex)
        return event_id, 'payment.updated', reference, status, amount


class GatewayRouter:
    @staticmethod
    def get_provider(gateway_instance):
        provider_type = gateway_instance.provider
        config = gateway_instance.get_config()
        
        if provider_type == PaymentGateway.Provider.PAYSTACK:
            return PaystackProvider(config)
        elif provider_type == PaymentGateway.Provider.HUBTEL:
            return HubtelProvider(config)
        elif provider_type == PaymentGateway.Provider.GENESIS_MANAGED:
            return GenesisManagedProvider(config)
        else:
            raise ValueError("Unsupported payment provider")

    @staticmethod
    def get_active_gateway(school):
        # Genesis Managed is default if no specific BYOG is active and default.
        gateway = PaymentGateway.objects.filter(school=school, is_active=True, is_default=True).first()
        if not gateway:
            # Fallback to any active gateway before Genesis Managed
            gateway = PaymentGateway.objects.filter(school=school, is_active=True).exclude(provider=PaymentGateway.Provider.GENESIS_MANAGED).first()
        if not gateway:
            # Fallback to Genesis Managed if it exists and is active
            gateway = PaymentGateway.objects.filter(school=school, provider=PaymentGateway.Provider.GENESIS_MANAGED, is_active=True).first()
            
        if not gateway:
            raise ValidationError("No active payment gateway configured for this school.")
        return gateway


class PaymentPlatformService:
    """
    Core service orchestrating initialization, verification, and ledger posting.
    """
    
    @classmethod
    @transaction.atomic
    def initialize_online_payment(cls, school, user, charge_ids, amount=None):
        """
        Initialises an online payment session.

        Security guarantees:
        - Charge ownership is verified against the calling user's student profile
          (students cannot pay another student's charges).
        - The payable amount is computed server-side; the client-supplied 'amount'
          is treated as an *optional partial amount* that is validated against
          the server-computed total — it is never blindly trusted.
        """
        gateway = GatewayRouter.get_active_gateway(school)
        provider = GatewayRouter.get_provider(gateway)

        # --- SECURITY: Ownership & Authorization check ---
        # 1. Fetch charges strictly within the user's school and payable statuses
        charges = StudentCharge.objects.filter(
            school=school,
            id__in=charge_ids,
            status__in=[
                StudentCharge.ChargeStatus.PENDING,
                StudentCharge.ChargeStatus.PARTIALLY_PAID,
            ],
        ).select_related('student_profile__student', 'student_profile__student__user').select_for_update()

        if not charges.exists():
            raise ValidationError(
                "No valid unpaid charges found for the specified IDs. "
                "The charges may not exist, belong to another school, or may already be paid."
            )

        if charges.count() != len(set(charge_ids)):
            raise ValidationError(
                "One or more requested charges are invalid, not found, or already paid."
            )

        # 2. Strict caller authorization & ownership enforcement
        user_role = getattr(user, 'role', None)
        is_staff_admin = (user_role == 'ADMIN' or user.has_perm('finance.manage_collections'))

        if is_staff_admin:
            # Authorized to initialize payment on behalf of students in this school
            pass
        elif user_role == 'STUDENT' or hasattr(user, 'student_profile'):
            student_profile = getattr(user, 'student_profile', None)
            if not student_profile:
                raise PermissionDenied("No student profile linked to your account.")
            
            for charge in charges:
                if not charge.student_profile or charge.student_profile.student_id != student_profile.id:
                    raise PermissionDenied("You are only authorized to initialize payments for your own charges.")
        elif user_role == 'PARENT':
            parent_email = (getattr(user, 'email', '') or '').strip().lower()
            if not parent_email:
                raise PermissionDenied("Parent account does not have a valid email configured.")

            for charge in charges:
                ward = getattr(charge.student_profile, 'student', None) if charge.student_profile else None
                ward_guardian_email = (getattr(ward, 'guardian_email', '') or '').strip().lower() if ward else ''
                if not ward_guardian_email or ward_guardian_email != parent_email:
                    raise PermissionDenied("You can only initialize payments for charges belonging to your linked ward(s).")
        else:
            raise PermissionDenied("You do not have permission to initialize online payments for student charges.")

        # --- SECURITY: Server-side amount computation ---
        total_due = sum(c.outstanding_balance for c in charges)
        if total_due <= Decimal('0.00'):
            raise ValidationError("All selected charges are already paid in full.")

        if amount is not None:
            try:
                requested_amount = Decimal(str(amount))
            except Exception:
                raise ValidationError("Invalid payment amount.")
            if requested_amount <= Decimal('0.00'):
                raise ValidationError("Payment amount must be greater than zero.")
            if requested_amount > total_due:
                raise ValidationError(
                    f"Payment amount ({requested_amount}) exceeds the total "
                    f"outstanding balance ({total_due}) for the selected charges."
                )
            # Partial payment — use the requested amount (already validated)
            verified_amount = requested_amount
        else:
            # No amount specified — charge the full outstanding total
            verified_amount = total_due

        # Create Transaction using the SERVER-VERIFIED amount
        reference = f"TX-{uuid.uuid4().hex[:12].upper()}"
        tx = PaymentTransaction.objects.create(
            school=school,
            gateway=gateway,
            reference=reference,
            amount=verified_amount,
            paid_by=user,
            status=PaymentTransaction.Status.PENDING
        )
        tx.charges.set(charges)

        # Delegate to provider
        frontend_base = getattr(settings, 'FRONTEND_BASE_URL', 'http://localhost:5173')
        callback_url = f"{frontend_base}/student/finance/callback/{reference}"
        init_response = provider.initialize_payment(tx, callback_url)

        return init_response

    @classmethod
    @transaction.atomic
    def verify_and_process(cls, tx_reference, school=None, user=None):
        """
        Manually verifies the transaction. If successful, processes it.

        Security parameters:
        - school: when provided, the transaction must belong to this school
          (prevents cross-tenant verification)
        - user: when provided, the transaction must have been initiated by this
          user (prevents one student verifying another student's transaction)
        """
        try:
            qs = PaymentTransaction.objects
            if school is not None:
                qs = qs.filter(school=school)
            if user is not None:
                qs = qs.filter(paid_by=user)
            tx = qs.select_for_update().get(reference=tx_reference)
        except PaymentTransaction.DoesNotExist:
            raise ValidationError("Transaction not found.")

        if tx.status == PaymentTransaction.Status.SUCCESSFUL:
            return tx  # Already processed — idempotent return

        provider = GatewayRouter.get_provider(tx.gateway)
        is_success, amount_verified, provider_id, metadata = provider.verify_payment(tx.reference)

        if is_success:
            tx.status = PaymentTransaction.Status.SUCCESSFUL
            tx.gateway_transaction_id = provider_id
            tx.metadata = metadata
            tx.save()
            cls._record_successful_payment(tx)
        else:
            tx.status = PaymentTransaction.Status.FAILED
            tx.save()

        return tx

    @classmethod
    def process_webhook(cls, school, provider_code, payload, signature, raw_body: bytes = b''):
        """
        Webhook entry point.

        raw_body must be the undecoded request body bytes so that HMAC-SHA512
        signature validation can be performed before any payload data is trusted.
        """
        gateway = PaymentGateway.objects.filter(school=school, provider=provider_code, is_active=True).first()
        if not gateway:
            raise ValidationError("Gateway not found or inactive.")

        provider = GatewayRouter.get_provider(gateway)
        # Signature validation happens inside handle_webhook; ValidationError is raised on failure
        event_id, event_type, reference, status, amount = provider.handle_webhook(
            payload, signature, raw_body
        )
        
        # Idempotency check
        if WebhookLog.objects.filter(school=school, provider=provider_code, event_id=event_id, processed_successfully=True).exists():
            return "Already processed"
            
        log = WebhookLog.objects.create(
            school=school,
            provider=provider_code,
            event_id=event_id,
            event_type=event_type,
            payload=payload
        )
        
        try:
            with transaction.atomic():
                tx = PaymentTransaction.objects.select_for_update().get(school=school, reference=reference)
                
                # Check status mappings
                is_success = False
                if provider_code == PaymentGateway.Provider.PAYSTACK and status == 'success':
                    is_success = True
                elif provider_code == PaymentGateway.Provider.HUBTEL and status == 'Success':
                    is_success = True
                elif provider_code == PaymentGateway.Provider.GENESIS_MANAGED and status == 'successful':
                    is_success = True
                    
                if is_success and tx.status != PaymentTransaction.Status.SUCCESSFUL:
                    tx.status = PaymentTransaction.Status.SUCCESSFUL
                    tx.save()
                    cls._record_successful_payment(tx)
                elif not is_success and tx.status == PaymentTransaction.Status.PENDING:
                    tx.status = PaymentTransaction.Status.FAILED
                    tx.save()
                    
                log.processed_successfully = True
                log.save()
                
        except Exception as e:
            log.error_message = str(e)
            log.save()
            raise
            
        return "Processed"


    @classmethod
    def _record_successful_payment(cls, tx):
        """
        Creates a StudentPayment, allocates it to charges, and triggers the Posting Rules engine.
        """
        # Create StudentPayment
        charges = tx.charges.all()
        if not charges:
            return # Should not happen
            
        profile = charges.first().student_profile
        from finance.numbering import DocumentType
        receipt_no = FinanceNumberingService.generate_number(tx.school, DocumentType.RECEIPT)
        
        payment = StudentPayment.objects.create(
            school=tx.school,
            student_profile=profile,
            receipt_number=receipt_no,
            payment_reference=tx.reference,
            amount=tx.amount,
            payment_method=StudentPayment.PaymentMethod.ONLINE,
            collected_by=tx.paid_by,
            status=StudentPayment.PaymentStatus.COMPLETED,
            notes=f"Online payment via {tx.gateway.get_provider_display() if tx.gateway else 'Genesis Managed Payments'}"
        )
        
        # Simple allocation logic: pay oldest charges first
        remaining_amount = tx.amount
        allocations = []
        total_allocated = 0
        
        for charge in charges.order_by('due_date', 'created_at'):
            if remaining_amount <= 0:
                break
                
            charge_balance = charge.amount - charge.paid_amount - charge.adjusted_amount
            if charge_balance <= 0:
                continue
                
            allocation_amount = min(charge_balance, remaining_amount)
            allocations.append(PaymentAllocation(
                school=tx.school,
                payment=payment,
                charge=charge,
                amount_allocated=allocation_amount
            ))
            remaining_amount -= allocation_amount
            total_allocated += allocation_amount
            
            # Update charge
            charge.paid_amount += allocation_amount
            charge.save(update_fields=["paid_amount"])
            charge.update_status()
            
        if allocations:
            PaymentAllocation.objects.bulk_create(allocations)
            
        # Update profile balances for the online payment
        total_due = StudentCharge.objects.filter(
            student_profile=profile,
            status__in=[
                StudentCharge.ChargeStatus.PENDING,
                StudentCharge.ChargeStatus.PARTIALLY_PAID
            ]
        ).aggregate(
            total=models.Sum('amount') - models.Sum('paid_amount') - models.Sum('adjusted_amount')
        )['total'] or 0
        
        profile.outstanding_balance = Decimal(str(total_due)).quantize(Decimal('0.01'))
            
        unallocated = tx.amount - total_allocated
        if unallocated > 0:
            profile.credit_balance += unallocated
            
        profile.save(update_fields=["outstanding_balance", "credit_balance"])
            
        # Generate Cashbook Entry
        try:
            with transaction.atomic():
                from finance.bank_models import BankAccount
                bank_account = BankAccount.objects.filter(school=tx.school, is_default_collection=True).first()
                if not bank_account:
                    bank_account = BankAccount.objects.filter(school=tx.school, status=BankAccount.Status.ACTIVE).first()
                
                if bank_account:
                    bank_account.current_balance += payment.amount
                    bank_account.save(update_fields=['current_balance'])
                    
                    CashbookEntry.objects.create(
                        school=tx.school,
                        date=timezone.now().date(),
                        reference=payment.receipt_number,
                        description=f"Online payment via {tx.gateway.provider if tx.gateway else 'GENESIS_MANAGED'}",
                        money_in=payment.amount,
                        money_out=Decimal('0.00'),
                        running_balance=bank_account.current_balance,
                        source=CashbookEntrySource.PAYMENT,
                        bank_account=bank_account,
                        user=tx.paid_by
                    )
        except Exception as e:
            import logging
            logger = logging.getLogger("finance")
            logger.warning(f"CashbookEntry failed for payment {payment.receipt_number}: {e}. Payment was still recorded successfully.")

        # Attempt to dispatch email receipt
        try:
            from portal.utils.emails import send_payment_receipt_email
            # Run this synchronously for now, or could be offloaded to Celery if available.
            # profile here is a StudentFinancialProfile, but emails.py expects StudentProfile
            send_payment_receipt_email(payment, profile.student)
        except Exception as e:
            import logging
            logger = logging.getLogger("finance")
            logger.error(f"Failed to dispatch email receipt for payment {payment.receipt_number}: {e}")
