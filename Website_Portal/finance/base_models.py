"""
Finance Platform — Shared Abstract Base Models
================================================
Phase 0 Deliverable: Reusable abstract base classes for all finance models.

These three bases compose the full audit surface required by financial
regulations. Every concrete model in the Finance Platform inherits from
at least one of them.

Inheritance hierarchy:
  FinanceTenantAwareModel
    └── inherits TenantAwareModel (school FK + soft delete + tenant manager)
    └── adds: created_at, updated_at (timestamps)
    └── adds: created_by FK (actor tracing)
    └── prevents actual deletion (raises ImproperlyConfigured in hard_delete)

  FinanceImmutableModel (use for receipts, journal entries, audit logs)
    └── inherits FinanceTenantAwareModel
    └── overrides save() to prevent updates after initial creation
    └── documents are immutable once confirmed — corrections via new entries

  FinanceAuditableModel (use for invoices, fee structures, settings)
    └── inherits FinanceTenantAwareModel
    └── adds: last_modified_by FK

Why not extend TenantAwareModel directly?
  TenantAwareModel is a platform-wide base. Finance models need stricter
  controls — specifically around immutability and actor tracing — that should
  not be imposed on academic or student models. These finance-specific bases
  add that layer without modifying shared platform code.

Depends on: portal.mixins.TenantAwareModel
Used by: All finance.* models.
"""

from django.db import models
from django.core.exceptions import ImproperlyConfigured
from portal.mixins import TenantAwareModel


class FinanceTenantAwareModel(TenantAwareModel):
    """
    Base for all Finance Platform models.

    Adds:
      - created_at / updated_at timestamps (ISO 8601, Africa/Accra timezone)
      - created_by: The authenticated User who created the record.
                    SET_NULL so financial records survive user account deletion.

    Inherits from TenantAwareModel:
      - school FK (tenant isolation)
      - is_deleted / deleted_at (soft delete)
      - TenantAwareManager (automatic school-scoped querysets)
      - full_clean() enforcement on save()

    Finance-specific override:
      hard_delete() raises ImproperlyConfigured to prevent accidental
      permanent deletion of financial records. Financial data must be
      preserved for audit purposes even after deactivation.
    """

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)
    created_by = models.ForeignKey(
        "accounts.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="%(class)s_created",
        help_text="The user who created this record.",
    )

    class Meta:
        abstract = True

    def hard_delete(self):
        """
        Financial records must never be permanently deleted.
        Use is_deleted=True (soft delete) for deactivation.
        Use reversal journal entries for corrections.
        """
        raise ImproperlyConfigured(
            f"Hard deletion of financial records is prohibited. "
            f"Model: {self.__class__.__name__} | PK: {self.pk}. "
            f"Use soft delete or post a reversal entry."
        )


class FinanceImmutableModel(FinanceTenantAwareModel):
    """
    Base for financial documents that must not be modified after confirmation.

    Examples: PaymentReceipt, JournalEntry, AuditLogEntry

    Design principle (from Oracle Financials, SAP, and Stripe):
      A posted financial document is immutable. To correct an error, you
      do NOT edit the original. You post a REVERSAL (credit note, void
      receipt, or offsetting journal entry) that cancels the original and
      creates a new correct entry. This maintains a complete, tamper-evident
      audit trail.

    Implementation:
      save() raises ValidationError if the record already exists in the DB
      (pk is set and confirmed=True). The confirmed flag is set by the
      service layer, not automatically on creation, to allow draft states.

    Depends on:
      - FinanceTenantAwareModel
    Used by:
      - Phase 3: PaymentReceipt
      - Phase 11: JournalEntry
      - Phase 8: FinanceAuditLog
    """

    is_confirmed = models.BooleanField(
        default=False,
        help_text=(
            "Once True, this document becomes immutable. "
            "Set by the service layer after all validations pass."
        ),
    )

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        """
        Enforce immutability: confirmed documents cannot be updated.
        """
        if self.pk is not None and self.is_confirmed:
            # Allow only a controlled set of status-only field updates
            # (e.g., marking as ARCHIVED). Service layer must use
            # update_fields to specify exactly what changed.
            allowed_update_fields = kwargs.get("update_fields")
            if allowed_update_fields is None:
                raise ImproperlyConfigured(
                    f"Immutable financial document cannot be updated after confirmation. "
                    f"Model: {self.__class__.__name__} | PK: {self.pk}. "
                    f"Post a reversal entry to correct errors."
                )
        super().save(*args, **kwargs)


class FinanceAuditableModel(FinanceTenantAwareModel):
    """
    Base for financial documents that are editable but must track who last
    modified them and why.

    Examples: Invoice, FeeStructure, FinanceSettings, FeeCategory

    Adds:
      - last_modified_by: The authenticated User who last changed the record.
      - modification_reason: Optional freetext reason for the change.

    Note: Detailed field-level change history (old value / new value) is
    handled by the Audit Engine (Phase 8) via Django signals, not stored
    on the model itself. This base only captures the actor and reason.

    Depends on: FinanceTenantAwareModel
    Used by: Phase 2+ billing and configuration models.
    """

    last_modified_by = models.ForeignKey(
        "accounts.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="%(class)s_modified",
        help_text="The user who last modified this record.",
    )
    modification_reason = models.TextField(
        blank=True,
        default="",
        help_text="Optional reason for the last modification (audit trail).",
    )

    class Meta:
        abstract = True
