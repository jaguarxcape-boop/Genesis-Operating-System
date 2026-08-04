from django.db import models
from django.core.validators import MinValueValidator
from decimal import Decimal
from finance.base_models import FinanceAuditableModel, FinanceImmutableModel
from accounts.models import User


class AssetCategory(FinanceAuditableModel):
    class DepreciationMethod(models.TextChoices):
        STRAIGHT_LINE = 'STRAIGHT_LINE', 'Straight-Line'
        REDUCING_BALANCE = 'REDUCING_BALANCE', 'Reducing Balance'
        NONE = 'NONE', 'No Depreciation (e.g. Land)'

    name = models.CharField(max_length=100)
    description = models.TextField(blank=True, null=True)
    depreciation_method = models.CharField(
        max_length=20, choices=DepreciationMethod.choices, default=DepreciationMethod.STRAIGHT_LINE
    )
    useful_life_years = models.IntegerField(default=5, validators=[MinValueValidator(0)])
    salvage_value_percentage = models.DecimalField(
        max_digits=5, decimal_places=2, default=0,
        help_text="Percentage of purchase cost retained as salvage value"
    )

    # GL Account mappings for automatic journal posting
    gl_asset_account = models.ForeignKey(
        'finance.Account', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='asset_categories_asset', help_text="Asset account (e.g. Property, Plant & Equipment)"
    )
    gl_depreciation_account = models.ForeignKey(
        'finance.Account', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='asset_categories_depreciation', help_text="Depreciation expense account"
    )
    gl_accumulated_depreciation_account = models.ForeignKey(
        'finance.Account', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='asset_categories_accum_depreciation', help_text="Accumulated depreciation (contra-asset)"
    )

    def __str__(self):
        return self.name


class FixedAsset(FinanceAuditableModel):
    class AssetStatus(models.TextChoices):
        ACTIVE = 'ACTIVE', 'Active'
        UNDER_MAINTENANCE = 'UNDER_MAINTENANCE', 'Under Maintenance'
        DISPOSED = 'DISPOSED', 'Disposed'
        TRANSFERRED = 'TRANSFERRED', 'Transferred'
        WRITTEN_OFF = 'WRITTEN_OFF', 'Written Off'

    asset_tag = models.CharField(max_length=50, help_text="Unique asset identifier / barcode")
    name = models.CharField(max_length=200)
    category = models.ForeignKey(AssetCategory, on_delete=models.PROTECT, related_name='assets')
    serial_number = models.CharField(max_length=100, blank=True, null=True)
    description = models.TextField(blank=True, null=True)

    purchase_date = models.DateField()
    purchase_cost = models.DecimalField(max_digits=15, decimal_places=2, validators=[MinValueValidator(0)])
    current_value = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    accumulated_depreciation = models.DecimalField(max_digits=15, decimal_places=2, default=0)

    custodian = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name='custodied_assets'
    )
    location = models.CharField(max_length=200, blank=True, null=True)
    status = models.CharField(max_length=20, choices=AssetStatus.choices, default=AssetStatus.ACTIVE)

    disposal_date = models.DateField(null=True, blank=True)
    disposal_amount = models.DecimalField(max_digits=15, decimal_places=2, default=0)

    purchase_order = models.ForeignKey(
        'finance.PurchaseOrder', on_delete=models.SET_NULL, null=True, blank=True, related_name='assets'
    )
    notes = models.TextField(blank=True, null=True)

    class Meta:
        permissions = [
            ("view_assets", "Can view fixed assets"),
            ("manage_assets", "Can manage fixed assets"),
            ("manage_depreciation", "Can run depreciation"),
        ]

    @property
    def net_book_value(self):
        return self.purchase_cost - self.accumulated_depreciation

    def __str__(self):
        return f"{self.asset_tag} - {self.name}"


class AssetDepreciation(FinanceImmutableModel):
    asset = models.ForeignKey(FixedAsset, on_delete=models.PROTECT, related_name='depreciation_records')
    period_start = models.DateField()
    period_end = models.DateField()
    depreciation_amount = models.DecimalField(max_digits=15, decimal_places=2)
    accumulated_total = models.DecimalField(max_digits=15, decimal_places=2)

    journal_entry = models.ForeignKey(
        'finance.JournalEntry', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='depreciation_records'
    )

    def __str__(self):
        return f"Depreciation: {self.asset.name} ({self.period_start} — {self.period_end})"


class AssetTransfer(FinanceImmutableModel):
    asset = models.ForeignKey(FixedAsset, on_delete=models.PROTECT, related_name='transfers')
    from_custodian = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name='asset_transfers_from'
    )
    to_custodian = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name='asset_transfers_to'
    )
    from_location = models.CharField(max_length=200, blank=True, null=True)
    to_location = models.CharField(max_length=200, blank=True, null=True)
    transfer_date = models.DateField()
    reason = models.TextField(blank=True, null=True)

    def __str__(self):
        return f"Transfer {self.asset.name} on {self.transfer_date}"


class AssetMaintenance(FinanceAuditableModel):
    class MaintenanceType(models.TextChoices):
        PREVENTIVE = 'PREVENTIVE', 'Preventive'
        CORRECTIVE = 'CORRECTIVE', 'Corrective'
        EMERGENCY = 'EMERGENCY', 'Emergency'

    class MaintenanceStatus(models.TextChoices):
        REQUESTED = 'REQUESTED', 'Requested'
        IN_PROGRESS = 'IN_PROGRESS', 'In Progress'
        COMPLETED = 'COMPLETED', 'Completed'
        CANCELLED = 'CANCELLED', 'Cancelled'

    asset = models.ForeignKey(FixedAsset, on_delete=models.PROTECT, related_name='maintenance_records')
    maintenance_type = models.CharField(max_length=20, choices=MaintenanceType.choices)
    description = models.TextField()
    service_provider = models.CharField(max_length=200, blank=True, null=True)
    cost = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    date_requested = models.DateField()
    date_completed = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=MaintenanceStatus.choices, default=MaintenanceStatus.REQUESTED)
    notes = models.TextField(blank=True, null=True)

    class Meta:
        permissions = [
            ("manage_asset_maintenance", "Can manage asset maintenance"),
        ]

    def __str__(self):
        return f"{self.maintenance_type} — {self.asset.name}"
