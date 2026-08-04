from django.db import models
from django.core.validators import MinValueValidator
from finance.base_models import FinanceAuditableModel
from accounts.models import User

class VendorCategory(FinanceAuditableModel):
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True, null=True)

    def __str__(self):
        return self.name

class Vendor(FinanceAuditableModel):
    class VendorStatus(models.TextChoices):
        ACTIVE = 'ACTIVE', 'Active'
        INACTIVE = 'INACTIVE', 'Inactive'
        BLACKLISTED = 'BLACKLISTED', 'Blacklisted'

    category = models.ForeignKey(VendorCategory, on_delete=models.SET_NULL, null=True, related_name='vendors')
    name = models.CharField(max_length=200)
    contact_person = models.CharField(max_length=100, blank=True, null=True)
    email = models.EmailField(blank=True, null=True)
    phone = models.CharField(max_length=20, blank=True, null=True)
    address = models.TextField(blank=True, null=True)
    tax_identification_number = models.CharField(max_length=50, blank=True, null=True)
    bank_details = models.TextField(blank=True, null=True, help_text="Bank name, account number, branch")
    status = models.CharField(max_length=20, choices=VendorStatus.choices, default=VendorStatus.ACTIVE)
    performance_notes = models.TextField(blank=True, null=True)

    class Meta:
        permissions = [
            ("view_vendors", "Can view vendors"),
            ("manage_vendors", "Can manage vendors"),
        ]

    def __str__(self):
        return self.name

class PurchaseRequisition(FinanceAuditableModel):
    class RequisitionStatus(models.TextChoices):
        DRAFT = 'DRAFT', 'Draft'
        PENDING_APPROVAL = 'PENDING_APPROVAL', 'Pending Approval'
        APPROVED = 'APPROVED', 'Approved'
        REJECTED = 'REJECTED', 'Rejected'
        PO_CREATED = 'PO_CREATED', 'PO Created'

    class Priority(models.TextChoices):
        LOW = 'LOW', 'Low'
        MEDIUM = 'MEDIUM', 'Medium'
        HIGH = 'HIGH', 'High'
        URGENT = 'URGENT', 'Urgent'

    requester = models.ForeignKey(User, on_delete=models.CASCADE, related_name='purchase_requisitions')
    department_name = models.CharField(max_length=100, blank=True, null=True)
    item_description = models.TextField()
    quantity = models.DecimalField(max_digits=10, decimal_places=2, validators=[MinValueValidator(0.01)])
    estimated_unit_cost = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(0)])
    justification = models.TextField()
    priority = models.CharField(max_length=20, choices=Priority.choices, default=Priority.MEDIUM)
    required_date = models.DateField(blank=True, null=True)
    status = models.CharField(max_length=20, choices=RequisitionStatus.choices, default=RequisitionStatus.DRAFT)
    
    approver = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='approved_requisitions')
    approval_date = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True, null=True)

    class Meta:
        permissions = [
            ("create_requisition", "Can create purchase requisition"),
            ("approve_requisition", "Can approve purchase requisition"),
        ]

    @property
    def total_estimated_cost(self):
        return self.quantity * self.estimated_unit_cost

    def __str__(self):
        return f"PR-{self.id} - {self.requester.username}"

class PurchaseOrder(FinanceAuditableModel):
    class POStatus(models.TextChoices):
        DRAFT = 'DRAFT', 'Draft'
        APPROVED = 'APPROVED', 'Approved'
        ISSUED = 'ISSUED', 'Issued to Vendor'
        PARTIALLY_RECEIVED = 'PARTIALLY_RECEIVED', 'Partially Received'
        COMPLETED = 'COMPLETED', 'Completed'
        CLOSED = 'CLOSED', 'Closed'
        CANCELLED = 'CANCELLED', 'Cancelled'

    vendor = models.ForeignKey(Vendor, on_delete=models.PROTECT, related_name='purchase_orders')
    requisition = models.ForeignKey(PurchaseRequisition, on_delete=models.SET_NULL, null=True, blank=True, related_name='purchase_orders')
    po_number = models.CharField(max_length=50, unique=True)
    order_date = models.DateField(auto_now_add=True)
    expected_delivery_date = models.DateField(blank=True, null=True)
    status = models.CharField(max_length=20, choices=POStatus.choices, default=POStatus.DRAFT)
    
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    tax_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    discount_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)

    notes = models.TextField(blank=True, null=True)

    class Meta:
        permissions = [
            ("manage_purchase_orders", "Can manage purchase orders"),
        ]

    def __str__(self):
        return self.po_number

class PurchaseOrderItem(FinanceAuditableModel):
    purchase_order = models.ForeignKey(PurchaseOrder, on_delete=models.CASCADE, related_name='items')
    description = models.CharField(max_length=255)
    quantity = models.DecimalField(max_digits=10, decimal_places=2, validators=[MinValueValidator(0.01)])
    unit_price = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(0)])
    received_quantity = models.DecimalField(max_digits=10, decimal_places=2, default=0)

    @property
    def line_total(self):
        return self.quantity * self.unit_price

    def __str__(self):
        return f"{self.description} (PO: {self.purchase_order.po_number})"

class GoodsReceipt(FinanceAuditableModel):
    class ReceiptStatus(models.TextChoices):
        DRAFT = 'DRAFT', 'Draft'
        CONFIRMED = 'CONFIRMED', 'Confirmed'
        CANCELLED = 'CANCELLED', 'Cancelled'

    purchase_order = models.ForeignKey(PurchaseOrder, on_delete=models.PROTECT, related_name='goods_receipts')
    grn_number = models.CharField(max_length=50, unique=True)
    receipt_date = models.DateField(auto_now_add=True)
    received_by = models.ForeignKey(User, on_delete=models.PROTECT, related_name='received_goods')
    delivery_note_number = models.CharField(max_length=100, blank=True, null=True)
    status = models.CharField(max_length=20, choices=ReceiptStatus.choices, default=ReceiptStatus.DRAFT)
    notes = models.TextField(blank=True, null=True)

    class Meta:
        permissions = [
            ("receive_goods", "Can receive goods"),
        ]

    def __str__(self):
        return self.grn_number

class GoodsReceiptItem(FinanceAuditableModel):
    goods_receipt = models.ForeignKey(GoodsReceipt, on_delete=models.CASCADE, related_name='items')
    po_item = models.ForeignKey(PurchaseOrderItem, on_delete=models.PROTECT, related_name='receipt_items')
    quantity_received = models.DecimalField(max_digits=10, decimal_places=2, validators=[MinValueValidator(0.01)])
    quantity_damaged = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    quantity_rejected = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    
    @property
    def quantity_accepted(self):
        return self.quantity_received - self.quantity_damaged - self.quantity_rejected

    def __str__(self):
        return f"{self.po_item.description} - {self.quantity_received} received"
