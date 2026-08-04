from django.db import models
from django.core.validators import MinValueValidator
from finance.base_models import FinanceAuditableModel
from finance.procurement_models import VendorCategory, GoodsReceiptItem

class StoreLocation(FinanceAuditableModel):
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True, null=True)
    is_active = models.BooleanField(default=True)

    def __str__(self):
        return self.name

class StockItem(FinanceAuditableModel):
    category = models.ForeignKey(VendorCategory, on_delete=models.SET_NULL, null=True, related_name='stock_items')
    name = models.CharField(max_length=200)
    sku = models.CharField(max_length=50, unique=True, blank=True, null=True)
    description = models.TextField(blank=True, null=True)
    unit_of_measure = models.CharField(max_length=20, default='pcs')
    reorder_level = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    current_stock = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    unit_value = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        permissions = [
            ("manage_stock", "Can manage stock items and inventory"),
        ]

    def __str__(self):
        return self.name

class InventoryTransaction(FinanceAuditableModel):
    class TransactionType(models.TextChoices):
        RECEIPT = 'RECEIPT', 'Goods Receipt'
        ISSUE = 'ISSUE', 'Stock Issue'
        ADJUSTMENT_ADD = 'ADJUSTMENT_ADD', 'Adjustment (Add)'
        ADJUSTMENT_SUBTRACT = 'ADJUSTMENT_SUBTRACT', 'Adjustment (Subtract)'
        RETURN = 'RETURN', 'Return to Vendor'

    item = models.ForeignKey(StockItem, on_delete=models.PROTECT, related_name='transactions')
    store = models.ForeignKey(StoreLocation, on_delete=models.PROTECT, related_name='transactions')
    transaction_type = models.CharField(max_length=30, choices=TransactionType.choices)
    quantity = models.DecimalField(max_digits=10, decimal_places=2)
    unit_cost = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    
    # Optional link to procurement
    goods_receipt_item = models.ForeignKey(GoodsReceiptItem, on_delete=models.SET_NULL, null=True, blank=True, related_name='inventory_transactions')
    
    reference_document = models.CharField(max_length=100, blank=True, null=True)
    notes = models.TextField(blank=True, null=True)

    def __str__(self):
        return f"{self.transaction_type} - {self.item.name} ({self.quantity})"
