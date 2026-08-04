from django.db import models
from django.core.validators import MinValueValidator
from finance.base_models import FinanceAuditableModel
from finance.procurement_models import Vendor, PurchaseOrder, GoodsReceipt
from accounts.models import User

class SupplierInvoice(FinanceAuditableModel):
    class InvoiceStatus(models.TextChoices):
        DRAFT = 'DRAFT', 'Draft'
        PENDING_APPROVAL = 'PENDING_APPROVAL', 'Pending Approval'
        APPROVED = 'APPROVED', 'Approved (Unpaid)'
        PARTIALLY_PAID = 'PARTIALLY_PAID', 'Partially Paid'
        PAID = 'PAID', 'Paid'
        CANCELLED = 'CANCELLED', 'Cancelled'

    vendor = models.ForeignKey(Vendor, on_delete=models.PROTECT, related_name='invoices')
    purchase_order = models.ForeignKey(PurchaseOrder, on_delete=models.SET_NULL, null=True, blank=True, related_name='invoices')
    goods_receipt = models.ForeignKey(GoodsReceipt, on_delete=models.SET_NULL, null=True, blank=True, related_name='invoices')
    
    invoice_number = models.CharField(max_length=100) # The supplier's invoice number
    invoice_date = models.DateField()
    due_date = models.DateField()
    
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    tax_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    amount_paid = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    
    status = models.CharField(max_length=20, choices=InvoiceStatus.choices, default=InvoiceStatus.DRAFT)
    notes = models.TextField(blank=True, null=True)

    class Meta:
        permissions = [
            ("manage_supplier_invoices", "Can manage supplier invoices"),
        ]
        unique_together = ('vendor', 'invoice_number') # Prevent duplicate invoices from same vendor

    @property
    def balance_due(self):
        return self.total_amount - self.amount_paid

    def __str__(self):
        return f"INV-{self.invoice_number} ({self.vendor.name})"

class AccountsPayable(FinanceAuditableModel):
    # This acts as the vendor's ledger balance
    vendor = models.OneToOneField(Vendor, on_delete=models.PROTECT, related_name='ap_account')
    total_invoiced = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    total_paid = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    
    class Meta:
        permissions = [
            ("manage_accounts_payable", "Can manage accounts payable"),
        ]

    @property
    def current_balance(self):
        return self.total_invoiced - self.total_paid

    def __str__(self):
        return f"AP - {self.vendor.name}"

class SupplierPayment(FinanceAuditableModel):
    class PaymentMethod(models.TextChoices):
        CASH = 'CASH', 'Cash'
        BANK_TRANSFER = 'BANK_TRANSFER', 'Bank Transfer'
        MOBILE_MONEY = 'MOBILE_MONEY', 'Mobile Money'
        CHEQUE = 'CHEQUE', 'Cheque'

    class PaymentStatus(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        APPROVED = 'APPROVED', 'Approved'
        RECONCILED = 'RECONCILED', 'Reconciled'
        CANCELLED = 'CANCELLED', 'Cancelled'

    vendor = models.ForeignKey(Vendor, on_delete=models.PROTECT, related_name='payments')
    invoices = models.ManyToManyField(SupplierInvoice, related_name='payments_applied')
    
    payment_date = models.DateField(auto_now_add=True)
    amount = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(0.01)])
    payment_method = models.CharField(max_length=20, choices=PaymentMethod.choices)
    reference_number = models.CharField(max_length=100, blank=True, null=True)
    
    status = models.CharField(max_length=20, choices=PaymentStatus.choices, default=PaymentStatus.PENDING)
    notes = models.TextField(blank=True, null=True)

    class Meta:
        permissions = [
            ("process_supplier_payments", "Can process supplier payments"),
        ]

    def __str__(self):
        return f"PAY-{self.id} to {self.vendor.name} ({self.amount})"
