# Genesis OS: Backup & Disaster Recovery Strategy

> [!IMPORTANT]
> This document outlines the backup and recovery logic for the Genesis OS platform. Because Genesis OS utilizes a shared-schema multi-tenant architecture, disaster recovery cannot rely solely on platform-wide database rollbacks.

## 1. Core Architecture Overview

- **Primary Database (`default`)**: Houses all tenant data (Schools, Academics, Finance, Students, etc.). Multi-tenancy is enforced via the `school_id` foreign key.
- **Audit Database (`audit_logs`)**: Houses append-only security logs.
- **Hosting Environments**: 
  - Main DB: Render (PostgreSQL).
  - Audit Logs DB: Neon (Serverless PostgreSQL).

---

## 2. Platform-Wide Disaster Recovery

This tier protects against catastrophic infrastructure failure (e.g., deleted databases, corrupted migrations).

### Strategy: Render Native PITR & Full Dumps
- **Render Automated Backups**: Render takes daily logical backups of both the `default` and `audit_logs` databases.
- **Point-in-Time Recovery (PITR)**: Enabled for up to 7 days, allowing rollback to a specific minute before a catastrophic event.
- **Off-Site Full Dumps**: A nightly cron job runs `pg_dump` on the entire database and pushes the encrypted archive to an off-site S3 bucket (or Cloudflare R2). This ensures Genesis OS is not strictly locked to Render's internal backup infrastructure.

> [!CAUTION]
> **Do not use PITR for single-school data loss.** Rolling back the entire database to fix one school's mistake will destroy the live data of all other schools on the platform.

---

## 3. Tenant-Level Recovery (The Multi-Tenant Solution)

This tier protects against user error (e.g., an administrator accidentally deleting all grading records for their school).

### Strategy: School-Scoped Logical Extraction
Since all tenants share the same tables, we must extract and restore data at the application or query level.

#### Daily Tenant Extraction
A scheduled background worker iterates through all active `School` models and extracts their specific records into JSON/CSV format.
1. The script leverages the `unfiltered_objects` manager (or bypasses the `TenantMiddleware`) to query records matching `school_id = X`.
2. The extracted data is compressed and pushed to S3 under `/backups/tenants/{school_uuid}/YYYY-MM-DD.zip`.

#### Targeted Restoration Process
If School A requests a data restoration:
1. Operations downloads the specific tenant dump for the requested date.
2. A specialized Django management command (e.g., `manage.py restore_tenant --file dump.zip`) is executed.
3. The command safely upserts the records back into the shared database, ensuring no cross-tenant contamination.

---

## 4. Archival and Compliance

Schools are legally required to maintain academic and financial records for multiple years.

### Strategy: Lifecycle-Triggered Snapshots
When a school completes an academic year (via `YearRolloverManager.archive_year()`), the system should generate a hard snapshot.
- **Financial Ledgers**: All transactions for the year are exported to CSV/PDF.
- **Academic Results**: Master report cards and broadsheets are compiled.
- **Storage**: These immutable artifacts are stored in AWS Glacier for long-term, low-cost compliance retention.

---

## 5. Audit Log Isolation (Neon)

The `audit_logs` database is hosted on Neon and isolated by design.
- **Independent Lifecycle**: It is entirely excluded from tenant-level rollbacks or primary DB disasters. If a tenant's grades on Render are rolled back to yesterday, the audit log on Neon MUST NOT be rolled back. It must retain the record of the original mistake and the subsequent restoration.
- **Neon Native Backups**: Instead of traditional dumps, we rely on Neon's native serverless features:
  - **Time Travel & Branching**: Neon allows instant branching of the database from any point in time. In the event of an audit log corruption (e.g., an unauthorized `DELETE` if credentials leak), we can instantly branch the data from immediately before the incident and swap connection strings, minimizing downtime.
  - **Archival**: For long-term retention (beyond Neon's standard history limits), a periodic background job extracts the immutable records to cold storage (e.g., AWS S3/Glacier).
