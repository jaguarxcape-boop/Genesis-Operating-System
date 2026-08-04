from django.db import models
from decimal import Decimal
from finance.base_models import FinanceAuditableModel


class Campus(FinanceAuditableModel):
    """
    Represents a physical campus or branch of the institution.
    Basic schools operate with a single default campus.
    Multi-campus institutions (SHS, Universities) can add multiple.
    """
    name = models.CharField(max_length=200)
    code = models.CharField(max_length=20)
    location = models.TextField(blank=True, null=True)
    is_headquarters = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        permissions = [
            ("view_multi_campus_finance", "Can view multi-campus finance"),
            ("manage_multi_campus", "Can manage multi-campus settings"),
        ]
        verbose_name_plural = "Campuses"

    def __str__(self):
        return f"{self.code} — {self.name}"


class CampusLedger(FinanceAuditableModel):
    """
    Campus-level account balances for consolidated reporting.
    One record per campus × account × period.
    """
    campus = models.ForeignKey(Campus, on_delete=models.PROTECT, related_name='ledger_entries')
    account = models.ForeignKey('finance.Account', on_delete=models.PROTECT, related_name='campus_ledgers')
    period = models.ForeignKey(
        'finance.AccountingPeriod', on_delete=models.PROTECT, related_name='campus_ledgers',
        null=True, blank=True
    )
    debit_total = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    credit_total = models.DecimalField(max_digits=15, decimal_places=2, default=0)

    @property
    def balance(self):
        return self.debit_total - self.credit_total

    class Meta:
        unique_together = ('campus', 'account', 'period')

    def __str__(self):
        return f"{self.campus.code} — {self.account.account_code}"
