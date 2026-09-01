"""
Finance Platform — Admin Registration
=======================================
Phase 0 Deliverable: Django admin registration for Finance Platform models.

Why register in admin?
  GenesisOs uses the Django admin for superuser/platform-level inspection
  and debugging. All finance models should be visible to superusers for
  operational support, even if the primary interface is the React frontend.

Permissions registered via Model.Meta.permissions:
  - finance.manage_settings  (on FinanceSettings)
  Additional permissions from Phase 0 are declared on the
  FinanceSettings.Meta.permissions list and registered by Django's
  migrate command automatically.

Phase 0 models registered:
  - FinanceSequence (read-only — superuser inspection only)
  - FinanceSettings (editable — per-tenant configuration)
"""

from django.contrib import admin
from finance.models import FinanceSettings
from finance.numbering import FinanceSequence


def safe_register(model, admin_class):
    if admin.site.is_registered(model):
        admin.site.unregister(model)
    admin.site.register(model, admin_class)


class FinanceSequenceAdmin(admin.ModelAdmin):
    list_display = ["school", "document_type", "fiscal_year", "last_sequence"]
    list_filter = ["document_type", "fiscal_year", "school"]
    search_fields = ["school__name", "school__subdomain"]
    readonly_fields = [
        "school", "document_type", "fiscal_year", "last_sequence",
        "created_at", "updated_at", "created_by",
    ]
    ordering = ["-fiscal_year", "school__name", "document_type"]

    def has_add_permission(self, request):
        # Sequences are created programmatically by FinanceNumberingService only
        return False

    def has_delete_permission(self, request, obj=None):
        # Sequences must not be deleted — they maintain audit continuity
        return False


safe_register(FinanceSequence, FinanceSequenceAdmin)


class FinanceSettingsAdmin(admin.ModelAdmin):
    list_display = [
        "school",
        "primary_currency",
        "allow_partial_payments",
        "carry_forward_policy",
        "finance_clearance_enabled",
    ]
    list_filter = ["primary_currency", "carry_forward_policy", "finance_clearance_enabled"]
    search_fields = ["school__name", "school__subdomain"]
    readonly_fields = ["school", "created_at", "updated_at", "created_by", "last_modified_by"]

    fieldsets = (
        ("School", {"fields": ("school",)}),
        ("Currency & Rounding", {"fields": ("primary_currency", "rounding_mode")}),
        (
            "Document Numbering",
            {
                "fields": (
                    "invoice_number_format",
                    "receipt_number_format",
                    "account_number_format",
                )
            },
        ),
        (
            "Payment Policy",
            {
                "fields": (
                    "allow_partial_payments",
                    "minimum_payment_percentage",
                    "grace_period_days",
                    "late_fee_type",
                    "late_fee_value",
                    "revenue_recognition_policy",
                )
            },
        ),
        (
            "Year-End Policy",
            {
                "fields": (
                    "carry_forward_policy",
                    "carry_forward_credits",
                )
            },
        ),
        (
            "Clearance Integration",
            {"fields": ("finance_clearance_enabled",)},
        ),
        (
            "Feature Flags (Future Phases)",
            {
                "classes": ("collapse",),
                "fields": (
                    "enable_cashier_sessions",
                    "enable_online_payments",
                    "enable_general_ledger",
                    "enable_bank_reconciliation",
                ),
            },
        ),
        (
            "Audit",
            {
                "classes": ("collapse",),
                "fields": ("created_at", "updated_at", "created_by", "last_modified_by"),
            },
                ),
    )


safe_register(FinanceSettings, FinanceSettingsAdmin)
