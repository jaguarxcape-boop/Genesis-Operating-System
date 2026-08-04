"""
Finance Platform — Constants & Enumerations
============================================
Phase 0 Deliverable: Centralized constants for the entire Finance Platform.

Every string used in financial logic — document statuses, payment methods,
account categories, approval states — is defined here and imported everywhere
else. No hardcoded strings anywhere in finance code.

Design principle:
  Django's TextChoices integrates directly with model field definitions and
  provides both the database value (.value) and the human-readable label
  (.label) in a single import. This is preferred over plain string constants
  for any field that maps to a model CharField with choices.

Depends on: Nothing (pure Python, no Django model imports)
Used by: All finance models, serializers, views, and services.
"""

from django.db import models


# ---------------------------------------------------------------------------
# Currency
# ---------------------------------------------------------------------------

class Currency(models.TextChoices):
    """
    Supported currencies for the Genesis Finance Platform.

    Phase 1 Target: GHS (Ghana Cedis) — single-currency operations for
    Ghanaian basic schools.

    Future Phase: USD, GBP, EUR support for multi-campus institutions with
    international campuses or donor funding in foreign currency.

    The primary_currency field on FinanceSettings determines which currency
    a school operates in. All amounts are stored in that currency.
    Multi-currency conversion is deferred to a future phase.
    """
    GHS = "GHS", "Ghana Cedi (GH₵)"
    USD = "USD", "US Dollar ($)"
    GBP = "GBP", "British Pound (£)"
    EUR = "EUR", "Euro (€)"


# ---------------------------------------------------------------------------
# Financial Document Statuses
# ---------------------------------------------------------------------------

class InvoiceStatus(models.TextChoices):
    """
    Lifecycle states for Invoice documents.

    State Machine:
      DRAFT → ISSUED → PARTIALLY_PAID → PAID → ARCHIVED
                    ↘ CANCELLED (from DRAFT or ISSUED only)

    - DRAFT: Created but not yet sent/visible to the student/parent.
    - ISSUED: Active invoice. Student/parent can see it. Payment expected.
    - PARTIALLY_PAID: At least one payment has been allocated but balance remains.
    - PAID: Invoice fully settled. No balance outstanding.
    - CANCELLED: Invoice was voided before full payment (requires approval).
    - ARCHIVED: Historical. Belongs to a closed financial period. Read-only.
    """
    DRAFT = "DRAFT", "Draft"
    ISSUED = "ISSUED", "Issued"
    PARTIALLY_PAID = "PARTIALLY_PAID", "Partially Paid"
    PAID = "PAID", "Fully Paid"
    CANCELLED = "CANCELLED", "Cancelled"
    ARCHIVED = "ARCHIVED", "Archived"


class ReceiptStatus(models.TextChoices):
    """
    Lifecycle states for Payment Receipt documents.

    State Machine:
      PENDING → CONFIRMED → ARCHIVED
             ↘ VOIDED  (requires approval + creates offsetting journal entry)
             ↘ EXPIRED  (gateway timeout — no money received)

    - PENDING: Payment submitted but awaiting gateway confirmation (online only).
    - CONFIRMED: Payment received and verified. Receipt is valid.
    - VOIDED: Receipt reversed. An offsetting credit note was issued.
               The original receipt record is NEVER deleted — it remains
               permanently with is_voided=True and linked to the reversal.
    - EXPIRED: Gateway payment window closed without completion.
    - ARCHIVED: Belongs to a closed financial period. Read-only.
    """
    PENDING = "PENDING", "Pending Confirmation"
    CONFIRMED = "CONFIRMED", "Confirmed"
    VOIDED = "VOIDED", "Voided"
    EXPIRED = "EXPIRED", "Expired"
    ARCHIVED = "ARCHIVED", "Archived"


# ---------------------------------------------------------------------------
# Payment Methods
# ---------------------------------------------------------------------------

class PaymentMethod(models.TextChoices):
    """
    Accepted payment methods in the Genesis Finance Platform.

    Ghana-specific context:
      - MOMO is the dominant payment method for school fees in Ghana.
        MTN Mobile Money, Vodafone Cash, and AirtelTigo Money are the
        three major providers. The external_reference field on receipts
        stores the MoMo transaction ID for reconciliation.
      - CASH remains prevalent in rural and peri-urban schools.
      - BANK_DIRECT (cash/cheque deposited at a bank branch) is common
        for larger fee payments.
      - ONLINE_GATEWAY (Paystack, Hubtel, ExpressPay) is the Phase 3
        target for parent portal self-service payments.
      - WAIVER is a synthetic method used internally when a waiver approval
        generates a credit transaction — not a real payment channel.
    """
    CASH = "CASH", "Cash"
    MOMO = "MOMO", "Mobile Money (MoMo)"
    BANK_DIRECT = "BANK_DIRECT", "Bank Direct Deposit"
    CHEQUE = "CHEQUE", "Bank Cheque"
    ONLINE_GATEWAY = "ONLINE_GATEWAY", "Online Payment Gateway"
    WAIVER = "WAIVER", "Fee Waiver / Exemption"
    CARRY_FORWARD = "CARRY_FORWARD", "Carry-Forward Credit"


# ---------------------------------------------------------------------------
# Account Categories (Generalized Party Accounts — Phase 1)
# ---------------------------------------------------------------------------

