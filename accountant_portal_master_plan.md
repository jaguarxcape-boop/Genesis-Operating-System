# Genesis OS — Accountant Portal Master Architecture & Implementation Specification

## Executive Summary

The Genesis OS Accountant Portal is an enterprise-grade financial management module designed specifically for multi-tenant educational institutions. Adhering strictly to Generally Accepted Accounting Principles (GAAP) and International Financial Reporting Standards (IFRS), it implements robust double-entry bookkeeping, complete auditability, role-based security, automated financial workflows, and resource-efficient cloud operations.

This specification serves as the authoritative implementation blueprint for developers, accountants, auditors, and school administrators.

---

## SECTION 1 — Accounting Principles

### 1.1 Double-Entry Accounting Invariant
Every transaction recorded within the system must post balanced journal entries to the General Ledger. The system strictly enforces the equation:
$$\sum \text{Debits} = \sum \text{Credits}$$
No transaction is committed to the database if this balance condition is violated.

### 1.2 Accounting Basis
The system natively executes on an **Accrual Basis** (recognizing revenue when billed and expenses when incurred) but provides toggle configurations for **Cash Basis** reporting for basic schools and simple audits.

### 1.3 Financial Period Management
Transactions are bound to a hierarchy of:
*   **Academic Year** (e.g., `2025/2026`)
*   **Academic Term** (e.g., `Term 1`)
*   **Financial Year** (e.g., `FY-2026`)
*   **Accounting Period** (e.g., `Period 06 - June`)

#### Period States
*   **Draft**: Configuration and structural mapping only.
*   **Open**: Transactions, receipts, and invoices can be posted.
*   **Closed**: Read-only state. Billing, receipts, expense postings, and adjustments are locked. Reversing entries must be posted in the next open period.
*   **Archived**: Ledger tables are compressed and moved to historical storage.

---

## SECTION 2 — General Ledger Architecture

The general ledger maps financial codes to standard classes:

```mermaid
erDiagram
    ChartOfAccounts ||--o{ LedgerAccount : contains
    LedgerAccount ||--o{ JournalEntryLine : hosts
    JournalEntry ||--|{ JournalEntryLine : composes
```

### 2.1 Chart of Accounts (COA) Mappings
*   **1000 - Assets**: Cash at Bank, Safe Cash, Cashier Tills, Accounts Receivable.
*   **2000 - Liabilities**: Prepaid Tuition, Payroll Taxes Payable (PAYE), Pensions Payable (SSNIT).
*   **3000 - Equity**: Accumulated Surplus, Capital Grants.
*   **4000 - Revenue**: Tuition Revenue, PTA Levy, Transport Revenue, Hostel Revenue.
*   **5000 - Expenses**: Salaries Expense, Utility Expense, Repairs, Vendor Payables.

### 2.2 Cost Centres and Departments
Transactions carry tags linking them to specific departments (e.g., `DEPT-SCI` Science Lab) or cost centres to track localized variance.

---

## SECTION 3 — Student Billing & Invoicing

Billing transitions through an immutable state machine:

```
[Draft] ──> [Generated] ──> [Approved] ──> [Posted] ──> [Collected] ──> [Closed]
```

### 3.1 Billing Operations
*   **Batch Billing**: Generates invoices for entire forms/classes based on active fee structures.
*   **Exemptions & Pro-rating**: Automatically evaluates student scholarship flags or pro-rates fees for mid-term admissions.
*   **Rollback Safeguards**: Prevents billing generation if duplicate combinations of `Student + Term + FeeCategory` are detected in the active term.

---

## SECTION 4 — Student Financial Ledger

Every student profile maintains a permanent running ledger mapping transactions chronologically:

| Date | Doc Ref | Description | Debit (GHS) | Credit (GHS) | Running Balance |
|---|---|---|---|---|---|
| 01-Sep-25 | INV-2025-001 | Tuition Fees - Term 1 | 1,500.00 | | 1,500.00 |
| 03-Sep-25 | REC-2025-081 | Bank Deposit Receipt | | 1,000.00 | 500.00 |
| 10-Sep-25 | DIS-2025-003 | Sibling Discount (10%) | | 150.00 | 350.00 |

*   **Soft Deletes Only**: Financial lines are never deleted. Errors are corrected via credit notes or adjusting journal entries.

---

## SECTION 5 — Fee Collection & Receipting

### 5.1 Payment Processing
*   **Supported Channels**: Cash, Mobile Money (MoMo), Bank Transfer, POS, Cheque.
*   **Allocation Logic**: Collections are allocated automatically by priority (e.g., Tuition first, PTA second) or manually by the cashier.
*   **Cryptographic Verification**: Receipts contain a SHA-256 validation hash and a QR code pointing to a read-only verification route to eliminate receipt fraud.

---

## SECTION 6 — Cash & Till Management

Strict controls monitor physical cash handling by cashier tills:

```
[Open Till] ──> [Float Verify] ──> [Collections] ──> [Till Count] ──> [Variance Check] ──> [Supervisor Safe Transfer] ──> [Lock Day]
```

*   **Variance Log**: Differences between expected counts and physical cash counts are flagged and posted to a Till Discrepancy expense account.

---

## SECTION 7 — Banking & Reconciliation

Tracks cash transit to commercial bank accounts:

$$\text{Cash Book Balance} = \text{Statement Balance} + \text{Transit Deposits} - \text{Outstanding Cheques}$$

*   **Reconciliation Engine**: Imports statement feeds and matches transactions by date, amount, and reference prefix.

---

## SECTION 8 — Expense Management

Expenditure lifecycle:

