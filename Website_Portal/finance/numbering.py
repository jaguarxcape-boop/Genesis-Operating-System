"""
Finance Platform — Financial Numbering Service
================================================
Phase 0 Deliverable: Tenant-aware, sequential, configurable document
number generator for all Finance Platform documents.

Problem this solves:
  Financial documents require sequential, non-repeating, tenant-scoped
  reference numbers. Simple Python UUIDs or timestamp-based IDs are not
  appropriate — Bursars need human-readable, sequential receipt numbers
  like ADA/REC/2026/000941 for physical ledger matching and audit.

Design:
  - Uses PostgreSQL SELECT FOR UPDATE to guarantee sequential integrity
    under concurrent cashier operations (multiple cashiers issuing receipts
    simultaneously must not generate duplicate numbers).
  - Uses a FinanceSequence counter model (defined below) as the sequence
    store, one row per (school, document_type, year).
  - The format template is read from FinanceSettings at generation time,
    falling back to the per-document-type default if not configured.

Depends on: finance.models.FinanceSequence (also defined in this file)
Used by:
  - Phase 2: Invoice number generation
  - Phase 3: Receipt number generation
  - Phase 1: Account number generation

Thread-safety guarantee:
  generate_number() wraps the counter increment in a database transaction
  with select_for_update(). This works correctly on PostgreSQL (production).
  On SQLite (development), select_for_update() is a no-op, so concurrent
  collisions are theoretically possible in dev — acceptable since SQLite is
  single-process anyway.
"""

import logging
from django.db import models, transaction
from django.utils import timezone

from finance.base_models import FinanceTenantAwareModel

logger = logging.getLogger("finance")


# ---------------------------------------------------------------------------
# Document Type Registry
# ---------------------------------------------------------------------------

class DocumentType(models.TextChoices):
    """
    Registry of all document types that require sequential numbering.

    Adding a new document type here is all that is needed to enable
    number generation for it — no other code changes required.
    """
    INVOICE = "INVOICE", "Invoice"
    RECEIPT = "RECEIPT", "Payment Receipt"
    ACCOUNT = "ACCOUNT", "Financial Account"
    CASH_SESSION = "CASH_SESSION", "Cashier Session"
    JOURNAL_ENTRY = "JOURNAL_ENTRY", "Journal Entry"
    CREDIT_NOTE = "CREDIT_NOTE", "Credit Note"
    DEBIT_NOTE = "DEBIT_NOTE", "Debit Note"
    ADJUSTMENT = "ADJUSTMENT", "Financial Adjustment"


# Default format templates per document type.
# These are used when FinanceSettings does not override them.
# Format variables available: {ABBREV}, {YEAR}, {SEQ}
DEFAULT_FORMATS = {
    DocumentType.INVOICE:       "{ABBREV}/INV/{YEAR}/{SEQ:05d}",
    DocumentType.RECEIPT:       "{ABBREV}/REC/{YEAR}/{SEQ:06d}",
    DocumentType.ACCOUNT:       "FIN-{YEAR}-{SEQ:06d}",
    DocumentType.CASH_SESSION:  "{ABBREV}/CS/{YEAR}/{SEQ:04d}",
    DocumentType.JOURNAL_ENTRY: "{ABBREV}/JRN/{YEAR}/{SEQ:06d}",
    DocumentType.CREDIT_NOTE:   "{ABBREV}/CN/{YEAR}/{SEQ:05d}",
    DocumentType.DEBIT_NOTE:    "{ABBREV}/DN/{YEAR}/{SEQ:05d}",
    DocumentType.ADJUSTMENT:    "{ABBREV}/ADJ/{YEAR}/{SEQ:05d}",
}


# ---------------------------------------------------------------------------
# Sequence Counter Model
# ---------------------------------------------------------------------------

class FinanceSequence(FinanceTenantAwareModel):
    """
    Persistent sequential counter for financial document numbering.

    One row per (school, document_type, fiscal_year).
    Guaranteed unique by the DB constraint.

    This table is the ONLY source of truth for sequential numbering.
    The counter is incremented inside a SELECT FOR UPDATE transaction,
    making it safe under concurrent cashier operations.

    Schema:
      school          FK → School (via TenantAwareModel)
      document_type   str from DocumentType enum
      fiscal_year     int  e.g. 2026
      last_sequence   int  monotonically increasing counter
    """

    document_type = models.CharField(
        max_length=30,
        choices=DocumentType.choices,
        db_index=True,
    )
    fiscal_year = models.IntegerField(
        db_index=True,
        help_text="The calendar year of the numbering sequence (e.g. 2026).",
    )
    last_sequence = models.PositiveIntegerField(
        default=0,
        help_text="The last sequence number issued. Incremented atomically before use.",
    )

    class Meta:
        db_table = "finance_sequence"
        constraints = [
            models.UniqueConstraint(
                fields=["school", "document_type", "fiscal_year"],
                name="unique_finance_sequence_per_school_type_year",
            )
        ]

    def __str__(self):
        return (
            f"{self.school.abbreviation or self.school.name} | "
            f"{self.document_type} | {self.fiscal_year} | #{self.last_sequence}"
        )


