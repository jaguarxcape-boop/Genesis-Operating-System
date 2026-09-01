from django.db import models
from decimal import Decimal
from cryptography.fernet import Fernet
import json
import base64
import os
from django.conf import settings
from finance.base_models import FinanceTenantAwareModel, FinanceAuditableModel, FinanceImmutableModel
from finance.billing_models import StudentCharge
from accounts.models import User


def get_fernet_key():
    """
    Returns the Fernet encryption key used to protect gateway credentials.

    Priority:
      1. PAYSTACK_ENCRYPTION_KEY environment variable (recommended for production).
      2. Django SECRET_KEY fallback (legacy / development only).

    In production, always set PAYSTACK_ENCRYPTION_KEY to a 32-byte secret
    stored outside the codebase and database.
    """
    env_key = os.environ.get("PAYSTACK_ENCRYPTION_KEY", "").strip()
    if env_key:
        key = env_key.encode("utf-8")
    else:
        # Legacy fallback — not recommended for production.
        key = settings.SECRET_KEY[:32].encode("utf-8")
    return base64.urlsafe_b64encode(key.ljust(32, b"0"))

class PaymentGateway(FinanceAuditableModel):
    """
    Tenant configuration for payment providers (Genesis Managed, Paystack, Hubtel).
    """
    class Provider(models.TextChoices):
        GENESIS_MANAGED = 'GENESIS_MANAGED', 'Genesis Managed Payments'
        PAYSTACK = 'PAYSTACK', 'Paystack'
        HUBTEL = 'HUBTEL', 'Hubtel'

    provider = models.CharField(max_length=50, choices=Provider.choices)
    is_active = models.BooleanField(default=False)
    is_default = models.BooleanField(default=False)
    
    # Store encrypted credentials
    _encrypted_config = models.TextField(blank=True, help_text="Encrypted JSON containing public/secret keys.")

    class Meta:
        db_table = 'finance_payment_gateway'
        unique_together = ('school', 'provider')

    def __str__(self):
        return f"{self.school.name} - {self.get_provider_display()}"

    def set_config(self, config_dict):
        f = Fernet(get_fernet_key())
        json_data = json.dumps(config_dict).encode('utf-8')
        self._encrypted_config = f.encrypt(json_data).decode('utf-8')

    def get_config(self):
        if not self._encrypted_config:
            return {}
        try:
            f = Fernet(get_fernet_key())
            decrypted = f.decrypt(self._encrypted_config.encode('utf-8'))
            return json.loads(decrypted.decode('utf-8'))
        except Exception:
            return {}

class PricingPolicy(FinanceAuditableModel):
    """
    Configurable transaction fee and revenue share percentages per provider.
    """
    provider = models.CharField(max_length=50, choices=PaymentGateway.Provider.choices)
    transaction_fee_percentage = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0.00'), help_text="Percentage fee charged on transactions")
    fixed_fee = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'), help_text="Fixed fee charged on transactions")
    genesis_revenue_share_percentage = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0.00'), help_text="Genesis share of the fee")

    class Meta:
        db_table = 'finance_pricing_policy'
        unique_together = ('school', 'provider')

    def __str__(self):
        return f"{self.school.name} - {self.get_provider_display()} Policy"


class PaymentTransaction(FinanceImmutableModel):
    """
    Represents a specific gateway transaction attempt.
    """
    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        SUCCESSFUL = 'SUCCESSFUL', 'Successful'
        FAILED = 'FAILED', 'Failed'
        CANCELLED = 'CANCELLED', 'Cancelled'
        EXPIRED = 'EXPIRED', 'Expired'

    gateway = models.ForeignKey(PaymentGateway, on_delete=models.PROTECT, related_name="transactions")
    reference = models.CharField(max_length=100, unique=True, db_index=True)
    gateway_transaction_id = models.CharField(max_length=150, blank=True, db_index=True)
    
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3, default='GHS')
    
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    
    # Target entities being paid for
    charges = models.ManyToManyField(StudentCharge, related_name='gateway_transactions')
    paid_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, help_text="User who initiated payment")
    
    metadata = models.JSONField(default=dict, blank=True)
    
    class Meta:
        db_table = 'finance_payment_transaction'

    def __str__(self):
        return f"{self.reference} - {self.status}"


class Settlement(FinanceAuditableModel):
    """
    Tracks grouped payouts or settlements for managed platforms.
    """
    provider = models.CharField(max_length=50, choices=PaymentGateway.Provider.choices)
    settlement_reference = models.CharField(max_length=150, unique=True)
    amount = models.DecimalField(max_digits=15, decimal_places=2)
    settlement_date = models.DateField()
    
    status = models.CharField(max_length=50, default='COMPLETED')
    
    class Meta:
        db_table = 'finance_settlement'

    def __str__(self):
        return f"{self.settlement_reference} - {self.amount}"


class WebhookLog(FinanceImmutableModel):
    """
    Idempotency tracking and audit log for incoming webhooks.
    """
    provider = models.CharField(max_length=50, choices=PaymentGateway.Provider.choices)
    event_id = models.CharField(max_length=255, db_index=True) # Gateway specific event ID for idempotency
    event_type = models.CharField(max_length=100)
    payload = models.JSONField()
    processed_successfully = models.BooleanField(default=False)
    error_message = models.TextField(blank=True)

    class Meta:
        db_table = 'finance_webhook_log'
        unique_together = ('school', 'provider', 'event_id')

    def __str__(self):
        return f"{self.provider} - {self.event_type} - {self.event_id}"