class AccountCategory(models.TextChoices):
    """
    Categories of financial actors in the Genesis Finance Platform.

    Every entity that owes or receives money gets a GeneralizedAccount.
    This abstraction ensures that future modules (Payroll → STAFF accounts,
    Procurement → VENDOR accounts) reuse the same account infrastructure
    rather than creating parallel ledger systems.

    Phase 1 implements: STUDENT only.
    Phase 1 (Party System): STUDENT + PARENT.
    Future: SPONSOR, GOVERNMENT, STAFF, VENDOR.
    """
    STUDENT = "STUDENT", "Student Account"
    PARENT = "PARENT", "Parent / Guardian Account"
    SPONSOR = "SPONSOR", "Corporate Sponsor / Donor"
    GOVERNMENT = "GOVERNMENT", "Government Body (e.g. GES Capitation)"
    STAFF = "STAFF", "Staff / Employee Account"
    VENDOR = "VENDOR", "Vendor / Supplier Account"
    SCHOOL = "SCHOOL", "School Internal Account"


# ---------------------------------------------------------------------------
# Approval & Workflow Statuses
# ---------------------------------------------------------------------------

class ApprovalStatus(models.TextChoices):
    """
    States for the Approval & Workflow Engine (Phase 7).

    Registered here in Phase 0 so that any Phase 1–6 model that references
    an approval status is already using the canonical enum value.
    """
    PENDING = "PENDING", "Pending Review"
    APPROVED = "APPROVED", "Approved"
    REJECTED = "REJECTED", "Rejected"
    ESCALATED = "ESCALATED", "Escalated to Senior Approver"
    WITHDRAWN = "WITHDRAWN", "Withdrawn by Requester"


# ---------------------------------------------------------------------------
# Cashier Session Statuses (Phase 5)
# ---------------------------------------------------------------------------

class CashSessionStatus(models.TextChoices):
    """
    States for Cashier Drawer Sessions (Phase 5).

    Registered in Phase 0 because FinanceSettings will eventually include
    a default_session_policy that references these values.
    """
    OPEN = "OPEN", "Open"
    PENDING_CLOSE = "PENDING_CLOSE", "Pending Supervisor Close"
    BALANCED = "BALANCED", "Balanced & Closed"
    DISCREPANCY = "DISCREPANCY", "Closed with Cash Discrepancy"


# ---------------------------------------------------------------------------
# Carry-Forward Policy Options
# ---------------------------------------------------------------------------

class CarryForwardPolicy(models.TextChoices):
    """
    Configures what happens to student credit/debit balances at academic
    year end during the YearRolloverManager process.

    AUTOMATIC: All outstanding balances (positive debt or credit) carry
               forward automatically when the student is promoted.
    MANUAL:    Bursar reviews each case and individually approves carry-forward.
    WRITE_OFF: Unpaid balances are written off at year-end (bad debt).
               A journal entry is posted to a Bad Debt Expense account.
    NONE:      New ledger starts at zero every year regardless of prior balance.
               Historic balances are preserved in the archived year's records.
    """
    AUTOMATIC = "AUTOMATIC", "Automatic Carry-Forward"
    MANUAL = "MANUAL", "Manual Review Required"
    WRITE_OFF = "WRITE_OFF", "Write-Off at Year End"
    NONE = "NONE", "No Carry-Forward (Fresh Start)"


# ---------------------------------------------------------------------------
# Revenue Recognition Policy Options
# ---------------------------------------------------------------------------

class RevenueRecognitionPolicy(models.TextChoices):
    """
    Controls when tuition and fee revenue is recognized in the General Ledger.

    ON_INVOICE: Revenue is recognized the moment the invoice is issued.
                This is the simplest model and appropriate for basic schools.
    ON_PAYMENT: Revenue is deferred until cash is received.
                More conservative and standard accounting practice.
    ON_TERM_START: Revenue is recognized on the first day of the academic term.
                   Appropriate for subscription/term-based billing.

    Phase 1 default: ON_INVOICE (simplest for basic school Bursars).
    Future: ON_PAYMENT for institutions requiring IFRS-aligned reporting.
    """
    ON_INVOICE = "ON_INVOICE", "On Invoice Issuance"
    ON_PAYMENT = "ON_PAYMENT", "On Payment Receipt"
    ON_TERM_START = "ON_TERM_START", "On Academic Term Start"


# ---------------------------------------------------------------------------
# Late Fee Types
# ---------------------------------------------------------------------------

class LateFeeType(models.TextChoices):
    """
    Determines how late fees are calculated when a payment deadline is missed.
    Configured via FinanceSettings.
    """
    NONE = "NONE", "No Late Fee"
    FLAT = "FLAT", "Flat Amount (e.g. GHS 50 fixed penalty)"
    PERCENTAGE = "PERCENTAGE", "Percentage of Outstanding Balance"


# ---------------------------------------------------------------------------
# Rounding Modes
# ---------------------------------------------------------------------------

class RoundingMode(models.TextChoices):
    """
    Defines how monetary amounts are rounded during calculations.

    ROUND_HALF_UP is the standard Ghanaian commercial rounding convention.
    NEAREST_FIVE_PESEWAS is used by some institutions for cash transactions
    since the smallest physical coin in circulation is 5 pesewas (GHS 0.05).
    """
    ROUND_HALF_UP = "ROUND_HALF_UP", "Standard (Round Half Up)"
    ROUND_DOWN = "ROUND_DOWN", "Always Round Down (Truncate)"
    ROUND_UP = "ROUND_UP", "Always Round Up"
    NEAREST_FIVE_PESEWAS = "NEAREST_FIVE_PESEWAS", "Nearest 5 Pesewas (Cash)"