```
[Request Voucher] ──> [Budget Check] ──> [Approval] ──> [Disbursement] ──> [Audit Archive]
```

*   **Audit Lock**: Receipts or vendor invoices are mandatory for all disbursements exceeding GHS 50.00.

---

## SECTION 9 — Budgeting & Financial Planning

*   **Threshold Controls**: Prevents or warns when expense postings exceed the remaining balance of a department's `BudgetLine`.
*   **Variance Tracking**: Real-time monitoring comparing actual expenses to budgeted targets.

---

## SECTION 10 — Revenue Recognition

Supports progressive revenue recognition:
*   **Immediate**: Revenue recognized on posting.
*   **Amortized**: Recognizes fee collections progressively over the term duration (e.g. monthly allocations).

---

## SECTION 11 — Discounts, Scholarships & Waivers

*   **Sibling Discounts**: Automatically calculated based on linked student profiles.
*   **Scholarship Rules**: Restricts discount categories (e.g., Tuition-only, Boarding-only).

---

## SECTION 12 — Refund Management

*   **No Deficit Rule**: Refund payouts cannot exceed the student's net credit balance.
*   **Dual Signatures**: Cashier requests a refund; Chief Accountant signs off before payout release.

---

## SECTION 13 — Approval Engine

Configurable workflows enforce approval limits:
*   **Level 1**: Under GHS 1,000 — Accountant signs.
*   **Level 2**: GHS 1,000 to 10,000 — Chief Accountant signs.
*   **Level 3**: Above GHS 10,000 — Finance Administrator and Headmaster sign.

---

## SECTION 14 — Financial Dashboard

Real-time executive summaries:
*   **KPIs**: Collection Rate, Outstanding Debt, Cash Position, Expected Collections.
*   **Charts**: Real-time revenue vs budget performance tracking.

---

## SECTION 15 — Reporting

Generates standard exportable formats (PDF, CSV, Excel):
*   **Accounting**: Trial Balance, General Ledger, Balance Sheet, Income Statement, Cash Flow.
*   **Operations**: Debtor Aging Analysis, Daily Collections Register, Payment Channel Summaries.

---

## SECTION 16 — Audit & Compliance

*   **Metadata Logging**: Captures IP address, browser user-agent, username, old value, and new value for every database modification.
*   **Immutability**: Logs are locked and stored in a read-only audit table.

---

## SECTION 17 — Security

### 17.1 Vulnerability Remediation Targets
*   **Dynamic Serializer Scoping**: Scopes primary key validation queries within the user's active tenant context instead of calling `unfiltered_objects.all()` directly.
*   **Balanced Journal Assertions**: Enforces debit/credit balances on manual journal inputs.
*   **Rate Limiting**: Configures API throttles (`ScopedRateThrottle`) on heavy billing triggers.
*   **JWT Storage**: Paused sessionStorage migration (scheduled for future release; client-side sanitation updated).

---

## SECTION 18 — Scalability Strategy (Render Free Tier)

Orchestrated to operate under Render's free tier limits (512MB RAM, no Celery background workers, 30s timeout):

*   **Client-Side Batching**: The frontend requests unbilled IDs, splits them into chunks of 50, and triggers sequential POST requests.
*   **Bulk Queries**: Leverages Django's `bulk_create` to insert batches in a single SQL operation.
*   **Just-in-Time Billing**: Automatically generates invoices dynamically when individual student files are accessed.

---

## SECTION 19 — Disaster Recovery

*   **Point-in-Time Recovery**: Configures automated Postgres backups with sequential transaction log replay capabilities.
*   **Audit Rebuilding**: System supports rebuilding the general ledger balance from raw transactional records.

---

## SECTION 20 — Role-Based Access Control

| Role | Billing | Collections | Voids | Recon | Expenses | Auditing |
|---|---|---|---|---|---|---|
| **Chief Accountant** | Write | Write | Approve | Write | Approve | Read |
| **Accountant** | Write | Write | Request | Write | Write | Read |
| **Cashier** | Denied | Write | Request | Denied | Write | Read |
| **Auditor** | Read | Read | Read | Read | Read | Write |
| **Headmaster** | Read | Read | Read | Read | Approve | Read |

---

## APPENDICES

### Appendix A: Database Schema Map
```sql
CREATE TABLE portal_ledgeraccount (
    id UUID PRIMARY KEY,
    school_id INTEGER REFERENCES accounts_school(id),
    account_code VARCHAR(10) UNIQUE,
    account_name VARCHAR(100),
    account_type VARCHAR(20) CHECK (account_type IN ('ASSET','LIABILITY','EQUITY','REVENUE','EXPENSE')),
    current_balance NUMERIC(15, 2) DEFAULT 0.00
);

CREATE TABLE portal_journalentry (
    id UUID PRIMARY KEY,
    school_id INTEGER REFERENCES accounts_school(id),
    posting_date DATE NOT NULL,
    ref_document VARCHAR(50),
    narration TEXT,
    posted_by_id INTEGER REFERENCES auth_user(id)
);

CREATE TABLE portal_journalentryline (
    id UUID PRIMARY KEY,
    entry_id UUID REFERENCES portal_journalentry(id),
    account_id UUID REFERENCES portal_ledgeraccount(id),
    debit_amount NUMERIC(15, 2) DEFAULT 0.00,
    credit_amount NUMERIC(15, 2) DEFAULT 0.00
);
```

### Appendix B: API Contract
*   `GET /api/finance/ops/unbilled-ids/`: Returns a flat array of student primary keys needing billing for the active term.
*   `POST /api/finance/ops/bill-batch/`: Accepts `{"student_ids": [104, 105, ...]}` and outputs processed batch statuses.
