"""
Finance Platform — Default Accounting Setup
============================================
Seeds a Ghana-aligned Chart of Accounts, default PostingRules,
a FiscalYear, and an open AccountingPeriod for a school when the
Finance module is activated for the first time.

Designed to be:
  - Idempotent: safe to run multiple times; skips existing records
  - Ghana-specific: account codes and names match GES/NaCCA school finance norms
  - Silent: no UI interaction required; accounting engine works out of the box

Called by:
  - FinanceSettings.get_for_school() when created=True (new schools)
  - management command: python manage.py seed_finance_defaults --subdomain <x>
"""
import logging
from datetime import date

from django.db import transaction

logger = logging.getLogger("finance.setup")


# ---------------------------------------------------------------------------
# Ghana Chart of Accounts Definition
# ---------------------------------------------------------------------------
# Each entry: (account_code, name, account_type, normal_balance, display_order)
# account_type: ASSET | LIABILITY | EQUITY | REVENUE | EXPENSE
# normal_balance: DEBIT | CREDIT
GHANA_CHART_OF_ACCOUNTS = [
    # === ASSETS (1xxx) ===
    ("1000", "Assets",                                  "ASSET",     "DEBIT",  10),
    ("1100", "Cash in Hand (GH₵)",                     "ASSET",     "DEBIT",  11),
    ("1200", "Cash at Bank (GH₵)",                     "ASSET",     "DEBIT",  12),
    ("1300", "Mobile Money Receivable",                 "ASSET",     "DEBIT",  13),
    ("1400", "School Fees Receivable",                  "ASSET",     "DEBIT",  14),
    ("1500", "Other Receivables",                       "ASSET",     "DEBIT",  15),
    ("1600", "Prepaid Expenses",                        "ASSET",     "DEBIT",  16),
    ("1700", "Fixed Assets (Property, Plant & Equip.)", "ASSET",     "DEBIT",  17),
    ("1800", "Accumulated Depreciation",                "ASSET",     "CREDIT", 18),

    # === LIABILITIES (2xxx) ===
    ("2000", "Liabilities",                             "LIABILITY", "CREDIT", 20),
    ("2100", "Accounts Payable (Creditors)",            "LIABILITY", "CREDIT", 21),
    ("2200", "Accrued Expenses",                        "LIABILITY", "CREDIT", 22),
    ("2300", "Deferred Revenue (Fees in Advance)",      "LIABILITY", "CREDIT", 23),
    ("2400", "PTA Funds Held",                          "LIABILITY", "CREDIT", 24),
    ("2500", "GRA Tax Payable",                         "LIABILITY", "CREDIT", 25),

    # === EQUITY (3xxx) ===
    ("3000", "Equity / School Fund",                    "EQUITY",    "CREDIT", 30),
    ("3100", "School Fund (Retained Surplus)",          "EQUITY",    "CREDIT", 31),
    ("3200", "Government Grants Reserve",               "EQUITY",    "CREDIT", 32),
    ("3300", "Endowment Fund",                          "EQUITY",    "CREDIT", 33),

    # === REVENUE (4xxx) ===
    ("4000", "Revenue / Income",                        "REVENUE",   "CREDIT", 40),
    ("4100", "School Fees Income",                      "REVENUE",   "CREDIT", 41),
    ("4200", "Examination Fees Income",                 "REVENUE",   "CREDIT", 42),
    ("4300", "PTA Levy Income",                         "REVENUE",   "CREDIT", 43),
    ("4400", "Boarding Fees Income",                    "REVENUE",   "CREDIT", 44),
    ("4500", "Capitation Grant Income (GES)",           "REVENUE",   "CREDIT", 45),
    ("4600", "Donations & Grants Income",               "REVENUE",   "CREDIT", 46),
    ("4700", "Other Income",                            "REVENUE",   "CREDIT", 47),

    # === EXPENSES (5xxx) ===
    ("5000", "Expenses",                                "EXPENSE",   "DEBIT",  50),
    ("5100", "Staff Salaries & Allowances",             "EXPENSE",   "DEBIT",  51),
    ("5200", "Teaching Materials & Supplies",           "EXPENSE",   "DEBIT",  52),
    ("5300", "Utilities (Electricity & Water)",         "EXPENSE",   "DEBIT",  53),
    ("5400", "Repairs & Maintenance",                   "EXPENSE",   "DEBIT",  54),
    ("5500", "Examination Expenses",                    "EXPENSE",   "DEBIT",  55),
    ("5600", "Administrative Expenses",                 "EXPENSE",   "DEBIT",  56),
    ("5700", "Bank Charges & Commissions",              "EXPENSE",   "DEBIT",  57),
    ("5800", "Depreciation Expense",                    "EXPENSE",   "DEBIT",  58),
    ("5900", "Bad Debt Expense (Write-offs)",           "EXPENSE",   "DEBIT",  59),
]

# ---------------------------------------------------------------------------
# Default PostingRule mappings (event_type -> debit_code, credit_code)
# ---------------------------------------------------------------------------
DEFAULT_POSTING_RULES = [
    # Student is charged → Debit Receivable / Credit Fee Income
    ("STUDENT_CHARGE_APPLIED", "1400", "4100"),
    # Payment is received → Debit Cash / Credit Receivable
    ("PAYMENT_RECEIVED",       "1100", "1400"),
    # Payment is reversed → Debit Receivable / Credit Cash
    ("PAYMENT_REVERSED",       "1400", "1100"),
    # Adjustment / Waiver approved → Debit Fee Income / Credit Receivable
    ("ADJUSTMENT_APPROVED",    "4100", "1400"),
]


