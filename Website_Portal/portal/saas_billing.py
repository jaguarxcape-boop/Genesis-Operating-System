import os
import hmac
import hashlib
import requests
import uuid
from decimal import Decimal
from datetime import datetime, timedelta
from django.conf import settings
from django.utils import timezone
from django.db import transaction

from accounts.models import School, SchoolSubscription, SubscriptionInvoice

class SaaS_BillingEngine:
    """
    Core Engine for Genesis OS Platform SaaS Billing.
    Handles calculation, invoicing, and Paystack integration.
    """
    
    PAYSTACK_BASE_URL = "https://api.paystack.co"

    @classmethod
    def get_secret_key(cls):
        """
        Read the Paystack secret key at call time (never at import time).

        Reading it at class-definition time froze whatever value existed when the
        module was first imported, which silently produced an empty signing key
        when settings were finalised later (e.g. after test overrides).
        """
        return getattr(settings, 'PAYSTACK_SECRET_KEY', '') or ''

    @classmethod
    def get_headers(cls):
        return {
            "Authorization": f"Bearer {cls.get_secret_key()}",
            "Content-Type": "application/json"
        }

    @classmethod
    def get_currency(cls):
        """
        Billing currency for the platform subscription.

        Mirrors the school-fee gateway, which is the platform-wide convention:
        `PAYSTACK_CURRENCY` in settings, defaulting to GHS.
        """
        return getattr(settings, 'PAYSTACK_CURRENCY', 'GHS') or 'GHS'

    @classmethod
    def get_cycle_delta(cls, billing_cycle):
        """Maps a `SchoolSubscription.BillingCycle` to its relativedelta length."""
        from dateutil.relativedelta import relativedelta

        cycle = (billing_cycle or SchoolSubscription.BillingCycle.TERM).upper()
        if cycle == SchoolSubscription.BillingCycle.MONTH:
            return relativedelta(months=1)
        if cycle == SchoolSubscription.BillingCycle.YEAR:
            return relativedelta(years=1)
        # Terms are the product's default cadence: a Ghanaian academic year has
        # three of them (Trimester 1 / 2 / 3), i.e. four months each.
        return relativedelta(months=4)

    @classmethod
    def calculate_active_students(cls, school):
        """
        Count the number of active, non-graduated students currently enrolled in the school.
        """
        from students.models import StudentEnrollment
        # Count unique students with a current enrollment that is not withdrawn/completed
        count = StudentEnrollment.objects.filter(
            school=school, 
            is_current=True,
            status__in=[
                StudentEnrollment.EnrollmentStatus.ACTIVE,
                StudentEnrollment.EnrollmentStatus.PROMOTED,
                StudentEnrollment.EnrollmentStatus.REPEATED
            ],
            student__is_active=True
        ).values('student_id').distinct().count()
        
        # If 0, check if we're between academic years. Fallback to any recent enrollment.
        if count == 0:
            count = StudentEnrollment.objects.filter(
                school=school,
                status__in=[
                    StudentEnrollment.EnrollmentStatus.ACTIVE,
                    StudentEnrollment.EnrollmentStatus.PROMOTED,
                    StudentEnrollment.EnrollmentStatus.REPEATED
                ],
                student__is_active=True
            ).values('student_id').distinct().count()
            
        # Absolute fallback for brand new schools
        if count == 0:
            from accounts.models import User
            count = User.objects.filter(school=school, role=User.Role.STUDENT, is_active=True, is_deleted=False).count()
            
        return count

    @classmethod
    def calculate_annual_bill(cls, school):
        """
        Calculates the bill for a school for the upcoming year.
        """
        try:
            subscription = school.subscription
        except SchoolSubscription.DoesNotExist:
            subscription = SchoolSubscription.objects.create(school=school)
        
        student_count = cls.calculate_active_students(school)
        price_per_student = subscription.price_per_student
        
        total_amount = Decimal(student_count) * price_per_student
        return total_amount, student_count

    @classmethod
    def generate_annual_invoice(cls, school):
        """
        Generates a SubscriptionInvoice exactly 1 month before the current subscription ends.
        """
        subscription = school.subscription
        total_amount, student_count = cls.calculate_annual_bill(school)
        
        reference = f"GEN-SUB-{school.id}-{uuid.uuid4().hex[:8].upper()}"
        
        invoice = SubscriptionInvoice.objects.create(
            subscription=subscription,
            amount_due=total_amount,
            student_count_at_billing=student_count,
            status=SubscriptionInvoice.Status.PENDING,
            paystack_reference=reference
        )
        return invoice

    @classmethod
    def initialize_payment(cls, invoice, email):
        """
        Calls Paystack API to initialize a checkout for the generated invoice.
        """
        url = f"{cls.PAYSTACK_BASE_URL}/transaction/initialize"
        
        # Paystack expects amount in pesewas/kobo (lowest denomination)
        # Use strict Decimal quantization to avoid precision loss
        amount_in_pesewas = int((invoice.amount_due * Decimal('100')).quantize(Decimal('1')))
        
        payload = {
            "email": email,
            "amount": amount_in_pesewas,
            "reference": invoice.paystack_reference,
            "callback_url": f"https://genesisengine.org/admin/billing/callback",
            "metadata": {
                "invoice_id": invoice.id,
                "school_id": invoice.subscription.school.id,
                "type": "SAAS_SUBSCRIPTION"
            }
        }
        
        # Bounded like the verification call below. Without a timeout this runs on
        # the request thread, so a stalled Paystack connection pins the gunicorn
        # worker until the arbiter aborts it mid-request and boots a replacement
        # beside it - which is what turns one slow third party into an outage.
        response = requests.post(url, json=payload, headers=cls.get_headers(), timeout=15)
        if response.status_code == 200:
            return response.json()
        else:
            # Handle error
            return {"status": False, "message": response.text}

    @classmethod
    @transaction.atomic
    def fulfill_paid_invoice(cls, invoice, amount_paid):
        """
        Marks an invoice as paid and extends the school subscription by 1 year.
        """
        if invoice.status == SubscriptionInvoice.Status.PAID:
            return {"status": "ignored", "reason": "Already paid"}
            
        # Strict Amount Validation
        if amount_paid >= invoice.amount_due:
            invoice.status = SubscriptionInvoice.Status.PAID
            invoice.paid_at = timezone.now()
            invoice.save()
            
            # Update subscription
            sub = invoice.subscription
            sub.status = SchoolSubscription.Status.ACTIVE
            
            from dateutil.relativedelta import relativedelta
            # Extend by exactly 1 calendar year from current end, or 1 year from now if expired
            if sub.current_period_end and sub.current_period_end > timezone.now():
                sub.current_period_end = sub.current_period_end + relativedelta(years=1)
            else:
                sub.current_period_end = timezone.now() + relativedelta(years=1)
            sub.save()
            
            # Void any older pending invoices for this school to prevent duplicate accidental payments
            SubscriptionInvoice.objects.filter(
                subscription=sub,
                status=SubscriptionInvoice.Status.PENDING
            ).exclude(id=invoice.id).update(status=SubscriptionInvoice.Status.VOID)
            
            return {"status": "success"}
        else:
            return {"status": "ignored", "reason": "Partial payment not accepted"}

    @classmethod
    def verify_transaction(cls, reference):
        """
        Queries Paystack to verify a transaction reference and fulfills the invoice if successful.
        """
        try:
            invoice = SubscriptionInvoice.objects.get(paystack_reference=reference)
        except SubscriptionInvoice.DoesNotExist:
            return {"status": False, "message": "Invoice not found"}
            
        if invoice.status == SubscriptionInvoice.Status.PAID:
            return {"status": True, "message": "Subscription already active"}
            
        url = f"{cls.PAYSTACK_BASE_URL}/transaction/verify/{reference}"
        try:
            response = requests.get(url, headers=cls.get_headers(), timeout=15)
            if response.status_code == 200:
                data = response.json()
                if data.get("status") and data.get("data", {}).get("status") == "success":
                    amount_paid = Decimal(data["data"]["amount"]) / Decimal(100)
                    fulfillment = cls.fulfill_paid_invoice(invoice, amount_paid)
                    if fulfillment.get("status") == "success" or fulfillment.get("reason") == "Already paid":
                        return {"status": True, "message": "Payment verified and subscription activated"}
                    return {"status": False, "message": fulfillment.get("reason", "Payment fulfillment failed")}
                else:
                    gateway_msg = data.get("data", {}).get("gateway_response") or data.get("message") or "Payment not successful"
                    return {"status": False, "message": gateway_msg}
            else:
                return {"status": False, "message": "Could not verify transaction with Paystack"}
        except Exception as e:
            return {"status": False, "message": str(e)}

    @classmethod
    @transaction.atomic
    def process_webhook(cls, payload, signature):
        """
        Verifies and processes a Paystack webhook.
        """
        # 1. Verify Signature
        secret_key = cls.get_secret_key()
        if not secret_key:
            # A missing key would make an empty HMAC key, which anyone could
            # forge. Refuse to process rather than fail open. (Mirrors
            # finance.gateway_engine, the platform-wide convention.)
            raise ValueError("Paystack secret key is not configured")

        payload_bytes = payload if isinstance(payload, bytes) else payload.encode('utf-8')
        expected_signature = hmac.new(
            secret_key.encode('utf-8'),
            payload_bytes,
            hashlib.sha512
        ).hexdigest()

        if not hmac.compare_digest(expected_signature, signature or ''):
            raise ValueError("Invalid Signature")

        # 2. Process Event
        import json
        data = json.loads(payload)
        event = data.get('event')
        
        if event == 'charge.success':
            reference = data['data']['reference']
            amount_paid = Decimal(data['data']['amount']) / Decimal(100) # Convert from pesewas
            
            try:
                invoice = SubscriptionInvoice.objects.get(paystack_reference=reference)
            except SubscriptionInvoice.DoesNotExist:
                return {"status": "ignored", "reason": "Invoice not found"}
                
            return cls.fulfill_paid_invoice(invoice, amount_paid)
                
        return {"status": "ignored", "reason": "Unhandled event type"}