# ---------------------------------------------------------------------------
# Numbering Service
# ---------------------------------------------------------------------------

class FinanceNumberingService:
    """
    Tenant-aware sequential document number generator.

    Usage:
        number = FinanceNumberingService.generate_number(
            school=request.school,
            document_type=DocumentType.RECEIPT,
            format_template=None,  # uses FinanceSettings or default
        )
        # → "ADA/REC/2026/000001"

    The format_template argument allows the caller to pass a custom format
    string (read from FinanceSettings) without the service needing to import
    FinanceSettings itself (avoiding circular imports).
    """

    @staticmethod
    @transaction.atomic
    def generate_number(
        school,
        document_type: str,
        format_template: str = None,
    ) -> str:
        """
        Atomically increments the sequence counter and returns a formatted
        document number.

        Args:
            school:           The School instance (tenant).
            document_type:    One of DocumentType enum values.
            format_template:  Optional format string. If None, uses the
                              default for the document_type.

        Returns:
            A formatted document number string.

        Raises:
            ValueError: If document_type is not in DocumentType choices.
        """
        valid_types = [choice[0] for choice in DocumentType.choices]
        if document_type not in valid_types:
            raise ValueError(
                f"Invalid document_type: '{document_type}'. "
                f"Must be one of: {valid_types}"
            )

        fiscal_year = timezone.now().year

        # SELECT FOR UPDATE: Lock this row for the duration of the transaction.
        # Other concurrent calls will wait here until the lock is released.
        counter, _ = FinanceSequence.unfiltered_objects.select_for_update().get_or_create(
            school=school,
            document_type=document_type,
            fiscal_year=fiscal_year,
            defaults={"last_sequence": 0},
        )

        counter.last_sequence += 1
        counter.save(update_fields=["last_sequence"])

        template = format_template or DEFAULT_FORMATS.get(
            document_type,
            "{ABBREV}/{TYPE}/{YEAR}/{SEQ:06d}",
        )

        abbreviation = (school.abbreviation or school.name[:3]).upper()

        number = template.format(
            ABBREV=abbreviation,
            TYPE=document_type[:3],
            YEAR=fiscal_year,
            SEQ=counter.last_sequence,
        )

        logger.info(
            "[FinanceNumberingService] Generated %s | School: %s | Number: %s",
            document_type,
            school.subdomain,
            number,
        )

        return number

    @staticmethod
    @transaction.atomic
    def generate_numbers_bulk(
        school,
        document_type: str,
        count: int,
        format_template: str = None,
    ) -> list:
        """
        Atomically allocates a block of sequence numbers.
        """
        valid_types = [choice[0] for choice in DocumentType.choices]
        if document_type not in valid_types:
            raise ValueError(f"Invalid document_type: '{document_type}'.")
        
        if count <= 0:
            return []

        fiscal_year = timezone.now().year

        counter, _ = FinanceSequence.unfiltered_objects.select_for_update().get_or_create(
            school=school,
            document_type=document_type,
            fiscal_year=fiscal_year,
            defaults={"last_sequence": 0},
        )

        start_seq = counter.last_sequence + 1
        counter.last_sequence += count
        counter.save(update_fields=["last_sequence"])

        template = format_template or DEFAULT_FORMATS.get(
            document_type,
            "{ABBREV}/{TYPE}/{YEAR}/{SEQ:06d}",
        )
        abbreviation = (school.abbreviation or school.name[:3]).upper()

        numbers = []
        for seq in range(start_seq, start_seq + count):
            numbers.append(template.format(
                ABBREV=abbreviation,
                TYPE=document_type[:3],
                YEAR=fiscal_year,
                SEQ=seq,
            ))

        logger.info(
            "[FinanceNumberingService] Bulk generated %d %s numbers | School: %s",
            count, document_type, school.subdomain
        )
        return numbers

    @staticmethod
    def peek_next_number(school, document_type: str, format_template: str = None) -> str:
        """
        Returns what the NEXT number would be, WITHOUT incrementing the counter.
        Useful for previewing the next receipt number in the UI before committing.

        Not guaranteed to match the actual next number under concurrent load
        (another cashier may issue a receipt between peek and actual generation).
        Use for display only, never for assignment.
        """
        fiscal_year = timezone.now().year
        try:
            counter = FinanceSequence.unfiltered_objects.get(
                school=school,
                document_type=document_type,
                fiscal_year=fiscal_year,
            )
            next_seq = counter.last_sequence + 1
        except FinanceSequence.DoesNotExist:
            next_seq = 1

        template = format_template or DEFAULT_FORMATS.get(
            document_type,
            "{ABBREV}/{TYPE}/{YEAR}/{SEQ:06d}",
        )
        abbreviation = (school.abbreviation or school.name[:3]).upper()

        return template.format(
            ABBREV=abbreviation,
            TYPE=document_type[:3],
            YEAR=fiscal_year,
            SEQ=next_seq,
        )