def seed_default_accounting_setup(school, user=None):
    """
    Idempotently seeds the Ghana Chart of Accounts, default PostingRules,
    a FiscalYear, and an open AccountingPeriod for the given school.

    Safe to call multiple times — will not create duplicates.

    Returns a dict summarising what was created vs. skipped.
    """
    from finance.accounting_models import Account, AccountType, NormalBalance, FiscalYear, FiscalYearStatus, AccountingPeriod, AccountingPeriodStatus
    from finance.posting_models import PostingRule, FinancialEventType

    summary = {
        "accounts_created": 0,
        "accounts_skipped": 0,
        "posting_rules_created": 0,
        "posting_rules_skipped": 0,
        "fiscal_year_created": False,
        "accounting_period_created": False,
    }

    with transaction.atomic():
        # ----------------------------------------------------------------
        # 1. Chart of Accounts
        # ----------------------------------------------------------------
        existing_codes = set(
            Account.unfiltered_objects.filter(school=school).values_list("account_code", flat=True)
        )

        accounts_to_create = []
        # Parent accounts (level 1: 1000, 2000, 3000, 4000, 5000) go first
        parent_accounts = [row for row in GHANA_CHART_OF_ACCOUNTS if row[0].endswith("000")]
        child_accounts  = [row for row in GHANA_CHART_OF_ACCOUNTS if not row[0].endswith("000")]

        for code, name, acct_type, normal_bal, disp_order in parent_accounts:
            if code in existing_codes:
                summary["accounts_skipped"] += 1
                continue
            accounts_to_create.append(Account(
                school=school,
                account_code=code,
                name=name,
                account_type=acct_type,
                normal_balance=normal_bal,
                display_order=disp_order,
                level=1,
                is_active=True,
                created_by=user,
            ))
            summary["accounts_created"] += 1

        Account.unfiltered_objects.bulk_create(accounts_to_create, ignore_conflicts=True)

        # Now create children with parent FK resolved
        parent_map = {
            a.account_code: a
            for a in Account.unfiltered_objects.filter(school=school, account_code__in=[r[0] for r in parent_accounts])
        }

        child_to_create = []
        for code, name, acct_type, normal_bal, disp_order in child_accounts:
            if code in existing_codes:
                summary["accounts_skipped"] += 1
                continue
            # Determine parent: e.g. "1400" → parent is "1000"
            prefix = code[0] + "000"
            parent = parent_map.get(prefix)
            child_to_create.append(Account(
                school=school,
                account_code=code,
                name=name,
                account_type=acct_type,
                normal_balance=normal_bal,
                display_order=disp_order,
                parent=parent,
                level=2 if parent else 1,
                is_active=True,
                created_by=user,
            ))
            summary["accounts_created"] += 1

        Account.unfiltered_objects.bulk_create(child_to_create, ignore_conflicts=True)

        # ----------------------------------------------------------------
        # 2. Posting Rules
        # ----------------------------------------------------------------
        account_lookup = {
            a.account_code: a
            for a in Account.unfiltered_objects.filter(school=school)
        }

        existing_event_types = set(
            PostingRule.unfiltered_objects.filter(school=school, is_active=True)
            .values_list("event_type", flat=True)
        )

        for event_type, debit_code, credit_code in DEFAULT_POSTING_RULES:
            if event_type in existing_event_types:
                summary["posting_rules_skipped"] += 1
                continue

            debit_acct  = account_lookup.get(debit_code)
            credit_acct = account_lookup.get(credit_code)

            if not debit_acct or not credit_acct:
                logger.warning(
                    "[FinanceSetup] Skipping PostingRule %s — account %s or %s not found for school %s",
                    event_type, debit_code, credit_code, school.subdomain
                )
                continue

            PostingRule.unfiltered_objects.create(
                school=school,
                event_type=event_type,
                debit_account=debit_acct,
                credit_account=credit_acct,
                is_active=True,
                priority=10,
                description=f"Default rule for {event_type} (auto-provisioned)",
                created_by=user,
            )
            summary["posting_rules_created"] += 1

        # ----------------------------------------------------------------
        # 3. FiscalYear — current calendar year
        # ----------------------------------------------------------------
        today = date.today()
        year_label = f"FY {today.year}"
        fy_start = date(today.year, 1, 1)
        fy_end   = date(today.year, 12, 31)

        fy, fy_created = FiscalYear.unfiltered_objects.get_or_create(
            school=school,
            name=year_label,
            defaults={
                "start_date": fy_start,
                "end_date": fy_end,
                "status": FiscalYearStatus.OPEN,
                "created_by": user,
            }
        )
        summary["fiscal_year_created"] = fy_created

        # ----------------------------------------------------------------
        # 4. AccountingPeriod — full-year OPEN period
        # ----------------------------------------------------------------
        period_name = f"Academic Year {today.year}"
        _, period_created = AccountingPeriod.unfiltered_objects.get_or_create(
            school=school,
            name=period_name,
            defaults={
                "start_date": fy_start,
                "end_date": fy_end,
                "fiscal_year": fy,
                "status": AccountingPeriodStatus.OPEN,
                "created_by": user,
            }
        )
        summary["accounting_period_created"] = period_created

    logger.info(
        "[FinanceSetup] Seed complete for school '%s': %s accounts created, "
        "%s posting rules created, FiscalYear created=%s, Period created=%s",
        school.subdomain,
        summary["accounts_created"],
        summary["posting_rules_created"],
        summary["fiscal_year_created"],
        summary["accounting_period_created"],
    )
    return summary
